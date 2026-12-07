// Server-side weather watcher: every few minutes it checks Open-Meteo for each
// area and, when an area's alert level rises, pushes a "weatherAlert" over
// Socket.IO and emails subscribed residents.
//
// Alert rules mirror frontend/lib/weather.ts (classifyWeather); keep them in
// step. They are prototype rules, not official IMD/KSNDMC warnings.
//
// Note: a free Render instance sleeps after ~15 minutes without traffic, and
// nothing runs while it sleeps. Keep it awake with an external uptime ping to
// /api/health (for example every 10 minutes) or use a paid instance.
const axios = require("axios");
const crypto = require("crypto");

const RANK = { none: 0, advisory: 1, watch: 2, warning: 3, severe: 4 };
const LABEL = {
  none: "No alert",
  advisory: "Rain advisory",
  watch: "Flood watch",
  warning: "Flood warning",
  severe: "Severe flood warning",
};
const ADVICE = {
  none: "No rain-related action needed.",
  advisory: "Carry rain gear and expect slow traffic near low-lying junctions.",
  watch: "Avoid underpasses and lake-side roads. Keep drains near your home clear and check before travelling.",
  warning: "Avoid non-essential travel. Move vehicles and valuables off basement and ground level. Call BBMP 1533 for waterlogging.",
  severe: "Stay indoors and away from flooded roads and open drains. Do not drive through water. Call 112 in an emergency.",
};
const THUNDER = { 95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Severe thunderstorm with hail" };
const REPEAT_MS = 3 * 3600000;

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Parses one Open-Meteo location block into the fields the rules need. */
function parseBlock(raw, now = Date.now()) {
  const c = raw?.current,
    h = raw?.hourly;
  if (!c || !Array.isArray(h?.time) || !Array.isArray(h?.precipitation)) return null;
  const times = h.time.map((t) => (num(t) ?? NaN) * 1000);
  const mm = h.precipitation.map((v) => Math.max(0, num(v) ?? 0));
  let cur = times.findIndex((t) => t >= now);
  if (cur === -1) cur = times.length - 1;
  const sum = (a, b) => mm.slice(Math.max(0, a), Math.max(0, b)).reduce((x, y) => x + y, 0);
  const ahead = mm.slice(cur + 1, cur + 7);
  const code = num(c.weather_code) ?? 0;
  return {
    rateMmHr: Math.round(Math.max((num(c.precipitation) ?? 0) * 4, mm[cur] ?? 0) * 10) / 10,
    past24hMm: Math.round(sum(cur - 23, cur + 1) * 10) / 10,
    next6hMm: Math.round(ahead.reduce((a, b) => a + b, 0) * 10) / 10,
    next3hPeakMmHr: Math.round(Math.max(0, ...ahead.slice(0, 3)) * 10) / 10,
    weatherCode: code,
    condition: THUNDER[code] || null,
    gustKmph: num(c.wind_gusts_10m) === null ? null : Math.round(c.wind_gusts_10m),
    tempC: num(c.temperature_2m),
  };
}

function classify(w) {
  const intensity = Math.max(w.rateMmHr, w.next3hPeakMmHr);
  const reasons = [];
  let level = "none";
  const raise = (to, why) => {
    if (RANK[to] > RANK[level]) level = to;
    reasons.push(why);
  };
  if (intensity >= 30) raise("severe", `Very intense rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 15) raise("warning", `Heavy rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 7.5) raise("watch", `Moderate-to-heavy rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 2.5) raise("advisory", `Rain: ${intensity.toFixed(1)} mm/hr`);
  const d = w.past24hMm;
  if (d >= 115.6) raise("severe", `Very heavy 24-hour total: ${d.toFixed(0)} mm`);
  else if (d >= 64.5) raise("warning", `Heavy 24-hour total: ${d.toFixed(0)} mm`);
  else if (d >= 35) raise("watch", `Large 24-hour total: ${d.toFixed(0)} mm`);
  else if (d >= 15.6) raise("advisory", `Moderate 24-hour total: ${d.toFixed(0)} mm`);
  if (w.next6hMm >= 20) raise("watch", `${w.next6hMm.toFixed(0)} mm forecast in the next 6 hours`);
  if (w.condition) raise("watch", w.condition);
  if (w.gustKmph !== null && w.gustKmph >= 60) raise("watch", `Strong gusts up to ${w.gustKmph} km/h (tree-fall risk)`);
  return { level, reasons };
}

async function fetchAreaWeather(areas) {
  const { data } = await axios.get("https://api.open-meteo.com/v1/forecast", {
    params: {
      latitude: areas.map((a) => a.coordinates.lat.toFixed(4)).join(","),
      longitude: areas.map((a) => a.coordinates.lng.toFixed(4)).join(","),
      current: "precipitation,weather_code,wind_gusts_10m,temperature_2m",
      hourly: "precipitation",
      past_hours: 24,
      forecast_hours: 9,
      timezone: "Asia/Kolkata",
      timeformat: "unixtime",
    },
    timeout: 10000,
    maxRedirects: 0,
    maxContentLength: 512 * 1024,
  });
  const list = Array.isArray(data) ? data : [data];
  return areas.map((a, i) => ({ area: a, weather: parseBlock(list[i]) }));
}

/** Decides whether a level change should notify (rises, or repeats warnings after 3 h). */
function shouldNotify(prev, level, now) {
  if (RANK[level] < RANK.watch) return false;
  if (!prev || RANK[level] > RANK[prev.notifiedLevel ?? "none"]) return true;
  return RANK[level] >= RANK.warning && now - (prev.notifiedAt ?? 0) >= REPEAT_MS;
}

function emailBody(alert, unsubscribeUrl) {
  const lines = [
    `${alert.title}`,
    "",
    alert.reasons.join("\n"),
    "",
    alert.advice,
    "",
    "Emergency: 112 · Civic rain helpline (BBMP/GBA): 1533",
    "",
    "FloodSense is a student prototype. These are not official IMD, KSNDMC or BBMP warnings.",
    unsubscribeUrl ? `Stop these emails: ${unsubscribeUrl}` : "Turn these emails off in FloodSense → My neighbourhood.",
  ];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px">
<h2 style="color:${RANK[alert.level] >= RANK.warning ? "#b91c1c" : "#b45309"}">${esc(alert.title)}</h2>
<ul>${alert.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
<p><b>${esc(alert.advice)}</b></p>
<p>Emergency: <a href="tel:112">112</a> · Civic rain helpline (BBMP/GBA): <a href="tel:1533">1533</a></p>
<p style="color:#64748b;font-size:12px">FloodSense is a student prototype. These are not official IMD, KSNDMC or BBMP warnings.
${unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}">Stop these emails</a>` : "Turn these emails off in FloodSense → My neighbourhood."}</p></div>`;
  return { text: lines.join("\n"), html };
}

/**
 * Creates a watcher bound to Socket.IO and the database models.
 * deps: { io, Area, User, sendEmail, fetchWeather?, now? }
 */
function createAlertWatcher(deps) {
  const fetchWeather = deps.fetchWeather || fetchAreaWeather;
  const now = deps.now || (() => Date.now());
  const memory = new Map(); // slug -> { level, notifiedLevel, notifiedAt, alert }
  let timer = null;
  let lastRunAt = null;
  let lastError = null;

  function buildAlert(area, weather, level, reasons, simulated = false) {
    return {
      areaSlug: area.slug,
      areaName: area.name,
      level,
      title: `${LABEL[level]} · ${area.name}`,
      reasons,
      advice: ADVICE[level],
      rateMmHr: weather?.rateMmHr ?? null,
      past24hMm: weather?.past24hMm ?? null,
      simulated,
      timestamp: new Date(now()).toISOString(),
    };
  }

  async function emailSubscribers(alert, { onlyUserId = null } = {}) {
    if (!deps.User || !deps.sendEmail) return 0;
    const levels = Object.keys(RANK).filter((l) => RANK[l] >= RANK.watch && RANK[l] <= RANK[alert.level]);
    const filter = onlyUserId
      ? { _id: onlyUserId }
      : { "alertPrefs.email": true, "alertPrefs.areas": alert.areaSlug, "alertPrefs.minLevel": { $in: levels } };
    const users = await deps.User.find(filter).limit(200).lean();
    const base = (process.env.PUBLIC_BACKEND_URL || "").replace(/\/$/, "");
    let sent = 0;
    for (const u of users) {
      const unsubscribeUrl = base && u.alertPrefs?.unsubscribeToken ? `${base}/api/alerts/unsubscribe?token=${u.alertPrefs.unsubscribeToken}` : null;
      const body = emailBody(alert, unsubscribeUrl);
      const r = await deps.sendEmail({ to: u.email, subject: `${alert.simulated ? "[TEST] " : ""}FloodSense: ${alert.title}`, ...body });
      if (r.sent) sent++;
    }
    return sent;
  }

  async function runOnce() {
    const areas = (await deps.Area.find().lean()).filter((a) => Number.isFinite(a.coordinates?.lat) && Number.isFinite(a.coordinates?.lng));
    if (!areas.length) return [];
    const rows = await fetchWeather(areas);
    const t = now();
    const changes = [];
    for (const { area, weather } of rows) {
      if (!weather) continue;
      const { level, reasons } = classify(weather);
      const prev = memory.get(area.slug);
      const alert = buildAlert(area, weather, level, reasons);
      const entry = { ...(prev || {}), level, alert };
      if (!prev || prev.level !== level) {
        // Every level change goes to the city room so open pages stay current.
        deps.io?.to("city").emit("weatherAlert", alert);
        deps.io?.to(`area:${area.slug}`).emit("weatherAlert", alert);
        changes.push(alert);
      }
      if (shouldNotify(prev, level, t)) {
        entry.notifiedLevel = level;
        entry.notifiedAt = t;
        await emailSubscribers(alert).catch(() => 0);
      } else if (RANK[level] < RANK.watch) {
        entry.notifiedLevel = "none";
      }
      memory.set(area.slug, entry);
    }
    lastRunAt = new Date(t).toISOString();
    return changes;
  }

  async function tick() {
    try {
      await runOnce();
      lastError = null;
    } catch (err) {
      lastError = { code: err?.code || (err?.response?.status ? `HTTP_${err.response.status}` : "ERROR"), at: new Date().toISOString() };
      console.warn("[AlertWatcher]", JSON.stringify(lastError));
    }
  }

  return {
    runOnce,
    start(intervalMs = Number(process.env.ALERT_WATCH_INTERVAL_MS) || 10 * 60000) {
      if (timer) return;
      setTimeout(tick, 5000).unref?.();
      timer = setInterval(tick, Math.max(60000, intervalMs));
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    current() {
      return {
        lastRunAt,
        lastError,
        areas: [...memory.values()].map((m) => m.alert),
      };
    },
    /** Admin test: pushes a labelled test alert and optionally emails only the requester. */
    async simulate(area, level, { emailUserId = null } = {}) {
      const alert = buildAlert(area, null, level, ["Test alert sent by a moderator"], true);
      deps.io?.to("city").emit("weatherAlert", alert);
      deps.io?.to(`area:${area.slug}`).emit("weatherAlert", alert);
      const emailed = emailUserId ? await emailSubscribers(alert, { onlyUserId: emailUserId }) : 0;
      return { alert, emailed };
    },
  };
}

const newUnsubscribeToken = () => crypto.randomBytes(24).toString("hex");

module.exports = { createAlertWatcher, classify, parseBlock, shouldNotify, emailBody, newUnsubscribeToken, RANK, LABEL };
