"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Gauge, Mountain, Wind } from "lucide-react";
import { CARS, carById } from "@/lib/carSpecs";
import { airDensity } from "@/lib/lapsim";
import { useSettings } from "@/lib/settings";
import { Card, Segmented, cn } from "@/components/ui";

type Mode = "corner" | "straight";
type View = "particles" | "smoke" | "pressure";

// The tunnel's world: the same side-view units as the anatomy drawing.
const X0 = -40;
const X1 = 1000;
const TOP = 48; // top of the picture
const CEILING = -30; // the flow behaves as if the tunnel roof were up here
const GROUND = 334;
const SPLIT = 300; // air above this line goes over the car, below it goes underneath

const TUNNEL_CARS = CARS.filter((c) => c.id !== "hypercar");

/** Downforce and drag for a car at a speed (km/h). */
export function aeroForces(carId: string, kmh: number, mode: Mode, altitude = 0) {
  const car = carById(carId);
  const low = mode === "straight" && car.lowDrag ? car.lowDrag : car;
  const v = kmh / 3.6;
  const q = 0.5 * airDensity(altitude) * v * v;
  const downforce = q * low.clA; // N
  const drag = q * low.cdA;
  return {
    car,
    downforceKg: downforce / 9.81,
    dragN: drag,
    dragKw: (drag * v) / 1000,
    weights: downforce / (car.mass * 9.81),
    front: car.frontShare,
    ld: low.clA / low.cdA,
    upsideDown: Math.sqrt((car.mass * 9.81) / (0.5 * airDensity(altitude) * car.clA)) * 3.6,
  };
}

// --- Flow field --------------------------------------------------------------

// Upper outline of the car (wings, bodywork and wheels as seen from the side).
function upperEdge(x: number, mode: Mode) {
  const line: [number, number][] = [
    [-2, 300], [4, 286], [26, 268], [100, 252], [162, 236], [230, 218], [320, 204], [396, 194], [420, 172], [450, 162], [500, 158],
    [528, 126], [560, 114], [586, 118], [620, 148], [680, 184], [760, 206], [800, 206],
    [806, mode === "straight" ? 132 : 148], [850, mode === "straight" ? 122 : 140], [888, mode === "straight" ? 118 : 130], [892, 140],
    // the wake: air closes in behind the car slowly
    [910, 176], [960, 236], [1000, 270], [1040, 300],
  ];
  let y = SPLIT;
  if (x >= line[0][0] && x <= line.at(-1)![0]) {
    for (let i = 1; i < line.length; i++) {
      if (x <= line[i][0]) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        y = ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
        break;
      }
    }
  }
  for (const cx of [210, 760]) {
    const d = Math.abs(x - cx);
    if (d < 62) y = Math.min(y, 268 - Math.sqrt(62 * 62 - d * d));
  }
  return y;
}

// Lower outline: the underside of the front wing, the floor and the diffuser.
function lowerEdge(x: number) {
  if (x >= 2 && x <= 178) return 320;
  if (x > 178 && x < 258) return 300 + ((x - 178) / 80) * 10;
  if (x >= 258 && x <= 702) return 310;
  if (x > 702 && x <= 806) return 310 - ((x - 702) / 104) * 34;
  if (x > 806 && x < 900) return 276 + ((x - 806) / 94) * 24;
  return SPLIT;
}

type Field = {
  upper: Float32Array[]; // three smoothing levels: hugging the car, mid, far away
  lower: Float32Array;
  at: (x: number) => number;
};

function buildField(mode: Mode): Field {
  const n = X1 - X0 + 1;
  const raw = new Float32Array(n);
  const low = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    raw[i] = upperEdge(X0 + i, mode);
    low[i] = lowerEdge(X0 + i);
  }
  const blur = (src: Float32Array, sigma: number, lead: number) => {
    const out = new Float32Array(n);
    const r = Math.ceil(sigma * 2.5);
    for (let i = 0; i < n; i++) {
      let s = 0;
      let w = 0;
      for (let j = -r; j <= r; j++) {
        const k = Math.min(n - 1, Math.max(0, i + j + lead));
        const wt = Math.exp(-(j * j) / (2 * sigma * sigma));
        s += src[k] * wt;
        w += wt;
      }
      // Never let a streamline cut into the car.
      out[i] = Math.min(s / w, src[i]);
    }
    return out;
  };
  return { upper: [blur(raw, 5, 4), blur(raw, 22, 14), blur(raw, 55, 30)], lower: blur(low, 6, 4), at: (x) => Math.min(n - 1, Math.max(0, Math.round(x - X0))) };
}

