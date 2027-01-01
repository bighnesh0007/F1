"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Swords, Trophy, Flag, Timer, Medal, RotateCcw, Zap } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { useDrivers } from "@/lib/drivers";
import { nationalityFlag } from "@/lib/format";
import type { DriverCareer } from "@/lib/types";
import { Card, Headshot, Skeleton, cn } from "@/components/ui";
import { PageTransition } from "@/components/ui/PageTransition";

type PickerProps = {
  label: string;
  value: string | null;
  onChange: (id: string) => void;
  options: { id: string; name: string; code?: string; colour?: string }[];
  side: "left" | "right";
};

function DriverPicker({ label, value, onChange, options, side }: PickerProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-card transition-colors hover:border-line-strong",
          side === "left" ? "text-left" : "text-right flex-row-reverse",
        )}
      >
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-semibold tracking-wider text-faint uppercase">{label}</span>
          <span className="block font-display text-lg font-bold truncate">
            {selected ? selected.name : "Choose a driver"}
          </span>
        </span>
        <ChevronDown size={16} className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-2xl scroll-thin",
              side === "right" && "right-0",
            )}
          >
            {options.map((d) => (
              <button
                key={d.id}
                onClick={() => { onChange(d.id); setOpen(false); }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-2",
                  d.id === value && "bg-surface-2 text-accent",
                )}
              >
                {d.colour && <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: `#${d.colour}` }} />}
                <span className="flex-1 text-left truncate">{d.name}</span>
                {d.code && <span className="tnum text-xs text-faint">{d.code}</span>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

type Stat = { label: string; icon: React.ReactNode; a: number | string; b: number | string; unit?: string; winner?: "a" | "b" | "tie" };

function compareStat(a: number, b: number): "a" | "b" | "tie" {
  if (a > b) return "a";
  if (b > a) return "b";
  return "tie";
}

function StatRow({ stat, index }: { stat: Stat; index: number }) {
  const aWins = stat.winner === "a";
  const bWins = stat.winner === "b";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2"
    >
      <div className="text-right">
        <span className={cn("tnum font-display text-xl font-bold", aWins && "text-good", bWins && "text-muted")}>
          {stat.a}
        </span>
        {stat.unit && <span className="ml-1 text-xs text-faint">{stat.unit}</span>}
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-faint">{stat.icon}</span>
        <span className="text-[10px] font-semibold tracking-wider text-faint uppercase whitespace-nowrap">{stat.label}</span>
      </div>
      <div className="text-left">
        <span className={cn("tnum font-display text-xl font-bold", bWins && "text-good", aWins && "text-muted")}>
          {stat.b}
        </span>
        {stat.unit && <span className="ml-1 text-xs text-faint">{stat.unit}</span>}
      </div>
    </motion.div>
  );
}

function RadarChart({ a, b, colourA, colourB }: { a: DriverCareer; b: DriverCareer; colourA: string; colourB: string }) {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const r = 110;

  const axes = useMemo(() => {
    const ta = a.totals;
    const tb = b.totals;
    const raw = [
      { label: "Wins", a: ta.wins, b: tb.wins },
      { label: "Podiums", a: ta.podiums, b: tb.podiums },
      { label: "Poles", a: ta.poles, b: tb.poles },
      { label: "Points", a: ta.points, b: tb.points },
      { label: "Titles", a: ta.titles, b: tb.titles },
      { label: "Win %", a: ta.races ? (ta.wins / ta.races) * 100 : 0, b: tb.races ? (tb.wins / tb.races) * 100 : 0 },
    ];
    return raw.map((d) => {
      const max = Math.max(d.a, d.b) || 1;
      return { label: d.label, a: d.a / max, b: d.b / max };
    });
  }, [a, b]);

  const n = axes.length;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const point = (i: number, v: number) => `${cx + r * v * Math.cos(angle(i))},${cy + r * v * Math.sin(angle(i))}`;
  const polyA = axes.map((d, i) => point(i, d.a)).join(" ");
  const polyB = axes.map((d, i) => point(i, d.b)).join(" ");

  return (
    <div className="flex justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[320px]" role="img" aria-label="Radar comparison chart">
        {[0.25, 0.5, 0.75, 1].map((s) => (
          <polygon key={s} points={axes.map((_, i) => point(i, s)).join(" ")} fill="none" stroke="var(--border)" strokeWidth={0.5} />
        ))}
        {axes.map((d, i) => (
          <g key={d.label}>
            <line x1={cx} y1={cy} x2={cx + r * Math.cos(angle(i))} y2={cy + r * Math.sin(angle(i))} stroke="var(--border)" strokeWidth={0.5} />
            <text
              x={cx + (r + 16) * Math.cos(angle(i))}
              y={cy + (r + 16) * Math.sin(angle(i))}
              textAnchor="middle"
              dominantBaseline="central"
              fill="var(--muted)"
              fontSize={10}
              fontWeight={600}
            >
              {d.label}
            </text>
          </g>
        ))}
        <polygon points={polyA} fill={`#${colourA}30`} stroke={`#${colourA}`} strokeWidth={2} />
        <polygon points={polyB} fill={`#${colourB}30`} stroke={`#${colourB}`} strokeWidth={2} />
      </svg>
    </div>
  );
}

