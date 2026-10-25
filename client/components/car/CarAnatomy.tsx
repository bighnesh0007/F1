"use client";

import { useState } from "react";
import { Expand, Lightbulb, ScanEye, Sparkles, Wind, Zap } from "lucide-react";
import { KEY_FIGURES, PARTS, SYSTEMS, type Part, type System } from "@/lib/carParts";
import { useSettings } from "@/lib/settings";
import { Card, Segmented, cn } from "@/components/ui";

type Mode = "corner" | "straight";
type Flow = "deploy" | "harvest";

// How far each part moves in the exploded view (side view units).
const EXPLODE: Record<string, [number, number]> = {
  frontWing: [-54, 22], nose: [-34, -8], frontSuspension: [-6, -10], survivalCell: [0, 0], halo: [0, -52], steering: [-14, -34],
  fuel: [0, -46], engine: [34, -58], mguk: [22, 40], battery: [0, 50], cooling: [0, 40], floor: [0, 54], diffuser: [46, 44],
  rearWing: [66, -46], gearbox: [56, -14], rearSuspension: [44, 4], brakes: [0, 0], tyres: [0, 26], engineCover: [10, -86],
  airbox: [0, -98], mirrors: [-30, -40], plank: [0, 76], brakeDucts: [-40, -20], exhaust: [74, 10], rainLight: [96, 20], electronics: [30, 70],
};

const systemOf = (s: System) => SYSTEMS.find((x) => x.id === s)!;
const number = (id: string) => PARTS.findIndex((p) => p.id === id) + 1;

