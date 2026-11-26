// The visible world: sky and sun in screen space, then the 3D scene queued into the
// renderer — a prebuilt terrain mesh, the river ribbon, the runway, distant mountain
// silhouettes, trees, houses, drifting clouds and the mission's rings. Geometry that
// never moves is built once in createWorld; only clouds and culling change per frame.
import { WORLD } from './config.js';
import { RUNWAY, channelFloor, colourAt, createScenery, heightAt, riverCentreX } from './terrain.js';
import { latticeHash } from './random.js';
import { normalise, shade } from './render3d.js';

/** The sun's direction, shared with the aircraft shading. */
export const SUN_DIRECTION = normalise({ x: -0.45, y: 0.75, z: -0.4 });

/** Build every static polygon set once: terrain quads, river, runway and mountains. */
export function createWorld(seed) {
  const scenery = createScenery(seed);
  return {
    scenery,
    terrainQuads: buildTerrainQuads(),
    riverQuads: buildRiverQuads(),
    runwayQuads: buildRunwayQuads(),
    mountainFaces: buildMountainFaces(),
  };
}

function buildTerrainQuads() {
  const cell = WORLD.cell;
  const n = Math.floor((WORLD.size * 2) / cell);
  const heights = [];
  for (let j = 0; j <= n; j += 1) {
    heights.push([]);
    for (let i = 0; i <= n; i += 1) {
      heights[j].push(heightAt(-WORLD.size + i * cell, -WORLD.size + j * cell));
    }
  }
  const quads = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const x0 = -WORLD.size + i * cell;
      const z0 = -WORLD.size + j * cell;
      const corners = [
        { x: x0, y: heights[j][i], z: z0 },
        { x: x0 + cell, y: heights[j][i + 1], z: z0 },
        { x: x0 + cell, y: heights[j + 1][i + 1], z: z0 + cell },
        { x: x0, y: heights[j + 1][i], z: z0 + cell },
      ];
      const centreHeight = (corners[0].y + corners[2].y) / 2;
      const gradient = (Math.abs(corners[2].y - corners[0].y) + Math.abs(corners[3].y - corners[1].y)) / 2 / (cell * 1.414);
      const slope = Math.min(1, gradient / 0.75);
      quads.push({
        pts: corners,
        cx: x0 + cell / 2, cz: z0 + cell / 2,
        colour: colourAt(x0 + cell / 2, z0 + cell / 2, centreHeight, slope),
      });
    }
  }
  return quads;
}

function buildRiverQuads() {
  // The ribbon floats just above the channel's smooth bed profile, sampled every 30 m,
  // so the river runs continuously down the valley instead of dipping under its banks.
  const quads = [];
  const step = 30;
  for (let z = -WORLD.size; z < WORLD.size; z += step) {
    const cx0 = riverCentreX(z);
    const cx1 = riverCentreX(z + step);
    const y0 = channelFloor(z) + 0.4;
    const y1 = channelFloor(z + step) + 0.4;
    quads.push({
      pts: [
        { x: cx0 - 22, y: y0, z }, { x: cx0 + 22, y: y0, z },
        { x: cx1 + 22, y: y1, z: z + step }, { x: cx1 - 22, y: y1, z: z + step },
      ],
      colour: '#2e6da8',
    });
    quads.push({
      pts: [
        { x: cx0 - 4, y: y0 + 0.06, z }, { x: cx0 + 4, y: y0 + 0.06, z },
        { x: cx1 + 4, y: y1 + 0.06, z: z + step }, { x: cx1 - 4, y: y1 + 0.06, z: z + step },
      ],
      colour: '#4d8ac2',
    });
  }
  return quads;
}

function buildRunwayQuads() {
  const quads = [];
  const { x, z, length, width, height } = RUNWAY;
  const y = height + 0.3;
  const hl = length / 2;
  const hw = width / 2;
  // The asphalt is built in segments so the painter's sort layers it correctly against
  // the terrain quads around it (one 280 m polygon would be overpainted by nearer ground).
  const segments = 10;
  for (let i = 0; i < segments; i += 1) {
    const z0 = z - hl + (length / segments) * i;
    const z1 = z - hl + (length / segments) * (i + 1);
    quads.push({ pts: [{ x: x - hw, y, z: z0 }, { x: x + hw, y, z: z0 }, { x: x + hw, y, z: z1 }, { x: x - hw, y, z: z1 }], colour: '#33363c' });
  }
  // Centreline dashes.
  for (let dz = -hl + 18; dz < hl - 14; dz += 26) {
    quads.push({ pts: [{ x: x - 0.7, y: y + 0.06, z: z + dz }, { x: x + 0.7, y: y + 0.06, z: z + dz }, { x: x + 0.7, y: y + 0.06, z: z + dz + 13 }, { x: x - 0.7, y: y + 0.06, z: z + dz + 13 }], colour: '#e8e8e2' });
  }
  // Threshold bars at both ends.
  for (const end of [-1, 1]) {
    for (let bar = 0; bar < 4; bar += 1) {
      const bx = x - hw + 2.6 + bar * 5.6;
      quads.push({ pts: [{ x: bx, y: y + 0.06, z: z + end * (hl - 12) }, { x: bx + 3, y: y + 0.06, z: z + end * (hl - 12) }, { x: bx + 3, y: y + 0.06, z: z + end * (hl - 2) }, { x: bx, y: y + 0.06, z: z + end * (hl - 2) }], colour: '#f2f2ec' });
    }
  }
  // Amber edge lights.
  for (let dz = -hl; dz <= hl; dz += 28) {
    for (const side of [-1, 1]) {
      const lx = x + side * (hw + 1.6);
      quads.push({ pts: [{ x: lx - 0.8, y: y + 0.5, z: z + dz - 0.8 }, { x: lx + 0.8, y: y + 0.5, z: z + dz - 0.8 }, { x: lx + 0.8, y: y + 0.5, z: z + dz + 0.8 }, { x: lx - 0.8, y: y + 0.5, z: z + dz + 0.8 }], colour: '#ffcf5e' });
    }
  }
  return quads;
}

