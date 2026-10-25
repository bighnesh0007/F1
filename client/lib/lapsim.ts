// A small lap simulator. The car is treated as a point that follows the track's line:
// in each corner it goes as fast as its tyres allow (more downforce, more grip), it
// brakes as late as possible and it accelerates as hard as its power and traction
// allow. That is the classic "quasi-steady-state" method used for first estimates.
import type { CarSpec } from "./carSpecs";

const G = 9.81;
const ROLLING = 0.015; // rolling resistance coefficient
const LOAD_SENSITIVITY = 0.06; // tyres lose a little grip per g of extra load
const TRACTION_SHARE = 0.62; // rear-wheel drive: the share of the grip available to accelerate
const MAX_BRAKE = 5.2 * 9.81; // brakes and tyres together top out around 5 g, before drag
const STEP = 4; // metres between simulation points

export type TrackPoint = { x: number; y: number; s: number; k: number; hx: number; hy: number };
export type SimTrack = {
  points: TrackPoint[];
  length: number;
  step: number;
  /** Input units → metres: a point (x, y) of the outline sits near (x, y) × toMetres. */
  toMetres: number;
};

/** Air density (kg/m³) at a circuit's altitude, on a warm day. */
export const airDensity = (altitude = 0) => 1.18 * Math.exp(-Math.max(altitude, -100) / 8500);

/**
 * Turns a circuit outline (any units, closed loop) into evenly spaced points in metres,
 * with curvature. `halfWidth` is how far (m) the racing line may stray from the outline:
 * a drawn centreline needs most of the track width, a recorded GPS lap only a little.
 */
export function prepareTrack(xs: number[], ys: number[], length?: number | null, unit = 0.1, halfWidth = 6): SimTrack {
  let pts = xs.map((x, i) => ({ x: x * unit, y: ys[i] * unit }));
  // Drop repeated points and the closing duplicate.
  pts = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.05);
  if (pts.length > 2 && Math.hypot(pts[0].x - pts.at(-1)!.x, pts[0].y - pts.at(-1)!.y) < 1) pts.pop();
  const n = pts.length;
  if (n < 8) throw new Error("Track outline too short");

  // A closed centripetal Catmull-Rom spline through the points, sampled finely. The
  // centripetal form doesn't overshoot where a long straight meets a short corner segment.
  const dense: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const knot = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, ta: number, tb: number, t: number) => {
      const k = (t - ta) / (tb - ta);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    };
    const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
    for (let j = 0; j < steps; j++) {
      const t = t1 + ((t2 - t1) * j) / steps;
      const a1 = lerp(p0, p1, t0, t1, t);
      const a2 = lerp(p1, p2, t1, t2, t);
      const a3 = lerp(p2, p3, t2, t3, t);
      const b1 = lerp(a1, a2, t0, t2, t);
      const b2 = lerp(a2, a3, t1, t3, t);
      dense.push(lerp(b1, b2, t1, t2, t));
    }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const raw = cum.at(-1)!;
  const scale = length && length > 500 ? length / raw : 1;

  // Even spacing along the line.
  const total = raw * scale;
  const count = Math.max(64, Math.round(total / STEP));
  const step = total / count;
  let even: { x: number; y: number }[] = [];
  for (let i = 0, j = 0; i < count; i++) {
    const target = (i * step) / scale;
    while (j < cum.length - 2 && cum[j + 1] < target) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const k = cum[j + 1] > cum[j] ? (target - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    even.push({ x: (a.x + (b.x - a.x) * k) * scale, y: (a.y + (b.y - a.y) * k) * scale });
  }

  // Smooth out GPS jitter, which would otherwise read as tiny, very tight corners.
  // Smooth out drawing kinks and GPS jitter, then find a racing line inside the track.
  even = racingLine(smoothLoop(even, 2, 2), halfWidth);

  const h = 8; // curvature over ±32 m: drawn outlines put a corner on few points
  let ks = even.map((p, i) => {
    const a = even[(i - h + count) % count];
    const c = even[(i + h) % count];
    const ab = Math.hypot(p.x - a.x, p.y - a.y);
    const bc = Math.hypot(c.x - p.x, c.y - p.y);
    const ca = Math.hypot(c.x - a.x, c.y - a.y);
    const cross = (p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x);
    return ab && bc && ca ? (2 * cross) / (ab * bc * ca) : 0;
  });
  ks = smoothValues(ks, 2, 2);

  const points = even.map((p, i) => {
    const nx = even[(i + 1) % count];
    const pv = even[(i - 1 + count) % count];
    const d = Math.hypot(nx.x - pv.x, nx.y - pv.y) || 1;
    return { x: p.x, y: p.y, s: i * step, k: ks[i], hx: (nx.x - pv.x) / d, hy: (nx.y - pv.y) / d };
  });
  return { points, length: total, step, toMetres: unit * scale };
}

