// Valley Wings: boot, the frame loop and the screen state machine. The world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one); the renderer paints
// sky, valley, rings, aircraft, instruments and HUD each frame. Screens: title, play,
// paused, crash and complete. ?shot=1..4 stages a screenshot scene instead of the loop
// and sets window.__shotReady once it has painted.
import { STEP } from './config.js';
import { createWorld, drawCloudBillboards, drawRings, drawScene, drawSkyAndSun } from './world.js';
import { createRenderer3d, headingVector } from './render3d.js';
import { createFlight, stepFlight, stepGroundRoll, EVENT_LIFTOFF, EVENT_TOUCHDOWN } from './flight.js';
import { createCourse, judgeTouchdown, sortieComplete, updateCourse, LANDING_CRASH } from './course.js';
import { drawAircraft } from './aircraft.js';
import { drawInstruments } from './instruments.js';
import { drawHud } from './hud.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import {
  SCREEN_COMPLETE, SCREEN_CRASH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  drawCompleteScreen, drawCrashScreen, drawPausedScreen, drawTitleScreen,
} from './screens.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'valley-wings-best';
const SEED = 20261126;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const context = canvas.getContext('2d');

const world = createWorld(SEED);
const flight = createFlight();
const course = createCourse();
const audio = createAudio();

let width = 0;
let height = 0;
let renderer = null;

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * window.devicePixelRatio);
  canvas.height = Math.round(height * window.devicePixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
  renderer = createRenderer3d(context, width, height);
}
window.addEventListener('resize', resize);
resize();

