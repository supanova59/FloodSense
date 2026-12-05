"use client";
import { useRef, useState } from "react";
import { useT } from "./I18n";

const labels: Record<string, string> = { FLOODING: "Flooding", POTHOLE: "Pothole", DRAIN_BLOCKAGE: "Drain blockage", TRAFFIC_STUCK: "Traffic stuck" };

export default function ReportCategoryAssistant() {
  const { t, tx } = useT();
  const button = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [suggestion, setSuggestion] = useState<{ category: string; description: string } | null>(null);
  function description() {
    return (button.current?.form?.elements.namedItem("description") as HTMLTextAreaElement | null)?.value.trim() || "";
  }
  async function suggest() {
    const original = description();
    setSuggestion(null);
    if (!original) { setMessage("Write your observation first."); return; }
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/street/ai/categorise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: original }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "AI unavailable. Choose manually.");
      if (description() !== original) { setMessage("Description changed. Request a new suggestion."); return; }
      if (!labels[data.category]) { setMessage("The AI could not select one category. Please choose manually."); return; }
      setSuggestion({ category: data.category, description: original });
    } catch (error) { setMessage(error instanceof Error ? error.message : "AI unavailable. Choose manually."); }
    finally { setBusy(false); }
  }
  function accept() {
    if (!suggestion || description() !== suggestion.description) {
      setSuggestion(null); setMessage("Description changed. Request a new suggestion."); return;
    }
    const field = button.current?.form?.elements.namedItem("reportType") as HTMLSelectElement | null;
    if (field) { field.value = suggestion.category; field.dispatchEvent(new Event("change", { bubbles: true })); }
    setSuggestion(null); setMessage("Category applied. Check the form before submitting for review.");
  }
  return <div className="space-y-2 sm:col-span-2">
    <p className="text-sm text-slate-600">{t("Optional AI assistance sends your description to Google Gemini. Do not include personal details. It suggests a category, not water depth or road safety.")}</p>
    <button ref={button} type="button" className="btn-secondary" disabled={busy} onClick={() => void suggest()}>{busy ? t("Suggesting…") : t("Suggest category with AI")}</button>
    <div aria-live="polite" className="text-sm">
      {suggestion && <p>{t("Suggested: {category}.", { category: t(labels[suggestion.category]) })} <button type="button" className="underline" onClick={accept}>{t("Use this category")}</button> · <button type="button" className="underline" onClick={() => setSuggestion(null)}>{t("Dismiss")}</button></p>}
      {message && <p>{tx(message)}</p>}
    </div>
  </div>;
}