// A minimum-curvature line: every point is pulled towards the middle of its neighbours,
// sideways only and never more than `halfWidth` from where the track is. Working from
// wide to narrow neighbour spacing straightens long arcs quickly.
function racingLine(centre: { x: number; y: number }[], halfWidth: number) {
  const n = centre.length;
  if (halfWidth <= 0) return centre;
  const normals = centre.map((p, i) => {
    const a = centre[(i - 1 + n) % n];
    const b = centre[(i + 1) % n];
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / d, y: (b.x - a.x) / d };
  });
  const offset = new Float64Array(n);
  const at = (i: number) => {
    const j = ((i % n) + n) % n;
    return { x: centre[j].x + normals[j].x * offset[j], y: centre[j].y + normals[j].y * offset[j] };
  };
  for (const h of [16, 8, 4, 2, 1]) {
    for (let it = 0; it < 60; it++) {
      for (let i = 0; i < n; i++) {
        const a = at(i - h);
        const b = at(i + h);
        const p = at(i);
        const move = ((a.x + b.x) / 2 - p.x) * normals[i].x + ((a.y + b.y) / 2 - p.y) * normals[i].y;
        offset[i] = Math.max(-halfWidth, Math.min(halfWidth, offset[i] + move));
      }
    }
  }
  return centre.map((_, i) => at(i));
}

function smoothLoop(pts: { x: number; y: number }[], radius: number, passes: number) {
  let out = pts;
  for (let p = 0; p < passes; p++) {
    const n = out.length;
    out = out.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let j = -radius; j <= radius; j++) {
        const q = out[(i + j + n) % n];
        x += q.x;
        y += q.y;
      }
      return { x: x / (2 * radius + 1), y: y / (2 * radius + 1) };
    });
  }
  return out;
}

function smoothValues(vs: number[], radius: number, passes: number) {
  let out = vs;
  for (let p = 0; p < passes; p++) {
    const n = out.length;
    out = out.map((_, i) => {
      let s = 0;
      for (let j = -radius; j <= radius; j++) s += out[(i + j + n) % n];
      return s / (2 * radius + 1);
    });
  }
  return out;
}

export type SimOptions = {
  altitude?: number;
  /** Extra fuel on board (kg). */
  fuel?: number;
  wet?: boolean;
  /** Wind speed (km/h) and the direction it blows from, in degrees (0 = from the top of the map). */
  wind?: { speed: number; from: number };
  /** Use the low-drag mode (Straight mode or DRS) where the car allows it. */
  lowDrag?: boolean;
  /** 2026: keep full electric power to a higher speed. */
  overtake?: boolean;
};

export type Phase = "full" | "brake" | "corner";

export type SimSample = {
  s: number;
  t: number;
  v: number; // m/s
  phase: Phase;
  lowDrag: boolean;
  gear: number;
  soc: number | null; // battery left, MJ
  latG: number;
  longG: number;
};

export type SimResult = {
  car: CarSpec;
  samples: SimSample[];
  lapTime: number; // s
  length: number; // m
  avgKmh: number;
  topKmh: number;
  minKmh: number;
  fullThrottle: number; // share of lap time
  braking: number;
  lowDragShare: number;
  maxLatG: number;
  maxBrakeG: number;
  deployed: number | null; // MJ
  recovered: number | null;
  /** Speed at which downforce equals the car's weight. */
  upsideDownKmh: number;
};

/** Points where the car may use its low-drag setting: the longest straights. */
export function lowDragZones(track: SimTrack, zones: "all" | number) {
  const n = track.points.length;
  const straight = track.points.map((p) => Math.abs(p.k) < 1 / 650);
  // Find the runs of straight track (the loop may start mid-straight).
  const start = straight.findIndex((v, i) => !v && straight[(i + 1) % n]);
  const runs: { from: number; len: number }[] = [];
  if (start < 0) return straight; // all straight or all corner
  let i = (start + 1) % n;
  let count = 0;
  while (count < n) {
    if (straight[i]) {
      const from = i;
      let len = 0;
      while (straight[i] && count < n) {
        len++;
        i = (i + 1) % n;
        count++;
      }
      runs.push({ from, len });
    } else {
      i = (i + 1) % n;
      count++;
    }
  }
  const minLen = Math.ceil(300 / track.step);
  const eligible = runs.filter((r) => r.len >= minLen).sort((a, b) => b.len - a.len);
  const chosen = zones === "all" ? eligible : eligible.slice(0, zones);
  const out = new Array<boolean>(n).fill(false);
  // The flaps open once the car is out of the corner (skip the first 60 m).
  const skip = Math.ceil(60 / track.step);
  for (const r of chosen) for (let j = skip; j < r.len; j++) out[(r.from + j) % n] = true;
  return out;
}

