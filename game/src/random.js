// Deterministic randomness for Valley Wings: a mulberry32 generator plus the value-noise
// field the terrain is built from. A fixed seed makes the valley, the village and every
// screenshot scene identical on every load, which the ?shot= scenes rely on.

/** A small fast seeded generator: same seed, same stream of numbers in [0, 1). */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable hash of two integer lattice coordinates, in [0, 1): the noise field's raw material. */
export function latticeHash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smoothly interpolated value noise at (x, z) for a lattice of the given cell size. */
export function valueNoise(x, z, cell) {
  const ix = Math.floor(x / cell);
  const iz = Math.floor(z / cell);
  const fx = x / cell - ix;
  const fz = z / cell - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz);
  const b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1);
  const d = latticeHash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Layered noise in [0, 1): broad swells plus fine detail, the shape of hills. */
export function fbmNoise(x, z) {
  const broad = valueNoise(x, z, 420);
  const medium = valueNoise(x, z, 170);
  const fine = valueNoise(x, z, 64);
  return broad * 0.55 + medium * 0.3 + fine * 0.15;
}

/** A per-quad tint jitter in [0.92, 1.08] so flat-shaded terrain still reads as textured. */
export function quadTint(x, z) {
  return 0.92 + latticeHash(Math.round(x * 7.13), Math.round(z * 7.13)) * 0.16;
}
