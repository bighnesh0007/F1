// Cars for the lap simulator and the wind tunnel. Teams never publish these numbers,
// so they are rounded public estimates: enough to show how mass, power, grip, downforce
// and drag shape a lap, not to predict a real team's lap time.

export type CarSpec = {
  id: string;
  name: string;
  short: string;
  blurb: string;
  /** Minimum weight with the driver, without fuel (kg). */
  mass: number;
  /** Combustion engine power (kW). */
  ice: number;
  /** Naturally aspirated engines lose power in thin air; turbo engines mostly don't. */
  aspiration: "turbo" | "na";
  /** Electric power (kW), the usable battery window and the most it may recover per lap (MJ). */
  ers?: { power: number; store: number; recover: number; taper?: [number, number]; overtakeTaper?: [number, number] };
  /** Downforce and drag as coefficient × frontal area (m²), with wings closed. */
  clA: number;
  cdA: number;
  /** The low-drag setting on straights, if the car has one. */
  lowDrag?: { label: string; clA: number; cdA: number; zones: "all" | number };
  /** Peak tyre friction coefficient on a dry track. */
  grip: number;
  /** Top speed in the tallest gear (km/h) and the number of gears. */
  vTop: number;
  gears: number;
  /** Share of the downforce on the front axle. */
  frontShare: number;
  maxFuel: number;
};

export const CARS: CarSpec[] = [
  {
    id: "f1-2027",
    name: "2027 F1 car",
    short: "2027",
    blurb: "Year two of the active-aero era: teams have found more downforce and better energy use.",
    mass: 768,
    ice: 400,
    aspiration: "turbo",
    ers: { power: 350, store: 4, recover: 8.5, taper: [290, 355], overtakeTaper: [337, 355] },
    clA: 5.1,
    cdA: 1.12,
    lowDrag: { label: "Straight mode", clA: 2.6, cdA: 0.68, zones: "all" },
    grip: 1.8,
    vTop: 362,
    gears: 8,
    frontShare: 0.42,
    maxFuel: 70,
  },
  {
    id: "f1-2026",
    name: "2026 F1 car",
    short: "2026",
    blurb: "The first active-aero car: lighter and smaller, with half its power from the battery.",
    mass: 768,
    ice: 400,
    aspiration: "turbo",
    ers: { power: 350, store: 4, recover: 8.5, taper: [290, 355], overtakeTaper: [337, 355] },
    clA: 4.9,
    cdA: 1.15,
    lowDrag: { label: "Straight mode", clA: 2.5, cdA: 0.7, zones: "all" },
    grip: 1.78,
    vTop: 360,
    gears: 8,
    frontShare: 0.42,
    maxFuel: 70,
  },
  {
    id: "f1-2025",
    name: "2025 F1 car",
    short: "2025",
    blurb: "The last ground-effect car: big downforce, a 1,000 hp hybrid and DRS.",
    mass: 800,
    ice: 630,
    aspiration: "turbo",
    ers: { power: 120, store: 4, recover: 4 },
    clA: 6.2,
    cdA: 1.35,
    lowDrag: { label: "DRS", clA: 5.2, cdA: 1.13, zones: 2 },
    grip: 1.8,
    vTop: 350,
    gears: 8,
    frontShare: 0.43,
    maxFuel: 110,
  },
  {
    id: "f1-2004",
    name: "2004 V10",
    short: "2004",
    blurb: "A screaming 19,000 rpm V10 in a 605 kg car: lap records that stood for years.",
    mass: 605,
    ice: 690,
    aspiration: "na",
    clA: 5.0,
    cdA: 1.2,
    grip: 1.7,
    vTop: 370,
    gears: 7,
    frontShare: 0.42,
    maxFuel: 80,
  },
  {
    id: "f1-1988",
    name: "1988 turbo",
    short: "1988",
    blurb: "Flat floor, manual-era turbo power and much less downforce.",
    mass: 615,
    ice: 485,
    aspiration: "turbo",
    clA: 3.0,
    cdA: 1.1,
    grip: 1.6,
    vTop: 335,
    gears: 6,
    frontShare: 0.4,
    maxFuel: 150,
  },
  {
    id: "f2",
    name: "Formula 2",
    short: "F2",
    blurb: "The last step before F1: one spec car for everyone, 620 hp and DRS.",
    mass: 795,
    ice: 455,
    aspiration: "turbo",
    clA: 4.4,
    cdA: 1.2,
    lowDrag: { label: "DRS", clA: 3.7, cdA: 1.02, zones: 2 },
    grip: 1.7,
    vTop: 335,
    gears: 6,
    frontShare: 0.42,
    maxFuel: 100,
  },
  {
    id: "hypercar",
    name: "Road hypercar",
    short: "Road",
    blurb: "A 1,450 kg, 800 hp road car on track tyres, for scale.",
    mass: 1450,
    ice: 600,
    aspiration: "turbo",
    clA: 0.6,
    cdA: 0.75,
    grip: 1.15,
    vTop: 330,
    gears: 7,
    frontShare: 0.45,
    maxFuel: 60,
  },
];

export const carById = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
