// The aircraft: a little high-wing propeller tourer built from flat-shaded polygons in
// plane-local coordinates (x starboard, y up, z aft), transformed by the flight state each
// frame. Cream fuselage, red wing and tail, a glass cabin, spinning propeller with a blur
// disc, fixed landing gear and wingtip navigation lights.
import { cross, dot, normalise, rotateAroundAxis, shade } from './render3d.js';
import { forwardVector } from './flight.js';

const CREAM = [238, 228, 200];
const RED = [178, 44, 38];
const DARK = [38, 40, 46];
const GLASS = [70, 110, 140];
const METAL = [150, 152, 156];

/** Fuselage cross-sections from nose to tail: [z, halfWidth, top, bottom]. */
const SECTIONS = [
  [-4.3, 0.5, 0.42, -0.42],
  [-2.6, 0.72, 0.72, -0.58],
  [0.2, 0.78, 0.86, -0.62],
  [2.4, 0.55, 0.62, -0.4],
  [4.7, 0.2, 0.3, -0.12],
];

function sectionCorners([z, halfWidth, top, bottom]) {
  return [
    { x: -halfWidth, y: top, z }, { x: halfWidth, y: top, z },
    { x: halfWidth, y: bottom, z }, { x: -halfWidth, y: bottom, z },
  ];
}

/** Build the static airframe faces once: fuselage shell, wing, tail, gear and details. */
function buildAirframe() {
  const faces = [];
  const rings = SECTIONS.map(sectionCorners);
  for (let s = 0; s < rings.length - 1; s += 1) {
    for (let side = 0; side < 4; side += 1) {
      const a = rings[s][side];
      const b = rings[s][(side + 1) % 4];
      const c = rings[s + 1][(side + 1) % 4];
      const d = rings[s + 1][side];
      faces.push({ pts: [a, b, c, d], colour: side === 0 ? RED : CREAM });
    }
  }
  // Nose cap and tail cap.
  faces.push({ pts: rings[0], colour: METAL });
  faces.push({ pts: [...rings[rings.length - 1]].reverse(), colour: CREAM });
  // Cabin glass: a sloped pane over the mid fuselage.
  faces.push({
    pts: [{ x: -0.62, y: 0.88, z: -1.9 }, { x: 0.62, y: 0.88, z: -1.9 }, { x: 0.58, y: 0.8, z: -0.5 }, { x: -0.58, y: 0.8, z: -0.5 }],
    colour: GLASS,
  });
  // The sun's glint on the canopy: a bright pane laid just over the glass on the
  // sunward half, drawn unshaded so it flashes even in a still frame.
  faces.push({
    pts: [{ x: -0.6, y: 0.905, z: -1.86 }, { x: -0.08, y: 0.905, z: -1.86 }, { x: -0.08, y: 0.845, z: -0.95 }, { x: -0.58, y: 0.85, z: -0.95 }],
    colour: [216, 236, 246], glow: true,
  });
  // Main wing (high, slight chord) with red tips, and the tailplane.
  faces.push({ pts: [{ x: -5.6, y: 0.92, z: -1.6 }, { x: 5.6, y: 0.92, z: -1.6 }, { x: 5.6, y: 0.92, z: 0.6 }, { x: -5.6, y: 0.92, z: 0.6 }], colour: CREAM });
  faces.push({ pts: [{ x: -5.6, y: 0.86, z: -1.6 }, { x: -4.7, y: 0.86, z: -1.6 }, { x: -4.7, y: 0.86, z: 0.6 }, { x: -5.6, y: 0.86, z: 0.6 }], colour: RED });
  faces.push({ pts: [{ x: 4.7, y: 0.86, z: -1.6 }, { x: 5.6, y: 0.86, z: -1.6 }, { x: 5.6, y: 0.86, z: 0.6 }, { x: 4.7, y: 0.86, z: 0.6 }], colour: RED });
  faces.push({ pts: [{ x: -2.3, y: 0.42, z: 3.9 }, { x: 2.3, y: 0.42, z: 3.9 }, { x: 2.3, y: 0.42, z: 4.9 }, { x: -2.3, y: 0.42, z: 4.9 }], colour: RED });
  // Vertical fin.
  faces.push({
    pts: [{ x: 0, y: 0.5, z: 3.4 }, { x: 0, y: 1.95, z: 4.35 }, { x: 0, y: 1.8, z: 4.95 }, { x: 0, y: 0.42, z: 4.95 }],
    colour: RED, thin: true,
  });
  // Fixed gear: two struts, two wheels, a tail wheel.
  for (const side of [-1, 1]) {
    faces.push({ pts: [{ x: side * 0.5, y: -0.55, z: -0.7 }, { x: side * 1.05, y: -1.25, z: -0.7 }, { x: side * 1.05, y: -1.25, z: -0.35 }, { x: side * 0.5, y: -0.55, z: -0.35 }], colour: METAL });
    faces.push({ pts: [{ x: side * 1.05 - 0.16, y: -1.62, z: -0.95 }, { x: side * 1.05 + 0.16, y: -1.62, z: -0.95 }, { x: side * 1.05 + 0.16, y: -1.05, z: -0.95 }, { x: side * 1.05 - 0.16, y: -1.05, z: -0.95 }], colour: DARK });
  }
  // Wingtip navigation lights: port red, starboard green, drawn unshaded and bright.
  faces.push({ pts: [{ x: -5.65, y: 0.9, z: -0.5 }, { x: -5.35, y: 0.9, z: -0.5 }, { x: -5.35, y: 0.9, z: -0.2 }, { x: -5.65, y: 0.9, z: -0.2 }], colour: [255, 60, 50], glow: true });
  faces.push({ pts: [{ x: 5.35, y: 0.9, z: -0.5 }, { x: 5.65, y: 0.9, z: -0.5 }, { x: 5.65, y: 0.9, z: -0.2 }, { x: 5.35, y: 0.9, z: -0.2 }], colour: [60, 255, 120], glow: true });
  return faces;
}