export function simulate(track: SimTrack, car: CarSpec, opts: SimOptions = {}): SimResult {
  const pts = track.points;
  const n = pts.length;
  const ds = track.step;
  const rho = airDensity(opts.altitude);
  const rhoRatio = rho / 1.18;
  const m = car.mass + (opts.fuel ?? 0);
  const grip = car.grip * (opts.wet ? 0.72 : 1);
  const vTop = car.vTop / 3.6;
  const ice = car.ice * 1000 * (car.aspiration === "na" ? rhoRatio : 1 - 0.25 * (1 - rhoRatio));
  const ers = car.ers;
  const taper = ers ? (opts.overtake && ers.overtakeTaper ? ers.overtakeTaper : ers.taper) : undefined;
  const zones = opts.lowDrag !== false && car.lowDrag ? lowDragZones(track, car.lowDrag.zones) : new Array<boolean>(n).fill(false);

  // Headwind along the track at each point (m/s, positive = into the car's face).
  const windMs = (opts.wind?.speed ?? 0) / 3.6;
  const fromRad = ((opts.wind?.from ?? 0) * Math.PI) / 180;
  // Map "up" is +y in track coordinates; wind blowing from the top moves towards −y.
  const wx = -Math.sin(fromRad) * windMs;
  const wy = -Math.cos(fromRad) * windMs;
  const head = pts.map((p) => -(wx * p.hx + wy * p.hy));

  const aero = (low: boolean) => (low && car.lowDrag ? car.lowDrag : car);
  const gripAt = (normal: number) => grip * Math.max(0.6, 1 - LOAD_SENSITIVITY * (normal / G - 1)); // normal: m/s² of vertical load
  const normalAcc = (v: number, i: number, low: boolean) => {
    const va = Math.max(0, v + head[i]);
    return G + (0.5 * rho * aero(low).clA * va * va) / m;
  };
  const dragAcc = (v: number, i: number, low: boolean) => {
    const va = v + head[i];
    return (0.5 * rho * aero(low).cdA * va * Math.abs(va)) / m + ROLLING * G;
  };

  // 1. The fastest each point can be taken (wings closed in corners).
  const vMax = pts.map((p, i) => {
    const k = Math.abs(p.k);
    if (k < 1e-5) return vTop;
    let lo = 0;
    let hi = vTop;
    for (let it = 0; it < 32; it++) {
      const v = (lo + hi) / 2;
      const nA = normalAcc(v, i, false);
      if (gripAt(nA) * nA >= v * v * k) lo = v;
      else hi = v;
    }
    return lo;
  });

  const combined = (v: number, i: number, low: boolean) => {
    const nA = normalAcc(v, i, low);
    const total = gripAt(nA) * nA;
    const lat = v * v * Math.abs(pts[i].k);
    return Math.sqrt(Math.max(0, total * total - lat * lat));
  };

  // 2. Braking: work backwards from each corner (two laps round, so it wraps).
  const vBrake = vMax.slice();
  for (let pass = 0; pass < 2; pass++) {
    for (let j = n - 1; j >= 0; j--) {
      const next = (j + 1) % n;
      const v = vBrake[next];
      const decel = Math.min(MAX_BRAKE, combined(v, next, false)) + dragAcc(v, next, false);
      vBrake[j] = Math.min(vMax[j], Math.sqrt(v * v + 2 * decel * ds));
    }
  }

  // 3. Accelerating, with the battery. A warm-up lap sets the speed over the line.
  const kPower = (v: number) => {
    if (!ers) return 0;
    if (!taper) return ers.power * 1000;
    const kmh = v * 3.6;
    const f = kmh <= taper[0] ? 1 : kmh >= taper[1] ? 0 : 1 - (kmh - taper[0]) / (taper[1] - taper[0]);
    return ers.power * 1000 * f;
  };
  const run = (vStart: number, record: boolean) => {
    let v = Math.min(vStart, vBrake[0]);
    let soc = ers ? ers.store * 1e6 : 0;
    let deployed = 0;
    let recovered = 0;
    let t = 0;
    const samples: SimSample[] = [];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const low = zones[i];
      const elec = soc > 0 ? kPower(v) : 0;
      const power = ice + elec;
      const traction = TRACTION_SHARE * combined(v, i, low);
      const drive = Math.min(traction, power / (m * Math.max(v, 5)));
      const accel = drive - dragAcc(v, i, low);
      const vAcc = Math.sqrt(Math.max(1, v * v + 2 * accel * ds));
      const limit = Math.min(vMax[next], vBrake[next]);
      const vNext = Math.min(vAcc, limit);
      const dt = (2 * ds) / (v + vNext);
      let phase: Phase;
      if (vNext >= vAcc - 1e-6) {
        phase = "full";
        // The engine goes first; the battery tops up the rest of the power used.
        const used = Math.min(soc, Math.max(0, Math.min(elec, drive * m * Math.max(v, 5) - ice)) * dt);
        soc -= used;
        deployed += used;
      } else if (vNext < v - 0.05) {
        phase = "brake";
        if (ers) {
          const room = Math.min(ers.store * 1e6 - soc, ers.recover * 1e6 - recovered);
          const got = Math.max(0, Math.min(room, ers.power * 1000 * dt));
          soc += got;
          recovered += got;
        }
      } else phase = "corner";
      if (record) {
        const longG = (vNext * vNext - v * v) / (2 * ds) / G;
        const gear = gearFor(v, car);
        samples.push({ s: pts[i].s, t, v, phase, lowDrag: low && phase === "full", gear, soc: ers ? soc / 1e6 : null, latG: (v * v * Math.abs(pts[i].k)) / G, longG });
      }
      t += dt;
      v = vNext;
    }
    return { v, t, samples, deployed, recovered };
  };
  const warm = run(vBrake[0], false);
  const lap = run(warm.v, true);

  const samples = lap.samples;
  const time = (pred: (s: SimSample, i: number) => boolean) => samples.reduce((sum, s, i) => sum + (pred(s, i) ? (samples[i + 1]?.t ?? lap.t) - s.t : 0), 0);
  const speeds = samples.map((s) => s.v * 3.6);
  return {
    car,
    samples,
    lapTime: lap.t,
    length: track.length,
    avgKmh: (track.length / lap.t) * 3.6,
    topKmh: Math.max(...speeds),
    minKmh: Math.min(...speeds),
    fullThrottle: time((s) => s.phase === "full") / lap.t,
    braking: time((s) => s.phase === "brake") / lap.t,
    lowDragShare: time((s) => s.lowDrag) / lap.t,
    maxLatG: Math.max(...samples.map((s) => s.latG)),
    maxBrakeG: Math.max(...samples.map((s) => -s.longG)),
    deployed: ers ? lap.deployed / 1e6 : null,
    recovered: ers ? lap.recovered / 1e6 : null,
    upsideDownKmh: Math.sqrt((m * G) / (0.5 * rho * car.clA)) * 3.6,
  };
}

