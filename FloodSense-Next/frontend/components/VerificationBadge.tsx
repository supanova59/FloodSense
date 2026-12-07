"use client";
import {
  Bot,
  CheckCircle2,
  CircleAlert,
  CircleX,
  Info,
  Loader2,
  ShieldQuestion,
} from "lucide-react";
import {
  VERDICT_LABEL,
  VERDICT_STYLE,
  type CheckResult,
  type Verification,
} from "../lib/verification";
import { useT } from "./I18n";

const RESULT_ICON: Record<CheckResult, typeof Info> = {
  pass: CheckCircle2,
  warn: CircleAlert,
  fail: CircleX,
  info: Info,
};
const RESULT_COLOR: Record<CheckResult, string> = {
  pass: "text-emerald-700",
  warn: "text-amber-700",
  fail: "text-rose-700",
  info: "text-slate-500",
};
const chip =
  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold";

/** Short reason the AI part did not run, for moderators. */
export function aiReasonText(reason?: string) {
  if (reason === "REGION_UNSUPPORTED")
    return "AI blocked: Google does not accept requests from this server's region";
  if (reason === "KEY_INVALID") return "AI blocked: the Gemini API key is invalid";
  if (reason === "RATE_LIMITED") return "AI busy: Gemini rate limit reached";
  if (reason === "ECONNABORTED" || reason === "ETIMEDOUT")
    return "AI timed out";
  return "AI review unavailable";
}

/** Compact verdict chip. */
export function VerificationBadge({ v }: { v?: Verification | null }) {
  const { t } = useT();
  if (!v)
    return (
      <span className={`${chip} bg-slate-100 text-slate-600`}>
        <ShieldQuestion size={12} aria-hidden="true" /> {t("Not checked")}
      </span>
    );
  if (v.state === "running")
    return (
      <span className={`${chip} bg-blue-50 text-blue-700`}>
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />{" "}
        {t("Checking…")}
      </span>
    );
  if (v.state === "failed" || !v.verdict)
    return (
      <span className={`${chip} bg-slate-100 text-slate-600`}>
        <ShieldQuestion size={12} aria-hidden="true" /> {t("Check failed")}
      </span>
    );
  return (
    <span
      className={`${chip} border ${VERDICT_STYLE[v.verdict]}`}
      title={t(
        "Automated credibility score {score}/100. A moderator makes the final decision.",
        { score: v.score ?? "?" },
      )}
    >
      {v.ai?.status === "ok" ? (
        <Bot size={12} aria-hidden="true" />
      ) : (
        <ShieldQuestion size={12} aria-hidden="true" />
      )}
      {t(VERDICT_LABEL[v.verdict])}
      {typeof v.score === "number" ? ` · ${v.score}` : ""}
    </span>
  );
}

/** Itemised result for moderators and contributors. */
export function VerificationDetails({
  v,
  open = false,
}: {
  v?: Verification | null;
  open?: boolean;
}) {
  const { t, tx } = useT();
  if (!v || v.state !== "done") return null;
  const aiNote =
    v.ai?.status === "ok"
      ? v.hadPhoto
        ? t("AI review by {model} (text and photo)", { model: v.ai.model ?? "Gemini" })
        : t("AI review by {model} (text only)", { model: v.ai.model ?? "Gemini" })
      : v.ai?.status === "not_configured"
        ? t("AI review not configured on the server; rule checks only")
        : v.ai?.status === "skipped"
          ? t("Checked in your browser (rules only); AI review unavailable")
          : `${t(aiReasonText(v.ai?.reason))}; ${t("rule checks only")}`;
  return (
    <details
      className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
      open={open}
    >
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-slate-700">
        {t("Why this verdict?")}
      </summary>
      {v.ai?.status === "ok" && v.ai.summary && (
        <p className="mt-1 text-slate-700" translate="no">
          <Bot size={12} className="mr-1 inline text-blue-700" aria-hidden="true" />
          {v.ai.summary}
        </p>
      )}
      {!!v.ai?.concerns?.length && (
        <ul className="mt-2 list-disc pl-5 text-amber-900" translate="no">
          {v.ai.concerns.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      <ul className="mt-2 space-y-1.5">
        {(v.checks ?? []).map((c) => {
          const Icon = RESULT_ICON[c.result];
          return (
            <li key={c.id} className="flex gap-2">
              <Icon
                size={14}
                className={`mt-0.5 shrink-0 ${RESULT_COLOR[c.result]}`}
                aria-label={t(c.result === "pass" ? "Passed" : c.result === "warn" ? "Warning" : c.result === "fail" ? "Failed" : "Note")}
              />
              <span>
                <b className="text-slate-700">{tx(c.label)}.</b>{" "}
                <span className="text-slate-600">{tx(c.detail)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-slate-600">
        {aiNote}.{" "}
        {t(
          "Automated checks support moderators; they never confirm or reject a report on their own.",
        )}
      </p>
    </details>
  );
}
