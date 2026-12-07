// AI jobs and status, rewards and alert subscriptions.
const mongoose = require("mongoose");
const User = require("../models/User");
const Area = require("../models/Area");
const RewardEvent = require("../models/RewardEvent");
const { wrap, problem, text, number } = require("../security");
const { suggestCategory } = require("../services/reportAssistant");
const { verifyReport } = require("../services/reportVerifier");
const gemini = require("../services/gemini");
const { startJob, getJob } = require("../services/aiJobs");
const rewards = require("../services/rewards");
const { newUnsubscribeToken, RANK } = require("../services/alertWatcher");
const mailer = require("../services/mailer");

// Respond 200 when done, 202 with a job id while running, 503 if it failed.
function sendJob(res, job) {
  if (job.status === "pending") return res.status(202).json(job);
  if (job.status === "failed")
    return res.status(503).json({
      status: "failed",
      jobId: job.jobId,
      message: job.aiDiagnostic
        ? `AI assistance is unavailable (${job.aiDiagnostic}). Choose a category manually.`
        : job.message,
      aiDiagnostic: job.aiDiagnostic,
    });
  return res.json(job);
}

// ---------- AI ----------
exports.categorise = wrap(async (req, res) => {
  const description = text(req.body?.description, "description", 500);
  sendJob(res, await startJob(() => suggestCategory(description), { owner: String(req.user.id), waitMs: 7000 }));
});

// Check for browser-only Community reports (nothing is stored).
exports.verifyDraft = wrap(async (req, res) => {
  const b = req.body;
  const reportType = text(b.reportType, "type", 40);
  const description = text(b.description, "observation", 500);
  const depthCm = number(b.depthCm, "water depth", 0, 200);
  const lat = number(b.lat, "latitude", 12.7, 13.3);
  const lng = number(b.lng, "longitude", 77.3, 77.9);
  sendJob(
    res,
    await startJob(
      () => verifyReport({ reportType, depthCm, description, lat, lng, photo: b.photo }, {}, { budgetMs: 40000 }).then((data) => ({ data })),
      { waitMs: 7000 },
    ),
  );
});

exports.job = wrap(async (req, res) => {
  const job = getJob(req.params.id, req.user ? String(req.user.id) : null) || getJob(req.params.id, null);
  if (!job) throw problem(404, "Job not found or expired");
  sendJob(res, job);
});

exports.aiStatus = wrap(async (req, res) => res.json(gemini.status()));

// ---------- Rewards ----------
exports.rewards = wrap(async (req, res) => {
  const user = await User.findById(req.user.id).lean();
  const history = await RewardEvent.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(30).lean();
  res.json({
    ...rewards.summary(user),
    history: history.map((h) => ({
      id: String(h._id),
      type: h.type,
      points: h.points,
      streetName: h.streetName || null,
      partner: h.partner,
      valueInr: h.valueInr,
      code: h.code,
      createdAt: h.createdAt,
    })),
  });
});

exports.redeem = wrap(async (req, res) => {
  const partner = text(req.body?.partner, "reward", 20);
  const units = number(req.body?.units, "units", 1, 3);
  const user = await User.findById(req.user.id).lean();
  const q = rewards.quote(user.verifiedReports || 0, user.points || 0, partner, units);
  // Atomic: only deduct if the balance still covers it.
  const updated = await User.findOneAndUpdate(
    { _id: req.user.id, points: { $gte: q.points } },
    { $inc: { points: -q.points } },
    { new: true },
  );
  if (!updated) throw problem(409, "Not enough points");
  const event = await RewardEvent.create({
    userId: req.user.id,
    type: "redeem",
    points: -q.points,
    partner: q.partner,
    valueInr: q.valueInr,
    code: rewards.simulatedCode(),
  });
  res.status(201).json({
    simulated: true,
    redemption: { id: String(event._id), partner: q.partner, name: q.name, valueInr: q.valueInr, points: q.points, code: event.code, createdAt: event.createdAt },
    balance: updated.points,
  });
});

// ---------- Alerts ----------
const LEVELS = ["watch", "warning", "severe"];
exports.alertPrefs = wrap(async (req, res) => {
  const user = await User.findById(req.user.id).lean();
  res.json({
    email: !!user.alertPrefs?.email,
    areas: user.alertPrefs?.areas || [],
    minLevel: user.alertPrefs?.minLevel || "warning",
    emailConfigured: mailer.provider().id !== "none",
  });
});

exports.saveAlertPrefs = wrap(async (req, res) => {
  const b = req.body || {};
  if (typeof b.email !== "boolean") throw problem(400, "Invalid email setting");
  if (!Array.isArray(b.areas) || b.areas.length > 20) throw problem(400, "Invalid areas");
  const known = new Set((await Area.find().select("slug").lean()).map((a) => a.slug));
  const areas = [...new Set(b.areas.filter((a) => typeof a === "string" && known.has(a)))];
  const minLevel = LEVELS.includes(b.minLevel) ? b.minLevel : "warning";
  const user = await User.findById(req.user.id);
  user.alertPrefs = {
    email: b.email,
    areas,
    minLevel,
    unsubscribeToken: user.alertPrefs?.unsubscribeToken || newUnsubscribeToken(),
  };
  await user.save();
  res.json({ email: b.email, areas, minLevel, emailConfigured: mailer.provider().id !== "none" });
});

exports.currentAlerts = wrap(async (req, res) => {
  const watcher = req.app.get("alertWatcher");
  res.json(watcher ? watcher.current() : { lastRunAt: null, lastError: null, areas: [] });
});

// Opened from the link in an alert email; answers with a tiny HTML page.
exports.unsubscribe = wrap(async (req, res) => {
  const token = req.query.token;
  if (typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token)) throw problem(400, "Invalid link");
  await User.updateOne({ "alertPrefs.unsubscribeToken": token }, { $set: { "alertPrefs.email": false } });
  res.type("html").send("<!doctype html><meta charset=utf-8><title>FloodSense</title><p style='font-family:system-ui'>You will no longer receive FloodSense weather emails.</p>");
});

exports.simulateAlert = wrap(async (req, res) => {
  const watcher = req.app.get("alertWatcher");
  const slug = text(req.body?.areaSlug, "area", 80).toLowerCase();
  const level = req.body?.level;
  if (!(level in RANK) || level === "none") throw problem(400, "Invalid level");
  const area = await Area.findOne({ slug }).lean();
  if (!area) throw problem(404, "Area not found");
  const result = await watcher.simulate(area, level, { emailUserId: req.body?.email === true ? req.user.id : null });
  res.json(result);
});

exports._isValidId = (v) => mongoose.isValidObjectId(v);