/** Where a streamline that starts at height y0 is at x, and how fast the air moves there (1 = free stream). */
function flow(field: Field, x: number, y0: number, t: number, mode: Mode, phase: number) {
  const i = field.at(x);
  let y: number;
  let speed: number;
  if (y0 < SPLIT) {
    const s = (y0 - CEILING) / (SPLIT - CEILING); // 0 at the roof, 1 on the car
    const near = s > 0.6 ? (s - 0.6) / 0.4 : 0;
    const mid = s > 0.6 ? 1 - near : s / 0.6;
    const edge = near * field.upper[0][i] + mid * field.upper[1][i] + (1 - near - mid) * field.upper[2][i];
    y = CEILING + s * (edge - CEILING);
    speed = (SPLIT - CEILING) / Math.max(60, edge - CEILING);
    // The rear wing throws the air upwards; more so with the flaps closed.
    if (x > 800) {
      const k = Math.min(1, (x - 800) / 70) * Math.exp(-Math.max(0, x - 900) / 260);
      y -= (mode === "corner" ? 30 : 12) * s * s * k;
    }
    // Turbulent wake behind the wing and the wheels.
    if (x > 890 && s > 0.6) {
      const w = (s - 0.6) / 0.4;
      const amp = (mode === "corner" ? 9 : 4.5) * Math.min(1, (x - 890) / 50) * w;
      y += amp * Math.sin(x * 0.045 + t * 7 + phase);
      speed *= 1 - 0.45 * Math.min(1, (x - 890) / 40) * w;
    }
  } else {
    const s = (y0 - SPLIT) / (GROUND - SPLIT);
    const edge = field.lower[i];
    y = edge + s * (GROUND - 2 - edge);
    speed = (GROUND - SPLIT) / Math.max(10, GROUND - edge);
    if (x > 820) y += 2.5 * Math.min(1, (x - 820) / 60) * Math.sin(x * 0.06 + t * 6 + phase);
  }
  return { y, speed };
}

// --- Drawing -------------------------------------------------------------------

const CAR_PATHS = {
  floor: "M262,300 L702,300 L706,310 L258,312 Z M700,300 C730,296 770,286 806,276 L808,312 L704,310 Z",
  body: "M26,266 C60,258 110,246 162,236 C230,218 320,204 400,196 L446,194 C470,180 500,150 530,124 C545,114 565,112 580,120 C620,150 680,186 760,210 L772,232 L772,252 L700,262 L446,262 L446,296 L300,298 C250,292 200,272 160,256 C120,264 70,272 30,274 Z",
  halo: "M396,196 C412,162 462,148 530,162",
  frontWing: "M8,312 L178,304 L178,312 L10,320 Z M30,300 L172,292 L174,298 L32,306 Z M48,290 L170,282 L172,288 L50,296 Z M4,284 L22,282 L24,322 L2,322 Z",
  rearWing: "M806,148 L884,136 L892,262 L816,264 Z",
  rearFlaps: "M812,160 L888,150 L888,168 L812,176 Z",
  rearTop: "M814,142 L888,130 L888,146 L816,154 Z",
};

type Colours = { slow: number[]; fast: number[]; body: string; edge: string; text: string; high: string; low: string; bg: string };

function hex(c: string) {
  const m = /#([0-9a-f]{6})/i.exec(c.trim());
  const v = m ? parseInt(m[1], 16) : 0x888888;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function readColours(): Colours {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    slow: hex(v("--speed-slow", "#cde2fb")),
    fast: hex(v("--speed-fast", "#104281")),
    body: v("--surface-3", "#2a2730"),
    edge: v("--border-strong", "#555"),
    text: v("--muted", "#999"),
    high: v("--series-2", "#eb6834"),
    low: v("--series-1", "#2a78d6"),
    bg: v("--surface", "#16151a"),
  };
}

