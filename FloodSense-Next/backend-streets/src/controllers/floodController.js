const mongoose = require("mongoose");
const Area = require("../models/Area");
const Street = require("../models/Street");
const Report = require("../models/Report");
const { getAreaWeather } = require("../services/weatherService");
const {
  calculateFloodAndPotholeMetrics: calculate,
} = require("../services/aiPredictor");
const { broadcastAreaAlert } = require("../sockets/alertSocket");
const { wrap, problem, text, number } = require("../security");
const { verifyReport, parsePhoto } = require("../services/reportVerifier");
const { pointsFor } = require("../services/rewards");
const RewardEvent = require("../models/RewardEvent");
const User = require("../models/User");
const active = () => ({
  isActive: true,
  status: "confirmed",
  expiresAt: { $gt: new Date() },
  ...(process.env.DATA_MODE === "synthetic" ? {} : { source: "community" }),
});
const slug = (req) => text(req.params.slug, "area", 80).toLowerCase();
// Public views get only the verdict; contributors and moderators get the reasons.
const verificationView = (v, full) =>
  !v
    ? null
    : full
      ? v
      : { state: v.state, verdict: v.verdict ?? null, score: v.score ?? null };
const publicReport = (r, full = false) => ({
  id: String(r._id),
  areaSlug: r.areaSlug,
  streetId: String(r.streetId),
  streetName: r.streetName,
  reportType: r.reportType,
  reportedWaterDepthCm: r.reportedWaterDepthCm,
  description: r.description,
  status: r.status,
  source: r.source,
  createdAt: r.createdAt,
  hasPhoto: !!r.hasPhoto,
  pointsAwarded: r.pointsAwarded || 0,
  verification: verificationView(r.verification, full),
});
const fullReport = (r) => publicReport(r, true);

// Runs after the response is sent: AI calls can take longer than the web proxy allows.
async function runVerification(reportId) {
  try {
    const r = await Report.findById(reportId).select("+photo");
    if (!r || r.status !== "pending") return;
    const [street, area] = await Promise.all([
      Street.findById(r.streetId).lean(),
      Area.findOne({ slug: r.areaSlug }).lean(),
    ]);
    const since = new Date(Date.now() - 3 * 3600000);
    const [nearby, history] = await Promise.all([
      Report.find({ _id: { $ne: r._id }, streetId: r.streetId, createdAt: { $gte: since } })
        .limit(50)
        .lean(),
      r.userId
        ? Report.aggregate([
            { $match: { userId: r.userId, status: { $in: ["confirmed", "rejected"] } } },
            { $group: { _id: "$status", n: { $sum: 1 } } },
          ])
        : [],
    ]);
    const counts = Object.fromEntries(history.map((h) => [h._id, h.n]));
    const point = street?.coordinates || area?.coordinates || {};
    const verification = await verifyReport(
      {
        reportType: r.reportType,
        depthCm: r.reportedWaterDepthCm,
        description: r.description,
        photo: r.photo?.data ? { mime: r.photo.mime, data: r.photo.data } : null,
        lat: point.lat,
        lng: point.lng,
      },
      {
        nearby: nearby.map((n) => ({
          reportType: n.reportType,
          reportedWaterDepthCm: n.reportedWaterDepthCm,
          status: n.status,
          sameUser: !!r.userId && String(n.userId) === String(r.userId),
        })),
        history: { confirmed: counts.confirmed || 0, rejected: counts.rejected || 0 },
      },
      { budgetMs: 20000 },
    );
    await Report.updateOne({ _id: r._id, status: "pending" }, { $set: { verification } });
  } catch (err) {
    console.warn("[ReportVerifier]", JSON.stringify({ stage: "run", name: err?.name || "Error" }));
    await Report.updateOne(
      { _id: reportId, status: "pending" },
      { $set: { verification: { state: "failed", checkedAt: new Date().toISOString() } } },
    ).catch(() => {});
  }
}
exports.runVerification = runVerification;

