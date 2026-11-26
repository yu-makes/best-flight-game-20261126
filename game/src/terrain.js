// The valley itself: an analytic heightfield (so the flight model and the renderer always
// agree on where the ground is), the river carved along its floor, a flattened strip for
// the home runway, and the deterministic placement of trees, houses and clouds.
import { WORLD } from './config.js';
import { createRandom, fbmNoise, quadTint, valueNoise } from './random.js';

/** The valley floor's centre line: a gentle S-curve the river and the ring course follow. */
export function valleyCentreX(z) {
  return 300 * Math.sin(z * 0.0009) + 120 * Math.sin(z * 0.0023 + 1.7);
}

/** The river runs down the middle of the valley floor. */
export function riverCentreX(z) {
  return valleyCentreX(z);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** The home runway: a north-south strip on the flat floor at the valley's south end. */
export const RUNWAY = {
  x: valleyCentreX(1050) + 135,
  z: 1050,
  heading: 0, // land flying north, toward -z
  length: 280,
  width: 26,
  height: 34,
};

/** Raw ground height before the river channel and the runway pad are blended in. */
function baseHeight(x, z) {
  const offValley = Math.abs(x - valleyCentreX(z));
  const side = smoothstep(170, 950, offValley);
  let height = 34 + 360 * Math.pow(side, 1.6);
  height += (fbmNoise(x + 900, z - 400) - 0.5) * (10 + 200 * side);
  const rim = Math.max(Math.abs(x), Math.abs(z) * 0.8);
  height += smoothstep(1150, 1500, rim) * 240;
  height += valueNoise(x, z, 90) * 5;
  return height;
}

/** Blend a height toward a target inside a rectangle (with a soft margin), in runway-local axes. */
function flattenTo(height, x, z, cx, cz, halfLength, halfWidth, margin, target) {
  const dx = Math.abs(x - cx);
  const dz = Math.abs(z - cz);
  const outside = Math.max(dx - halfWidth, dz - halfLength);
  if (outside >= margin) return height;
  const t = outside <= 0 ? 1 : 1 - smoothstep(0, margin, outside);
  return height + (target - height) * t;
}

/** The river's bed height: a smooth longitudinal profile the channel is carved down to. */
export function channelFloor(z) {
  return 25 + 2.5 * Math.sin(z * 0.0007 + 1.0);
}

/** Ground height at (x, z): base hills, the river's carved channel, then the runway pad. */
export function heightAt(x, z) {
  let height = baseHeight(x, z);
  const riverDistance = Math.abs(x - riverCentreX(z));
  if (riverDistance < 190) {
    const bed = channelFloor(z) - 1.5;
    const t = 1 - smoothstep(55, 190, riverDistance);
    height = height + (bed - height) * t * 0.97;
  }
  height = flattenTo(height, x, z, RUNWAY.x, RUNWAY.z, RUNWAY.length / 2, RUNWAY.width / 2, 55, RUNWAY.height);
  return height;
}

/** Surface colour for a point of given height and slope (0 = flat, 1 = cliff), with tint jitter. */
export function colourAt(x, z, height, slope) {
  const tint = quadTint(x, z);
  let colour;
  if (height < WORLD.waterLevel + 1.2) colour = [203, 185, 138]; // sand along the water
  else if (slope > 0.78) colour = [141, 132, 118]; // exposed rock on the steepest faces
  else if (height > 640) colour = [244, 247, 245]; // snow
  else if (height > 520) colour = [167, 157, 135]; // scree
  else if (height > 210) colour = [52, 116, 42]; // high forest
  else {
    const meadow = valueNoise(x * 1.7, z * 1.7, 130);
    colour = meadow > 0.55 ? [114, 172, 64] : [82, 150, 56]; // meadow / grass patchwork
  }
  const shade = 1 - slope * 0.25;
  const r = Math.min(255, Math.round(colour[0] * tint * shade));
  const g = Math.min(255, Math.round(colour[1] * tint * shade));
  const b = Math.min(255, Math.round(colour[2] * tint * shade));
  return `rgb(${r},${g},${b})`;
}

/** Deterministic scenery: trees on gentle green slopes, a village by the river with its church, high clouds. */
export function createScenery(seed) {
  const random = createRandom(seed ^ 0x51ab3);
  const trees = [];
  while (trees.length < 300) {
    const x = (random() * 2 - 1) * 1420;
    const z = (random() * 2 - 1) * 1420;
    const height = heightAt(x, z);
    if (height < WORLD.waterLevel + 3 || height > 300) continue;
    if (Math.abs(x - RUNWAY.x) < 60 && Math.abs(z - RUNWAY.z) < 220) continue;
    const slope = Math.abs(heightAt(x + 6, z) - height) + Math.abs(heightAt(x, z + 6) - height);
    if (slope > 7) continue;
    trees.push({ x, z, y: height, size: 7 + random() * 6 });
  }
  const houses = [];
  const villageX = riverCentreX(-260) + 95;
  const villageZ = -260;
  // The village church stands at the near edge of the village, clear of the houses:
  // its tower is the landmark a pilot picks out on the return leg.
  const church = { x: riverCentreX(-260) + 78, z: -218, rot: 0.35 };
  church.y = heightAt(church.x, church.z);
  const wallTones = ['#e8dcc3', '#dfc9a8', '#e3e0d5', '#d9b48c', '#efe6d0'];
  const roofTones = ['#9c4a32', '#7a4a35', '#a8573c', '#6e4433'];
  for (let i = 0; i < 16; i += 1) {
    const x = villageX + (random() * 2 - 1) * 120;
    const z = villageZ + (random() * 2 - 1) * 150;
    if (Math.hypot(x - church.x, z - church.z) < 30) continue; // keep the church clear
    houses.push({
      x, z, y: heightAt(x, z),
      rot: random() * Math.PI,
      width: 10 + random() * 7, depth: 8 + random() * 6, height: 5 + random() * 3,
      wall: wallTones[i % wallTones.length], roof: roofTones[i % roofTones.length],
    });
  }
  for (let i = 0; i < 7; i += 1) {
    const z = -900 + i * 300 + random() * 80;
    const x = riverCentreX(z) - 120 - random() * 90;
    houses.push({
      x, z, y: heightAt(x, z),
      rot: random() * Math.PI,
      width: 11 + random() * 6, depth: 9 + random() * 5, height: 5 + random() * 2.5,
      wall: wallTones[(i + 2) % wallTones.length], roof: roofTones[(i + 1) % roofTones.length],
    });
  }
  const clouds = [];
  for (let i = 0; i < 16; i += 1) {
    clouds.push({
      x: (random() * 2 - 1) * 1700,
      z: (random() * 2 - 1) * 1700,
      y: 470 + random() * 170,
      size: 60 + random() * 80,
      drift: 1.2 + random() * 1.6,
    });
  }
  return { trees, houses, clouds, church };
}
