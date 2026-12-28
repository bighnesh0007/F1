// Builds a Replay object from OpenF1 data, producing the same shape as the
// F1 static archive replay builder in replay.js.
import { cached, DAY } from './http.js';
import {
  getOpenF1Session, getOpenF1Drivers, getOpenF1Positions,
  getOpenF1Laps, getOpenF1Intervals, getOpenF1Stints, getOpenF1Pit,
  getOpenF1RaceControl, getOpenF1Weather, getOpenF1CarData, getOpenF1RacePositions,
} from './openf1.js';
import { getCircuitMap } from './maps.js';
import { medoid } from './replay.js';

const STEP_MS = 500;

function indexAt(times, t) {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0 || times[0] > t) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function positionAt(car, t, maxGap = 3000) {
  if (!car) return null;
  const i = indexAt(car.t, t);
  if (i < 0 || t - car.t[i] > maxGap || Number.isNaN(car.x[i])) return null;
  const j = i + 1;
  if (j < car.t.length && !Number.isNaN(car.x[j]) && car.t[j] - car.t[i] < maxGap) {
    const k = (t - car.t[i]) / (car.t[j] - car.t[i] || 1);
    return [car.x[i] + (car.x[j] - car.x[i]) * k, car.y[i] + (car.y[j] - car.y[i]) * k];
  }
  return [car.x[i], car.y[i]];
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function formatLapTime(seconds) {
  if (!seconds || typeof seconds !== 'number' || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = (seconds - m * 60).toFixed(3);
  return m > 0 ? `${m}:${s.padStart(6, '0')}` : s;
}

function formatGap(seconds) {
  if (seconds == null || typeof seconds !== 'number' || seconds === 0) return null;
  return `+${seconds.toFixed(3)}`;
}

// Build timing rows from OpenF1 laps + intervals + stints + pit + position data.
function buildTimingFromOpenF1(laps, intervals, stints, pits, positions, startUtc, offsetMs) {
  const timing = [];

  // Build driver state from laps
  const driverBest = {};
  const driverStints = {};
  for (const stint of stints) {
    const n = String(stint.driver_number);
    (driverStints[n] ??= []).push(stint);
  }

  // Process race positions — these give us the `p` field the client needs.
  // Clamp to t=0 instead of skipping: grid positions arrive before location data starts.
  for (const row of positions) {
    const n = String(row.driver_number);
    const t = Date.parse(row.date) - startUtc - offsetMs;
    timing.push([Math.max(0, t), n, { p: row.position }]);
  }

  // Process laps into timing rows
  for (const lap of laps) {
    const n = String(lap.driver_number);
    const t = lap.date_start ? Date.parse(lap.date_start) - startUtc - offsetMs : null;
    if (t == null || t < 0) continue;

    const lapTime = lap.duration_sector_1 != null && lap.duration_sector_2 != null && lap.duration_sector_3 != null
      ? lap.duration_sector_1 + lap.duration_sector_2 + lap.duration_sector_3 : null;
    const lapStr = formatLapTime(lapTime);
    const best = driverBest[n];
    if (lapTime && (!best || lapTime < best)) driverBest[n] = lapTime;

    // Find current stint/tyre
    const stint = (driverStints[n] ?? []).find((s) => lap.lap_number >= s.lap_start && lap.lap_number <= s.lap_end);

    const changes = { laps: lap.lap_number };
    if (lapStr) changes.last = lapStr;
    if (driverBest[n]) changes.best = formatLapTime(driverBest[n]);
    if (lap.is_pit_out_lap) changes.pit = false;
    if (stint) {
      changes.tyre = stint.compound !== 'UNKNOWN' ? stint.compound : null;
      changes.fresh = stint.tyre_age_at_start === 0;
      changes.tyreLaps = lap.lap_number - stint.lap_start;
    }
    timing.push([t, n, changes]);
  }

  // Process intervals for gap data
  for (const row of intervals) {
    const n = String(row.driver_number);
    const t = Date.parse(row.date) - startUtc - offsetMs;
    if (t < 0) continue;
    const changes = {};
    if (row.gap_to_leader != null) changes.gap = formatGap(row.gap_to_leader);
    if (row.interval != null) changes.int = formatGap(row.interval);
    if (Object.keys(changes).length) timing.push([t, n, changes]);
  }

  // Process pit stops
  for (const pit of pits) {
    const n = String(pit.driver_number);
    const t = Date.parse(pit.date) - startUtc - offsetMs;
    if (t < 0) continue;
    timing.push([t, n, { pit: true, stops: (pit.lap_number > 0 ? 1 : 0) }]);
    if (pit.pit_duration) {
      timing.push([t + pit.pit_duration * 1000, n, { pit: false }]);
    }
  }

  timing.sort((a, b) => a[0] - b[0]);
  return timing;
}

// Build weather rows from OpenF1 weather data.
function buildWeather(weatherData, startUtc, offsetMs) {
  return weatherData.map((w) => {
    const t = Date.parse(w.date) - startUtc - offsetMs;
    return [
      Math.max(0, t),
      w.air_temperature ?? null,
      w.track_temperature ?? null,
      w.wind_direction ?? null,
      w.wind_speed ?? null,
      w.humidity ?? null,
      w.rainfall ? 1 : 0,
    ];
  }).filter((r) => r[0] >= 0);
}

// Build race control messages from OpenF1.
function buildRaceControl(rcData, startUtc, offsetMs) {
  return rcData
    .filter((m) => m.date)
    .map((m) => ({
      t: Math.max(0, Date.parse(m.date) - startUtc - offsetMs),
      message: m.message ?? '',
      flag: m.flag ?? null,
      category: m.category ?? null,
      scope: m.scope ?? null,
      sector: m.sector ?? null,
      lap: m.lap_number ?? null,
      driver: m.driver_number ? String(m.driver_number) : null,
    }))
    .filter((m) => m.t >= 0);
}

// Build track status from race control flags.
function buildTrackStatus(rcData, startUtc, offsetMs) {
  const statusMap = { GREEN: '1', YELLOW: '2', RED: '5', 'SAFETY CAR': '4', VSC: '6', 'CHEQUERED FLAG': '0' };
  const rows = [];
  for (const m of rcData) {
    if (!m.flag || !m.date) continue;
    const t = Math.max(0, Date.parse(m.date) - startUtc - offsetMs);
    const status = statusMap[m.flag.toUpperCase()] ?? null;
    if (status) rows.push([t, status, m.message ?? '']);
  }
  return rows;
}

// Build pit stops from OpenF1 pit data.
function buildStops(pitData, laps, startUtc, offsetMs) {
  const lapTimes = {};
  for (const lap of laps) {
    const n = String(lap.driver_number);
    const dur = lap.duration_sector_1 != null && lap.duration_sector_2 != null && lap.duration_sector_3 != null
      ? (lap.duration_sector_1 + lap.duration_sector_2 + lap.duration_sector_3) * 1000 : null;
    if (dur && dur > 30000 && dur < 200000) (lapTimes[n] ??= []).push(dur);
  }

  return pitData
    .filter((p) => p.date && p.pit_duration)
    .map((p) => {
      const n = String(p.driver_number);
      const t = Math.max(0, Date.parse(p.date) - startUtc - offsetMs);
      const typical = median(lapTimes[n] ?? []);
      return {
        t,
        n,
        lap: p.lap_number ?? 0,
        lane: Math.round((p.lane_duration ?? p.pit_duration) * 10) / 10,
        loss: null,
        sc: false,
      };
    });
}

// Build lap count rows.
function buildLapRows(laps, startUtc, offsetMs) {
  const seen = new Map();
  const totalLaps = Math.max(0, ...laps.map((l) => l.lap_number));
  for (const lap of laps) {
    const t = lap.date_start ? Date.parse(lap.date_start) - startUtc - offsetMs : null;
    if (t == null || t < 0) continue;
    const existing = seen.get(lap.lap_number);
    if (!existing || t < existing) seen.set(lap.lap_number, t);
  }
  const rows = [...seen.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([lap, t]) => [t, lap, totalLaps]);
  return rows;
}

// --- Main builder (matches replay.js buildSession shape) ---------------------

const sessionCache = new Map();

function memo(map, key, max, load) {
  if (map.has(key)) {
    const hit = map.get(key);
    map.delete(key);
    map.set(key, hit);
    return hit;
  }
  const promise = load().catch((err) => {
    map.delete(key);
    throw err;
  });
  map.set(key, promise);
  while (map.size > max) map.delete(map.keys().next().value);
  return promise;
}

function loadOpenF1Session(sessionKey) {
  return memo(sessionCache, sessionKey, 2, () => buildOpenF1Session(sessionKey));
}

async function buildOpenF1Session(sessionKey) {
  const [sessionInfo, driverMap, laps, intervals, stints, pits, rcData, weatherData, racePositions] = await Promise.all([
    getOpenF1Session(sessionKey),
    getOpenF1Drivers(sessionKey),
    getOpenF1Laps(sessionKey),
    getOpenF1Intervals(sessionKey).catch(() => []),
    getOpenF1Stints(sessionKey).catch(() => []),
    getOpenF1Pit(sessionKey).catch(() => []),
    getOpenF1RaceControl(sessionKey).catch(() => []),
    getOpenF1Weather(sessionKey).catch(() => []),
    getOpenF1RacePositions(sessionKey).catch(() => []),
  ]);

  if (!sessionInfo) throw Object.assign(new Error('Session not found in OpenF1'), { status: 404 });

  const numbers = Object.keys(driverMap).sort((a, b) => (driverMap[a].line ?? 99) - (driverMap[b].line ?? 99));
  const { pos, startUtc } = await getOpenF1Positions(sessionKey, numbers, sessionInfo.date_start, sessionInfo.date_end);

  if (!startUtc) throw Object.assign(new Error('No position data for this session'), { status: 404 });

  // Build frames (positions at 500ms steps)
  const end = Math.max(0, ...Object.values(pos).map((c) => c.t.at(-1) ?? 0));
  let firstT = Infinity;
  for (const c of Object.values(pos)) {
    const i = c.x.findIndex((v) => !Number.isNaN(v));
    if (i >= 0) firstT = Math.min(firstT, c.t[i]);
  }
  if (!Number.isFinite(firstT)) firstT = 0;
  const offsetMs = Math.floor(firstT / STEP_MS) * STEP_MS;

  const frames = [];
  for (let T = offsetMs; T <= end; T += STEP_MS) {
    frames.push(numbers.flatMap((n) => {
      const p = positionAt(pos[n], T);
      return p ? [Math.round(p[0]), Math.round(p[1])] : [null, null];
    }));
  }

  const timing = buildTimingFromOpenF1(laps, intervals, stints, pits, racePositions, startUtc, offsetMs);
  const weather = buildWeather(weatherData, startUtc, offsetMs);
  const raceControl = buildRaceControl(rcData, startUtc, offsetMs);
  const trackStatus = buildTrackStatus(rcData, startUtc, offsetMs);
  const stops = buildStops(pits, laps, startUtc, offsetMs);
  const lapRows = buildLapRows(laps, startUtc, offsetMs);
  const circuitKey = sessionInfo.circuit_key ?? null;
  const map = circuitKey ? await getCircuitMap({ key: circuitKey, location: sessionInfo.location }).catch(() => null) : null;

  // Sector points from position data: find where cars complete S1 and S2.
  const sectorHits = [[], []];
  for (const lap of laps) {
    const n = String(lap.driver_number);
    if (!pos[n] || !lap.date_start) continue;
    const lapStart = Date.parse(lap.date_start) - startUtc;
    if (lap.duration_sector_1 != null) {
      const sT = lapStart + lap.duration_sector_1 * 1000;
      const p = positionAt(pos[n], sT);
      if (p) sectorHits[0].push(p);
    }
    if (lap.duration_sector_1 != null && lap.duration_sector_2 != null) {
      const sT = lapStart + (lap.duration_sector_1 + lap.duration_sector_2) * 1000;
      const p = positionAt(pos[n], sT);
      if (p) sectorHits[1].push(p);
    }
  }
  const sectorPoints = sectorHits.every((h) => h.length >= 3) ? sectorHits.map((h) => medoid(h)) : null;

  // Pit lane path from position data during a pit stop.
  let pitLane = null;
  const goodPits = pits.filter((p) => p.lane_duration > 12 && p.lane_duration < 45).sort((a, b) => a.lane_duration - b.lane_duration);
  for (const p of goodPits.length ? [goodPits[Math.floor(goodPits.length / 2)], ...goodPits] : []) {
    const car = pos[String(p.driver_number)];
    if (!car || !p.date) continue;
    const pitT = Date.parse(p.date) - startUtc;
    const pts = [];
    for (let i = indexAt(car.t, pitT - 4000); i >= 0 && i < car.t.length && car.t[i] <= pitT + (p.lane_duration + 2) * 1000; i++) {
      if (Number.isNaN(car.x[i])) continue;
      const q = [Math.round(car.x[i]), Math.round(car.y[i])];
      const last = pts.at(-1);
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 40) pts.push(q);
    }
    if (pts.length >= 8) { pitLane = pts; break; }
  }

  const replay = {
    path: `openf1:${sessionKey}`,
    meeting: sessionInfo.country_name ? `${sessionInfo.country_name} Grand Prix` : sessionInfo.location,
    session: sessionInfo.session_name,
    type: sessionInfo.session_type,
    circuitKey,
    location: sessionInfo.location ?? sessionInfo.circuit_short_name,
    stepMs: STEP_MS,
    startUtc: startUtc ? new Date(startUtc + offsetMs).toISOString() : null,
    drivers: numbers.map((n) => driverMap[n]),
    frames,
    timing,
    parts: [],
    cutoffs: null,
    sectorTimes: null,
    sectorPoints,
    pitLane,
    pitLoss: null,
    stops,
    clock: [],
    laps: lapRows,
    trackStatus,
    weather,
    radio: [],
    raceControl,
  };

  // Compute lap ends/times for telemetry
  const lapEnds = {};
  const lapTimesMap = {};
  for (const lap of laps) {
    const n = String(lap.driver_number);
    if (!lap.date_start) continue;
    const dur = lap.duration_sector_1 != null && lap.duration_sector_2 != null && lap.duration_sector_3 != null
      ? (lap.duration_sector_1 + lap.duration_sector_2 + lap.duration_sector_3) * 1000 : null;
    const lapStart = Date.parse(lap.date_start) - startUtc;
    if (dur) {
      (lapEnds[n] ??= {})[lap.lap_number] = lapStart + dur;
      (lapTimesMap[n] ??= {})[lap.lap_number] = dur;
    }
  }

  return {
    replay,
    pos,
    startUtc,
    offsetMs,
    lapEnds,
    lapTimes: lapTimesMap,
    finish: map?.source === 'multiviewer' ? [map.x[0], map.y[0]] : null,
  };
}

// --- Public API (mirrors replay.js exports) ----------------------------------

export function getOpenF1Replay(sessionKey) {
  return cached(`openf1:replay:v1:${sessionKey}`, DAY, async () => (await loadOpenF1Session(sessionKey)).replay);
}

export async function getOpenF1LapTelemetry(sessionKey, driver, lap) {
  if (!/^\d{1,2}$/.test(driver) || !(lap > 0)) throw Object.assign(new Error('Invalid driver or lap'), { status: 400 });
  return cached(`openf1:lapTel:v1:${sessionKey}:${driver}:${lap}`, DAY, async () => {
    const session = await loadOpenF1Session(sessionKey);
    const carData = await getOpenF1CarData(sessionKey, driver);

    const endT = session.lapEnds[driver]?.[lap];
    const ms = session.lapTimes[driver]?.[lap];
    const startGuess = session.lapEnds[driver]?.[lap - 1] ?? (ms ? endT - ms : null);
    if (!endT || !startGuess) throw Object.assign(new Error('No data for that lap'), { status: 404 });

    // Build car telemetry arrays
    const car = { t: [], speed: [], rpm: [], gear: [], throttle: [], brake: [], drs: [] };
    for (const c of carData) {
      const t = Date.parse(c.date) - session.startUtc;
      car.t.push(t);
      car.speed.push(c.speed ?? 0);
      car.rpm.push(c.rpm ?? 0);
      car.gear.push(c.n_gear ?? 0);
      car.throttle.push(Math.min(100, Math.max(0, c.throttle ?? 0)));
      car.brake.push(c.brake > 0 ? 1 : 0);
      car.drs.push(c.drs ?? 0);
    }
    const carTyped = {
      t: Float64Array.from(car.t),
      speed: Int16Array.from(car.speed),
    };

    const cols = { t: [], d: [], speed: [], throttle: [], brake: [], gear: [], rpm: [], drs: [], x: [], y: [] };
    let d = 0;
    let prevT = null;
    let prevV = null;
    for (let i = 0; i < car.t.length; i++) {
      if (car.t[i] < startGuess || car.t[i] > endT) continue;
      const v = car.speed[i];
      if (prevT != null) d += (((v + prevV) / 2) / 3.6) * ((car.t[i] - prevT) / 1000);
      prevT = car.t[i];
      prevV = v;
      const p = positionAt(session.pos[driver], car.t[i], 2000);
      cols.t.push(Math.round(car.t[i] - startGuess));
      cols.d.push(Math.round(d));
      cols.speed.push(v);
      cols.throttle.push(car.throttle[i]);
      cols.brake.push(car.brake[i]);
      cols.gear.push(car.gear[i]);
      cols.rpm.push(car.rpm[i]);
      cols.drs.push(car.drs[i]);
      cols.x.push(p ? Math.round(p[0]) : null);
      cols.y.push(p ? Math.round(p[1]) : null);
    }
    return { driver, lap, lapMs: ms ?? Math.round(endT - startGuess), ...cols };
  });
}

export async function getOpenF1CarTrace(sessionKey, driver) {
  if (!/^\d{1,2}$/.test(driver)) throw Object.assign(new Error('Invalid driver'), { status: 400 });
  return cached(`openf1:carTrace:v1:${sessionKey}:${driver}`, DAY, async () => {
    const session = await loadOpenF1Session(sessionKey);
    const carData = await getOpenF1CarData(sessionKey, driver);
    if (!carData.length) throw Object.assign(new Error('No telemetry for that driver'), { status: 404 });

    const cols = { t: [], speed: [], throttle: [], brake: [], gear: [], rpm: [], drs: [] };
    let next = -Infinity;
    for (const c of carData) {
      const t = Date.parse(c.date) - session.startUtc - session.offsetMs;
      if (t < 0 || t < next) continue;
      next = t + STEP_MS;
      cols.t.push(Math.round(t));
      cols.speed.push(c.speed ?? 0);
      cols.throttle.push(Math.min(100, Math.max(0, c.throttle ?? 0)));
      cols.brake.push(c.brake > 0 ? 1 : 0);
      cols.gear.push(c.n_gear ?? 0);
      cols.rpm.push(c.rpm ?? 0);
      cols.drs.push(c.drs ?? 0);
    }
    return cols;
  });
}
