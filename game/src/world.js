// The visible world: sky and sun in screen space, then the 3D scene queued into the
// renderer — a prebuilt terrain mesh, the river ribbon, the runway, distant mountain
// silhouettes, trees, houses, drifting clouds and the mission's rings. Geometry that
// never moves is built once in createWorld; only clouds and culling change per frame.
import { WORLD } from './config.js';
import { RUNWAY, channelFloor, colourAt, createScenery, heightAt, riverCentreX } from './terrain.js';
import { latticeHash } from './random.js';
import { normalise, shade } from './render3d.js';

/** The sun's direction, shared with the aircraft shading. Low in the west and warm:
 *  dusk — the whole valley is graded for it, and the ridge snow catches the pink. */
export const SUN_DIRECTION = normalise({ x: -0.55, y: 0.24, z: -0.42 });

/**
 * The dusk grade, applied to every surface colour the world paints: reds hold, greens
 * warm, blues fall away, and the whole scene drops toward evening. Colours arrive as
 * [r, g, b] triples or CSS strings and leave as CSS rgb() strings.
 */
export function duskGrade([r, g, b]) {
  const warm = (v, f) => Math.min(255, Math.round(v * f));
  return `rgb(${warm(r, 1.0)},${warm(g, 0.84)},${warm(b, 0.6)})`;
}

/** Grade a CSS colour ('#rrggbb' or 'rgb(r, g, b)') for dusk. */
export function duskCss(colour) {
  return duskGrade(parseColour(colour));
}

/** Parse a '#rrggbb' or 'rgb(r, g, b)' string into an [r, g, b] triple. */
export function parseColour(colour) {
  if (colour.startsWith('#')) {
    return [parseInt(colour.slice(1, 3), 16), parseInt(colour.slice(3, 5), 16), parseInt(colour.slice(5, 7), 16)];
  }
  return colour.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
}

/** Build every static polygon set once: terrain quads, river, runway and mountains. */
export function createWorld(seed) {
  const scenery = createScenery(seed);
  const world = {
    scenery,
    terrainQuads: buildTerrainQuads(),
    riverQuads: buildRiverQuads(),
    runwayQuads: buildRunwayQuads(),
    mountainFaces: buildMountainFaces(),
  };
  // The dusk grade falls on the prebuilt sets here (the terrain bakes its own low-sun
  // shading as it builds); the per-frame scenery grades itself as it draws.
  for (const quad of world.riverQuads) quad.colour = duskCss(quad.colour);
  for (const quad of world.runwayQuads) quad.colour = duskCss(quad.colour);
  for (const face of world.mountainFaces) face.colour = duskCss(face.colour);
  return world;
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
      // The low sun rakes across the valley: slopes that face it catch the last light,
      // slopes turned away fall into long shadow. Baked into the quad's colour from
      // its height gradient, the way the flat-shaded aircraft shades against the sun.
      const dhdx = ((corners[1].y + corners[2].y) - (corners[0].y + corners[3].y)) / (2 * cell);
      const dhdz = ((corners[3].y + corners[2].y) - (corners[0].y + corners[1].y)) / (2 * cell);
      const normal = normalise({ x: -dhdx, y: 1, z: -dhdz });
      const facing = Math.max(0, normal.x * SUN_DIRECTION.x + normal.y * SUN_DIRECTION.y + normal.z * SUN_DIRECTION.z);
      const sunFactor = 0.55 + 0.55 * facing;
      const base = parseColour(colourAt(x0 + cell / 2, z0 + cell / 2, centreHeight, slope));
      quads.push({
        pts: corners,
        cx: x0 + cell / 2, cz: z0 + cell / 2,
        colour: duskGrade(base.map((v) => v * sunFactor)),
      });
    }
  }
  return quads;
}