const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join(",")})`;
const speedColour = (c: Colours, speed: number) => mix(c.slow, c.fast, Math.min(1, Math.max(0, (speed - 0.55) / 1.0)));

export function WindTunnel() {
  const { settings } = useSettings();
  const [carId, setCarId] = useState("f1-2027");
  const [kmh, setKmh] = useState(250);
  const [mode, setMode] = useState<Mode>("corner");
  const [view, setView] = useState<View>("particles");
  const [altitude, setAltitude] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useMemo(() => buildField(mode), [mode]);
  const car = carById(carId);
  const canOpen = Boolean(car.lowDrag);
  const activeMode: Mode = canOpen ? mode : "corner";
  const f = aeroForces(carId, kmh, activeMode, altitude);

  // Keep the latest values for the animation loop without restarting it.
  const live = useRef({ kmh, mode: activeMode, view, f, field, lowDragLabel: car.lowDrag?.label });
  useEffect(() => {
    live.current = { kmh, mode: activeMode, view, f, field, lowDragLabel: car.lowDrag?.label };
  });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const still = settings.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let colours = readColours();
    let frame = 0;
    let raf = 0;
    let last = 0;
    let t = 0;
    const paths = Object.fromEntries(Object.entries(CAR_PATHS).map(([k, d]) => [k, new Path2D(d)])) as Record<keyof typeof CAR_PATHS, Path2D>;

    // Streamlines starting above this height stay out of the picture.
    const visibleStart = TOP + 6;
    // Seeded particles so the picture is the same every visit.
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const particles = Array.from({ length: 720 }, () => {
      const under = rand() < 0.16;
      return { x: X0 + rand() * (X1 - X0), y0: under ? SPLIT + 2 + rand() * (GROUND - SPLIT - 4) : visibleStart + rand() * (SPLIT - 1 - visibleStart), phase: rand() * 6.28 };
    });

    const resize = () => {
      const w = el.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr);
      el.height = Math.round(((w * (GROUND + 22 - TOP)) / (X1 - X0)) * dpr);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const draw = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const L = live.current;
      t += dt;
      if (++frame % 90 === 0) colours = readColours();
      const c = colours;
      const scale = el.width / (X1 - X0);
      ctx.setTransform(scale, 0, 0, scale, -X0 * scale, -TOP * scale + 4 * scale);
      ctx.clearRect(X0, TOP - 10, X1 - X0, GROUND - TOP + 40);

      // Floor of the tunnel, with the moving belt.
      ctx.fillStyle = c.edge;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(X0, GROUND, X1 - X0, 2);
      for (let x = X0 + ((t * L.kmh * 1.4) % 40); x < X1; x += 40) ctx.fillRect(x, GROUND + 5, 18, 1.5);
      ctx.globalAlpha = 1;

      if (L.view === "pressure") drawPressure(ctx, c, L.mode);

      // Air.
      const pace = (L.kmh / 250) * 260; // world units per second at free stream
      if (L.view === "particles") {
        ctx.lineCap = "round";
        for (const p of particles) {
          const a = flow(L.field, p.x, p.y0, t, L.mode, p.phase);
          const step = pace * a.speed * (still ? 0 : dt);
          const nx = p.x + Math.max(step, 0);
          const tail = Math.max(4, 10 * a.speed * (L.kmh / 250));
          const back = flow(L.field, p.x - tail, p.y0, t, L.mode, p.phase);
          ctx.strokeStyle = speedColour(c, a.speed);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x - tail, back.y);
          ctx.lineTo(p.x, a.y);
          ctx.stroke();
          p.x = nx > X1 + 20 ? X0 - rand() * 30 : nx;
        }
      } else if (L.view === "smoke") {
        const rows = [...Array.from({ length: 18 }, (_, i) => visibleStart + 6 + ((SPLIT - 8 - visibleStart) * i) / 17), SPLIT + 10, SPLIT + 22];
        rows.forEach((y0, r) => {
          ctx.lineWidth = 1.6;
          ctx.globalAlpha = 0.75;
          let prev = flow(L.field, X0, y0, t, L.mode, r);
          for (let x = X0 + 6; x <= X1; x += 6) {
            const a = flow(L.field, x, y0, t, L.mode, r);
            ctx.strokeStyle = speedColour(c, a.speed);
            ctx.beginPath();
            ctx.moveTo(x - 6, prev.y);
            ctx.lineTo(x, a.y);
            ctx.stroke();
            prev = a;
          }
          // Puffs of smoke riding along each line.
          ctx.globalAlpha = 1;
          for (let k = 0; k < 6; k++) {
            const x = X0 + (((((still ? 0 : t) * pace * 0.9 + k * 180 + r * 37) % (X1 - X0)) + (X1 - X0)) % (X1 - X0));
            const a = flow(L.field, x, y0, t, L.mode, r);
            ctx.fillStyle = speedColour(c, a.speed);
            ctx.beginPath();
            ctx.arc(x, a.y, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;
      }

      // The car.
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c.edge;
      ctx.fillStyle = "#1f1d22";
      ctx.fill(paths.floor);
      ctx.stroke(paths.floor);
      ctx.fillStyle = c.body;
      ctx.fill(paths.body);
      ctx.stroke(paths.body);
      ctx.fillStyle = "#1f1d22";
      ctx.fill(paths.frontWing);
      ctx.stroke(paths.frontWing);
      ctx.globalAlpha = 0.92;
      ctx.fill(paths.rearWing);
      ctx.stroke(paths.rearWing);
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.body;
      ctx.fill(paths.rearFlaps);
      ctx.stroke(paths.rearFlaps);
      ctx.save();
      ctx.translate(814, 148);
      ctx.rotate(((L.mode === "straight" ? 22 : 0) * Math.PI) / 180);
      ctx.translate(-814, -148);
      ctx.fill(paths.rearTop);
      ctx.stroke(paths.rearTop);
      ctx.restore();
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.stroke(paths.halo);
      ctx.lineWidth = 1.5;
      for (const cx of [210, 760]) {
        ctx.beginPath();
        ctx.arc(cx, 268, 62, 0, Math.PI * 2);
        ctx.fillStyle = "#111014";
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, 268, 40, 0, Math.PI * 2);
        ctx.fillStyle = "#26232b";
        ctx.fill();
        // Spinning wheel spokes so the car looks like it's moving.
        const angle = still ? 0 : (t * L.kmh) / 8;
        ctx.strokeStyle = "#3a3640";
        ctx.lineWidth = 3;
        for (let k = 0; k < 5; k++) {
          const a = angle + (k * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 12, 268 + Math.sin(a) * 12);
          ctx.lineTo(cx + Math.cos(a) * 36, 268 + Math.sin(a) * 36);
          ctx.stroke();
        }
        ctx.strokeStyle = c.edge;
        ctx.lineWidth = 1.5;
      }

      drawForces(ctx, c, L.f, L.kmh);

      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [settings.reduceMotion]);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card bodyClassName="px-3 pb-3 pt-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: "particles", label: "Airflow" }, { value: "smoke", label: "Smoke lines" }, { value: "pressure", label: "Pressure" }]} />
          <div className="ml-auto">
            <Segmented
              size="sm"
              value={activeMode}
              onChange={setMode}
              options={[{ value: "corner", label: "Wings closed" }, { value: "straight", label: car.lowDrag ? `${car.lowDrag.label}` : "No low-drag mode", disabled: !canOpen }]}
            />
          </div>
        </div>
        <div className="relative overflow-hidden rounded-xl bg-surface-2/60">
          <canvas ref={canvas} className="block w-full" role="img" aria-label={`Wind tunnel: air flowing over the ${car.name} at ${kmh} km/h`} />
          <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5 rounded-lg bg-surface/85 px-2 py-1 text-[11px] font-semibold text-muted">
            <Wind size={13} /> Air at {kmh} km/h
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted">
          {view === "pressure" ? (
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--series-2)" }} /> High pressure (pushes)</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--series-1)" }} /> Low pressure (sucks)</span>
            </span>
          ) : (
            <span className="flex items-center gap-2">
              Slower air
              <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, var(--speed-slow), var(--speed-fast))" }} />
              Faster air
            </span>
          )}
          <span>Air speeds up under the floor: that low pressure is most of the grip.</span>
        </div>
      </Card>

      <div className="space-y-4 lg:sticky lg:top-20">
        <Card title="Tunnel settings" icon={<Gauge size={15} />}>
          <label className="block text-xs font-semibold text-muted" htmlFor="tunnel-car">Car</label>
          <div id="tunnel-car" className="mt-1 flex flex-wrap gap-1.5">
            {TUNNEL_CARS.map((c) => (
              <button key={c.id} onClick={() => setCarId(c.id)} aria-pressed={carId === c.id} className={cn("rounded-lg border px-2.5 py-1 text-xs font-semibold", carId === c.id ? "border-transparent bg-ink text-bg" : "border-line text-muted hover:text-ink")}>
                {c.name}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <label htmlFor="tunnel-speed" className="text-xs font-semibold text-muted">Wind speed</label>
            <span className="tnum font-display text-lg font-bold">{kmh} km/h</span>
          </div>
          <input id="tunnel-speed" type="range" min={50} max={350} step={5} value={kmh} onChange={(e) => setKmh(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Mountain size={13} /> Air</span>
            <Segmented size="sm" value={String(altitude)} onChange={(v) => setAltitude(Number(v))} options={[{ value: "0", label: "Sea level" }, { value: "2240", label: "Mexico City" }]} />
          </div>
        </Card>

        <Card title="Forces on the car">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Downforce" value={`${Math.round(f.downforceKg).toLocaleString()} kg`} note={`${f.weights.toFixed(1)}× the car's weight`} />
            <Stat label="Drag" value={`${Math.round(f.dragN).toLocaleString()} N`} note={`takes ${Math.round(f.dragKw)} kW to push through`} />
            <Stat label="Front : rear" value={`${Math.round(f.front * 100)} : ${Math.round((1 - f.front) * 100)}`} note="share of the downforce" />
            <Stat label="Efficiency" value={f.ld.toFixed(1)} note="downforce ÷ drag" />
          </div>
          <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
            Above <b className="tnum">{Math.round(f.upsideDown)} km/h</b> this car makes more downforce than it weighs: in theory it could drive upside down on a ceiling.
          </p>
          {canOpen && (
            <p className="mt-2 text-xs text-muted">
              {activeMode === "straight"
                ? `${car.lowDrag!.label} cuts drag by ${Math.round((1 - car.lowDrag!.cdA / car.cdA) * 100)}% for top speed, at the cost of grip.`
                : `Open the wings (${car.lowDrag!.label}) to see the drag drop.`}
            </p>
          )}
          <p className="mt-2 text-xs text-faint">Estimates from public figures; teams keep the real numbers secret.</p>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <p className="text-[10px] font-semibold tracking-wider text-faint uppercase">{label}</p>
      <p className="tnum font-display text-lg leading-tight font-bold">{value}</p>
      <p className="text-[11px] leading-snug text-muted">{note}</p>
    </div>
  );
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, colour: string, strength: number) {
  strength = Math.min(1, strength * 1.25);
  rx *= 1.2;
  ry *= 1.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, colour);
  g.addColorStop(1, "transparent");
  ctx.globalAlpha = strength;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Where the air presses on the car (it is slowed down) and where it pulls (it speeds up).