/** Credits the contributor once when a moderator confirms their report. */
async function awardPoints(report) {
  if (!report.userId || report.source !== "community") return 0;
  const points = pointsFor(report);
  try {
    await RewardEvent.create({
      userId: report.userId,
      type: "earn",
      points,
      reportId: report._id,
      streetName: report.streetName,
    });
  } catch (err) {
    if (err.code === 11000) return 0; // already credited
    throw err;
  }
  await User.updateOne({ _id: report.userId }, { $inc: { points, verifiedReports: 1 } });
  await Report.updateOne({ _id: report._id }, { $set: { pointsAwarded: points } });
  return points;
}
function emit(req, r) {
  broadcastAreaAlert(req.app.get("io"), r.areaSlug, {
    type: "report:updated",
    report: publicReport(r),
  });
}
async function areaFor(value) {
  const area = await Area.findOne({ slug: value }).lean();
  if (!area) throw problem(404, "Area not found");
  return area;
}
function id(value) {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value))
    throw problem(400, "Invalid record ID");
  return value;
}
exports.getAllAreas = wrap(async (req, res) => {
  const rows = await Area.find().sort({ name: 1 }).lean();
  res.json({
    success: true,
    data: rows.map((a) => ({
      id: String(a._id),
      name: a.name,
      slug: a.slug,
      coordinates: a.coordinates,
    })),
    count: rows.length,
  });
});
exports.getAreaDashboard = wrap(async (req, res) => {
  const area = await areaFor(slug(req));
  const filter = { areaSlug: area.slug, ...active() };
  const [streets, reports, weather, count, latestRows] = await Promise.all([
    Street.find({ areaSlug: area.slug }).sort({ name: 1 }).lean(),
    Report.find(filter).sort({ createdAt: -1, _id: -1 }).limit(50).lean(),
    getAreaWeather(area),
    Report.countDocuments(filter),
    Report.aggregate([
      { $match: filter },
      { $sort: { createdAt: -1, _id: -1 } },
      { $group: { _id: "$streetId", report: { $first: "$$ROOT" } } },
    ]),
  ]);
  const latest = new Map(latestRows.map((r) => [String(r._id), r.report]));
  const enriched = streets.map((s) => {
    const r = latest.get(String(s._id));
    const depth = r
      ? r.reportedWaterDepthCm
      : process.env.DATA_MODE === "synthetic"
        ? s.currentWaterDepthCm
        : null;
    const metrics =
      depth === null
        ? null
        : calculate({
            currentWaterDepthCm: depth,
            rainfallMmPerHr: weather.rainfallMmPerHr ?? 0,
            drainageHealthScore: s.drainageHealthScore,
            elevationFactor: s.elevationFactor,
          });
    return {
      id: String(s._id),
      name: s.name,
      landmark: s.landmarkPlace,
      drainageHealthScore:
        process.env.DATA_MODE === "synthetic" ? s.drainageHealthScore : null,
      potholes:
        process.env.DATA_MODE === "synthetic"
          ? (s.potholes || []).map((p) => ({
              landmark: p.landmark,
              estimatedDepthCm: p.estimatedDepthCm,
              dangerRating: p.dangerRating,
            }))
          : [],
      coordinates: s.coordinates,
      currentWaterDepthCm: depth,
      floodStatus: metrics?.floodStatus || "UNKNOWN",
      severity: metrics?.severity || "UNKNOWN",
      estimatedFloodTimeMins:
        process.env.DATA_MODE === "synthetic" &&
        weather.rainfallMmPerHr !== null
          ? metrics?.estimatedFloodTimeMins
          : null,
      source: r ? r.source : depth === null ? "unavailable" : "synthetic",
      observedAt: r ? r.createdAt : null,
    };
  });
  res.json({
    success: true,
    area: { name: area.name, slug: area.slug, coordinates: area.coordinates },
    weather,
    streets: enriched,
    reports: reports.map(publicReport),
    summary: {
      totalMonitoredStreets: enriched.length,
      floodedOrImpassableCount: enriched.filter((s) =>
        ["FLOODED", "IMPASSABLE"].includes(s.floodStatus),
      ).length,
      activeAreaReports: count,
    },
    simulationEnabled:
      process.env.DATA_MODE === "synthetic" &&
      process.env.ENABLE_DEMO_SIMULATION === "true",
    dataMode:
      process.env.DATA_MODE === "synthetic" ? "synthetic" : "observations",
  });
});
exports.getStreetsByArea = exports.getAreaDashboard;
exports.getWeatherByArea = wrap(async (req, res) =>
  res.json({
    success: true,
    data: await getAreaWeather(await areaFor(slug(req))),
  }),
);
exports.getReportsByArea = wrap(async (req, res) => {
  const value = slug(req);
  await areaFor(value);
  res.json({
    success: true,
    data: (
      await Report.find({ areaSlug: value, ...active() })
        .sort({ createdAt: -1, _id: -1 })
        .limit(100)
        .lean()
    ).map(publicReport),
  });
});
exports.mine = wrap(async (req, res) =>
  res.json({
    data: (
      await Report.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
    ).map(fullReport),
  }),
);
exports.pending = wrap(async (req, res) =>
  res.json({
    data: (
      await Report.find({ status: "pending", expiresAt: { $gt: new Date() } })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
    ).map(fullReport),
  }),
);
exports.createAreaReport = wrap(async (req, res) => {
  const b = req.body,
    areaSlug = text(b.areaSlug, "area", 80).toLowerCase();
  await areaFor(areaSlug);
  const street = await Street.findOne({ _id: id(b.streetId), areaSlug });
  if (!street)
    throw problem(400, "Street does not belong to the selected area");
  const reportType = text(b.reportType, "type", 40);
  if (
    !["FLOODING", "POTHOLE", "DRAIN_BLOCKAGE", "TRAFFIC_STUCK"].includes(
      reportType,
    )
  )
    throw problem(400, "Invalid report type");
  const depth = number(b.reportedWaterDepthCm, "water depth", 0, 200);
  const photo = parsePhoto(b.photo);
  const report = await Report.create({
    areaSlug,
    streetId: street.id,
    streetName: street.name,
    landmark: street.landmarkPlace,
    reportType,
    reportedWaterDepthCm: depth,
    description: text(b.description, "observation"),
    userId: req.user.id,
    reportedBy: "Community contributor",
    status: "pending",
    source: "community",
    hasPhoto: !!photo,
    photo: photo ? { mime: photo.mime, data: photo.data } : undefined,
    verification: { state: "running" },
  });
  res.status(201).json({
    success: true,
    data: fullReport(report),
    message:
      "Saved for moderation. An automated check runs now; street conditions change only after a moderator confirms.",
  });
  setImmediate(() => void runVerification(report._id));
});
exports.moderate = wrap(async (req, res) => {
  const status = req.body.status;
  if (!["confirmed", "rejected"].includes(status))
    throw problem(400, "Invalid moderation status");
  const report = await Report.findOneAndUpdate(
    {
      _id: id(req.params.id),
      status: "pending",
      expiresAt: { $gt: new Date() },
    },
    // Photos are kept only for review, then deleted.
    { $set: { status }, $unset: { photo: 1 } },
    { new: true, runValidators: true },
  );
  if (!report)
    throw problem(409, "Report is unavailable, expired, or already moderated");
  let points = 0;
  if (status === "confirmed") {
    emit(req, report);
    points = await awardPoints(report);
  }
  res.json({ data: fullReport({ ...report.toObject(), pointsAwarded: points }), pointsAwarded: points });
});
exports.predictFloodRisk = wrap(async (req, res) =>
  res.json({ success: true, data: calculate(req.body) }),
);
exports.simulateCloudburst = wrap(async (req, res) => {
  if (
    process.env.ENABLE_DEMO_SIMULATION !== "true" ||
    process.env.DATA_MODE !== "synthetic"
  )
    throw problem(
      403,
      "Simulation is disabled outside synthetic demo environments",
    );
  const area = await areaFor(slug(req));
  const street = await Street.findOne({ areaSlug: area.slug }).sort({
    drainageHealthScore: 1,
  });
  if (!street) throw problem(404, "No streets in this area");
  const r = await Report.create({
    areaSlug: area.slug,
    streetId: street.id,
    streetName: street.name,
    reportType: "FLOODING",
    reportedWaterDepthCm: 40,
    description: "Synthetic cloudburst scenario; not a sensor observation.",
    reportedBy: "Demo scenario",
    userId: req.user.id,
    status: "confirmed",
    source: "synthetic",
  });
  emit(req, r);
  res.json({ success: true, data: publicReport(r) });
});