function buildRiverQuads() {
  // The ribbon floats just above the channel's smooth bed profile, sampled every 12 m
  // so it runs as one smooth reflective band down the valley: a deep blue body, a pale
  // sheen down its centre (no separate stripe to break into dashes) and soft pale edges
  // where the water meets the banks.
  const quads = [];
  const step = 12;
  for (let z = -WORLD.size; z < WORLD.size; z += step) {
    const cx0 = riverCentreX(z);
    const cx1 = riverCentreX(z + step);
    const y0 = channelFloor(z) + 0.4;
    const y1 = channelFloor(z + step) + 0.4;
    // A slow brightness swell along the river's length, like light catching reaches.
    // The sortBias values stack the ribbons (body < edges < sheen) and pull the whole
    // river ahead of the bank quads whose centroids would otherwise paint over it.
    const glow = 0.96 + 0.07 * (0.5 + 0.5 * Math.sin(z * 0.004 + 1.3));
    quads.push({
      pts: [
        { x: cx0 - 21, y: y0, z }, { x: cx0 + 21, y: y0, z },
        { x: cx1 + 21, y: y1, z: z + step }, { x: cx1 - 21, y: y1, z: z + step },
      ],
      colour: shade([58, 124, 174], glow),
      sortBias: 26,
    });
    quads.push({
      pts: [
        { x: cx0 - 8, y: y0 + 0.07, z }, { x: cx0 + 8, y: y0 + 0.07, z },
        { x: cx1 + 8, y: y1 + 0.07, z: z + step }, { x: cx1 - 8, y: y1 + 0.07, z: z + step },
      ],
      colour: shade([111, 163, 204], glow),
      sortBias: 30,
    });
    for (const side of [-1, 1]) {
      const inner0 = cx0 + side * 21;
      const outer0 = cx0 + side * 26;
      const inner1 = cx1 + side * 21;
      const outer1 = cx1 + side * 26;
      quads.push({
        pts: [
          { x: inner0, y: y0 - 0.05, z }, { x: outer0, y: y0 - 0.05, z },
          { x: outer1, y: y1 - 0.05, z: z + step }, { x: inner1, y: y1 - 0.05, z: z + step },
        ],
        colour: '#93bcd8',
        sortBias: 28,
      });
    }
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
  // below the horizon, then three layered ridge rings: each farther ring stands
  // taller and melts further into the horizon haze (atmospheric perspective), so
  // the skyline reads as real mountain ranges instead of one flat grey wall. The
  // nearest ring is green-grey rock; snow caps the highest peaks of every ring.
  const faces = [];
  const apron = 5600;
  faces.push({
    pts: [
      { x: -apron, y: 29, z: -apron }, { x: apron, y: 29, z: -apron },
      { x: apron, y: 29, z: apron }, { x: -apron, y: 29, z: apron },
    ],
    colour: '#a2b096',
  });
  const HAZE = [198, 210, 203];
  const layers = [
    { baseRadius: 2560, peakRadius: 2400, segments: 72, seed: 77, min: 350, spread: 330, colour: [102, 122, 108], haze: 0.12, snowLine: 545 },
    { baseRadius: 3380, peakRadius: 3240, segments: 56, seed: 131, min: 470, spread: 390, colour: [116, 136, 140], haze: 0.38, snowLine: 640 },
    { baseRadius: 4480, peakRadius: 4360, segments: 44, seed: 197, min: 580, spread: 470, colour: [138, 158, 160], haze: 0.62, snowLine: 760 },
  ];
  const SNOW = [240, 244, 242];
  for (const layer of layers) {
    const peaks = [];
    for (let i = 0; i <= layer.segments; i += 1) {
      const a = (i / layer.segments) * Math.PI * 2;
      const height = layer.min + latticeHash(i % layer.segments, layer.seed) * layer.spread;
      peaks.push({
        base: { x: Math.cos(a) * layer.baseRadius, y: -40, z: Math.sin(a) * layer.baseRadius },
        peak: { x: Math.cos(a) * layer.peakRadius, y: height, z: Math.sin(a) * layer.peakRadius },
        height,
      });
    }
    const baseColour = mixColour(layer.colour, HAZE, layer.haze);
    const snowColour = rgbString(mixColour(SNOW, HAZE, layer.haze));
    for (let i = 0; i < layer.segments; i += 1) {
      const a = peaks[i];
      const b = peaks[i + 1];
      // Each segment gets a lit face and a shadowed face, like a real ridge's two slopes.
      const tone = 0.9 + latticeHash(i, layer.seed + 9) * 0.2;
      faces.push({ pts: [a.base, a.peak, b.base], colour: rgbString(scaleColour(baseColour, tone)) });
      faces.push({ pts: [a.peak, b.peak, b.base], colour: rgbString(scaleColour(baseColour, tone * 0.9)) });
      if (a.height > layer.snowLine) {
        const left = lerpPoint(a.base, a.peak, 0.8);
        const right = lerpPoint(b.base, a.peak, 0.8);
        faces.push({ pts: [left, a.peak, right], colour: snowColour });
      }
    }
  }
  return faces;
}

/** Blend two [r, g, b] colours: t = 0 keeps the first, t = 1 the second. */
function mixColour([r, g, b], [r2, g2, b2], t) {
  return [r + (r2 - r) * t, g + (g2 - g) * t, b + (b2 - b) * t];
}

function scaleColour([r, g, b], factor) {
  return [r * factor, g * factor, b * factor];
}

function rgbString([r, g, b]) {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** Paint the sky gradient and the sun (screen space, before the 3D flush). */
export function drawSkyAndSun(context, renderer, cameraPos, width, height) {
  // Dusk: deep indigo overhead melting through mauve to a burnt-orange horizon band,
  // so the sky itself deepens upward away from the setting sun.
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#202c58');
  gradient.addColorStop(0.3, '#463f70');
  gradient.addColorStop(0.48, '#855e76');
  gradient.addColorStop(0.6, '#c97a52');
  gradient.addColorStop(0.7, '#eda45e');
  gradient.addColorStop(0.84, '#e3ac76');
  gradient.addColorStop(1, '#caa27a');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  const sunPoint = renderer.projectPoint({
    x: cameraPos.x + SUN_DIRECTION.x * 2600,
    y: cameraPos.y + SUN_DIRECTION.y * 2600,
    z: cameraPos.z + SUN_DIRECTION.z * 2600,
  });
  if (sunPoint) {
    const glow = context.createRadialGradient(sunPoint.x, sunPoint.y, 4, sunPoint.x, sunPoint.y, 200);
    glow.addColorStop(0, 'rgba(255,214,150,0.95)');
    glow.addColorStop(0.25, 'rgba(255,178,102,0.55)');
    glow.addColorStop(1, 'rgba(255,178,102,0)');
    context.fillStyle = glow;
    context.fillRect(sunPoint.x - 200, sunPoint.y - 200, 400, 400);
    context.fillStyle = '#ffd9a0';
    context.beginPath();
    context.arc(sunPoint.x, sunPoint.y, 24, 0, Math.PI * 2);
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
  for (const quad of world.riverQuads) renderer.addPolygon(quad.pts, quad.colour, 1, quad.sortBias ?? 0);
  for (const quad of world.runwayQuads) renderer.addPolygon(quad.pts, quad.colour);
  drawTrees(renderer, world.scenery.trees, cameraPos);
  drawHouses(renderer, world.scenery.houses, cameraPos);
  drawChurch(renderer, world.scenery.church, cameraPos);
}

/** Tree colours, graded once for dusk (they are painted hundreds of times a frame). */
const TREE_SUNLIT = duskCss('#3e7031');
const TREE_SHADED = duskCss('#356b2a');
const TREE_TRUNK = duskCss('#6b4a2e');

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
      renderer.addPolygon([corners[i], corners[(i + 1) % 4], apex], i % 2 ? TREE_SUNLIT : TREE_SHADED);
    }
    renderer.addPolygon(
      [{ x: tree.x - 0.5, y: tree.y, z: tree.z }, { x: tree.x + 0.5, y: tree.y, z: tree.z }, { x: tree.x + 0.5, y: tree.y + s * 0.3, z: tree.z }, { x: tree.x - 0.5, y: tree.y + s * 0.3, z: tree.z }],
      TREE_TRUNK,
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
      renderer.addPolygon([a, b, bTop, aTop], duskCss(shade(hexToRgb(house.wall), wallShades[side])));
    }
    const ridge = h + house.height * 0.55;
    const r0 = place(-hw - 0.8, ridge, 0);
    const r1 = place(hw + 0.8, ridge, 0);
    renderer.addPolygon([c[4], c[5], r1, r0], duskCss(shade(hexToRgb(house.roof), 1)));
    renderer.addPolygon([c[7], c[6], r1, r0], duskCss(shade(hexToRgb(house.roof), 0.8)));
    renderer.addPolygon([c[5], c[6], r1], duskCss(shade(hexToRgb(house.wall), 0.9)));
    renderer.addPolygon([c[7], c[4], r0], duskCss(shade(hexToRgb(house.wall), 0.85)));
  }
}

