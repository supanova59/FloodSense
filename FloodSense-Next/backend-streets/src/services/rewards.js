// Points for reports that moderators confirm, and simulated redemptions.
//
// Rules (kept simple so residents can predict them):
// - 10 points for each report a moderator confirms ("verified").
// - +5 bonus when the automated check found photo evidence of the condition.
// - Every 3 verified reports (30 points) unlock one reward. The rupee value of
//   that reward rises with your tier, which depends on lifetime verified reports.
// - Higher tiers also unlock more partners.
// Redemptions are SIMULATED: no money moves and codes have no value.
const POINTS_PER_VERIFIED = 10;
const PHOTO_BONUS = 5;
const UNIT_POINTS = 30; // = 3 verified reports

const TIERS = [
  { id: "starter", name: "Starter", minVerified: 0, rupeesPerUnit: 0 },
  { id: "bronze", name: "Bronze", minVerified: 3, rupeesPerUnit: 50 },
  { id: "silver", name: "Silver", minVerified: 9, rupeesPerUnit: 75 },
  { id: "gold", name: "Gold", minVerified: 18, rupeesPerUnit: 100 },
  { id: "platinum", name: "Platinum", minVerified: 30, rupeesPerUnit: 150 },
];

const PARTNERS = [
  { id: "ncmc", name: "National Common Mobility Card top-up", minTier: "bronze" },
  { id: "zomato", name: "Zomato wallet credit", minTier: "silver" },
  { id: "amazon", name: "Amazon Pay gift card", minTier: "gold" },
];

// Redeeming three units at once adds 10%.
const OPTIONS = [
  { units: 1, bonus: 0 },
  { units: 3, bonus: 0.1 },
];

const rank = (id) => TIERS.findIndex((t) => t.id === id);

function tierFor(verified) {
  let tier = TIERS[0];
  for (const t of TIERS) if (verified >= t.minVerified) tier = t;
  return tier;
}

function nextTier(verified) {
  const t = TIERS.find((x) => x.minVerified > verified);
  return t ? { id: t.id, name: t.name, reportsNeeded: t.minVerified - verified } : null;
}

/** Points earned when a moderator confirms this report. */
function pointsFor(report) {
  const photoEvidence = !!report?.verification?.checks?.some?.((c) => c.id === "ai-photo" && c.result === "pass");
  return POINTS_PER_VERIFIED + (photoEvidence ? PHOTO_BONUS : 0);
}

function catalogue(verified, points) {
  const tier = tierFor(verified);
  return PARTNERS.map((p) => {
    const unlocked = rank(tier.id) >= rank(p.minTier) && tier.rupeesPerUnit > 0;
    return {
      partner: p.id,
      name: p.name,
      minTier: p.minTier,
      unlocked,
      options: OPTIONS.map((o) => {
        const cost = o.units * UNIT_POINTS;
        return {
          units: o.units,
          points: cost,
          valueInr: Math.round(o.units * tier.rupeesPerUnit * (1 + o.bonus)),
          affordable: unlocked && points >= cost,
        };
      }),
    };
  });
}

/** Validates a redemption request against the user's balance and tier. */
function quote(verified, points, partnerId, units) {
  const item = catalogue(verified, points).find((c) => c.partner === partnerId);
  if (!item) throw Object.assign(new Error("Unknown reward"), { status: 400 });
  const option = item.options.find((o) => o.units === units);
  if (!option) throw Object.assign(new Error("Invalid reward option"), { status: 400 });
  if (!item.unlocked) throw Object.assign(new Error("Reach a higher tier to unlock this reward"), { status: 403 });
  if (!option.affordable) throw Object.assign(new Error("Not enough points"), { status: 409 });
  return { partner: item.partner, name: item.name, units, points: option.points, valueInr: option.valueInr };
}

/** A clearly fake voucher code. */
function simulatedCode(random = Math.random) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = () => Array.from({ length: 4 }, () => chars[Math.floor(random() * chars.length)]).join("");
  return `SIM-${pick()}-${pick()}`;
}

function summary(user) {
  const verified = user.verifiedReports || 0;
  const points = user.points || 0;
  const tier = tierFor(verified);
  return {
    points,
    verifiedReports: verified,
    tier: { id: tier.id, name: tier.name, rupeesPerUnit: tier.rupeesPerUnit },
    nextTier: nextTier(verified),
    // Rewards ready to redeem now, and progress towards the next one.
    unitsAvailable: Math.floor(points / UNIT_POINTS),
    pointsToNextUnit: UNIT_POINTS - (points % UNIT_POINTS),
    unitPoints: UNIT_POINTS,
    pointsPerVerified: POINTS_PER_VERIFIED,
    photoBonus: PHOTO_BONUS,
    tiers: TIERS.map(({ id, name, minVerified, rupeesPerUnit }) => ({ id, name, minVerified, rupeesPerUnit })),
    catalogue: catalogue(verified, points),
    simulated: true,
  };
}

module.exports = { TIERS, PARTNERS, UNIT_POINTS, POINTS_PER_VERIFIED, PHOTO_BONUS, tierFor, nextTier, pointsFor, catalogue, quote, simulatedCode, summary };