function DuelResult({ a, b }: { a: DriverCareer; b: DriverCareer }) {
  const { byCode } = useDrivers();
  const liveA = byCode(a.driver.code);
  const liveB = byCode(b.driver.code);
  const colourA = liveA?.colour ?? "e10600";
  const colourB = liveB?.colour ?? "3b82f6";

  const stats: Stat[] = useMemo(() => {
    const ta = a.totals;
    const tb = b.totals;
    return [
      { label: "Titles", icon: <Trophy size={14} />, a: ta.titles, b: tb.titles, winner: compareStat(ta.titles, tb.titles) },
      { label: "Wins", icon: <Flag size={14} />, a: ta.wins, b: tb.wins, winner: compareStat(ta.wins, tb.wins) },
      { label: "Podiums", icon: <Medal size={14} />, a: ta.podiums, b: tb.podiums, winner: compareStat(ta.podiums, tb.podiums) },
      { label: "Poles", icon: <Zap size={14} />, a: ta.poles, b: tb.poles, winner: compareStat(ta.poles, tb.poles) },
      { label: "Races", icon: <Flag size={14} />, a: ta.races, b: tb.races, winner: compareStat(ta.races, tb.races) },
      { label: "Points", icon: <Timer size={14} />, a: ta.points.toLocaleString(), b: tb.points.toLocaleString(), winner: compareStat(ta.points, tb.points) },
      { label: "Seasons", icon: <RotateCcw size={14} />, a: ta.seasons, b: tb.seasons, winner: compareStat(ta.seasons, tb.seasons) },
      { label: "DNFs", icon: <Flag size={14} />, a: ta.dnfs, b: tb.dnfs, winner: compareStat(tb.dnfs, ta.dnfs) }, // fewer is better
    ];
  }, [a, b]);

  const scoreA = stats.filter((s) => s.winner === "a").length;
  const scoreB = stats.filter((s) => s.winner === "b").length;

  // Find shared seasons
  const seasonsA = new Set(a.seasons.map((s) => s.season));
  const sharedSeasons = b.seasons.filter((s) => seasonsA.has(s.season)).map((s) => s.season).sort((x, y) => y - x);

  return (
    <div className="space-y-4">
      {/* Hero comparison */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
        <div className="absolute inset-0 flex">
          <div className="flex-1" style={{ background: `linear-gradient(135deg, #${colourA}30, transparent 60%)` }} />
          <div className="flex-1" style={{ background: `linear-gradient(225deg, #${colourB}30, transparent 60%)` }} />
        </div>
        <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 p-5 sm:p-7">
          <div className="flex flex-col items-center gap-2">
            <Headshot src={liveA?.headshot} colour={colourA} size={80} alt={a.driver.name} />
            <div className="text-center">
              <p className="font-display text-lg font-bold sm:text-xl">{a.driver.name}</p>
              <p className="text-xs text-muted">{nationalityFlag(a.driver.nationality)} {a.driver.nationality}</p>
            </div>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-3">
              <span className={cn("tnum font-display text-3xl font-bold sm:text-4xl", scoreA > scoreB ? "text-good" : "text-muted")}>{scoreA}</span>
              <Swords size={24} className="text-faint" />
              <span className={cn("tnum font-display text-3xl font-bold sm:text-4xl", scoreB > scoreA ? "text-good" : "text-muted")}>{scoreB}</span>
            </div>
            <p className="text-[10px] font-semibold tracking-wider text-faint uppercase">categories won</p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Headshot src={liveB?.headshot} colour={colourB} size={80} alt={b.driver.name} />
            <div className="text-center">
              <p className="font-display text-lg font-bold sm:text-xl">{b.driver.name}</p>
              <p className="text-xs text-muted">{nationalityFlag(b.driver.nationality)} {b.driver.nationality}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Radar chart */}
      <Card title="At a glance">
        <RadarChart a={a} b={b} colourA={colourA} colourB={colourB} />
        <div className="mt-2 flex justify-center gap-6 text-xs">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: `#${colourA}` }} />{a.driver.name.split(" ").at(-1)}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: `#${colourB}` }} />{b.driver.name.split(" ").at(-1)}</span>
        </div>
      </Card>

      {/* Stats comparison */}
      <Card title="Head to head" icon={<Swords size={15} />}>
        <div className="divide-y divide-line/50">
          {stats.map((stat, i) => (
            <StatRow key={stat.label} stat={stat} index={i} />
          ))}
        </div>
      </Card>

      {/* Shared seasons */}
      {sharedSeasons.length > 0 && (
        <Card title={`${sharedSeasons.length} shared season${sharedSeasons.length > 1 ? "s" : ""}`}>
          <div className="space-y-1">
            {sharedSeasons.map((season) => {
              const sa = a.seasons.find((s) => s.season === season)!;
              const sb = b.seasons.find((s) => s.season === season)!;
              return (
                <div key={season} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface-2">
                  <div className="flex items-center gap-3 justify-end">
                    <span className="text-xs text-muted truncate">{sa.teams.join(", ")}</span>
                    <span className={cn("tnum font-semibold", sa.points > sb.points && "text-good")}>{sa.points} pts</span>
                  </div>
                  <span className="tnum font-display text-sm font-bold text-faint">{season}</span>
                  <div className="flex items-center gap-3">
                    <span className={cn("tnum font-semibold", sb.points > sa.points && "text-good")}>{sb.points} pts</span>
                    <span className="text-xs text-muted truncate">{sb.teams.join(", ")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

export function DuelView() {
  const { all } = useDrivers();
  const [driverA, setDriverA] = useState<string | null>(null);
  const [driverB, setDriverB] = useState<string | null>(null);

  // Build a list of all selectable drivers from current grid + some popular historical ones
  const options = useMemo(() => {
    const list = all
      .filter((d) => d.fullName && d.number)
      .map((d) => ({ id: d.fullName.toLowerCase().replace(/\s+/g, "_"), name: d.fullName, code: d.tla, colour: d.colour }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [all]);

  // The driver ID for the Jolpica API is the lowercase last name
  const { data: dataA, error: errA } = useApi<DriverCareer>(driverA ? `/api/driver/${driverA}` : null);
  const { data: dataB, error: errB } = useApi<DriverCareer>(driverB ? `/api/driver/${driverB}` : null);

  return (
    <PageTransition>
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold">Driver Duel</h1>
        <p className="text-sm text-muted">Pick two drivers and settle the argument with data.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
        <DriverPicker label="Driver 1" value={driverA} onChange={setDriverA} options={options} side="left" />
        <div className="hidden items-center self-center sm:flex">
          <Swords size={20} className="text-faint" />
        </div>
        <DriverPicker label="Driver 2" value={driverB} onChange={setDriverB} options={options} side="right" />
      </div>

      {!driverA && !driverB && (
        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-faint self-center">Popular:</span>
          {[
            ["max_verstappen", "lewis_hamilton", "Verstappen vs Hamilton"],
            ["lewis_hamilton", "michael_schumacher", "Hamilton vs Schumacher"],
            ["ayrton_senna", "alain_prost", "Senna vs Prost"],
            ["charles_leclerc", "lando_norris", "Leclerc vs Norris"],
          ].map(([a, b, label]) => (
            <button
              key={label}
              onClick={() => { setDriverA(a); setDriverB(b); }}
              className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-ink"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {(errA || errB) && (
        <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm text-muted">
          Couldn&apos;t load driver data. Try a different spelling — the API uses last names (e.g. &quot;verstappen&quot;, &quot;hamilton&quot;).
        </p>
      )}

      {driverA && driverB && !dataA && !errA && <Skeleton className="h-96 rounded-3xl" />}
      {driverA && driverB && !dataB && !errB && <Skeleton className="h-64 rounded-2xl" />}

      <AnimatePresence mode="wait">
        {dataA && dataB && (
          <motion.div key={`${driverA}-${driverB}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <DuelResult a={dataA} b={dataB} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </PageTransition>
  );
}
