"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { readStored, writeStored } from "../lib/storage";
import {
  THEME_KEY,
  isThemeChoice,
  resolveTheme,
  type ThemeChoice,
} from "../lib/theme";

const OPTIONS: { value: ThemeChoice; icon: typeof Sun }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

/** Appearance picker for the sidebar (dark navy background). */
export default function ThemeSwitch({
  label,
  names,
}: {
  label: string;
  names: Record<ThemeChoice, string>;
}) {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    const stored = readStored(THEME_KEY);
    if (isThemeChoice(stored)) setChoice(stored);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = resolveTheme(choice, media.matches);
      document.documentElement.dataset.theme = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", theme === "dark" ? "#0b1424" : "#101d30");
    };
    apply();
    if (choice !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [choice]);

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex rounded-xl bg-white/[.06] p-1"
    >
      {OPTIONS.map(({ value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          onClick={() => {
            setChoice(value);
            writeStored(THEME_KEY, value);
          }}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${choice === value ? "bg-[#263c5d] text-white" : "text-[#b4c3d6] hover:text-white"}`}
        >
          <Icon size={14} aria-hidden="true" />
          {names[value]}
        </button>
      ))}
    </div>
  );
}
