// The parts of a 2026 Formula 1 car, for the interactive anatomy page. Figures
// follow the 2026 FIA technical regulations; each team's car differs in detail.

export type System = "aero" | "power" | "chassis" | "wheels";

export const SYSTEMS: { id: System; name: string; colour: string }[] = [
  { id: "aero", name: "Aerodynamics", colour: "var(--series-1)" },
  { id: "power", name: "Power unit", colour: "var(--series-2)" },
  { id: "chassis", name: "Chassis & safety", colour: "var(--series-3)" },
  { id: "wheels", name: "Tyres & brakes", colour: "var(--series-4)" },
];

export type Part = {
  id: string;
  system: System;
  name: string;
  what: string;
  new2026: string;
  stat?: { label: string; value: string };
  /** Where its number sits on the drawing (side view, 1000 × 380). */
  at: [number, number];
  /** Hidden under the bodywork: shown in the X-ray view. */
  inside?: boolean;
};

export const PARTS: Part[] = [
  {
    id: "frontWing",
    system: "aero",
    name: "Front wing",
    what: "The first thing to meet the air. It makes downforce on the front axle and guides the airflow around the front tyres and down the car.",
    new2026: "Its flaps now move: closed in corners for grip, opened on straights to cut drag. This active aero replaces DRS.",
    stat: { label: "Modes", value: "Corner · Straight" },
    at: [92, 300],
  },
  {
    id: "nose",
    system: "chassis",
    name: "Nose & crash structure",
    what: "A hollow carbon structure that crushes in a controlled way to absorb the energy of a frontal impact before it reaches the driver.",
    new2026: "A two-stage design, so it still protects the driver in a second impact if the first one tears part of it away.",
    at: [112, 252],
  },
  {
    id: "frontSuspension",
    system: "chassis",
    name: "Front suspension",
    what: "Carbon wishbones and a push- or pull-rod link the wheel to springs and dampers inside the chassis. It carries tonnes of downforce while keeping the car at the right height.",
    new2026: "Cars run higher and on a flatter floor, so the suspension no longer has to keep the car pinned to the ground as stiffly.",
    at: [250, 236],
  },
  {
    id: "survivalCell",
    system: "chassis",
    name: "Survival cell",
    what: "The carbon-fibre monocoque the driver sits in. Everything else bolts onto it, and it must pass the FIA's crash and load tests.",
    new2026: "Stronger roll hoop and side protection, on a car that is shorter and narrower overall.",
    stat: { label: "Material", value: "Carbon fibre" },
    at: [330, 222],
  },
  {
    id: "halo",
    system: "chassis",
    name: "Halo",
    what: "A titanium hoop over the cockpit that shields the driver's head from debris, wheels and other cars. It has saved several drivers since 2018.",
    new2026: "Unchanged in idea; it remains mandatory on every car.",
    stat: { label: "Load test", value: "125 kN (≈12 tonnes)" },
    at: [470, 140],
  },
  {
    id: "steering",
    system: "chassis",
    name: "Steering wheel",
    what: "A small computer with buttons, dials and a screen: brake balance, engine and energy settings, radio, pit limiter, and the clutch and gear paddles behind it.",
    new2026: "Drivers manage much more electric energy, and press a button to use Overtake Mode when they are close to the car ahead.",
    at: [412, 196],
  },
  {
    id: "fuel",
    system: "power",
    name: "Fuel cell",
    what: "A puncture-resistant rubber bag inside the survival cell, right behind the driver, holding all the fuel for the race.",
    new2026: "The fuel is 100% sustainable: made without new fossil carbon.",
    stat: { label: "Fuel", value: "100% sustainable" },
    at: [515, 230],
    inside: true,
  },
  {
    id: "engine",
    system: "power",
    name: "Engine (V6 turbo)",
    what: "A 1.6-litre V6 with a turbocharger, mounted behind the driver. It is part of the car's structure: the rear of the car bolts onto it.",
    new2026: "It now makes only about half of the car's power. The complex MGU-H (which recovered energy from the turbo) is gone.",
    stat: { label: "Share of power", value: "≈ 50%" },
    at: [625, 220],
    inside: true,
  },
  {
    id: "mguk",
    system: "power",
    name: "MGU-K (electric motor)",
    what: "An electric motor-generator connected to the engine. It recovers energy under braking and gives it back as extra power on the way out of corners.",
    new2026: "Nearly three times as powerful as before, so electric power is now about half of the total.",
    stat: { label: "Power", value: "350 kW" },
    at: [600, 268],
    inside: true,
  },
  {
    id: "battery",
    system: "power",
    name: "Battery (energy store)",
    what: "Lithium-ion cells under the fuel cell store the recovered energy. How and where it is spent around a lap is a big part of race strategy.",
    new2026: "It cycles far more energy per lap, so drivers lift off before some corners to recharge (\"lift and coast\").",
    at: [500, 282],
    inside: true,
  },
  {
    id: "cooling",
    system: "power",
    name: "Sidepods & radiators",
    what: "Inlets on the sides feed radiators that cool the engine, battery and gearbox oil, while the sidepod shape steers air towards the rear of the car.",
    new2026: "The electric parts need more cooling, so teams balance bigger radiators against a slim, low-drag shape.",
    at: [560, 232],
  },
  {
    id: "floor",
    system: "aero",
    name: "Floor",
    what: "The biggest source of downforce. Air sped up underneath the car creates low pressure that sucks it down onto the track.",
    new2026: "A flatter floor with less ground effect: less bouncing (\"porpoising\"), and cars can follow each other more closely.",
    at: [480, 306],
  },
  {
    id: "diffuser",
    system: "aero",
    name: "Diffuser",
    what: "The upswept tunnel at the back of the floor. It slows the air from under the car smoothly, which keeps the floor working.",
    new2026: "Smaller, as part of the move to less downforce and much less drag.",
    at: [716, 304],
  },
  {
    id: "rearWing",
    system: "aero",
    name: "Rear wing",
    what: "Makes downforce on the rear axle for traction and stability in corners.",
    new2026: "Active aero: the flaps open on straights for top speed and close for corners. There is no DRS any more.",
    stat: { label: "Modes", value: "Corner · Straight" },
    at: [846, 196],
  },
  {
    id: "gearbox",
    system: "power",
    name: "Gearbox",
    what: "Eight forward gears with seamless shifts in milliseconds. The rear suspension and rear wing are mounted on its casing.",
    new2026: "Still eight gears, packaged in a shorter car.",
    stat: { label: "Gears", value: "8 + reverse" },
    at: [730, 232],
    inside: true,
  },
  {
    id: "rearSuspension",
    system: "chassis",
    name: "Rear suspension",
    what: "Wishbones and rods from the gearbox to the rear wheels. It puts the power down and carries the load from the rear wing and diffuser.",
    new2026: "Tuned for cars that are lighter and run higher than before.",
    at: [790, 244],
  },
  {
    id: "brakes",
    system: "wheels",
    name: "Brakes",
    what: "Carbon discs and pads that work at around 1,000 °C. At the rear, brake-by-wire blends the brakes with the electric motor's energy recovery.",
    new2026: "With far more energy recovered under braking, the brake-by-wire system has a bigger job.",
    stat: { label: "Disc temperature", value: "≈ 1,000 °C" },
    at: [210, 268],
  },
  {
    id: "tyres",
    system: "wheels",
    name: "Tyres",
    what: "Pirelli tyres on 18-inch wheels: slicks in several compounds for the dry, intermediates and full wets for the rain.",
    new2026: "Narrower than before (about 25 mm at the front and 30 mm at the rear), to save weight and drag.",
    stat: { label: "Wheels", value: "18-inch" },
    at: [760, 330],
  },
];

export const KEY_FIGURES: { label: string; value: string; note: string }[] = [
  { label: "Minimum weight", value: "768 kg", note: "30 kg lighter than 2025" },
  { label: "Wheelbase", value: "≤ 3,400 mm", note: "200 mm shorter" },
  { label: "Width", value: "1,900 mm", note: "100 mm narrower" },
  { label: "Power", value: "≈ 50 : 50", note: "combustion : electric" },
  { label: "Fuel", value: "100%", note: "sustainable" },
];
