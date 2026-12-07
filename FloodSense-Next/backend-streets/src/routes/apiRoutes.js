const router = require("express").Router();
const mongoose = require("mongoose");
const c = require("../controllers/floodController");
const { auth, admin } = require("../security");
const rate = require("../rateLimit");
const { wrap } = require("../security");
// Attaches req.user when a valid session is sent, otherwise continues anonymously.
const optionalAuth = (req, res, next) =>
  req.headers.authorization ? auth(req, res, (err) => next(err && err.status === 401 ? undefined : err)) : next();
const x = require("../controllers/extrasController");
router.get("/health", (req, res) =>
  res
    .status(mongoose.connection.readyState === 1 ? 200 : 503)
    .json({ ready: mongoose.connection.readyState === 1 }),
);
router.use("/auth", rate("auth", 20), require("./auth"));
router.get("/areas", c.getAllAreas);
router.get("/areas/:slug", c.getAreaDashboard);
router.get("/areas/:slug/streets", c.getStreetsByArea);
router.get("/weather/:slug", c.getWeatherByArea);
router.get("/reports/mine", auth, c.mine);
router.get("/reports/pending", auth, admin, c.pending);
router.get("/reports/:slug", c.getReportsByArea);
router.post("/reports", auth, rate("reports", 10, 3600000), c.createAreaReport);
router.patch("/reports/:id/status", auth, admin, c.moderate);
router.post("/reports/:id/verify", auth, admin, rate("reverify", 30), c.reverify);
router.get("/reports/:id/photo", auth, admin, c.photo);
router.get("/hazards", c.hazards);
router.post("/ai/predict", rate("predict", 60), c.predictFloodRisk);
// AI calls return within ~7 s; slower work continues as a job the browser polls.
router.post("/ai/categorise", auth, rate("ai-category", 10, 3600000), x.categorise);
router.post("/ai/verify", rate("ai-verify", 15, 3600000), x.verifyDraft);
router.get("/ai/jobs/:id", optionalAuth, x.job);
router.get("/ai/status", x.aiStatus);
// Rewards for verified reports (redemptions are simulated).
router.get("/rewards", auth, x.rewards);
router.post("/rewards/redeem", auth, rate("redeem", 10), x.redeem);
// Real-time weather alerts.
router.get("/alerts/current", x.currentAlerts);
router.get("/alerts/prefs", auth, x.alertPrefs);
router.put("/alerts/prefs", auth, x.saveAlertPrefs);
router.get("/alerts/unsubscribe", rate("unsubscribe", 20), x.unsubscribe);
router.post("/alerts/simulate", auth, admin, rate("alert-sim", 10), x.simulateAlert);
router.post(
  "/ai/simulate-rain/:slug",
  auth,
  admin,
  rate("simulation", 5),
  c.simulateCloudburst,
);
module.exports = router;