function drawPressure(ctx: CanvasRenderingContext2D, c: Colours, mode: Mode) {
  const wing = mode === "corner" ? 1 : 0.45;
  blob(ctx, 10, 296, 40, 30, c.high, 0.9);
  blob(ctx, 30, 268, 34, 24, c.high, 0.7);
  blob(ctx, 150, 262, 30, 50, c.high, 0.6);
  blob(ctx, 700, 262, 26, 44, c.high, 0.5);
  blob(ctx, 455, 220, 26, 26, c.high, 0.45);
  blob(ctx, 850, 128, 52, 22, c.high, 0.8 * wing);
  blob(ctx, 95, 326, 90, 14, c.low, 0.85);
  blob(ctx, 480, 322, 230, 18, c.low, 0.9);
  blob(ctx, 760, 304, 60, 22, c.low, 0.6);
  blob(ctx, 852, 182, 46, 26, c.low, 0.75 * wing);
  blob(ctx, 560, 104, 46, 18, c.low, 0.45);
}

function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, colour: string) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(a) * 8, y2 - Math.sin(a) * 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(a - 0.5) * 14, y2 - Math.sin(a - 0.5) * 14);
  ctx.lineTo(x2 - Math.cos(a + 0.5) * 14, y2 - Math.sin(a + 0.5) * 14);
  ctx.closePath();
  ctx.fill();
}

