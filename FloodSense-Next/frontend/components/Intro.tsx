"use client";
import { useEffect, useState } from "react";
import { Map, Megaphone, ToggleRight } from "lucide-react";
import Modal from "./Modal";
import { readStored, writeStored } from "../lib/storage";
import { useT } from "./I18n";

export const INTRO_KEY = "floodsense-intro-done";

const STEPS = [
  {
    icon: ToggleRight,
    title: "Live or Simulation",
    body: "Use the switch at the top. Live scores use current rainfall and approved community reports. Simulation lets you choose a rainfall scenario and look up to an hour ahead.",
  },
  {
    icon: Map,
    title: "Read the map",
    body: "Each circle is a sample location scored 0–100: green is low, amber is under watch, red with a ! is high. Select one to see why it scores that way. BBMP reference layers can be switched on from the map.",
  },
  {
    icon: Megaphone,
    title: "Report what you see",
    body: "Use Report a condition to share water depth or a blocked drain. Reports are unverified and never go to emergency services. In an emergency, call 112.",
  },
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
  const { icon: Icon } = STEPS[step];
  const title = t(STEPS[step].title);
  const body = t(STEPS[step].body);
  const last = step === STEPS.length - 1;
  return (
    <Modal
      titleId="intro-title"
      kicker={t("Welcome · step {n} of {total}", { n: step + 1, total: STEPS.length })}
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
            {t("Skip")}
          </button>
        ) : (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => setStep(step - 1)}
          >
            {t("Back")}
          </button>
        )}
        <button
          type="button"
          className="btn-primary flex-1"
          onClick={() => (last ? finish() : setStep(step + 1))}
        >
          {last ? t("Get started") : t("Next")}
        </button>
      </div>
    </Modal>
  );
}

/** True on a visitor's first visit (no stored completion flag). */
export const isFirstVisit = () => readStored(INTRO_KEY) !== "1";
