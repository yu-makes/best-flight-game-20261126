// The mission: eight glowing rings threaded up the valley and back, then a landing on the
// home runway. Owns the ring states, detects a pass when the plane crosses a ring's disc,
// judges every touchdown (gentle and aligned on the strip, rough, or a crash), and scores.
import { COURSE } from './config.js';
import { RUNWAY, heightAt, valleyCentreX } from './terrain.js';

/** Touchdown verdicts. */
export const LANDING_PERFECT = 'perfect';
export const LANDING_ROUGH = 'rough';
export const LANDING_OFFFIELD = 'off-field';
export const LANDING_CRASH = 'crash';

/** The ring course: out along the valley, a climbing turn at the far end, and back home. */
function buildRings() {
  const plan = [
    { z: 1080, offset: -30, y: 190 },
    { z: 700, offset: 60, y: 205 },
    { z: 330, offset: -70, y: 225 },
    { z: -60, offset: 40, y: 250 },
    { z: -470, offset: -50, y: 285 },
    { z: -860, offset: 30, y: 320 },
    { z: -560, offset: 210, y: 265 },
    { z: 60, offset: 150, y: 215 },
  ];
  return plan.map((step, index) => {
    const next = plan[index + 1];
    const x = valleyCentreX(step.z) + step.offset;
    let heading = 0;
    if (next) {
      const nx = valleyCentreX(next.z) + next.offset;
      heading = Math.atan2(nx - x, -(next.z - step.z));
    } else {
      heading = Math.atan2(RUNWAY.x - x, -(RUNWAY.z - step.z));
    }
    return { x, y: step.y, z: step.z, heading, radius: COURSE.ringRadius, passed: false, centreOffset: 0 };
  });
}

/** Create the mission state: rings, score, timer and the final-approach flag. */
export function createCourse() {
  const course = {
    rings: buildRings(),
    nextRing: 0,
    score: 0,
    time: 0,
    finished: false,
    verdict: null,
    message: '',
    messageTime: 0,
    /** Back to a fresh sortie. */
    reset() {
      course.rings = buildRings();
      course.nextRing = 0;
      course.score = 0;
      course.time = 0;
      course.finished = false;
      course.verdict = null;
      course.message = '';
      course.messageTime = 0;
    },
    /** The ring the pilot should aim for now, or null once all are flown. */
    target() {
      return course.nextRing < course.rings.length ? course.rings[course.nextRing] : null;
    },
    /** All rings flown: the runway is the last target. */
    onFinal() {
      return course.nextRing >= course.rings.length && !course.finished;
    },
  };
  return course;
}

/**
 * Watch the plane's movement (previous and current positions) for a pass through the
 * target ring's disc. A pass scores by accuracy: dead centre earns the full ring points.
 */
export function updateCourse(course, flight, previousPos, dt) {
  course.time += dt;
  if (course.messageTime > 0) course.messageTime -= dt;
  const ring = course.target();
  if (!ring) return;
  // The ring's plane faces along its heading; measure the crossing of that plane.
  const fwd = { x: Math.sin(ring.heading), z: -Math.cos(ring.heading) };
  const before = (previousPos.x - ring.x) * fwd.x + (previousPos.z - ring.z) * fwd.z;
  const after = (flight.pos.x - ring.x) * fwd.x + (flight.pos.z - ring.z) * fwd.z;
  if (before === after || Math.sign(before) === Math.sign(after)) return;
  const t = before / (before - after);
  const crossX = previousPos.x + (flight.pos.x - previousPos.x) * t;
  const crossY = previousPos.y + (flight.pos.y - previousPos.y) * t;
  const crossZ = previousPos.z + (flight.pos.z - previousPos.z) * t;
  const offset = Math.hypot(crossX - ring.x, crossY - ring.y, crossZ - ring.z);
  if (offset <= ring.radius) {
    ring.passed = true;
    ring.centreOffset = offset;
    const accuracy = 1 - offset / ring.radius;
    const points = Math.round(COURSE.ringPoints * (0.35 + 0.65 * accuracy));
    course.score += points;
    course.nextRing += 1;
    setMessage(course, course.nextRing >= course.rings.length
      ? `All rings flown — land on the runway! +${points}`
      : `Ring ${course.nextRing}/${course.rings.length}  +${points}`);
  }
}

function setMessage(course, text) {
  course.message = text;
  course.messageTime = 3.2;
}

/** Angular difference between two headings, folded into [0, PI]. */
export function headingError(a, b) {
  let diff = Math.abs(a - b) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
}

/**
 * Judge a touchdown: where the plane met the ground, how fast, how steeply and how well
 * aligned. Returns one of the LANDING_* verdicts and updates the score and mission state.
 */
export function judgeTouchdown(course, flight) {
  const onStrip = Math.abs(flight.pos.x - RUNWAY.x) <= RUNWAY.width / 2 + 4
    && Math.abs(flight.pos.z - RUNWAY.z) <= RUNWAY.length / 2;
  const aligned = headingError(flight.heading, RUNWAY.heading) < 0.22
    || headingError(flight.heading, RUNWAY.heading + Math.PI) < 0.22;
  const hardImpact = flight.sinkRate > 7.5 || flight.speed > 62;
  const steepBank = Math.abs(flight.roll) > 0.5;
  // Flying level into a steep face is still flying into a wall.
  const aheadX = flight.pos.x + Math.sin(flight.heading) * 9;
  const aheadZ = flight.pos.z - Math.cos(flight.heading) * 9;
  const wallAhead = heightAt(aheadX, aheadZ) - heightAt(flight.pos.x, flight.pos.z) > 6;

  if (hardImpact || steepBank || wallAhead) {
    course.verdict = LANDING_CRASH;
    course.finished = true;
    return LANDING_CRASH;
  }
  if (onStrip && aligned) {
    if (flight.sinkRate <= 2.6 && flight.speed <= 46) {
      course.score += COURSE.landingPoints;
      course.verdict = LANDING_PERFECT;
      setMessage(course, `Smooth touchdown! +${COURSE.landingPoints}`);
    } else {
      course.score = Math.max(0, course.score - COURSE.roughLandingPenalty);
      course.verdict = LANDING_ROUGH;
      setMessage(course, 'Rough arrival — the airframe felt that one.');
    }
  } else if (onStrip) {
    course.verdict = LANDING_ROUGH;
    course.score = Math.max(0, course.score - COURSE.roughLandingPenalty);
    setMessage(course, 'Down on the strip, but crooked. Mind your heading.');
  } else {
    course.verdict = LANDING_OFFFIELD;
    setMessage(course, 'Off-field landing. Roll out and take off again for the runway.');
  }
  return course.verdict;
}

/** Whether the sortie is complete: a runway verdict and the plane at a standstill. */
export function sortieComplete(course, flight) {
  return (course.verdict === LANDING_PERFECT || course.verdict === LANDING_ROUGH)
    && flight.onGround && flight.speed < 0.5
    && Math.abs(flight.pos.x - RUNWAY.x) <= RUNWAY.width / 2 + 6
    && Math.abs(flight.pos.z - RUNWAY.z) <= RUNWAY.length / 2;
}
