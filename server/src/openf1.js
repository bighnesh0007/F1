// OpenF1 (api.openf1.org) as an alternative data source for session lists and
// replay data, used when F1's static archive is unavailable.
import { cached, fetchText, MINUTE, HOUR, DAY } from './http.js';

const BASE = 'https://api.openf1.org/v1';

async function fetchJson(endpoint, retries = 5) {
  for (let attempt = 0; ; attempt++) {
    try {
      const text = await fetchText(`${BASE}${endpoint}`, { timeoutMs: 60_000 });
      return JSON.parse(text);
    } catch (err) {
      if (err.status === 429 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
        continue;
      }
      throw err;
    }
  }
}

// --- Session index (drop-in replacement for f1static.getArchivedSessions) ----

export async function getOpenF1Sessions(year) {
  const current = Number(year) >= new Date().getUTCFullYear();
  return cached(`openf1:sessions:${year}`, current ? 10 * MINUTE : DAY, async () => {
    const all = await fetchJson(`/sessions?year=${year}`);
    const now = Date.now();
    // Group by meeting, skip pre-season testing
    const meetings = new Map();
    for (const s of all) {
      if (s.session_type === 'Practice' && /day\s*\d/i.test(s.session_name)) continue;
      meetings.set(s.meeting_key, [...(meetings.get(s.meeting_key) ?? []), s]);
    }
    const sessions = [];
    for (const [, list] of meetings) {
      const first = list[0];
      for (const s of list) {
        if (!s.date_end || Date.parse(s.date_end) + 30 * MINUTE > now) continue;
        sessions.push({
          key: s.session_key,
          name: s.session_name,
          type: s.session_type,
          path: `openf1:${s.session_key}`,
          start: s.date_start,
          end: s.date_end,
          meeting: first.country_name ? `${first.country_name} Grand Prix` : first.location,
          location: first.location ?? first.circuit_short_name,
          country: first.country_name ?? first.country_code,
          circuitKey: first.circuit_key,
        });
      }
    }
    return sessions.sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  });
}

// --- Driver list -------------------------------------------------------------

export async function getOpenF1Drivers(sessionKey) {
  const list = await fetchJson(`/drivers?session_key=${sessionKey}`);
  const out = {};
  for (const d of list) {
    const n = String(d.driver_number);
    out[n] = {
      number: n,
      tla: d.name_acronym,
      firstName: d.full_name?.split(' ')[0],
      lastName: d.full_name?.split(' ').slice(1).join(' '),
      fullName: d.full_name,
      team: d.team_name,
      teamColour: d.team_colour,
      headshot: d.headshot_url ?? null,
      line: d.line ?? 99,
    };
  }
  return out;
}

// --- Positions ---------------------------------------------------------------

export async function getOpenF1Positions(sessionKey, numbers, dateStart, dateEnd) {
  // Filter by session time range — OpenF1 returns the entire meeting's data otherwise.
  const dateFilter = dateStart && dateEnd
    ? `&date>=${encodeURIComponent(dateStart)}&date<=${encodeURIComponent(dateEnd)}`
    : '';
  // Fetch per driver in batches of 4 to stay under rate limits.
  const BATCH = 4;
  const results = [];
  for (let i = 0; i < numbers.length; i += BATCH) {
    const batch = numbers.slice(i, i + BATCH);
    results.push(...await Promise.all(batch.map((n) =>
      fetchJson(`/location?session_key=${sessionKey}&driver_number=${n}${dateFilter}`).then((data) => ({ n, data })).catch(() => ({ n, data: [] }))
    )));
    if (i + BATCH < numbers.length) await new Promise((r) => setTimeout(r, 500));
  }

  let startUtc = null;
  for (const { data } of results) {
    if (data.length) { startUtc = Date.parse(data[0].date); break; }
  }
  if (!startUtc) return { pos: {}, startUtc: null };

  const pos = {};
  for (const { n, data } of results) {
    const t = [], x = [], y = [];
    for (const p of data) {
      t.push(Date.parse(p.date) - startUtc);
      x.push(p.x ?? NaN);
      y.push(p.y ?? NaN);
    }
    pos[n] = { t: Float64Array.from(t), x: Float32Array.from(x), y: Float32Array.from(y) };
  }
  return { pos, startUtc };
}

// --- Timing data (laps, intervals) -------------------------------------------

export async function getOpenF1Laps(sessionKey) {
  return fetchJson(`/laps?session_key=${sessionKey}`);
}

export async function getOpenF1Intervals(sessionKey) {
  return fetchJson(`/intervals?session_key=${sessionKey}`);
}

export async function getOpenF1Stints(sessionKey) {
  return fetchJson(`/stints?session_key=${sessionKey}`);
}

export async function getOpenF1Pit(sessionKey) {
  return fetchJson(`/pit?session_key=${sessionKey}`);
}

export async function getOpenF1RaceControl(sessionKey) {
  return fetchJson(`/race_control?session_key=${sessionKey}`);
}

export async function getOpenF1Weather(sessionKey) {
  return fetchJson(`/weather?session_key=${sessionKey}`);
}

export async function getOpenF1RacePositions(sessionKey) {
  return fetchJson(`/position?session_key=${sessionKey}`);
}

export async function getOpenF1CarData(sessionKey, driverNumber) {
  return fetchJson(`/car_data?session_key=${sessionKey}&driver_number=${driverNumber}`);
}

export async function getOpenF1Session(sessionKey) {
  const list = await fetchJson(`/sessions?session_key=${sessionKey}`);
  return list[0] ?? null;
}