/**
 * The village church: the valley's one landmark — a long whitewashed nave under a
 * steep roof, and a tall tower capped with a slate spire and a small gilded cross.
 * It stands several times taller than the houses, so it reads from across the valley.
 */
function drawChurch(renderer, church, cameraPos) {
  if (!church) return;
  if (Math.abs(church.x - cameraPos.x) > 1200 || Math.abs(church.z - cameraPos.z) > 1200) return;
  const cos = Math.cos(church.rot);
  const sin = Math.sin(church.rot);
  const place = (lx, ly, lz) => ({
    x: church.x + lx * cos - lz * sin,
    y: church.y + ly,
    z: church.z + lx * sin + lz * cos,
  });
  // One box with an optional gabled roof; returns its eight corners.
  const buildBox = (cx, cz, hw, hd, h, wall, roof, roofRise) => {
    const c = [
      place(cx - hw, 0, cz - hd), place(cx + hw, 0, cz - hd), place(cx + hw, 0, cz + hd), place(cx - hw, 0, cz + hd),
      place(cx - hw, h, cz - hd), place(cx + hw, h, cz - hd), place(cx + hw, h, cz + hd), place(cx - hw, h, cz + hd),
    ];
    const wallShades = [1, 0.78, 0.92, 0.68];
    for (let side = 0; side < 4; side += 1) {
      const a = c[side];
      const b = c[(side + 1) % 4];
      const aTop = c[4 + side];
      const bTop = c[4 + ((side + 1) % 4)];
      renderer.addPolygon([a, b, bTop, aTop], duskCss(shade(hexToRgb(wall), wallShades[side])));
    }
    if (roofRise > 0) {
      const r0 = place(cx - hw - 0.7, h + roofRise, cz);
      const r1 = place(cx + hw + 0.7, h + roofRise, cz);
      renderer.addPolygon([c[4], c[5], r1, r0], duskCss(shade(hexToRgb(roof), 1)));
      renderer.addPolygon([c[7], c[6], r1, r0], duskCss(shade(hexToRgb(roof), 0.8)));
      renderer.addPolygon([c[5], c[6], r1], duskCss(shade(hexToRgb(wall), 0.9)));
      renderer.addPolygon([c[7], c[4], r0], duskCss(shade(hexToRgb(wall), 0.85)));
    }
    return c;
  };
  buildBox(2, 0, 8, 4.6, 7, '#f2ead8', '#7a4630', 4.6); // the nave
  const towerTop = buildBox(-8.5, 0, 2.9, 2.9, 19, '#f6efdd', '#7a4630', 0); // the tower
  const apex = place(-8.5, 27.5, 0);
  for (let side = 0; side < 4; side += 1) {
    renderer.addPolygon(
      [towerTop[4 + side], towerTop[4 + ((side + 1) % 4)], apex],
      duskCss(shade([69, 75, 84], side % 2 ? 0.85 : 1)),
    );
  }
  // A small gilded cross above the spire.
  renderer.addPolygon([place(-8.65, 27.4, 0), place(-8.35, 27.4, 0), place(-8.35, 29.6, 0), place(-8.65, 29.6, 0)], '#e6b84f');
  renderer.addPolygon([place(-9.15, 28.6, 0), place(-7.85, 28.6, 0), place(-7.85, 28.85, 0), place(-9.15, 28.85, 0)], '#e6b84f');
}