/** The chase camera for the plane's current state, optionally snapped (no smoothing). */
const camera = { position: null, target: null };
function chaseCamera(snap, override) {
  if (override) return override;
  const fwd = headingVector(flight.heading, flight.pitch * 0.55);
  const desired = {
    x: flight.pos.x - fwd.x * 22,
    y: flight.pos.y - fwd.y * 22 + 6.8,
    z: flight.pos.z - fwd.z * 22,
  };
  const groundBelow = desired.y;
  if (groundBelow < 4) desired.y = 4;
  const target = {
    x: flight.pos.x + fwd.x * 70,
    y: flight.pos.y + fwd.y * 70 + 2.5,
    z: flight.pos.z + fwd.z * 70,
  };
  if (snap || !camera.position) {
    camera.position = desired;
    camera.target = target;
  } else {
    const blend = 0.35;
    camera.position = lerpPoint(camera.position, desired, blend);
    camera.target = lerpPoint(camera.target, target, blend);
  }
  return { position: camera.position, target: camera.target, roll: flight.roll * 0.5 };
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** Paint one whole frame: sky, the 3D scene, then instruments, HUD and any overlay. */
function renderFrame(screen, elapsed, cameraOverride) {
  const cam = chaseCamera(screen === 'shot', cameraOverride);
  renderer.setCamera(cam.position, cam.target, cam.roll);
  drawSkyAndSun(context, renderer, cam.position, width, height);
  drawScene(renderer, world, cam.position, elapsed);
  drawRings(renderer, course);
  renderer.flush();
  drawCloudBillboards(context, renderer, world.scenery.clouds, elapsed, width, height);
  // The aircraft is painted in its own pass, over the scenery: the chase camera is
  // always a few metres behind it, so it is the nearest thing in the world and must
  // never be overpainted by a ground polygon the painter sorted by centre depth.
  drawAircraft(renderer, flight);
  renderer.flush();
  if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === 'shot') {
    drawHud(context, flight, course, width, height, elapsed);
    drawInstruments(context, flight, width, height);
  }
  if (screen === SCREEN_TITLE) {
    drawInstruments(context, flight, width, height);
    drawTitleScreen(context, width, height, readBest());
  } else if (screen === SCREEN_PAUSED) {
    drawPausedScreen(context, width, height);
  } else if (screen === SCREEN_CRASH) {
    drawInstruments(context, flight, width, height);
    drawCrashScreen(context, width, height, course);
  } else if (screen === SCREEN_COMPLETE) {
    drawInstruments(context, flight, width, height);
    drawCompleteScreen(context, width, height, course, flight);
  }
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const overlay = stageShot(name, flight, course);
  if (overlay === 'complete') {
    // Parked on the runway: view the plane from its rear quarter, just off the strip,
    // aimed so it sits in the clear band between the debrief panel and the instruments.
    const back = headingVector(flight.heading + 2.45, 0);
    const position = {
      x: flight.pos.x - back.x * 26 - 12,
      y: flight.pos.y + 5.5,
      z: flight.pos.z - back.z * 26,
    };
    const target = { x: flight.pos.x, y: flight.pos.y + 9, z: flight.pos.z };
    renderFrame(SCREEN_COMPLETE, 12, { position, target, roll: 0 });
  } else if (name === '3') {
    // The banked turn: a rear three-quarter camera, offset to the high wing's side,
    // so the bank reads as a turn and the plane stays framed over the valley.
    const fwd = headingVector(flight.heading, flight.pitch);
    const right = { x: Math.cos(flight.heading), y: 0, z: Math.sin(flight.heading) };
    const position = {
      x: flight.pos.x - fwd.x * 25 + right.x * 7,
      y: flight.pos.y - fwd.y * 25 + 6.8,
      z: flight.pos.z - fwd.z * 25 + right.z * 7,
    };
    const target = {
      x: flight.pos.x + fwd.x * 46,
      y: flight.pos.y + fwd.y * 46 + 1,
      z: flight.pos.z + fwd.z * 46,
    };
    renderFrame('shot', 12, { position, target, roll: flight.roll * 0.45 });
  } else {
    renderFrame('shot', 12);
  }
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let announcedScore = course.score;

  function announce(message) {
    status.textContent = message;
  }

  function startSortie() {
    flight.reset();
    course.reset();
    camera.position = null;
    screen = SCREEN_PLAY;
    audio.start();
    announce('Flying. Thread the rings, then land on the runway.');
  }

  function finishSortie() {
    screen = SCREEN_COMPLETE;
    course.finished = true;
    if (course.score > readBest()) saveBest(course.score);
    announce(`Flight complete. Score ${course.score}.`);
  }

  function stepOnce() {
    const controls = input.controls();
    const previousPos = { ...flight.pos };
    const previousRing = course.nextRing;
    let event = 0;
    if (flight.onGround) event = stepGroundRoll(flight, controls, STEP);
    else event = stepFlight(flight, controls, STEP);
    if (!flight.onGround) updateCourse(course, flight, previousPos, STEP);
    if (course.nextRing > previousRing) audio.ringChime();
    if (event === EVENT_TOUCHDOWN) {
      const verdict = judgeTouchdown(course, flight);
      if (verdict === LANDING_CRASH) {
        flight.crashed = true;
        screen = SCREEN_CRASH;
        audio.crashCrunch();
        announce('Crashed.');
      } else {
        flight.onGround = true;
        audio.touchdownThud();
        announce('Touchdown.');
      }
    }
    if (event === EVENT_LIFTOFF) announce('Airborne again.');
    if (screen === SCREEN_PLAY && sortieComplete(course, flight)) finishSortie();
    if (course.score !== announcedScore) announcedScore = course.score;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) audio.start();
    if ((actions & ACTION_CONFIRM) && (screen === SCREEN_TITLE || screen === SCREEN_CRASH || screen === SCREEN_COMPLETE)) startSortie();
    else if ((actions & ACTION_RESTART) && screen !== SCREEN_TITLE) startSortie();
    else if ((actions & ACTION_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += frameSeconds;
    handleActions();
    flight.throttle = Math.min(1, Math.max(0, flight.throttle + input.takeWheelThrottle()));
    if (screen === SCREEN_PLAY) {
      accumulator += frameSeconds;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepOnce();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      if (screen === SCREEN_TITLE) {
        // The title idles over the valley: the plane flies itself in a slow circuit.
        flight.propAngle += frameSeconds * 30;
      }
    }
    audio.update(flight);
    renderFrame(screen, elapsed);
  }

  announce('Valley Wings. Press Space or click to take off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
