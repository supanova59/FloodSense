"use client";
import dynamic from "next/dynamic";
import { useT } from "./I18n";

function MapLoading() {
  const { t } = useT();
  return (
    <div className="flex h-[380px] items-center justify-center bg-[#eef3f7] text-sm text-slate-600">
      {t("Preparing interactive map…")}
    </div>
  );
}

// Leaflet touches `window`, so the map only renders in the browser.
const RiskMap = dynamic(() => import("./RiskMap"), {
  ssr: false,
  loading: () => <MapLoading />,
});

export default RiskMap;