// An interactive cutaway of a 2026 F1 car: tap a part (on the drawing or in the list)
// to see what it does and what changed for 2026. X-ray shows what sits under the
// bodywork, Exploded pulls the parts apart, Straight mode opens the active wings and
// Energy flow animates where the electric power goes when accelerating or braking.
export function CarAnatomy() {
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [system, setSystem] = useState<System | "all">("all");
  const [xray, setXray] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [mode, setMode] = useState<Mode>("corner");
  const [energy, setEnergy] = useState<Flow | null>(null);

  const part = PARTS.find((p) => p.id === selected) ?? null;
  // Picking a part inside the car switches to the X-ray view so it can be seen.
  const showInside = xray || Boolean(part?.inside) || energy != null;
  const focusId = hover ?? selected;
  const lit = (id: string) => {
    const p = PARTS.find((x) => x.id === id);
    if (focusId) return focusId === id;
    if (system !== "all") return p?.system === system;
    return true;
  };
  const pick = (id: string) => setSelected((s) => (s === id ? null : id));

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card bodyClassName="px-3 pb-3 pt-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Toggle on={xray} onClick={() => setXray(!xray)} icon={<ScanEye size={14} />}>X-ray</Toggle>
            <Toggle on={exploded} onClick={() => setExploded(!exploded)} icon={<Expand size={14} />}>Exploded view</Toggle>
            <Toggle on={energy != null} onClick={() => setEnergy(energy ? null : "deploy")} icon={<Zap size={14} />}>Energy flow</Toggle>
            {energy && (
              <Segmented size="sm" value={energy} onChange={setEnergy} options={[{ value: "deploy", label: "Accelerating" }, { value: "harvest", label: "Braking" }]} />
            )}
            <div className="ml-auto flex items-center gap-2 text-xs text-muted">
              <Wind size={14} />
              <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: "corner", label: "Corner mode" }, { value: "straight", label: "Straight mode" }]} />
            </div>
          </div>

          <CarDrawing lit={lit} focusId={focusId} selected={selected} onPick={pick} onHover={setHover} inside={showInside} exploded={exploded} mode={mode} energy={exploded ? null : energy} />

          <p className="mt-1 px-1 text-xs text-muted">
            {energy === "deploy" && "Accelerating: the battery feeds the MGU-K, which adds up to 350 kW to the engine's power through the gearbox. "}
            {energy === "harvest" && "Braking: the rear wheels drive the MGU-K as a generator, and the energy flows back into the battery. "}
            {mode === "straight"
              ? "Straight mode: the front and rear wing flaps open to cut drag for top speed."
              : "Corner mode: the flaps close to make downforce for grip in the corners."}{" "}
            Simplified drawing; every team&apos;s car differs in detail.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <Chip on={system === "all"} onClick={() => setSystem("all")}>All parts</Chip>
            {SYSTEMS.map((s) => (
              <Chip key={s.id} on={system === s.id} onClick={() => setSystem(system === s.id ? "all" : s.id)}>
                <span className="h-2 w-2 rounded-full" style={{ background: s.colour }} />
                {s.name}
              </Chip>
            ))}
          </div>
        </Card>

        <div className="space-y-4 lg:sticky lg:top-20">
          <PartDetail part={part} onClose={() => setSelected(null)} />
          <Card title="Parts">
            <div className="space-y-3">
              {SYSTEMS.filter((s) => system === "all" || s.id === system).map((s) => (
                <div key={s.id}>
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-faint uppercase">
                    <span className="h-2 w-2 rounded-full" style={{ background: s.colour }} /> {s.name}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PARTS.filter((p) => p.system === s.id).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => pick(p.id)}
                        onMouseEnter={() => setHover(p.id)}
                        onMouseLeave={() => setHover(null)}
                        className={cn("flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors", selected === p.id ? "border-transparent bg-ink text-bg" : "border-line text-muted hover:text-ink")}
                      >
                        <span className="tnum text-[10px] opacity-70">{number(p.id)}</span>
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card title="The 2026 car in numbers" icon={<Sparkles size={15} />}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {KEY_FIGURES.map((f) => (
            <div key={f.label} className="rounded-xl bg-surface-2 px-3 py-3">
              <p className="text-[10px] font-semibold tracking-wider text-faint uppercase">{f.label}</p>
              <p className="tnum font-display text-2xl leading-tight font-bold">{f.value}</p>
              <p className="text-xs text-muted">{f.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">From the 2026 FIA technical regulations. Teams keep their exact figures secret.</p>
      </Card>
    </div>
  );
}

function PartDetail({ part, onClose }: { part: Part | null; onClose: () => void }) {
  if (!part) {
    return (
      <Card>
        <p className="font-display text-lg font-bold">Pick a part</p>
        <p className="mt-1 text-sm text-muted">Tap a numbered dot or a part of the car. Turn on X-ray to see the engine, battery, fuel cell and gearbox under the bodywork, or Energy flow to watch the hybrid system work.</p>
      </Card>
    );
  }
  const s = systemOf(part.system);
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-faint uppercase">
            <span className="h-2 w-2 rounded-full" style={{ background: s.colour }} /> {s.name} · {number(part.id)}
          </p>
          <p className="font-display text-xl leading-tight font-bold">{part.name}</p>
        </div>
        <button onClick={onClose} className="rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-ink">Close</button>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{part.what}</p>
      <div className="mt-3 rounded-xl bg-surface-2 px-3 py-2">
        <p className="text-[10px] font-semibold tracking-wider text-faint uppercase">New for 2026</p>
        <p className="text-sm leading-relaxed">{part.new2026}</p>
      </div>
      <p className="mt-2 flex gap-2 text-sm leading-relaxed text-muted">
        <Lightbulb size={15} className="mt-0.5 shrink-0 text-faint" />
        <span>{part.fact}</span>
      </p>
      {part.stat && (
        <div className="mt-2 flex items-baseline justify-between rounded-xl border border-line px-3 py-2">
          <span className="text-xs text-muted">{part.stat.label}</span>
          <span className="font-display font-bold">{part.stat.value}</span>
        </div>
      )}
    </Card>
  );
}

function Toggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn("flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold", on ? "border-accent bg-accent/10 text-ink" : "border-line text-muted hover:text-ink")}>
      {icon} {children}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold", on ? "border-line bg-surface-2 text-ink" : "border-line text-muted hover:text-ink")}>
      {children}
    </button>
  );
}

// --- The drawing --------------------------------------------------------------

