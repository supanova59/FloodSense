const mongoose = require("mongoose");
// Points ledger: one "earn" per confirmed report, one "redeem" per simulated voucher.
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["earn", "redeem"], required: true },
    points: { type: Number, required: true },
    reportId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", default: null },
    streetName: { type: String, default: "" },
    partner: { type: String, default: null },
    valueInr: { type: Number, default: null },
    code: { type: String, default: null },
  },
  { timestamps: true },
);
// A report can earn points only once.
schema.index({ reportId: 1 }, { unique: true, partialFilterExpression: { type: "earn" } });
module.exports = mongoose.model("RewardEvent", schema);