function buildMountainFaces() {
  // A hazy plain stretching past the valley's edge, so the world never shows sky
  // below the horizon, and a continuous jagged ridge ringing the whole world.
  const faces = [];
  const apron = 4200;
  faces.push({
    pts: [
      { x: -apron, y: 29, z: -apron }, { x: apron, y: 29, z: -apron },
      { x: apron, y: 29, z: apron }, { x: -apron, y: 29, z: apron },
    ],
    colour: '#8aa894',
  });
  const segments = 48;
  const peaks = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const height = 430 + latticeHash(i, 77) * 330;
    peaks.push({
      base: { x: Math.cos(a) * 2580, y: -40, z: Math.sin(a) * 2580 },
      peak: { x: Math.cos(a) * 2400, y: height, z: Math.sin(a) * 2400 },
      height,
    });
  }
  for (let i = 0; i < segments; i += 1) {
    const a = peaks[i];
    const b = peaks[i + 1];
    const colour = i % 2 ? '#7d90a6' : '#72869c';
    faces.push({ pts: [a.base, a.peak, b.base], colour });
    faces.push({ pts: [a.peak, b.peak, b.base], colour });
    if (a.height > 610) {
      const left = lerpPoint(a.base, a.peak, 0.8);
      const right = lerpPoint(b.base, a.peak, 0.8);
      faces.push({ pts: [left, a.peak, right], colour: '#e9eff1' });
    }
  }
  return faces;
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** Paint the sky gradient and the sun (screen space, before the 3D flush). */
export function drawSkyAndSun(context, renderer, cameraPos, width, height) {
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#274f86');
  gradient.addColorStop(0.45, '#5f93c4');
  gradient.addColorStop(0.72, '#a8c8e2');
  gradient.addColorStop(0.8, '#d9e6ee');
  gradient.addColorStop(1, '#c8d8de');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  const sunPoint = renderer.projectPoint({
    x: cameraPos.x + SUN_DIRECTION.x * 2600,
    y: cameraPos.y + SUN_DIRECTION.y * 2600,
    z: cameraPos.z + SUN_DIRECTION.z * 2600,
  });
  if (sunPoint) {
    const glow = context.createRadialGradient(sunPoint.x, sunPoint.y, 4, sunPoint.x, sunPoint.y, 130);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,236,170,0.55)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    context.fillStyle = glow;
    context.fillRect(sunPoint.x - 130, sunPoint.y - 130, 260, 260);
    context.fillStyle = '#fff6d8';
    context.beginPath();
    context.arc(sunPoint.x, sunPoint.y, 17, 0, Math.PI * 2);
    context.fill();
  }
}

/** Queue the whole 3D scene for this frame: mountains, terrain, river, runway, scenery. */
export function drawScene(renderer, world, cameraPos, time) {
  for (const face of world.mountainFaces) renderer.addPolygon(face.pts, face.colour);
  const view = WORLD.viewDistance;
  for (const quad of world.terrainQuads) {
    if (Math.abs(quad.cx - cameraPos.x) > view || Math.abs(quad.cz - cameraPos.z) > view) continue;
    renderer.addPolygon(quad.pts, quad.colour);
  }
  for (const quad of world.riverQuads) renderer.addPolygon(quad.pts, quad.colour);
  for (const quad of world.runwayQuads) renderer.addPolygon(quad.pts, quad.colour);
  drawTrees(renderer, world.scenery.trees, cameraPos);
  drawHouses(renderer, world.scenery.houses, cameraPos);
}

