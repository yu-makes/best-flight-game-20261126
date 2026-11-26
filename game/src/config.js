// Shared tuning for Valley Wings: world dimensions, flight-model constants, the fixed
// simulation step and the palette the terrain painter works from. Every other module reads
// its numbers here so the game can be rebalanced in one place.

/** The simulation advances in fixed steps of this many seconds, however fast frames arrive. */
export const STEP = 1 / 60;

/** Half-extent of the square world, in metres: the valley runs from -WORLD.size to +WORLD.size. */
export const WORLD = {
  size: 1500,
  /** Terrain grid cell, in metres; the mesh the renderer walks each frame. */
  cell: 50,
  /** Nothing is drawn farther than this from the camera, in metres. */
  viewDistance: 2450,
  /** The river's water level; the heightfield carves its channel down to about here. */
  waterLevel: 26,
};

/** Flight-model tuning: speeds in metres/second, angles in radians unless a name says degrees. */
export const FLIGHT = {
  minSpeed: 0,
  maxSpeed: 95,
  cruiseSpeed: 46,
  /** Below this speed the wing stops holding the plane up and the nose drops. */
  stallSpeed: 24,
  /** Throttle change per second while the throttle keys are held. */
  throttleRate: 0.55,
  /** Engine acceleration at full throttle, before drag and gravity along the flight path. */
  engineAccel: 13,
  /** Quadratic drag coefficient: drag grows with the square of speed. */
  drag: 0.0016,
  /** How hard gravity pulls speed away in a climb (and returns it in a dive). */
  gravityAlongPath: 9.2,
  /** The steepest pitch the controls can hold, up and down. */
  maxPitch: 0.62,
  /** The steepest bank the controls can hold. */
  maxRoll: 1.15,
  /** How quickly pitch and roll answer the controls, per second. */
  pitchResponse: 2.6,
  rollResponse: 3.4,
  /** Vertical speed below which a touchdown counts as gentle, metres/second. */
  gentleSink: 2.6,
  /** Fuel burned per second at full throttle; a sortie carries FUEL.capacity units. */
  fuelBurn: 0.055,
  fuelCapacity: 100,
};

/** The mission: a run of glowing rings through the valley, then a landing on the home runway. */
export const COURSE = {
  ringCount: 8,
  ringRadius: 17,
  /** Points for a ring, scaled by how close to its centre the plane passes. */
  ringPoints: 300,
  /** Points for a gentle, aligned touchdown on the runway. */
  landingPoints: 600,
  /** Starting fuel and the score cost of a rough arrival. */
  roughLandingPenalty: 250,
};

/** Terrain colours by height band; the painter blends between neighbours and shades by slope. */
export const PALETTE = {
  water: '#2e6da8',
  waterEdge: '#7fb2d9',
  sand: '#cbb98a',
  meadow: '#79a84b',
  grass: '#5d9240',
  forest: '#3e7031',
  rock: '#8a8378',
  scree: '#a49a88',
  snow: '#f4f7f5',
  sky: '#0d2b52',
};
