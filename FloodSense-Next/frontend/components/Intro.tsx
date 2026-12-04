"use client";
import { useEffect, useState } from "react";
import { Map, Megaphone, ToggleRight } from "lucide-react";
import Modal from "./Modal";
import { readStored, writeStored } from "../lib/storage";
import { useT } from "./I18n";

export const INTRO_KEY = "floodsense-intro-done";

const STEPS = [
  { icon: ToggleRight, key: 1 },
  { icon: Map, key: 2 },
  { icon: Megaphone, key: 3 },
] as const;

/** Three-step introduction shown on a first visit; reopen from About. */
export default function Intro({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useT();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (open) setStep(0);
  }, [open]);
  if (!open) return null;
  const finish = () => {
    writeStored(INTRO_KEY, "1");
    onClose();
  };
  const { icon: Icon, key } = STEPS[step];
  const title = t(`intro.${key}.title`);
  const body = t(`intro.${key}.body`);
  const last = step === STEPS.length - 1;
  return (
    <Modal
      titleId="intro-title"
      kicker={t("intro.kicker", { n: step + 1, total: STEPS.length })}
      title={title}
      onClose={finish}
    >
      <div aria-live="polite" className="flex gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={24} aria-hidden="true" />
        </span>
        <p className="text-sm leading-6 text-slate-700">{body}</p>
      </div>
      <div className="mt-5 flex justify-center gap-2" aria-hidden="true">
        {STEPS.map((_, i) => (
          <span
            key={i}
            className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-blue-600" : "w-2 bg-slate-300"}`}
          />
        ))}
      </div>
      <div className="mt-6 flex gap-3">
        {step === 0 ? (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={finish}
          >
            {t("intro.skip")}
          </button>
        ) : (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => setStep(step - 1)}
          >
            {t("intro.back")}
          </button>
        )}
        <button
          type="button"
          className="btn-primary flex-1"
          onClick={() => (last ? finish() : setStep(step + 1))}
        >
          {last ? t("intro.start") : t("intro.next")}
        </button>
      </div>
    </Modal>
  );
}

/** True on a visitor's first visit (no stored completion flag). */
export const isFirstVisit = () => readStored(INTRO_KEY) !== "1";
