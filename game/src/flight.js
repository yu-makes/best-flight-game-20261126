// The flight model: a forgiving arcade take on real flying. Throttle sets engine power,
// speed trades against climb, bank turns the nose, and below the stall speed the wing
// gives up and the plane sinks and drops its nose — so speed discipline matters.
import { FLIGHT } from './config.js';
import { RUNWAY, heightAt } from './terrain.js';
import { headingVector } from './render3d.js';

/** Events step() can report back to the game. */
export const EVENT_TOUCHDOWN = 1;
export const EVENT_CRASH = 2;
export const EVENT_LIFTOFF = 4;

/** Where a sortie begins: airborne over the south valley, aimed at the first ring. */
export const START = { x: RUNWAY.x - 40, y: 210, z: 1420, heading: 0, speed: 48 };

/** Create the plane's state: position, attitude, speed, throttle, fuel and health. */
export function createFlight() {
  const flight = {
    pos: { x: START.x, y: START.y, z: START.z },
    heading: START.heading,
    pitch: 0,
    roll: 0,
    speed: START.speed,
    throttle: 0.62,
    fuel: FLIGHT.fuelCapacity,
    engineOut: false,
    stalled: false,
    onGround: false,
    sinkRate: 0,
    propAngle: 0,
    crashed: false,
    /** Reset to the sortie start (also used by the screenshot scenes). */
    reset() {
      flight.pos = { x: START.x, y: START.y, z: START.z };
      flight.heading = START.heading;
      flight.pitch = 0;
      flight.roll = 0;
      flight.speed = START.speed;
      flight.throttle = 0.62;
      flight.fuel = FLIGHT.fuelCapacity;
      flight.engineOut = false;
      flight.stalled = false;
      flight.onGround = false;
      flight.sinkRate = 0;
      flight.crashed = false;
    },
    /**
     * Start on final approach instead: lined up with the runway a short leg out,
     * at approach speed with the nose a touch down — the landing drill's opening.
     */
    startOnFinal() {
      flight.reset();
      flight.pos = { x: RUNWAY.x + 3, y: RUNWAY.height + 52, z: RUNWAY.z + 330 };
      flight.heading = RUNWAY.heading;
      flight.pitch = -0.055;
      flight.roll = 0;
      flight.speed = 33;
      flight.throttle = 0.34;
      flight.fuel = 60;
    },
  };
  return flight;
}

/** The plane's unit forward vector from its heading and pitch. */
export function forwardVector(flight) {
  return headingVector(flight.heading, flight.pitch);
}

/** Ground clearance in metres: height above the terrain directly below. */
export function clearance(flight) {
  return flight.pos.y - heightAt(flight.pos.x, flight.pos.z);
}

/**
 * Advance the plane by dt under the pilot's controls
 * ({ pitch: -1..1, roll: -1..1, throttleDelta: -1..1 }).
 * Returns EVENT_TOUCHDOWN or EVENT_CRASH when the ground is met, else 0.
 */
export function stepFlight(flight, controls, dt) {
  if (flight.crashed) return 0;

  flight.throttle = clamp(flight.throttle + controls.throttleDelta * FLIGHT.throttleRate * dt, 0, 1);
  const power = flight.engineOut ? 0 : flight.throttle;
  if (!flight.engineOut) {
    flight.fuel = Math.max(0, flight.fuel - FLIGHT.fuelBurn * flight.throttle * dt * 10);
    if (flight.fuel <= 0) flight.engineOut = true;
  }

  // Attitude answers the controls, eased so the plane feels like it has mass.
  const targetRoll = controls.roll * FLIGHT.maxRoll * (flight.onGround ? 0.15 : 1);
  const targetPitch = controls.pitch * FLIGHT.maxPitch;
  flight.roll += (targetRoll - flight.roll) * Math.min(1, FLIGHT.rollResponse * dt);
  flight.pitch += (targetPitch - flight.pitch) * Math.min(1, FLIGHT.pitchResponse * dt);

  // A banked wing turns the nose; the rate fades as speed rises.
  const turnRate = Math.sin(flight.roll) * 9.8 / Math.max(flight.speed, 12) * 1.9;
  flight.heading += turnRate * dt;

  // Speed: engine thrust against drag, and gravity along the flight path.
  const thrust = power * FLIGHT.engineAccel;
  const drag = FLIGHT.drag * flight.speed * flight.speed;
  const gravity = -Math.sin(flight.pitch) * FLIGHT.gravityAlongPath;
  flight.speed = clamp(flight.speed + (thrust - drag + gravity) * dt, FLIGHT.minSpeed, FLIGHT.maxSpeed);

  // The stall: too slow and the wing stops lifting — sink builds, the nose drops.
  flight.stalled = !flight.onGround && flight.speed < FLIGHT.stallSpeed;
  if (flight.stalled) {
    flight.pitch = Math.max(flight.pitch - 0.55 * dt, -0.5);
  }

  const fwd = forwardVector(flight);
  const previousY = flight.pos.y;
  flight.pos.x += fwd.x * flight.speed * dt;
  flight.pos.y += fwd.y * flight.speed * dt;
  flight.pos.z += fwd.z * flight.speed * dt;
  if (flight.stalled) flight.pos.y -= (FLIGHT.stallSpeed - flight.speed) * 0.55 * dt;
  flight.sinkRate = dt > 0 ? (previousY - flight.pos.y) / dt : 0;

  // Keep the sortie inside the valley; the rim mountains are a wall of rising air (and rock).
  flight.pos.x = clamp(flight.pos.x, -1450, 1450);
  flight.pos.z = clamp(flight.pos.z, -1450, 1450);

  flight.propAngle += dt * (4 + power * 55);

  const ground = heightAt(flight.pos.x, flight.pos.z);
  if (flight.pos.y <= ground + 1.4) {
    flight.pos.y = ground + 1.4;
    return flight.onGround ? 0 : EVENT_TOUCHDOWN;
  }
  flight.onGround = false;
  return 0;
}

/** Roll along the ground after touchdown: speed bleeds off, steering still answers a little. */
export function stepGroundRoll(flight, controls, dt) {
  flight.throttle = clamp(flight.throttle + controls.throttleDelta * FLIGHT.throttleRate * dt, 0, 1);
  const power = flight.engineOut ? 0 : flight.throttle;
  const braking = power < 0.05 ? 7.5 : 4.2;
  flight.speed = clamp(flight.speed + (power * 9 - braking - FLIGHT.drag * flight.speed * flight.speed) * dt, 0, FLIGHT.maxSpeed);
  flight.heading += controls.roll * 0.5 * dt * Math.min(1, flight.speed / 18);
  flight.roll += (0 - flight.roll) * Math.min(1, 4 * dt);
  flight.pitch += (0 - flight.pitch) * Math.min(1, 4 * dt);
  const fwd = headingVector(flight.heading, 0);
  flight.pos.x += fwd.x * flight.speed * dt;
  flight.pos.z += fwd.z * flight.speed * dt;
  flight.pos.y = heightAt(flight.pos.x, flight.pos.z) + 1.4;
  flight.propAngle += dt * (4 + power * 55);
  if (flight.speed > 30 && controls.pitch > 0.3) {
    // Rolling fast and the pilot pulls: a touch-and-go, back into the air.
    flight.onGround = false;
    flight.pitch = 0.18;
    return EVENT_LIFTOFF;
  }
  return 0;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
