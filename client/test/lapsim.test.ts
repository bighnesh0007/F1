import { describe, expect, it } from "vitest";
import { airDensity, gearFor, lowDragZones, prepareTrack, sampleAt, simulate } from "@/lib/lapsim";
import { CARS, carById } from "@/lib/carSpecs";

// A circle of radius r (metres), as an outline in decimetres.
const circle = (r: number, n = 200) => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    xs.push(Math.cos((i / n) * 2 * Math.PI) * r * 10);
    ys.push(Math.sin((i / n) * 2 * Math.PI) * r * 10);
  }
  return { xs, ys };
};

// Two 1 km straights joined by 100 m hairpins.
const stadium = () => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; x <= 1000; x += 20) {
    xs.push(x * 10);
    ys.push(0);
  }
  for (let a = 1; a < 30; a++) {
    xs.push((1000 + 100 * Math.sin((a / 30) * Math.PI)) * 10);
    ys.push((100 - 100 * Math.cos((a / 30) * Math.PI)) * 10);
  }
  for (let x = 1000; x >= 0; x -= 20) {
    xs.push(x * 10);
    ys.push(2000);
  }
  for (let a = 1; a < 30; a++) {
    xs.push(-100 * Math.sin((a / 30) * Math.PI) * 10);
    ys.push((100 + 100 * Math.cos((a / 30) * Math.PI)) * 10);
  }
  return { xs, ys };
};

describe("lap simulator", () => {
  it("measures a circle's length and curvature", () => {
    const { xs, ys } = circle(200);
    const t = prepareTrack(xs, ys, null, 0.1, 0);
    expect(t.length).toBeGreaterThan(2 * Math.PI * 200 * 0.97);
    expect(t.length).toBeLessThan(2 * Math.PI * 200 * 1.01);
    const k = t.points.map((p) => Math.abs(p.k));
    expect(Math.min(...k)).toBeGreaterThan(1 / 215);
    expect(Math.max(...k)).toBeLessThan(1 / 185);
  });

  it("scales to the official length", () => {
    const { xs, ys } = circle(100);
    expect(prepareTrack(xs, ys, 1000, 0.1, 0).length).toBeCloseTo(1000, 0);
  });

  it("goes round a circle at the grip limit", () => {
    const { xs, ys } = circle(100);
    const car = { ...carById("hypercar"), clA: 0 };
    const r = simulate(prepareTrack(xs, ys, null, 0.1, 0), car);
    // v² / r = μ g with no downforce (grip falls slightly with load, none here).
    expect(r.minKmh / 3.6).toBeGreaterThan(Math.sqrt(car.grip * 9.81 * 95));
    expect(r.topKmh).toBeLessThan(Math.sqrt(car.grip * 9.81 * 105) * 3.6);
  });

  it("brakes, accelerates and uses the low-drag mode on straights", () => {
    const { xs, ys } = stadium();
    const t = prepareTrack(xs, ys, null, 0.1, 0);
    const zones = lowDragZones(t, "all");
    expect(zones.filter(Boolean).length * t.step).toBeGreaterThan(1500);
    expect(lowDragZones(t, 1).filter(Boolean).length).toBeLessThan(zones.filter(Boolean).length);
    const r = simulate(t, carById("f1-2026"));
    expect(r.samples.some((s) => s.phase === "brake")).toBe(true);
    expect(r.samples.some((s) => s.lowDrag)).toBe(true);
    expect(r.topKmh).toBeGreaterThan(r.minKmh + 100);
    expect(r.maxBrakeG).toBeGreaterThan(3);
    // The battery never holds more than its window or recovers more than allowed.
    expect(Math.max(...r.samples.map((s) => s.soc ?? 0))).toBeLessThanOrEqual(4 + 1e-9);
    expect(r.recovered!).toBeLessThanOrEqual(8.5 + 1e-9);
  });

  it("orders the cars sensibly", () => {
    const { xs, ys } = stadium();
    const t = prepareTrack(xs, ys, null, 0.1, 0);
    const times = Object.fromEntries(CARS.map((c) => [c.id, simulate(t, c).lapTime]));
    expect(times["f1-2025"]).toBeLessThan(times["f2"]);
    expect(times["f2"]).toBeLessThan(times["hypercar"]);
    // Fuel, rain and thin air all cost time; a headwind on one straight and tailwind on the other roughly cancel.
    const base = simulate(t, carById("f1-2025"));
    expect(simulate(t, carById("f1-2025"), { fuel: 100 }).lapTime).toBeGreaterThan(base.lapTime);
    expect(simulate(t, carById("f1-2025"), { wet: true }).lapTime).toBeGreaterThan(base.lapTime);
    expect(airDensity(2240)).toBeLessThan(airDensity(0) * 0.8);
    expect(Math.abs(simulate(t, carById("f1-2025"), { wind: { speed: 20, from: 90 } }).lapTime - base.lapTime)).toBeLessThan(1);
  });

  it("interpolates the car's position and picks gears", () => {
    const { xs, ys } = stadium();
    const r = simulate(prepareTrack(xs, ys, null, 0.1, 0), carById("f1-2025"));
    const mid = sampleAt(r, r.lapTime / 2);
    expect(mid.s).toBeGreaterThan(0);
    expect(sampleAt(r, r.lapTime * 1.25).s).toBeCloseTo(sampleAt(r, r.lapTime * 0.25).s, 3);
    const car = carById("f1-2025");
    expect(gearFor(80 / 3.6, car)).toBe(1);
    expect(gearFor(345 / 3.6, car)).toBe(8);
  });
});