/** A plausible gear for a speed: gear ratios spread so first tops out near 100 km/h. */
export function gearFor(v: number, car: CarSpec) {
  const kmh = v * 3.6;
  const ratio = Math.pow(100 / car.vTop, 1 / (car.gears - 1));
  for (let g = 1; g <= car.gears; g++) if (kmh <= car.vTop * Math.pow(ratio, car.gears - g) * 0.97) return g;
  return car.gears;
}

/** The sample at a time into the lap (for animating a car). */
export function sampleAt(result: SimResult, t: number) {
  const s = result.samples;
  const time = ((t % result.lapTime) + result.lapTime) % result.lapTime;
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid].t <= time) lo = mid;
    else hi = mid;
  }
  const a = s[lo];
  const b = s[hi];
  const k = b.t > a.t ? Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t))) : 0;
  return { ...a, s: a.s + (b.s - a.s) * k, v: a.v + (b.v - a.v) * k, index: lo };
}

/** Time gap of B relative to A at each point of the lap (seconds, + = B behind). */
export function deltaTrace(a: SimResult, b: SimResult) {
  return a.samples.map((s, i) => ({ s: s.s, delta: (b.samples[i]?.t ?? 0) - s.t }));
}

export function formatLap(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m ? `${m}:${s.toFixed(3).padStart(6, "0")}` : s.toFixed(3);
}