const AIRFRAME = buildAirframe();

/** The plane's attitude basis: right and up vectors after heading, pitch and roll. */
export function attitudeBasis(flight) {
  const fwd = forwardVector(flight);
  let right = normalise(cross(fwd, { x: 0, y: 1, z: 0 }));
  if (Math.hypot(right.x, right.y, right.z) < 0.01) right = { x: 1, y: 0, z: 0 };
  let up = cross(right, fwd);
  right = rotateAroundAxis(right, fwd, flight.roll);
  up = rotateAroundAxis(up, fwd, flight.roll);
  return { fwd, right, up };
}

function toWorld(flight, basis, local) {
  return {
    x: flight.pos.x + basis.right.x * local.x + basis.up.x * local.y - basis.fwd.x * local.z,
    y: flight.pos.y + basis.right.y * local.x + basis.up.y * local.y - basis.fwd.y * local.z,
    z: flight.pos.z + basis.right.z * local.x + basis.up.z * local.y - basis.fwd.z * local.z,
  };
}

const SUN = normalise({ x: -0.55, y: 0.24, z: -0.42 });

/** The dusk tint laid over the airframe's colours: warm highlights, cooled shadows. */
const DUSK_TINT = [1.04, 0.86, 0.68];

/** Queue every aircraft polygon into the renderer, flat-shaded against the sun. */
export function drawAircraft(renderer, flight) {
  const basis = attitudeBasis(flight);
  for (const face of AIRFRAME) {
    const world = face.pts.map((p) => toWorld(flight, basis, p));
    if (face.glow) {
      renderer.addPolygon(world, shade(face.colour, 1.3));
      continue;
    }
    const normal = normalise(cross(
      { x: world[1].x - world[0].x, y: world[1].y - world[0].y, z: world[1].z - world[0].z },
      { x: world[2].x - world[0].x, y: world[2].y - world[0].y, z: world[2].z - world[0].z },
    ));
    const light = 0.62 + 0.5 * Math.abs(dot(normal, SUN));
    const tinted = face.colour.map((value, i) => value * DUSK_TINT[i]);
    renderer.addPolygon(world, shade(tinted, light));
  }
  drawPropeller(renderer, flight, basis);
}

/** The propeller: blades that fade as it spins up, a spinner, and a translucent blur disc. */
function drawPropeller(renderer, flight, basis) {
  const hub = { x: 0, y: 0, z: -4.55 };
  const angle = flight.propAngle;
  // How fast the prop is turning: throttle, plus windmilling from the airflow.
  const rpm = Math.min(1, flight.throttle + flight.speed / 220);
  for (const flip of [0, Math.PI]) {
    const a = angle + flip;
    const tip = { x: Math.cos(a) * 1.85, y: Math.sin(a) * 1.85, z: -4.55 };
    const baseA = { x: Math.cos(a + 1.35) * 0.34, y: Math.sin(a + 1.35) * 0.34, z: -4.55 };
    const baseB = { x: Math.cos(a - 1.35) * 0.34, y: Math.sin(a - 1.35) * 0.34, z: -4.55 };
    renderer.addPolygon([hub, baseA, tip, baseB].map((p) => toWorld(flight, basis, p)), shade(DARK, 1), 1 - 0.3 * rpm);
  }
  // Two nested blur discs sell the spin; parked with the engine off they all but vanish.
  const disc = (radius, z, alpha) => {
    const points = [];
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      points.push(toWorld(flight, basis, { x: Math.cos(a) * radius, y: Math.sin(a) * radius, z }));
    }
    renderer.addPolygon(points, 'rgb(226,208,194)', alpha);
  };
  disc(1.85, -4.62, 0.04 + 0.18 * rpm);
  disc(1.3, -4.58, 0.03 + 0.1 * rpm);
}
