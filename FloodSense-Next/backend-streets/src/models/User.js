const { Schema, model } = require("mongoose");
module.exports = model(
  "User",
  new Schema(
    {
      name: { type: String, required: true, maxlength: 80 },
      email: { type: String, required: true, unique: true },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ["resident", "admin"], default: "resident" },
      // Rewards (see services/rewards.js).
      points: { type: Number, default: 0, min: 0 },
      verifiedReports: { type: Number, default: 0, min: 0 },
      // Real-time weather alerts by email (see services/alertWatcher.js).
      alertPrefs: {
        email: { type: Boolean, default: false },
        areas: { type: [String], default: [] },
        minLevel: { type: String, enum: ["watch", "warning", "severe"], default: "warning" },
        unsubscribeToken: { type: String, default: null },
      },
    },
    { timestamps: true },
  ),
);
