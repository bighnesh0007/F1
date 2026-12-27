// Rules that changed over the years, so the app uses the right words for the
// session being shown (live or replayed).

// The season a session belongs to, from its archive path ("2026/2026-10-11_…/").
export const seasonOfPath = (path?: string | null) => Number(/^(\d{4})\//.exec(path ?? "")?.[1]) || null;

// The current rules, used when a session's season isn't known.
export const CURRENT_SEASON = 2027;

export type OvertakeAid = { name: string; short: string; explain: string };

// Up to 2025 a car within a second of the one ahead could open its rear wing (DRS).
// From 2026 every car uses active aero on the straights, and a car within a second
// gets extra electric power instead ("Overtake Mode").
export function overtakeAid(season?: number | null): OvertakeAid {
  if ((season ?? CURRENT_SEASON) >= 2026) {
    return { name: "Overtake Mode", short: "Overtake Mode", explain: "Within a second of the car ahead at the detection point, the car behind gets extra electric power for the next straight." };
  }
  return { name: "DRS", short: "DRS", explain: "Within a second of the car ahead at the detection point, the car behind can open its rear wing on the next straight." };
}
