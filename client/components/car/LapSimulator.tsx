"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CloudRain, Flag, Fuel, Pause, Play, Sun, Timer, Wind, Zap } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { useNow } from "@/lib/useNow";
import type { CircuitHistory, CircuitMap, Race } from "@/lib/types";
import { CARS, carById, type CarSpec } from "@/lib/carSpecs";
import { formatLap, prepareTrack, sampleAt, simulate, type SimResult, type SimTrack } from "@/lib/lapsim";
import { buildTrack } from "@/lib/track";
import { useCircuitMap } from "@/components/race/CircuitGuide";
import { Card, ErrorNote, Segmented, Skeleton, cn } from "@/components/ui";

type Colouring = "speed" | "pedals" | "aero" | "battery";
const COLOURS = ["var(--series-1)", "var(--series-2)"];
const RACE_KM = 305;

export function LapSimulator() {
  const { data: races, error } = useApi<Race[]>("/api/schedule");
  const [circuitId, setCircuitId] = useState<string | null>(null);
  const [carA, setCarA] = useState("f1-2026");
  const [carB, setCarB] = useState<string | null>("f1-2025");
  const [fuel, setFuel] = useState(0);
  const [wet, setWet] = useState(false);
  const [wind, setWind] = useState({ speed: 0, from: 0 });
  const [lowDrag, setLowDrag] = useState(true);
  const [overtake, setOvertake] = useState(false);

  const now = useNow(60_000);
  // Start on the next race of the season.
  const circuits = useMemo(() => {
    const seen = new Set<string>();
    return (races ?? []).filter((r) => !seen.has(r.circuit.id) && seen.add(r.circuit.id));
  }, [races]);
  const next = circuits.find((r) => Date.parse(r.date) + 3 * 3600_000 >= (now ?? 0)) ?? circuits.at(-1);
  const race = circuits.find((r) => r.circuit.id === circuitId) ?? next;
  const { data: map, error: mapError } = useCircuitMap(race?.circuit);
  const { data: history } = useApi<CircuitHistory>(race ? `/api/circuit-history/${race.circuit.id}` : null);

  const geo = useMemo(() => (map ? trackFromMap(map) : null), [map]);
  const a = carById(carA);
  const b = carB ? carById(carB) : null;
  const fuelKg = Math.min(fuel, a.maxFuel);
  const opts = { altitude: map?.altitude ?? 0, wet, wind, lowDrag, overtake };
  const resultA = useMemo(() => (geo ? simulate(geo.sim, a, { ...opts, fuel: fuelKg }) : null), [geo, a, fuelKg, wet, wind, lowDrag, overtake, map?.altitude]); // eslint-disable-line react-hooks/exhaustive-deps
  const resultB = useMemo(() => (geo && b ? simulate(geo.sim, b, { ...opts, fuel: Math.min(fuel, b.maxFuel) }) : null), [geo, b, fuel, wet, wind, lowDrag, overtake, map?.altitude]); // eslint-disable-line react-hooks/exhaustive-deps
  const windy = wind.speed > 0;
  const calm = useMemo(() => (geo && windy ? simulate(geo.sim, a, { ...opts, wind: undefined, fuel: fuelKg }) : null), [geo, a, fuelKg, wet, windy, lowDrag, overtake, map?.altitude]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasOvertake = Boolean(a.ers?.overtakeTaper || b?.ers?.overtakeTaper);
  const hasLowDrag = Boolean(a.lowDrag || b?.lowDrag);

  if (error) return <ErrorNote message="Couldn't load the season's tracks." />;

  return (
    <div className="space-y-4">
      <Card bodyClassName="px-4 pb-4 pt-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <label htmlFor="sim-track" className="text-xs font-semibold text-muted">Track</label>
            {circuits.length ? (
              <select
                id="sim-track"
                value={race?.circuit.id ?? ""}
                onChange={(e) => setCircuitId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-semibold"
              >
                {circuits.map((r) => (
                  <option key={r.circuit.id} value={r.circuit.id}>
                    {r.name.replace(" Grand Prix", " GP")} · {r.circuit.name}
                  </option>
                ))}
              </select>
            ) : (
              <Skeleton className="mt-1 h-10" />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Segmented size="sm" value={wet ? "wet" : "dry"} onChange={(v) => setWet(v === "wet")} options={[{ value: "dry", label: <span className="flex items-center gap-1"><Sun size={12} /> Dry</span> }, { value: "wet", label: <span className="flex items-center gap-1"><CloudRain size={12} /> Wet</span> }]} />
              {hasLowDrag && <Switch on={lowDrag} onClick={() => setLowDrag(!lowDrag)}>Straight mode / DRS</Switch>}
              {hasOvertake && <Switch on={overtake} onClick={() => setOvertake(!overtake)}><Zap size={12} /> Overtake Mode</Switch>}
            </div>
          </div>
          <div className="space-y-3">
            <CarPicker label="Your car" value={carA} onChange={setCarA} colour={COLOURS[0]} />
            <CarPicker label="Race against" value={carB} onChange={setCarB} colour={COLOURS[1]} allowNone />
          </div>
        </div>
        <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
          <Slider icon={<Fuel size={13} />} label="Fuel on board" value={fuel} max={110} step={5} onChange={setFuel} display={fuel ? `${fuel} kg` : "Qualifying (empty)"} />
          <Slider icon={<Wind size={13} />} label="Wind" value={wind.speed} max={50} step={5} onChange={(speed) => setWind({ ...wind, speed })} display={wind.speed ? `${wind.speed} km/h` : "Calm"} />
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">Wind from</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((d, i) => (
                <button
                  key={d}
                  disabled={!wind.speed}
                  onClick={() => setWind({ ...wind, from: i * 45 })}
                  aria-pressed={wind.from === i * 45}
                  className={cn("w-9 rounded-lg border py-1 text-[11px] font-semibold disabled:opacity-40", wind.from === i * 45 ? "border-transparent bg-ink text-bg" : "border-line text-muted hover:text-ink")}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {mapError ? (
        <ErrorNote message="No map for this track yet." />
      ) : !geo || !resultA ? (
        <Skeleton className="h-[420px]" />
      ) : (
        <Results key={`${race?.circuit.id}`} geo={geo} map={map!} a={resultA} b={resultB} calm={calm} history={history ?? null} wind={wind} wet={wet} />
      )}
    </div>
  );
}

// --- Track ---------------------------------------------------------------------

type Geo = { sim: SimTrack; corners: { label: string; s: number; x: number; y: number }[] };

function trackFromMap(map: CircuitMap): Geo {
  // Work in screen orientation (the way the map is drawn) so "wind from the north" means from the top.
  const t = buildTrack(map);
  const xs = t.points.map((p) => p.x);
  const ys = t.points.map((p) => -p.y);
  const sim = prepareTrack(xs, ys, map.length, 0.1, map.source === "multiviewer" ? 2 : 6);
  const corners = map.corners
    .filter((c) => c.x != null && c.y != null)
    .map((c) => {
      const p = t.toScreen(c.x, c.y);
      const x = p.x * sim.toMetres;
      const y = -p.y * sim.toMetres;
      let best = 0;
      let bestD = Infinity;
      sim.points.forEach((q, i) => {
        const d = (q.x - x) ** 2 + (q.y - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return { label: `${c.number}${c.letter ?? ""}`, s: sim.points[best].s, x: sim.points[best].x, y: sim.points[best].y };
    });
  return { sim, corners };
}

// --- Results -------------------------------------------------------------------

function Results({ geo, map, a, b, calm, history, wind, wet }: { geo: Geo; map: CircuitMap; a: SimResult; b: SimResult | null; calm: SimResult | null; history: CircuitHistory | null; wind: { speed: number; from: number }; wet: boolean }) {
  const [colouring, setColouring] = useState<Colouring>("speed");
  const clock = useRef({ t: 0, playing: true, rate: 1 });
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState("1");
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setCursor(sampleAt(a, Math.min(clock.current.t, a.lapTime - 0.001)).s), 150);
    return () => clearInterval(id);
  }, [a]);

  const showBattery = colouring === "battery" && a.deployed == null ? "speed" : colouring;
  const laps = Math.ceil((RACE_KM * 1000) / a.length);
  const winner = b ? (a.lapTime <= b.lapTime ? a : b) : null;
  const gap = b ? Math.abs(a.lapTime - b.lapTime) : 0;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <Card bodyClassName="px-3 pb-3 pt-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              value={showBattery}
              onChange={setColouring}
              options={[
                { value: "speed", label: "Speed" },
                { value: "pedals", label: "Throttle & brake" },
                { value: "aero", label: a.car.lowDrag?.label ?? "Low drag" },
                { value: "battery", label: "Battery", disabled: a.deployed == null },
              ]}
            />
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={() => {
                  clock.current.playing = !clock.current.playing;
                  setPlaying(clock.current.playing);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "Pause" : "Play"}
              </button>
              <Segmented
                size="sm"
                value={rate}
                onChange={(v) => {
                  setRate(v);
                  clock.current.rate = Number(v);
                }}
                options={[{ value: "1", label: "1×" }, { value: "4", label: "4×" }]}
              />
            </div>
          </div>
          <SimMap geo={geo} a={a} b={b} colouring={showBattery} clock={clock} wind={wind} />
          <Legend colouring={showBattery} car={a.car} />
        </Card>

        <Card title="Speed through the lap" icon={<Timer size={15} />}>
          <SpeedChart geo={geo} a={a} b={b} cursor={cursor} onSeek={(s) => (clock.current.t = timeAtDistance(a, s))} />
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-20">
        <Card title={map.name || "Lap"} icon={<Flag size={15} />}>
          <div className="grid grid-cols-2 gap-2">
            <Big label="Lap time" value={formatLap(a.lapTime)} colour={COLOURS[0]} sub={a.car.name} />
            <Big label="Average speed" value={`${Math.round(a.avgKmh)} km/h`} sub={`${(a.length / 1000).toFixed(3)} km lap`} />
          </div>
          {b && winner && (
            <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <b>{winner.car.name}</b> {gap < 0.0005 ? "ties" : <>is <b className="tnum">{gap.toFixed(3)} s</b> a lap quicker</>}
              {gap >= 0.0005 && <>: about {Math.round((gap / Math.max(a.lapTime, b.lapTime)) * a.length)} m ahead at the line.</>}
            </p>
          )}
          <CompareTable a={a} b={b} />
          {calm && (
            <p className="mt-3 text-xs text-muted">
              The wind {Math.abs(a.lapTime - calm.lapTime) < 0.0005 ? "makes no difference" : <>costs <b className="tnum text-ink">{a.lapTime > calm.lapTime ? "+" : "−"}{Math.abs(a.lapTime - calm.lapTime).toFixed(3)} s</b></>}: a headwind adds drag but also downforce; a tailwind does the opposite.
            </p>
          )}
          <p className="mt-3 text-xs text-muted">
            Over a {RACE_KM} km race that&apos;s {laps} laps: about <b className="tnum text-ink">{formatDuration(laps * a.lapTime * (wet ? 1.02 : 1.045))}</b> with race fuel and tyres.
          </p>
          {history?.lapRecord && (
            <p className="mt-2 text-xs text-muted">
              Real race lap record: <b className="tnum text-ink">{history.lapRecord.time}</b> ({history.lapRecord.driver.name}, {history.lapRecord.season}).
            </p>
          )}
          {(map.altitude ?? 0) > 500 && <p className="mt-2 text-xs text-muted">At {map.altitude!.toLocaleString()} m the air is {Math.round((1 - Math.exp(-map.altitude! / 8500)) * 100)}% thinner: less drag, less downforce and less power from engines without a turbo.</p>}
        </Card>
        <p className="px-1 text-xs text-faint">
          A simulation: the car follows an ideal line, using all its grip in every corner. Real laps differ by a few seconds (our 2025 car lands within about 10% of real poles), but the differences between cars come from real physics.
        </p>
      </div>
    </div>
  );
}

function timeAtDistance(r: SimResult, s: number) {
  const i = Math.min(r.samples.length - 1, Math.max(0, Math.round(s / (r.length / r.samples.length))));
  return r.samples[i].t;
}

function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds - h * 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

function CompareTable({ a, b }: { a: SimResult; b: SimResult | null }) {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const rows: [string, (r: SimResult) => string, ((r: SimResult) => number)?, boolean?][] = [
    ["Lap time", (r) => formatLap(r.lapTime), (r) => r.lapTime, true],
    ["Average speed", (r) => `${Math.round(r.avgKmh)} km/h`, (r) => r.avgKmh],
    ["Top speed", (r) => `${Math.round(r.topKmh)} km/h`, (r) => r.topKmh],
    ["Slowest corner", (r) => `${Math.round(r.minKmh)} km/h`, (r) => r.minKmh],
    ["Full throttle", (r) => pct(r.fullThrottle)],
    ["On the brakes", (r) => pct(r.braking)],
    ["Max cornering", (r) => `${r.maxLatG.toFixed(1)} g`, (r) => r.maxLatG],
    ["Max braking", (r) => `${r.maxBrakeG.toFixed(1)} g`, (r) => r.maxBrakeG],
    ["Battery used", (r) => (r.deployed == null ? "–" : `${r.deployed.toFixed(1)} MJ`)],
    ["Recharged", (r) => (r.recovered == null ? "–" : `${r.recovered.toFixed(1)} MJ`)],
    ["Low drag", (r) => (r.car.lowDrag ? pct(r.lowDragShare) : "–")],
  ];
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="text-[10px] tracking-wider text-faint uppercase">
          <th className="py-1 text-left font-semibold" />
          <th className="py-1 text-right font-semibold" style={{ color: COLOURS[0] }}>{a.car.short}</th>
          {b && <th className="py-1 text-right font-semibold" style={{ color: COLOURS[1] }}>{b.car.short}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, show, num, lowerWins]) => {
          const better = b && num ? (lowerWins ? num(a) < num(b) : num(a) > num(b)) : null;
          return (
            <tr key={label} className="border-t border-line">
              <td className="py-1.5 text-muted">{label}</td>
              <td className={cn("tnum py-1.5 text-right", better === true && "font-bold")}>{show(a)}</td>
              {b && <td className={cn("tnum py-1.5 text-right", better === false && "font-bold")}>{show(b)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// --- Map -----------------------------------------------------------------------

function phaseColour(s: SimResult["samples"][number], colouring: Colouring, top: number, min: number) {
  if (colouring === "speed") {
    const k = Math.round(((s.v * 3.6 - min) / Math.max(1, top - min)) * 10) * 10;
    return `color-mix(in oklab, var(--speed-fast) ${k}%, var(--speed-slow))`;
  }
  if (colouring === "pedals") return s.phase === "full" ? "var(--series-1)" : s.phase === "brake" ? "var(--series-2)" : "var(--border-strong)";
  if (colouring === "aero") return s.lowDrag ? "var(--series-1)" : "var(--border-strong)";
  if (s.phase === "brake") return "var(--series-3)";
  if (s.phase === "full") return (s.soc ?? 0) > 0.02 ? "var(--series-4)" : "var(--series-2)";
  return "var(--border-strong)";
}

function SimMap({ geo, a, b, colouring, clock, wind }: { geo: Geo; a: SimResult; b: SimResult | null; colouring: Colouring; clock: React.RefObject<{ t: number; playing: boolean; rate: number }>; wind: { speed: number; from: number } }) {
  const pts = geo.sim.points;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => -p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const size = Math.max(maxX - minX, maxY - minY);
  const pad = size * 0.08;
  const stroke = size / 70;

  // One path per colour, for speed.
  const paths = useMemo(() => {
    const top = a.topKmh;
    const min = a.minKmh;
    const groups = new Map<string, string[]>();
    for (let i = 0; i < pts.length; i += 2) {
      const j = Math.min(i + 2, pts.length) % pts.length;
      const colour = phaseColour(a.samples[i], colouring, top, min);
      const seg = `M${pts[i].x.toFixed(1)},${(-pts[i].y).toFixed(1)}L${pts[j].x.toFixed(1)},${(-pts[j].y).toFixed(1)}`;
      groups.set(colour, [...(groups.get(colour) ?? []), seg]);
    }
    return [...groups.entries()];
  }, [a, colouring, pts]);

  const dotA = useRef<SVGGElement>(null);
  const dotB = useRef<SVGGElement>(null);
  const readA = useRef<HTMLSpanElement>(null);
  const readB = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const total = Math.max(a.lapTime, b?.lapTime ?? 0) + 2;
    const place = (r: SimResult, el: SVGGElement | null, label: HTMLSpanElement | null, t: number) => {
      const done = t >= r.lapTime;
      const smp = sampleAt(r, done ? r.lapTime - 0.001 : t);
      const p = pts[smp.index];
      const q = pts[(smp.index + 1) % pts.length];
      const k = Math.min(1, Math.max(0, (smp.s - p.s) / geo.sim.step));
      el?.setAttribute("transform", `translate(${p.x + (q.x - p.x) * k},${-(p.y + (q.y - p.y) * k)})`);
      if (label) label.textContent = done ? `Lap done · ${formatLap(r.lapTime)}` : `${Math.round(smp.v * 3.6)} km/h · gear ${smp.gear}${smp.soc != null ? ` · battery ${Math.round((smp.soc / (r.car.ers?.store ?? 1)) * 100)}%` : ""}`;
    };
    const tick = (now: number) => {
      const c = clock.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (c.playing) c.t = (c.t + dt * c.rate) % total;
      place(a, dotA.current, readA.current, c.t);
      if (b) place(b, dotB.current, readB.current, c.t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [a, b, pts, geo.sim.step, clock]);

  const start = pts[0];
  const dir = { x: pts[3].x - start.x, y: -(pts[3].y - start.y) };
  const len = Math.hypot(dir.x, dir.y) || 1;
  const nx = -dir.y / len;
  const ny = dir.x / len;

  return (
    <div>
      <div className="relative">
        <svg viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`} className="max-h-[460px] w-full" role="img" aria-label="Simulated lap on the track map">
          <path d={pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`).join("") + "Z"} fill="none" stroke="var(--surface-3)" strokeWidth={stroke * 2.2} strokeLinejoin="round" />
          {paths.map(([colour, segs]) => (
            <path key={colour} d={segs.join("")} fill="none" stroke={colour} strokeWidth={stroke} strokeLinecap="round" />
          ))}
          {/* start/finish line */}
          <line x1={start.x - nx * stroke * 2} y1={-start.y - ny * stroke * 2} x2={start.x + nx * stroke * 2} y2={-start.y + ny * stroke * 2} stroke="var(--ink)" strokeWidth={stroke * 0.6} />
          {geo.corners.map((c) => (
            <text key={c.label} x={c.x} y={-c.y} dy={-stroke * 1.8} textAnchor="middle" fontSize={stroke * 2.2} fill="var(--faint)" fontWeight={700}>
              {c.label}
            </text>
          ))}
          {b && (
            <g ref={dotB}>
              <circle r={stroke * 1.5} fill={COLOURS[1]} stroke="var(--surface)" strokeWidth={stroke * 0.4} />
            </g>
          )}
          <g ref={dotA}>
            <circle r={stroke * 1.6} fill={COLOURS[0]} stroke="var(--surface)" strokeWidth={stroke * 0.4} />
          </g>
        </svg>
        {wind.speed > 0 && (
          <div className="absolute top-1 right-1 flex flex-col items-center gap-0.5 rounded-xl bg-surface/80 px-2 py-1.5 text-[10px] font-semibold text-muted">
            {/* the arrow points where the wind blows to */}
            <Wind size={13} />
            <svg width={30} height={30} viewBox="-15 -15 30 30" aria-hidden style={{ transform: `rotate(${wind.from + 180}deg)` }}>
              <path d="M0,-11 L6,2 L1.5,0 L1.5,11 L-1.5,11 L-1.5,0 L-6,2 Z" fill="currentColor" />
            </svg>
            {wind.speed} km/h
          </div>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOURS[0] }} /><b>{a.car.short}</b> <span ref={readA} className="tnum text-muted" /></span>
        {b && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOURS[1] }} /><b>{b.car.short}</b> <span ref={readB} className="tnum text-muted" /></span>}
      </div>
    </div>
  );
}

function Legend({ colouring, car }: { colouring: Colouring; car: CarSpec }) {
  const item = (colour: string, label: string) => (
    <span key={label} className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full" style={{ background: colour }} /> {label}</span>
  );
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted">
      {colouring === "speed" && (
        <span className="flex items-center gap-2">Slow <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, var(--speed-slow), var(--speed-fast))" }} /> Fast</span>
      )}
      {colouring === "pedals" && [item("var(--series-1)", "Full throttle"), item("var(--series-2)", "Braking"), item("var(--border-strong)", "Cornering")]}
      {colouring === "aero" && (car.lowDrag ? [item("var(--series-1)", `${car.lowDrag.label} open`), item("var(--border-strong)", "Wings closed")] : <span>This car has no low-drag mode.</span>)}
      {colouring === "battery" && [item("var(--series-4)", "Electric boost"), item("var(--series-2)", "Battery empty"), item("var(--series-3)", "Recharging under braking"), item("var(--border-strong)", "Cornering")]}
      <span className="ml-auto text-faint">Colours show your car ({car.short}).</span>
    </div>
  );
}

// --- Chart ---------------------------------------------------------------------

function SpeedChart({ geo, a, b, cursor, onSeek }: { geo: Geo; a: SimResult; b: SimResult | null; cursor: number; onSeek: (s: number) => void }) {
  const data = useMemo(
    () =>
      a.samples
        .filter((_, i) => i % 3 === 0)
        .map((s) => {
          const i = a.samples.indexOf(s);
          const other = b?.samples[i];
          return {
            d: Math.round(s.s),
            a: Math.round(s.v * 3.6),
            b: other ? Math.round(other.v * 3.6) : null,
            delta: other ? Number((other.t - s.t).toFixed(3)) : null,
            soc: s.soc != null && a.car.ers ? Math.round((s.soc / a.car.ers.store) * 100) : null,
          };
        }),
    [a, b],
  );
  const corners = geo.corners.filter((c, i, all) => i === 0 || c.s - all[i - 1].s > geo.sim.length / 40);
  const common = {
    margin: { top: 14, right: 8, bottom: 0, left: -14 },
    onClick: (e: { activeLabel?: string | number } | null) => e?.activeLabel != null && onSeek(Number(e.activeLabel)),
  };
  const axis = { tick: { fontSize: 10, fill: "var(--faint)" }, tickLine: false, axisLine: false, width: 44 } as const;
  const tooltip = { cursor: { stroke: "var(--border-strong)" }, contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }, labelFormatter: (d: unknown) => `${Number(d).toLocaleString()} m into the lap` };
  const marks = (top: boolean) => [
    ...corners.map((c) => <ReferenceLine key={c.label} x={Math.round(c.s)} stroke="var(--border)" strokeDasharray="2 3" label={top ? { value: c.label, position: "top", fontSize: 9, fill: "var(--faint)" } : undefined} />),
    <ReferenceLine key="cursor" x={Math.round(cursor)} stroke="var(--ink)" strokeOpacity={0.5} />,
  ];
  return (
    <div className="space-y-3">
      <div className="h-52">
        <ResponsiveContainer>
          <LineChart data={data} syncId="sim" {...common}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="d" type="number" domain={["dataMin", "dataMax"]} hide />
            <YAxis {...axis} unit="" />
            {marks(true)}
            <Tooltip {...tooltip} formatter={(v, k) => [`${v} km/h`, k === "a" ? a.car.short : b?.car.short ?? ""]} />
            <Line dataKey="a" dot={false} strokeWidth={2} stroke={COLOURS[0]} isAnimationActive={false} />
            {b && <Line dataKey="b" dot={false} strokeWidth={2} stroke={COLOURS[1]} strokeDasharray="5 3" isAnimationActive={false} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {b && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">
            Gap: {b.car.short} behind (+) or ahead (−) of {a.car.short}, in seconds
          </p>
          <div className="h-28">
            <ResponsiveContainer>
              <LineChart data={data} syncId="sim" {...common} margin={{ ...common.margin, top: 4 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="d" type="number" domain={["dataMin", "dataMax"]} hide />
                <YAxis {...axis} />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                {marks(false)}
                <Tooltip {...tooltip} formatter={(v) => [`${Number(v) > 0 ? "+" : ""}${v} s`, "Gap"]} />
                <Line dataKey="delta" dot={false} strokeWidth={2} stroke={COLOURS[1]} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {a.car.ers && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">{a.car.short} battery charge (%)</p>
          <div className="h-24">
            <ResponsiveContainer>
              <LineChart data={data} syncId="sim" {...common} margin={{ ...common.margin, top: 4 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="d" type="number" domain={["dataMin", "dataMax"]} hide />
                <YAxis {...axis} domain={[0, 100]} ticks={[0, 50, 100]} />
                {marks(false)}
                <Tooltip {...tooltip} formatter={(v) => [`${v}%`, "Battery"]} />
                <Line dataKey="soc" dot={false} strokeWidth={2} stroke="var(--series-4)" isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      <p className="text-xs text-faint">Tap a chart to jump the cars to that point.</p>
    </div>
  );
}

// --- Controls ------------------------------------------------------------------

function CarPicker({ label, value, onChange, colour, allowNone }: { label: string; value: string | null; onChange: (v: string) => void; colour: string; allowNone?: boolean }) {
  const car = value ? carById(value) : null;
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: colour }} /> {label}
        {car && <span className="font-normal text-faint">· {car.blurb}</span>}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {CARS.map((c) => (
          <button key={c.id} onClick={() => onChange(c.id)} aria-pressed={value === c.id} className={cn("rounded-lg border px-2.5 py-1 text-xs font-semibold", value === c.id ? "border-transparent text-white" : "border-line text-muted hover:text-ink")} style={value === c.id ? { background: colour } : undefined}>
            {c.name}
          </button>
        ))}
        {allowNone && (
          <button onClick={() => onChange("")} aria-pressed={!value} className={cn("rounded-lg border px-2.5 py-1 text-xs font-semibold", !value ? "border-transparent bg-ink text-bg" : "border-line text-muted hover:text-ink")}>
            Nobody
          </button>
        )}
      </div>
    </div>
  );
}

function Switch({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn("flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold", on ? "border-accent bg-accent/10 text-ink" : "border-line text-muted hover:text-ink")}>
      {children}
    </button>
  );
}

function Slider({ icon, label, value, max, step, onChange, display }: { icon: React.ReactNode; label: string; value: number; max: number; step: number; onChange: (v: number) => void; display: string }) {
  const id = `sim-${label.replace(/\W/g, "")}`;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-semibold text-muted">{icon} {label}</label>
        <span className="tnum text-sm font-bold">{display}</span>
      </div>
      <input id={id} type="range" min={0} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
    </div>
  );
}

function Big({ label, value, sub, colour }: { label: string; value: string; sub?: string; colour?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <p className="text-[10px] font-semibold tracking-wider text-faint uppercase">{label}</p>
      <p className="tnum font-display text-2xl leading-tight font-bold" style={colour ? { color: colour } : undefined}>{value}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </div>
  );
}