function CarDrawing({
  lit,
  focusId,
  selected,
  onPick,
  onHover,
  inside,
  exploded,
  mode,
  energy,
}: {
  lit: (id: string) => boolean;
  focusId: string | null;
  selected: string | null;
  onPick: (id: string) => void;
  onHover: (id: string | null) => void;
  inside: boolean;
  exploded: boolean;
  mode: Mode;
  energy: Flow | null;
}) {
  const { settings } = useSettings();
  const shift = (id: string) => {
    const [dx, dy] = exploded ? EXPLODE[id] ?? [0, 0] : [0, 0];
    return { transform: `translate(${dx}px, ${dy}px)`, transition: "transform 0.7s cubic-bezier(.2,.8,.2,1), opacity 0.3s" };
  };
  // A clickable part: a group of shapes that lights up with the part's system colour.
  const P = (id: string, children: React.ReactNode) => {
    const part = PARTS.find((p) => p.id === id)!;
    const on = lit(id);
    return (
      <g
        role="button"
        tabIndex={0}
        aria-label={part.name}
        aria-pressed={selected === id}
        onClick={() => onPick(id)}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(id))}
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(null)}
        className="cursor-pointer outline-none"
        style={{ ...shift(id), opacity: on ? 1 : 0.28, color: systemOf(part.system).colour }}
      >
        <g className={cn(focusId === id && "[&>*]:stroke-[currentColor] [&>*]:[stroke-width:3]")}>{children}</g>
      </g>
    );
  };
  const body = "var(--surface-3)";
  const edge = "var(--border-strong)";
  const dark = "#1f1d22";
  const frontFlap = mode === "straight" ? -5 : 0;
  const rearFlap = mode === "straight" ? 22 : 0;
  const shell = inside ? { fillOpacity: 0.12, strokeDasharray: "6 5" } : {};

  return (
    <svg viewBox={exploded ? "-90 20 1080 400" : "-20 70 940 290"} className="w-full select-none" role="img" aria-label="Side view of a 2026 Formula 1 car">
      {/* ground shadow */}
      <ellipse cx={470} cy={334} rx={440} ry={8} fill="var(--border)" opacity={0.6} />

      {P("floor", <>
        <path d="M262,300 L702,300 L706,310 L258,312 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
      </>)}
      {P("diffuser", <>
        <path d="M700,300 C730,296 770,286 806,276 L808,312 L704,310 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
      </>)}
      {P("survivalCell", <>
        <path d="M160,236 C230,218 320,204 400,196 L446,194 L446,296 L300,298 C250,292 200,272 160,256 Z" fill={body} stroke={edge} strokeWidth={1.5} style={shell} />
      </>)}

      {P("engineCover", <>
        <path d="M446,196 C470,180 500,150 530,124 C545,114 565,112 580,120 C620,150 680,186 760,210 L772,232 L700,234 L700,262 L446,262 Z" fill={body} stroke={edge} strokeWidth={1.5} style={shell} />
        <path d="M586,124 L600,118 L740,206 L640,206 Z" fill="var(--surface-2)" opacity={0.6} style={shell} />
      </>)}
      {P("airbox", <>
        <path d="M528,128 C540,114 562,108 584,118 L590,134 L532,140 Z" fill={body} stroke={edge} strokeWidth={1.5} style={shell} />
        <ellipse cx={546} cy={128} rx={9} ry={6} fill={dark} stroke={edge} strokeWidth={1} />
        <rect x={548} y={102} width={22} height={8} rx={3} fill={dark} stroke={edge} strokeWidth={1} />
      </>)}

      {P("cooling", <>
        <path d="M448,214 C480,204 520,200 600,206 L700,216 L700,262 L454,262 C448,248 446,230 448,214 Z" fill={body} stroke={edge} strokeWidth={1.5} style={shell} />
        <path d="M448,214 L464,210 L470,252 L454,254 Z" fill={dark} />
        {inside && <path d="M478,216 L526,212 L530,256 L482,258 Z" fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 3" />}
      </>)}

      {P("plank", <>
        <path d="M300,312 L690,311 L690,316 L300,317 Z" fill="#b08a5a" stroke={edge} strokeWidth={1} />
      </>)}
      {P("mirrors", <>
        <path d="M372,200 L362,186" stroke={edge} strokeWidth={3} strokeLinecap="round" />
        <rect x={346} y={172} width={26} height={14} rx={5} fill={dark} stroke={edge} strokeWidth={1.5} />
      </>)}
      {P("exhaust", <>
        <rect x={772} y={226} width={38} height={10} rx={5} fill="#3a3640" stroke={edge} strokeWidth={1.5} />
        <ellipse cx={810} cy={231} rx={3} ry={5} fill="#111" />
      </>)}

      {/* inside the car (X-ray) */}
      {inside && (
        <>
          {P("electronics", <>
            <rect x={640} y={262} width={52} height={28} rx={4} fill="currentColor" fillOpacity={0.25} stroke="currentColor" strokeWidth={1.5} />
            {[0, 1, 2].map((i) => <rect key={i} x={648 + i * 14} y={268} width={9} height={6} rx={1} fill="currentColor" opacity={0.6} />)}
          </>)}
          {P("fuel", <>
            <rect x={470} y={198} width={80} height={60} rx={10} fill="currentColor" fillOpacity={0.25} stroke="currentColor" strokeWidth={1.5} />
          </>)}
          {P("battery", <>
            <rect x={448} y={266} width={112} height={26} rx={4} fill="currentColor" fillOpacity={0.25} stroke="currentColor" strokeWidth={1.5} />
            {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={462 + i * 16} y1={270} x2={462 + i * 16} y2={288} stroke="currentColor" strokeWidth={1} opacity={0.6} />)}
          </>)}
          {P("engine", <>
            <rect x={560} y={198} width={130} height={60} rx={8} fill="currentColor" fillOpacity={0.25} stroke="currentColor" strokeWidth={1.5} />
            {[0, 1, 2].map((i) => <rect key={i} x={575 + i * 36} y={206} width={24} height={20} rx={4} fill="none" stroke="currentColor" strokeWidth={1.2} />)}
            <circle cx={672} cy={244} r={9} fill="none" stroke="currentColor" strokeWidth={1.5} />
          </>)}
          {P("mguk", <>
            <circle cx={600} cy={272} r={13} fill="currentColor" fillOpacity={0.35} stroke="currentColor" strokeWidth={1.5} />
            <path d="M596,266 L604,272 L596,278" fill="none" stroke="currentColor" strokeWidth={1.5} />
          </>)}
          {P("gearbox", <>
            <path d="M692,214 L772,226 L772,252 L692,256 Z" fill="currentColor" fillOpacity={0.25} stroke="currentColor" strokeWidth={1.5} />
          </>)}
        </>
      )}

      {P("frontSuspension", <>
        <path d="M176,244 L210,262 M182,262 L210,272 M212,266 L252,236" stroke={edge} strokeWidth={4} strokeLinecap="round" fill="none" />
      </>)}
      {P("rearSuspension", <>
        <path d="M772,238 L762,262 M778,252 L764,274 M770,232 L796,254" stroke={edge} strokeWidth={4} strokeLinecap="round" fill="none" />
      </>)}

      {P("halo", <>
        <path d="M396,196 C412,162 462,148 530,162" fill="none" stroke={edge} strokeWidth={9} strokeLinecap="round" />
        <path d="M410,182 L404,200" stroke={edge} strokeWidth={6} strokeLinecap="round" />
      </>)}
      {/* driver */}
      <g style={shift("survivalCell")} pointerEvents="none">
        <path d="M438,190 C436,172 448,164 460,166 C470,168 474,178 472,190 Z" fill="#f4f2ef" stroke={edge} strokeWidth={1.5} />
        <path d="M441,178 C448,175 462,174 471,177 L471,183 C462,181 449,182 441,184 Z" fill="#1f1d22" />
      </g>
      {P("steering", <>
        <rect x={404} y={186} width={11} height={20} rx={3} fill={dark} stroke={edge} strokeWidth={1.5} transform="rotate(-12 409 196)" />
      </>)}

      {P("nose", <>
        <path d="M26,266 C60,258 110,246 162,236 L162,256 C120,264 70,272 30,274 Z" fill={body} stroke={edge} strokeWidth={1.5} />
      </>)}
      {P("frontWing", <>
        <path d="M100,264 L102,300 M130,258 L132,296" stroke={edge} strokeWidth={3} />
        <path d="M8,312 L178,304 L178,312 L10,320 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
        <g style={{ transformBox: "view-box", transformOrigin: "30px 300px", transform: `rotate(${frontFlap}deg)`, transition: "transform 0.6s ease" }}>
          <path d="M30,300 L172,292 L174,298 L32,306 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
          <path d="M48,290 L170,282 L172,288 L50,296 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
        </g>
        <path d="M4,284 L22,282 L24,322 L2,322 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
      </>)}

      {P("rearWing", <>
        <path d="M772,234 L840,238 L840,250 L772,252 Z" fill={dark} stroke={edge} strokeWidth={1.5} />
        <path d="M848,176 L842,236" stroke={edge} strokeWidth={4} />
        <path d="M806,148 L884,136 L892,262 L816,264 Z" fill={dark} stroke={edge} strokeWidth={1.5} opacity={0.92} />
        <path d="M812,160 L888,150 L888,168 L812,176 Z" fill="var(--surface-2)" stroke={edge} strokeWidth={1.5} />
        <path d="M814,142 L888,130 L888,146 L816,154 Z" fill="var(--surface-2)" stroke={edge} strokeWidth={1.5} style={{ transformBox: "view-box", transformOrigin: "814px 148px", transform: `rotate(${rearFlap}deg)`, transition: "transform 0.6s ease" }} />
      </>)}

      {P("rainLight", <>
        <rect x={884} y={238} width={10} height={20} rx={3} fill="#e5484d" stroke={edge} strokeWidth={1} />
        <rect x={798} y={256} width={14} height={8} rx={2} fill="#e5484d" stroke={edge} strokeWidth={1} />
      </>)}

      {P("tyres", <>
        {[210, 760].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={268} r={62} fill="#111014" stroke={edge} strokeWidth={1.5} />
            <circle cx={cx} cy={268} r={40} fill="#26232b" />
            <circle cx={cx} cy={268} r={44} fill="none" stroke="#eda100" strokeWidth={3} opacity={0.9} />
          </g>
        ))}
      </>)}
      {P("brakes", <>
        {[210, 760].map((cx) => (
          <g key={cx} style={shift("tyres")}>
            <circle cx={cx} cy={268} r={24} fill="#3a3640" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.5} />
            <circle cx={cx} cy={268} r={7} fill="#111" />
          </g>
        ))}
      </>)}

      {P("brakeDucts", <>
        {[210, 760].map((cx) => (
          <path key={cx} d={`M${cx - 44},${252} L${cx - 26},${246} L${cx - 22},${262} L${cx - 42},${268} Z`} fill={dark} stroke="currentColor" strokeOpacity={0.7} strokeWidth={1.5} style={shift("tyres")} />
        ))}
      </>)}

      {energy && <EnergyFlow flow={energy} animate={!settings.reduceMotion} />}

      {/* numbered dots */}
      {PARTS.filter((p) => !p.inside || inside).map((p) => {
        const [dx, dy] = exploded ? EXPLODE[p.id === "brakes" ? "tyres" : p.id] ?? [0, 0] : [0, 0];
        if (energy && !p.inside && !focusId) return null;
        const on = lit(p.id);
        return (
          <g
            key={p.id}
            onClick={() => onPick(p.id)}
            onMouseEnter={() => onHover(p.id)}
            onMouseLeave={() => onHover(null)}
            className="cursor-pointer"
            style={{ transform: `translate(${p.at[0] + dx}px, ${p.at[1] + dy}px)`, transition: "transform 0.7s cubic-bezier(.2,.8,.2,1)", opacity: on ? 1 : 0.35 }}
            aria-hidden
          >
            <circle r={selected === p.id ? 13 : 10} fill={systemOf(p.system).colour} stroke="var(--surface)" strokeWidth={2.5} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={700} fill="#fff" className="font-display">
              {number(p.id)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// Where the electric energy goes: battery → electronics → MGU-K → gearbox → rear wheels
// when accelerating, and back again under braking.
function EnergyFlow({ flow, animate }: { flow: Flow; animate: boolean }) {
  const deploy = flow === "deploy";
  const routes = deploy
    ? ["M560,286 L640,284", "M642,268 C630,262 622,264 614,268", "M612,260 C650,248 700,242 730,240", "M690,232 L730,234", "M760,248 L760,262"]
    : ["M760,262 L760,248", "M730,240 C700,242 650,248 612,260", "M614,268 C622,264 630,262 642,268", "M640,284 L560,286"];
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round">
      {routes.map((d, i) => (
        <g key={`${flow}${i}`}>
          <path d={d} stroke="var(--surface)" strokeWidth={7} opacity={0.7} />
          <path d={d} stroke={deploy ? "var(--series-4)" : "var(--series-3)"} strokeWidth={3.5} strokeDasharray="6 8">
            {animate && <animate attributeName="stroke-dashoffset" from="28" to="0" dur="0.6s" repeatCount="indefinite" />}
          </path>
        </g>
      ))}
      <g className="font-display" fontSize={12} fontWeight={700} fill="currentColor">
        <text x={440} y={354} fill={deploy ? "var(--series-4)" : "var(--series-3)"}>{deploy ? "Battery → MGU-K → wheels: up to 350 kW" : "Wheels → MGU-K → battery: recharging"}</text>
      </g>
    </g>
  );
}
