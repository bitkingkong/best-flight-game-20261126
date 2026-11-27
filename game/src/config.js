// Merpati flight tuning: every number the flight model, the world and the
// missions share lives here, so the game can be balanced from one file.
(function () {
  'use strict';

  var CONFIG = {
    // World size and layout (meters). The sea is y = 0, the runway sits on a
    // flattened shelf on the home island.
    worldSize: 4200,
    seaLevel: 0,
    runway: {
      centerX: 0, centerZ: 0, headingDeg: 90, // runway 09: heading east (+X)
      length: 700, width: 46, height: 7,
    },
    // Flight model.
    plane: {
      minFlySpeed: 26,      // m/s: below this the wing stops flying
      maxSpeed: 92,         // m/s at full throttle, level flight
      cruiseSpeed: 55,
      accel: 14,            // m/s^2 from the propeller at full throttle
      drag: 0.22,           // quadratic drag factor
      pitchRate: 0.85,      // rad/s at full stick
      rollRate: 1.9,        // rad/s at full stick
      turnFromBank: 0.55,   // how much bank turns the nose (rad/s per rad)
      climbFromPitch: 1.0,
      brake: 22,            // m/s^2 while the air brake is held
      maxFuel: 100,
      fuelBurnCruise: 0.55, // fuel % per second at 70% throttle
      fuelBurnFull: 1.05,   // fuel % per second at 100% throttle
      hardLandingVs: -6.5,  // m/s: harder than this on touchdown is a crash
      crashSpeed: 34,       // m/s into terrain: anything faster is a crash
    },
    // Rings: a rally circuit around the islands, flown in order. Each sits
    // over open water or a low saddle, well clear of the ground beneath it.
    rings: [
      { x: 650,  y: 120, z: -650, r: 30 },
      { x: 1250, y: 140, z: 0,    r: 30 },
      { x: 750,  y: 130, z: 950,  r: 30 },
      { x: -150, y: 150, z: 1250, r: 30 },
      { x: -1100,y: 130, z: 500,  r: 30 },
      { x: -900, y: 140, z: -700, r: 30 },
    ],
    scoring: {
      ring: 100,
      ringTimeBonus: 40,    // extra for a quick ring, scaled by time left
      landing: 500,
      landingSoftBonus: 200,// gentle touchdown bonus
      fuelBonusPerPct: 4,   // points per fuel % left at landing
      crash: 0,
    },
    // Look: one warm late-afternoon palette for sky, sea and land alike.
    palette: {
      sky: 0x8ec3e8,
      horizon: 0xcfe8f5,
      sea: 0x1e6f8e,
      seaDeep: 0x14506b,
      sand: 0xd9c28a,
      grass: 0x5d9a4e,
      forest: 0x2f6b34,
      rock: 0x8a7f72,
      snow: 0xf2f5f7,
      runway: 0x3a3f45,
      ring: 0xffb02e,
      ringDone: 0x37d67a,
      planeBody: 0xff7a1a,
      planeTrim: 0x0e4d6b,
      planeGlass: 0x12283a,
    },
    // Renderer quality: pixel ratio 2 is the sharp default, 1 is the fast one.
    quality: { high: 2, low: 1 },
    // Screenshot staging: ?shot=cover|rings|landing|title places the plane so
    // a still frame already shows the game at its best.
    shots: {
      cover:   { pos: [350, 112, -500],  headingDeg: 63,  throttle: 0.72, ring: 0 },
      rings:   { pos: [1050, 140, -150], headingDeg: 127, throttle: 0.7,  ring: 1 },
      landing: { pos: [-620, 75, 10],    headingDeg: 90,  throttle: 0.34, ring: 6 },
      title:   { pos: [350, 112, -500],  headingDeg: 63,  throttle: 0.72, ring: 0 },
    },
  };

  window.MERPATI_CONFIG = CONFIG;
})();
