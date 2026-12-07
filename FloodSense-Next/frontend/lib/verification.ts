// Types and helpers for AI-assisted report verification. The server
// (backend-streets/src/services/reportVerifier.js) produces the same shape;
// `localVerify` is a smaller rule-only fallback used in the browser when the
// verification service is unreachable.
import type { LocationWeather } from "./weather";
import { apiJob } from "./streetApi";

export type CheckResult = "pass" | "warn" | "fail" | "info";
export type Verdict = "likely_genuine" | "needs_review" | "suspicious";
export type VerificationCheck = {
  id: string;
  label: string;
  result: CheckResult;
  detail: string;
  ai?: boolean;
};
export type Verification = {
  state: "running" | "done" | "failed";
  score?: number | null;
  verdict?: Verdict | null;
  checks?: VerificationCheck[];
  ai?: {
    status: "ok" | "unavailable" | "not_configured" | "skipped";
    /** Why the AI part was unavailable, e.g. REGION_UNSUPPORTED. */
    reason?: string;
    model?: string;
    summary?: string;
    concerns?: string[];
    photoWaterLevel?: string;
  };
  hadPhoto?: boolean;
  checkedAt?: string;
  /** "server" = backend check (may include AI); "browser" = local rules only. */
  origin?: "server" | "browser";
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  likely_genuine: "Likely genuine",
  needs_review: "Needs review",
  suspicious: "Suspicious",
};
export const VERDICT_STYLE: Record<Verdict, string> = {
  likely_genuine: "border-emerald-200 bg-emerald-50 text-emerald-800",
  needs_review: "border-amber-200 bg-amber-50 text-amber-900",
  suspicious: "border-rose-200 bg-rose-50 text-rose-800",
};

const CHECK_RESULTS: CheckResult[] = ["pass", "warn", "fail", "info"];
const VERDICTS: Verdict[] = ["likely_genuine", "needs_review", "suspicious"];

/** Defensive parse of a verification object from storage or the network. */
export function parseVerification(value: unknown): Verification | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  if (!["running", "done", "failed"].includes(v.state as string))
    return undefined;
  const str = (x: unknown, max = 240) =>
    typeof x === "string" ? x.slice(0, max) : undefined;
  const checks = Array.isArray(v.checks)
    ? v.checks
        .filter(
          (c): c is Record<string, unknown> =>
            !!c &&
            typeof c === "object" &&
            CHECK_RESULTS.includes((c as VerificationCheck).result),
        )
        .slice(0, 20)
        .map((c) => ({
          id: str(c.id, 40) ?? "check",
          label: str(c.label, 80) ?? "Check",
          result: c.result as CheckResult,
          detail: str(c.detail) ?? "",
          ai: c.ai === true,
        }))
    : undefined;
  const ai =
    v.ai && typeof v.ai === "object"
      ? (() => {
          const a = v.ai as Record<string, unknown>;
          const status = [
            "ok",
            "unavailable",
            "not_configured",
            "skipped",
          ].includes(a.status as string)
            ? (a.status as NonNullable<Verification["ai"]>["status"])
            : "unavailable";
          return {
            status,
            model: str(a.model, 60),
            summary: str(a.summary),
            concerns: Array.isArray(a.concerns)
              ? a.concerns
                  .filter((c): c is string => typeof c === "string")
                  .slice(0, 4)
                  .map((c) => c.slice(0, 160))
              : undefined,
            photoWaterLevel: str(a.photoWaterLevel, 20),
            reason: typeof a.reason === "string" && /^[A-Z0-9_]{2,30}$/.test(a.reason) ? a.reason : undefined,
          };
        })()
      : undefined;
  return {
    state: v.state as Verification["state"],
    score:
      typeof v.score === "number" && Number.isFinite(v.score)
        ? Math.max(0, Math.min(100, Math.round(v.score)))
        : null,
    verdict: VERDICTS.includes(v.verdict as Verdict)
      ? (v.verdict as Verdict)
      : null,
    checks,
    ai,
    hadPhoto: v.hadPhoto === true,
    checkedAt: str(v.checkedAt, 40),
    origin:
      v.origin === "browser"
        ? "browser"
        : v.origin === "server"
          ? "server"
          : undefined,
  };
}

/** Rule-only check in the browser using live weather (no AI). */
export function localVerify(input: {
  depthCm: number;
  note: string;
  blocked: boolean;
  weather?: LocationWeather;
  hasPhoto: boolean;
}): Verification {
  const checks: (VerificationCheck & { weight: number })[] = [];
  const add = (
    id: string,
    label: string,
    result: CheckResult,
    detail: string,
    weight: number,
  ) => checks.push({ id, label, result, detail, weight });
  const w = input.weather;
  if (!w)
    add(
      "weather",
      "Weather corroboration",
      "info",
      "Live weather unavailable.",
      0,
    );
  else if (w.past3hMm + w.rateMmHr >= 5)
    add(
      "weather",
      "Weather corroboration",
      "pass",
      `${w.past3hMm.toFixed(1)} mm of rain in the past 3 hours supports this report.`,
      15,
    );
  else if (w.past24hMm >= 5)
    add(
      "weather",
      "Weather corroboration",
      "info",
      `${w.past24hMm.toFixed(1)} mm in 24 h; standing water can persist.`,
      5,
    );
  else if (input.depthCm >= 10 && !input.blocked)
    add(
      "weather",
      "Weather corroboration",
      "warn",
      `Almost no rain in 24 h (${w.past24hMm.toFixed(1)} mm). Could be a burst pipe or drain.`,
      15,
    );
  else
    add(
      "weather",
      "Weather corroboration",
      "info",
      "Dry conditions; a blocked drain can still cause pooling.",
      0,
    );
  const note = input.note.trim();
  if (/(https?:\/\/|www\.)/i.test(note) || /(\+?\d[\d\s-]{9,})/.test(note))
    add("text", "Description", "fail", "Contains a link or phone number.", 15);
  else if (note.length < 15)
    add("text", "Description", "warn", "Very short description.", 8);
  else add("text", "Description", "pass", "Specific description provided.", 5);
  add(
    "photo",
    "Photo evidence",
    "info",
    input.hasPhoto
      ? "Photo attached but not analysed (AI check unavailable)."
      : "No photo attached.",
    0,
  );
  let score = 50;
  for (const c of checks)
    score +=
      c.result === "pass"
        ? c.weight
        : c.result === "warn"
          ? -c.weight
          : c.result === "fail"
            ? -2 * c.weight
            : 0;
  score = Math.max(0, Math.min(100, score));
  const verdict: Verdict =
    score >= 70 && !checks.some((c) => c.result === "fail")
      ? "likely_genuine"
      : score >= 40
        ? "needs_review"
        : "suspicious";
  return {
    state: "done",
    score,
    verdict,
    checks: checks.map(({ weight: _w, ...c }) => c),
    ai: { status: "skipped" },
    hadPhoto: input.hasPhoto,
    checkedAt: new Date().toISOString(),
    origin: "browser",
  };
}

/** Server check (rules + AI) through the proxy; polls if it outlasts one request. */
export async function serverVerify(body: {
  reportType: string;
  depthCm: number;
  description: string;
  lat: number;
  lng: number;
  photo?: { mime: string; data: string };
}): Promise<Verification> {
  const reply = await apiJob<{ data?: unknown }>("ai/verify", body, { maxMs: 30000 });
  const v = parseVerification(reply.data);
  if (!v) throw new Error("Invalid verification response");
  return { ...v, origin: "server" };
}
