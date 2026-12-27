"use client";

import { useEffect, useState } from "react";
import { CarFront, Timer, Wind } from "lucide-react";
import { Segmented } from "@/components/ui";
import { CarAnatomy } from "./CarAnatomy";
import { LapSimulator } from "./LapSimulator";
import { WindTunnel } from "./WindTunnel";

type Tab = "anatomy" | "tunnel" | "lap";

const TABS: { value: Tab; label: string; short: string; icon: React.ReactNode; title: string; intro: string }[] = [
  { value: "anatomy", label: "Anatomy", short: "Anatomy", icon: <CarFront size={14} />, title: "Inside a 2027 F1 car", intro: "Tap any part to see what it does and what changed with the active-aero regulations." },
  { value: "tunnel", label: "Wind tunnel", short: "Tunnel", icon: <Wind size={14} />, title: "Wind tunnel", intro: "Watch the air flow over the car, and see how much downforce and drag it makes at any speed." },
  { value: "lap", label: "Lap simulator", short: "Lap sim", icon: <Timer size={14} />, title: "Lap simulator", intro: "Pick a track and a car, set the weather, and race it against another era of F1." },
];

// The car pages: the cutaway, the wind tunnel and the lap simulator, as tabs (the tab
// is kept in the address, e.g. /car#lap, so it can be shared).
export function CarLab() {
  const [tab, setTab] = useState<Tab>("anatomy");
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as Tab;
      if (TABS.some((t) => t.value === h)) setTab(h);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const choose = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", t === "anatomy" ? window.location.pathname : `#${t}`);
  };
  const current = TABS.find((t) => t.value === tab)!;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{current.title}</h1>
          <p className="text-sm text-muted">{current.intro}</p>
        </div>
        <Segmented value={tab} onChange={choose} options={TABS.map((t) => ({ value: t.value, label: <span className="flex items-center gap-1.5 whitespace-nowrap">{t.icon} <span className="sm:hidden">{t.short}</span><span className="hidden sm:inline">{t.label}</span></span> }))} />
      </div>
      {tab === "anatomy" && <CarAnatomy />}
      {tab === "tunnel" && <WindTunnel />}
      {tab === "lap" && <LapSimulator />}
    </div>
  );
}
