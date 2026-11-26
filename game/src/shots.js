// The screenshot scenes behind ?shot=1..4. Each places the plane, the course and the
// camera in a real mid-sortie state — staged by hand, rendered by the game's own frame
// code — so a capture is exactly what a player would see at that moment of the flight.
import { RUNWAY, valleyCentreX } from './terrain.js';
import { LANDING_PERFECT } from './course.js';

/** Point the flight state at a target: heading and a slight intercept course. */
function aimAt(flight, targetX, targetZ) {
  flight.heading = Math.atan2(targetX - flight.pos.x, -(targetZ - flight.pos.z));
}

/** Mark the first `count` rings flown and set the score a real run would have earned. */
function flyRings(course, count, scorePerRing = 235) {
  course.rings.forEach((ring, index) => { ring.passed = index < count; });
  course.nextRing = count;
  course.score = count * scorePerRing;
}

/**
 * Stage the named scene (1 chase, 2 approach, 3 banked turn, 4 complete) by writing the
 * flight and course state. Returns the screen overlay to draw: 'play' or 'complete'.
 */
export function stageShot(name, flight, course) {
  flight.reset();
  course.reset();
  flight.propAngle = 0.8;
  if (name === '2') {
    flyRings(course, 8);
    course.time = 168;
    flight.pos = { x: RUNWAY.x + 3, y: RUNWAY.height + 52, z: RUNWAY.z + 330 };
    flight.heading = 0;
    flight.pitch = -0.055;
    flight.roll = 0.02;
    flight.speed = 33;
    flight.throttle = 0.34;
    flight.fuel = 41;
    return 'play';
  }
  if (name === '3') {
    // The return leg: banked hard over the valley centre, the seventh ring ahead,
    // the village and the river below, home still far to the south.
    flyRings(course, 6);
    course.time = 121;
    const ring = course.rings[6];
    flight.pos = { x: ring.x - 40, y: ring.y + 24, z: ring.z - 170 };
    aimAt(flight, ring.x, ring.z);
    flight.roll = -0.8;
    flight.pitch = 0.02;
    flight.speed = 57;
    flight.throttle = 0.78;
    flight.fuel = 58;
    return 'play';
  }
  if (name === '4') {
    flyRings(course, 8);
    course.time = 187;
    course.score += 600;
    course.verdict = LANDING_PERFECT;
    course.finished = true;
    flight.pos = { x: RUNWAY.x + 1, y: RUNWAY.height + 1.4, z: RUNWAY.z - 30 };
    flight.heading = 0.55; // parked at an angle after the rollout: a three-quarter view
    flight.speed = 0;
    flight.throttle = 0;
    flight.onGround = true;
    flight.fuel = 36;
    flight.propAngle = 0.4;
    return 'complete';
  }
  // Scene 1, the cover: mid-valley, the second ring lit ahead, the river below.
  flyRings(course, 1);
  course.time = 34;
  const ring = course.rings[1];
  flight.pos = { x: ring.x - 30, y: ring.y + 16, z: ring.z + 185 };
  aimAt(flight, ring.x, ring.z);
  flight.roll = 0.14;
  flight.pitch = -0.02;
  flight.speed = 52;
  flight.throttle = 0.7;
  flight.fuel = 84;
  flight.pos.x = valleyCentreX(flight.pos.z) + 66;
  aimAt(flight, ring.x, ring.z);
  return 'play';
}