/**
 * Clouds as soft screen-space billboards, painted after the 3D flush: each is a cluster
 * of overlapping ellipses, white on top with a grey shaded belly, drifting slowly east.
 * They live high above the terrain, so painting them over the scene reads correctly.
 */
export function drawCloudBillboards(context, renderer, clouds, time, width, height) {
  const placed = clouds.map((cloud) => {
    const centre = { x: ((cloud.x + time * cloud.drift + 1900) % 3800) - 1900, y: cloud.y, z: cloud.z };
    return { cloud, centre, projected: renderer.projectPoint(centre) };
  });
  // Soft shadows first: each cloud throws a faint dark patch on the ground below,
  // shifted away from the low sun, drifting east with its cloud.
  for (const { cloud, centre } of placed) {
    const ground = renderer.projectPoint({ x: centre.x + 150, y: 30, z: centre.z + 115 });
    if (!ground) continue;
    const r = cloud.size * ground.scale * 1.3;
    if (r < 12 || r > 300) continue;
    if (ground.x < -r || ground.x > width + r || ground.y < -r || ground.y > height + r) continue;
    context.save();
    context.fillStyle = 'rgba(40,26,40,0.16)';
    context.beginPath();
    context.ellipse(ground.x, ground.y, r, r * 0.42, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  const sorted = placed
    .filter((entry) => entry.projected)
    // Farthest (smallest scale) first, so nearer clouds overlap farther ones.
    .sort((a, b) => a.projected.scale - b.projected.scale);
  for (const { cloud, projected } of sorted) {
    const r = cloud.size * projected.scale;
    if (r < 6 || r > 210) continue;
    const { x, y } = projected;
    if (x < -r || x > width + r || y < 0 || y > height + r) continue;
    context.save();
    context.fillStyle = 'rgba(150,105,120,0.40)';
    context.beginPath();
    context.ellipse(x, y + r * 0.16, r * 0.92, r * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,205,165,0.92)';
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
