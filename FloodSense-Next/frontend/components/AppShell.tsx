"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Droplets,
  Gift,
  Info,
  Navigation,
  LayoutDashboard,
  Map,
  Menu,
  Route,
  Users,
  X,
} from "lucide-react";
import { useApp, type DataMode } from "./AppProvider";
import ReportDialog from "./ReportDialog";
import Intro from "./Intro";
import ThemeSwitch from "./ThemeSwitch";
import { AlertBanner, AlertBell } from "./AlertCenter";
import { OfflineNotice, useServiceWorker } from "./AppSupport";
import { useT } from "./I18n";
import { LANGUAGES, isLanguage } from "../lib/i18n";
import { readStored, writeStored } from "../lib/storage";

const NAV: { href: string; label: string; icon: typeof Map }[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/neighbourhood", label: "My neighbourhood", icon: Droplets },
  { href: "/risk", label: "Risk explorer", icon: Map },
  { href: "/navigate", label: "Navigator", icon: Navigation },
  { href: "/routes", label: "Route intelligence", icon: Route },
  { href: "/reports", label: "Community reports", icon: Users },
  { href: "/operations", label: "City operations", icon: Activity },
  { href: "/rewards", label: "Rewards", icon: Gift },
];

const pageKey = (path: string): string | null =>
  path === "/about"
    ? "About this prototype"
    : (NAV.find((n) => n.href === path)?.label ?? null);

function LanguageSelect() {
  const { lang, setLang } = useT();
  return (
    <select
      id="language-select"
      className="min-h-11 w-full rounded-xl border border-white/10 bg-white/[.06] px-3 text-xs font-semibold text-white"
      value={lang}
      onChange={(e) => isLanguage(e.target.value) && setLang(e.target.value)}
    >
      {LANGUAGES.map((l) => (
        <option
          key={l.code}
          value={l.code}
          lang={l.code}
          className="text-slate-900"
        >
          {l.name}
        </option>
      ))}
    </select>
  );
}

