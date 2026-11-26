// A tiny software 3D renderer on Canvas 2D: a chase camera with position, heading, pitch
// and roll; perspective projection with near-plane clipping; and a painter's-algorithm
// polygon queue (collect transformed faces, sort far-to-near, fill). Everything the game
// draws in 3D — terrain, river, houses, the aircraft, the rings — goes through here.

const NEAR = 2.5;

/** Create the per-frame polygon queue bound to a canvas context of the given size. */
export function createRenderer3d(context, width, height) {
  const focal = height * 0.5 / Math.tan(0.54); // ~62 degree vertical field of view
  let queue = [];
  let cam = null;

  /** Aim the camera: position, look target, and roll around the view axis (radians). */
  function setCamera(position, target, roll) {
    const fwd = normalise(sub(target, position));
    const rolledUp = rotateAroundAxis({ x: 0, y: 1, z: 0 }, fwd, -roll);
    const right = normalise(cross(fwd, rolledUp));
    const up = cross(right, fwd);
    cam = { position, fwd, right, up };
  }

  function toCameraSpace(point) {
    const d = sub(point, cam.position);
    return { x: dot(d, cam.right), y: dot(d, cam.up), z: dot(d, cam.fwd) };
  }

  function project(cameraPoint) {
    const scale = focal / Math.max(cameraPoint.z, 0.001);
    return { x: width / 2 + cameraPoint.x * scale, y: height / 2 - cameraPoint.y * scale, scale };
  }

  /** Clip a camera-space polygon against the near plane, keeping the part in front. */
  function clipNear(poly) {
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (a.z >= NEAR) out.push(a);
      if ((a.z >= NEAR) !== (b.z >= NEAR)) {
        const t = (NEAR - a.z) / (b.z - a.z);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR });
      }
    }
    return out;
  }

  /** Queue one world-space polygon (array of {x,y,z}) filled with a CSS colour.
   *  depthBias pulls the polygon that many metres nearer in the painter's sort:
   *  for surfaces that lie on the ground (the river) whose neighbours' centroids
   *  would otherwise win the sort and paint over them in patches. */
  function addPolygon(points, colour, alpha = 1, depthBias = 0) {
    if (!cam || points.length < 3) return;
    let cameraPoly = points.map(toCameraSpace);
    if (cameraPoly.some((p) => p.z < NEAR)) {
      cameraPoly = clipNear(cameraPoly);
      if (cameraPoly.length < 3) return;
    }
    let depth = 0;
    for (const p of cameraPoly) depth += p.z;
    depth /= cameraPoly.length;
    queue.push({ screen: cameraPoly.map(project), colour, alpha, depth: depth - depthBias });
  }

  /** Queue a thick glowing ring: a torus band built from segments around a centre. */
  function addRing(centre, radius, colour, tube = 1.6) {
    if (!cam) return;
    const segments = 28;
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const outer0 = ringPoint(centre, radius + tube, a0);
      const outer1 = ringPoint(centre, radius + tube, a1);
      const inner0 = ringPoint(centre, radius - tube, a0);
      const inner1 = ringPoint(centre, radius - tube, a1);
      addPolygon([outer0, outer1, inner1, inner0], colour);
    }
  }

  function ringPoint(centre, radius, angle) {
    // Rings stand vertical, facing along the course heading stored on the centre point.
    const heading = centre.heading || 0;
    const right = { x: Math.cos(heading), y: 0, z: Math.sin(heading) };
    return {
      x: centre.x + right.x * Math.cos(angle) * radius,
      y: centre.y + Math.sin(angle) * radius,
      z: centre.z + right.z * Math.cos(angle) * radius,
    };
  }

  /** Project a single world point for screen-space markers; null when behind the camera. */
  function projectPoint(point) {
    if (!cam) return null;
    const cp = toCameraSpace(point);
    if (cp.z < NEAR) return null;
    return project(cp);
  }

  /** Paint everything queued, farthest first, then clear the queue for the next frame. */
  function flush() {
    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) {
      context.globalAlpha = item.alpha;
      context.fillStyle = item.colour;
      context.beginPath();
      context.moveTo(item.screen[0].x, item.screen[0].y);
      for (let i = 1; i < item.screen.length; i += 1) context.lineTo(item.screen[i].x, item.screen[i].y);
      context.closePath();
      context.fill();
    }
    context.globalAlpha = 1;
    queue = [];
  }

  return { setCamera, addPolygon, addRing, projectPoint, flush };
}

export function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
export function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
export function normalise(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** Rotate a vector around an axis by an angle (Rodrigues' formula). */
export function rotateAroundAxis(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = dot(axis, v) * (1 - c);
  const cr = cross(axis, v);
  return {
    x: v.x * c + cr.x * s + axis.x * d,
    y: v.y * c + cr.y * s + axis.y * d,
    z: v.z * c + cr.z * s + axis.z * d,
  };
}

/** The forward vector for a heading (0 = north, -z) and pitch (positive = climbing). */
export function headingVector(heading, pitch) {
  return {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(heading) * Math.cos(pitch),
  };
}

/** Shade a [r,g,b] triple by a light factor and return a CSS colour. */
export function shade([r, g, b], factor) {
  const f = Math.max(0.25, Math.min(1.25, factor));
  return `rgb(${Math.min(255, Math.round(r * f))},${Math.min(255, Math.round(g * f))},${Math.min(255, Math.round(b * f))})`;
}