// Downforce on each axle and the drag, drawn to scale (1,000 kg ≈ 60 units).
function drawForces(ctx: CanvasRenderingContext2D, c: Colours, f: ReturnType<typeof aeroForces>, kmh: number) {
  const scale = 60 / 1000;
  const front = Math.min(80, f.downforceKg * f.front * scale * 1.6);
  const rear = Math.min(80, f.downforceKg * (1 - f.front) * scale * 1.6);
  ctx.globalAlpha = 0.95;
  if (front > 6) arrow(ctx, 210, 150 - front, 210, 150, c.low);
  if (rear > 6) arrow(ctx, 760, 150 - rear, 760, 150, c.low);
  const drag = Math.min(80, (f.dragN / 1000) * 14);
  if (drag > 6 && kmh > 0) arrow(ctx, 908, 300, 908 + drag, 300, c.high);
  ctx.globalAlpha = 1;
  ctx.font = "700 14px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = (text: string, x: number, y: number) => {
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = c.bg;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 11, w, 22, 8);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.text;
    ctx.fillText(text, x, y + 1);
  };
  if (front > 6) label(`${Math.round(f.downforceKg * f.front)} kg`, 210, 136 - front);
  if (rear > 6) label(`${Math.round(f.downforceKg * (1 - f.front))} kg`, 760, 136 - rear);
  if (drag > 6) label("drag", 908 + drag / 2, 282);
}
