const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { setupAlertSocket } = require("./sockets/alertSocket");

function createServer() {
  const app = express();
  app.disable("x-powered-by");
  // CLIENT_URL is a comma-separated list. An entry may use one "*" for
  // Netlify deploy previews, e.g. https://*--floodsenseweb.netlify.app
  const origins = (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) =>
      s.includes("*")
        ? new RegExp(
            `^${s
              .split("*")
              .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
              .join("[a-z0-9-]+")}$`,
          )
        : s,
    );
  const allowed = (value) =>
    origins.some((o) => (typeof o === "string" ? o === value : o.test(value)));
  const origin = (value, done) => done(null, !value || allowed(value));
  app.use(cors({ origin }));
  // Report submissions and checks may carry one compressed photo.
  const largeBody = express.json({ limit: "1300kb", strict: true });
  const smallBody = express.json({ limit: "16kb", strict: true });
  const photoRoutes = new Set(["/api/reports", "/api/ai/verify"]);
  app.use((req, res, next) =>
    (req.method === "POST" && photoRoutes.has(req.path) ? largeBody : smallBody)(req, res, next),
  );
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    if (req.body && (Array.isArray(req.body) || typeof req.body !== "object"))
      return res.status(400).json({ message: "JSON object required" });
    next();
  });
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin }, maxHttpBufferSize: 16384 });
  app.set("io", io);
  const { createAlertWatcher } = require("./services/alertWatcher");
  const watcher = createAlertWatcher({
    io,
    Area: require("./models/Area"),
    User: require("./models/User"),
    sendEmail: require("./services/mailer").sendEmail,
  });
  app.set("alertWatcher", watcher);
  setupAlertSocket(io, {
    currentAlerts: () => watcher.current().areas.filter(Boolean),
  });
  app.use("/api", require("./routes/apiRoutes"));
  app.use((req, res) =>
    res.status(404).json({ message: "Endpoint not found" }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status =
      err.code === 11000
        ? 409
        : err.name === "ValidationError"
          ? 400
          : err.status || 500;
    res
      .status(status)
      .json({
        message:
          err.code === 11000
            ? "Record already exists"
            : status >= 500
              ? typeof err.aiDiagnostic === "string" && /^[A-Z0-9_]{2,30}$/.test(err.aiDiagnostic)
                ? `AI assistance is unavailable (${err.aiDiagnostic}). Choose a category manually.`
                : "Service unavailable. Please retry later"
              : err.message,
      });
  });
  return { app, server, io, watcher };
}
module.exports = { createServer };