function drawTrees(renderer, trees, cameraPos) {
  for (const tree of trees) {
    if (Math.abs(tree.x - cameraPos.x) > 950 || Math.abs(tree.z - cameraPos.z) > 950) continue;
    const s = tree.size;
    const base = s * 0.3;
    const apex = { x: tree.x, y: tree.y + s * 1.7, z: tree.z };
    const corners = [
      { x: tree.x - base, y: tree.y + s * 0.25, z: tree.z - base },
      { x: tree.x + base, y: tree.y + s * 0.25, z: tree.z - base },
      { x: tree.x + base, y: tree.y + s * 0.25, z: tree.z + base },
      { x: tree.x - base, y: tree.y + s * 0.25, z: tree.z + base },
    ];
    for (let i = 0; i < 4; i += 1) {
      renderer.addPolygon([corners[i], corners[(i + 1) % 4], apex], i % 2 ? '#3e7031' : '#356b2a');
    }
    renderer.addPolygon(
      [{ x: tree.x - 0.5, y: tree.y, z: tree.z }, { x: tree.x + 0.5, y: tree.y, z: tree.z }, { x: tree.x + 0.5, y: tree.y + s * 0.3, z: tree.z }, { x: tree.x - 0.5, y: tree.y + s * 0.3, z: tree.z }],
      '#6b4a2e',
    );
  }
}

function drawHouses(renderer, houses, cameraPos) {
  for (const house of houses) {
    if (Math.abs(house.x - cameraPos.x) > 1100 || Math.abs(house.z - cameraPos.z) > 1100) continue;
    const cos = Math.cos(house.rot);
    const sin = Math.sin(house.rot);
    const place = (lx, ly, lz) => ({
      x: house.x + lx * cos - lz * sin,
      y: house.y + ly,
      z: house.z + lx * sin + lz * cos,
    });
    const hw = house.width / 2;
    const hd = house.depth / 2;
    const h = house.height;
    const c = [
      place(-hw, 0, -hd), place(hw, 0, -hd), place(hw, 0, hd), place(-hw, 0, hd),
      place(-hw, h, -hd), place(hw, h, -hd), place(hw, h, hd), place(-hw, h, hd),
    ];
    const wallShades = [1, 0.78, 0.92, 0.68];
    for (let side = 0; side < 4; side += 1) {
      const a = c[side];
      const b = c[(side + 1) % 4];
      const aTop = c[4 + side];
      const bTop = c[4 + ((side + 1) % 4)];
      renderer.addPolygon([a, b, bTop, aTop], shade(hexToRgb(house.wall), wallShades[side]));
    }
    const ridge = h + house.height * 0.55;
    const r0 = place(-hw - 0.8, ridge, 0);
    const r1 = place(hw + 0.8, ridge, 0);
    renderer.addPolygon([c[4], c[5], r1, r0], shade(hexToRgb(house.roof), 1));
    renderer.addPolygon([c[7], c[6], r1, r0], shade(hexToRgb(house.roof), 0.8));
    renderer.addPolygon([c[5], c[6], r1], shade(hexToRgb(house.wall), 0.9));
    renderer.addPolygon([c[7], c[4], r0], shade(hexToRgb(house.wall), 0.85));
  }
}

/**
 * Clouds as soft screen-space billboards, painted after the 3D flush: each is a cluster
 * of overlapping ellipses, white on top with a grey shaded belly, drifting slowly east.
 * They live high above the terrain, so painting them over the scene reads correctly.
 */
export function drawCloudBillboards(context, renderer, clouds, time, width, height) {
  const sorted = clouds
    .map((cloud) => {
      const centre = { x: ((cloud.x + time * cloud.drift + 1900) % 3800) - 1900, y: cloud.y, z: cloud.z };
      return { cloud, centre, projected: renderer.projectPoint(centre) };
    })
    .filter((entry) => entry.projected)
    // Farthest (smallest scale) first, so nearer clouds overlap farther ones.
    .sort((a, b) => a.projected.scale - b.projected.scale);
  for (const { cloud, projected } of sorted) {
    const r = cloud.size * projected.scale;
    if (r < 6 || r > 210) continue;
    const { x, y } = projected;
    if (x < -r || x > width + r || y < 0 || y > height + r) continue;
    context.save();
    context.fillStyle = 'rgba(176,192,206,0.4)';
    context.beginPath();
    context.ellipse(x, y + r * 0.16, r * 0.92, r * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.88)';
    for (const puff of [[0, 0, 1], [-0.52, 0.1, 0.7], [0.55, 0.08, 0.74], [-0.18, -0.18, 0.62], [0.3, -0.15, 0.58]]) {
      context.beginPath();
      context.ellipse(x + puff[0] * r, y + puff[1] * r, r * puff[2], r * puff[2] * 0.38, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

/** Queue the mission rings: the target glows amber, flown rings green, the rest teal. */
export function drawRings(renderer, course) {
  course.rings.forEach((ring, index) => {
    const centre = { x: ring.x, y: ring.y, z: ring.z, heading: ring.heading };
    if (ring.passed) renderer.addRing(centre, ring.radius, '#37d67a', 1.1);
    else if (index === course.nextRing) {
      renderer.addRing(centre, ring.radius + 2.6, 'rgba(255,176,32,0.35)', 2.6);
      renderer.addRing(centre, ring.radius, '#ffb020', 1.9);
    } else {
      renderer.addRing(centre, ring.radius, '#2fa8a0', 1.2);
    }
  });
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
