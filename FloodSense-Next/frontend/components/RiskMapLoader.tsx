"use client";
import dynamic from "next/dynamic";

// Leaflet touches `window`, so the map only renders in the browser.
const RiskMap = dynamic(() => import("./RiskMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] items-center justify-center bg-[#eef3f7] text-sm text-slate-600">
      Preparing interactive map…
    </div>
  ),
});

export default RiskMap;