function ModeSwitch({ className = "" }: { className?: string }) {
  const { mode, setMode } = useApp();
  const { t } = useT();
  const options: { value: DataMode; label: string }[] = [
    { value: "live", label: t("Live") },
    { value: "simulation", label: t("Simulation") },
  ];
  return (
    <div
      role="radiogroup"
      aria-label={t("Data shown")}
      className={`flex shrink-0 rounded-xl bg-slate-100 p-1 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={mode === o.value}
          onClick={() => setMode(o.value)}
          className={`flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors sm:px-3 ${mode === o.value ? "bg-white text-blue-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
        >
          {o.value === "live" && (
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${mode === "live" ? "bg-emerald-500" : "bg-slate-400"}`}
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const BANNER_KEY = "floodsense-prototype-banner-dismissed";

function PrototypeBanner() {
  const { t } = useT();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (readStored(BANNER_KEY) === "1") setHidden(true);
  }, []);
  if (hidden) return null;
  return (
    <div className="flex items-center gap-2 border-b border-[#d9e7f9] bg-[#edf5ff] px-4 text-xs text-[#24496f] md:px-9">
      <Info size={15} className="shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 py-2">
        {t(
          "Prototype: scores, forecasts and dispatch are simulated. Not an emergency warning service.",
        )}{" "}
        <Link href="/about" className="font-bold underline">
          {t("About this prototype")}
        </Link>
      </p>
      <button
        type="button"
        aria-label={t("Dismiss prototype notice")}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/60"
        onClick={() => {
          setHidden(true);
          writeStored(BANNER_KEY, "1");
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

function Toast() {
  const { toast, dismissToast } = useApp();
  const { t, tx } = useT();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[1300] flex justify-center sm:inset-x-auto sm:bottom-6 sm:left-6 lg:left-[279px]"
    >
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-[#172942] py-2 pl-4 pr-2 text-sm font-semibold text-white shadow-xl"
        >
          <span className="py-1.5">{tx(toast.message)}</span>
          {toast.action && (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-lg px-3 font-bold text-sky-300 underline hover:bg-white/10"
              onClick={() => {
                toast.action?.run();
                dismissToast();
              }}
            >
              {tx(toast.action.label)}
            </button>
          )}
          <button
            type="button"
            aria-label={t("Dismiss notification")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
            onClick={dismissToast}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    mode,
    reports,
    reportOpen,
    closeReport,
    addReport,
    reportMode,
    introOpen,
    closeIntro,
    alerts,
    realtimeStatus,
    notify,
  } = useApp();
  const { t } = useT();
  useServiceWorker();
  // Page titles come from the server in English and Next.js sets them again
  // after navigating, so keep re-applying the title in the chosen language.
  useEffect(() => {
    const key = pathname === "/" ? null : pageKey(pathname);
    const title = key
      ? `${t(key)} · FloodSense`
      : `FloodSense | ${t("Urban Flood Intelligence")}`;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [pathname, t]);
  const [sidebar, setSidebar] = useState(false);
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  // Move focus to the page content after client-side navigation so screen
  // reader and keyboard users start at the new page, not the old link.
  useEffect(() => {
    setSidebar(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    if (!sidebar) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setSidebar(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sidebar]);

  return (
    <div className="min-h-screen lg:flex">
      <a className="skip-link" href="#main-content">
        {t("Skip to content")}
      </a>
      {sidebar && (
        <button
          className="fixed inset-0 z-[999] bg-slate-950/50 lg:hidden"
          aria-label={t("Close navigation")}
          onClick={() => setSidebar(false)}
        />
      )}
      <aside
        aria-label={t("Sidebar")}
        className={`fixed inset-y-0 left-0 z-[1000] flex w-[255px] flex-col overflow-y-auto bg-[#101d30] text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${sidebar ? "visible translate-x-0" : "invisible -translate-x-full"} lg:visible`}
      >
        <div className="flex h-[72px] shrink-0 items-center gap-3 border-b border-white/10 px-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-sky-300">
            <Droplets size={24} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <div>
            <div
              className="text-[21px] font-extrabold tracking-tight"
              translate="no"
            >
              flood<span className="font-normal text-[#a9bbd2]">sense</span>
            </div>
            <div className="text-[10px] font-semibold tracking-[.17em] text-[#a9bbd2]">
              {t("URBAN INTELLIGENCE")}
            </div>
          </div>
        </div>
        <div className="px-4 pt-6">
          <nav
            id="primary-navigation"
            aria-label={t("Primary navigation")}
            className="space-y-1"
          >
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition ${active ? "bg-[#263c5d] text-white" : "text-[#b4c3d6] hover:bg-white/5 hover:text-white"}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  {t(label)}
                  {href === "/reports" && (
                    <span className="ml-auto rounded-md bg-white/10 px-1.5 text-xs">
                      <span className="sr-only">(</span>
                      {reports.length}
                      <span className="sr-only"> {t("reports")})</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="mt-auto px-4 pb-6 pt-6">
          <div className="mb-4">
            <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-[.14em] text-[#a9bbd2]">
              {t("Appearance")}
            </p>
            <ThemeSwitch
              label={t("Appearance")}
              names={{
                system: t("System"),
                light: t("Light"),
                dark: t("Dark"),
              }}
            />
          </div>
          <div className="mb-4">
            <label
              htmlFor="language-select"
              className="mb-1.5 block px-1 text-[11px] font-semibold uppercase tracking-[.14em] text-[#a9bbd2]"
            >
              {t("Language")}
            </label>
            <LanguageSelect />
          </div>
          <div className="mb-4 rounded-xl border border-white/10 bg-white/[.045] p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${mode === "live" ? "bg-emerald-400" : "bg-sky-400"}`}
              />
              {mode === "live" ? t("Live observations") : t("Simulation")}
            </div>
            <p className="mt-1 pl-4 leading-5 text-[#b4c3d6]">
              {mode === "live"
                ? t(
                    "Provider rainfall and community reports · no active sensors",
                  )
                : t("What-if rainfall scenarios · no active sensors")}
            </p>
          </div>
          <Link
            href="/about"
            aria-current={pathname === "/about" ? "page" : undefined}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-xs text-[#b4c3d6] hover:bg-white/5 hover:text-white"
          >
            <Info size={16} aria-hidden="true" /> {t("About this prototype")}
          </Link>
          <div className="mt-3 border-t border-white/10 pt-4 text-xs text-[#a9bbd2]">
            FloodSense <span className="float-right">v1.1 · {t("Demo")}</span>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-[500] border-b border-[#e8edf4] bg-white/95 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-2 px-3 md:px-9">
            <div className="flex min-w-0 items-center gap-1">
              <button
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
                aria-label={t("Open menu")}
                aria-expanded={sidebar}
                aria-controls="primary-navigation"
                onClick={() => setSidebar(true)}
              >
                <Menu size={22} />
              </button>
              <span className="truncate text-sm font-bold text-[#32435c]">
                {pageKey(pathname) ? t(pageKey(pathname)!) : "FloodSense"}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="hidden text-xs text-slate-600 lg:inline">
                {t("Bengaluru, India")}
              </span>
              <AlertBell
                alerts={alerts}
                onToast={notify}
                realtimeStatus={realtimeStatus}
              />
              <ModeSwitch />
            </div>
          </div>
          <OfflineNotice />
          <PrototypeBanner />
        </header>
        <main
          ref={main}
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1510px] px-4 pb-28 pt-6 outline-none md:px-9 lg:pt-8"
        >
          <AlertBanner alerts={alerts} />
          <div key={pathname} className="fade-enter">
            {children}
          </div>
          <footer className="mt-10 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-600">
            <span>
              © 2026 FloodSense · {t("Urban flood intelligence concept")}
            </span>
            <span>
              {t("SDG 11 · Sustainable Cities / SDG 13 · Climate Action")}
            </span>
          </footer>
        </main>
      </div>
      {reportOpen && (
        <ReportDialog
          mode={reportMode}
          onClose={closeReport}
          onSubmit={addReport}
        />
      )}
      <Intro open={introOpen && !reportOpen} onClose={closeIntro} />
      <Toast />
    </div>
  );
}