// Confirmed, unexpired street observations with coordinates, for the navigator.
exports.hazards = wrap(async (req, res) => {
  const filter = active();
  const rows = await Report.aggregate([
    { $match: filter },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$streetId", report: { $first: "$$ROOT" } } },
    { $limit: 300 },
  ]);
  const streets = await Street.find({ _id: { $in: rows.map((r) => r._id).filter(Boolean) } }).lean();
  const byId = new Map(streets.map((s) => [String(s._id), s]));
  res.json({
    data: rows
      .map(({ report: r }) => {
        const s = byId.get(String(r.streetId));
        if (!s?.coordinates) return null;
        return {
          id: String(r._id),
          areaSlug: r.areaSlug,
          streetName: r.streetName,
          lat: s.coordinates.lat,
          lng: s.coordinates.lng,
          depthCm: r.reportedWaterDepthCm,
          reportType: r.reportType,
          observedAt: r.createdAt,
        };
      })
      .filter(Boolean),
  });
});
exports.reverify = wrap(async (req, res) => {
  const report = await Report.findOneAndUpdate(
    { _id: id(req.params.id), status: "pending" },
    { $set: { verification: { state: "running" } } },
    { new: true },
  );
  if (!report) throw problem(409, "Only pending reports can be re-checked");
  setImmediate(() => void runVerification(report._id));
  res.status(202).json({ data: fullReport(report) });
});
exports.photo = wrap(async (req, res) => {
  const report = await Report.findById(id(req.params.id)).select("+photo").lean();
  if (!report?.photo?.data) throw problem(404, "No photo stored for this report");
  res.json({ mime: report.photo.mime, data: report.photo.data });
});
