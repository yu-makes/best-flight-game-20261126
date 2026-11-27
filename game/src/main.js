// Valley Wings: boot, the frame loop and the screen state machine. The world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one); the renderer paints
// sky, valley, rings, aircraft, instruments and HUD each frame. Screens: the mission-
// select menu (three sorties), play, paused, crash and complete. ?shot=1..4 stages a
// screenshot scene instead of the loop and sets window.__shotReady once it has painted.
import { STEP } from './config.js';
import { createWorld, drawCloudBillboards, drawRings, drawScene, drawSkyAndSun } from './world.js';
import { createRenderer3d, headingVector } from './render3d.js';
import { createFlight, stepFlight, stepGroundRoll, EVENT_LIFTOFF, EVENT_TOUCHDOWN } from './flight.js';
import { createCourse, judgeTouchdown, sortieComplete, updateCourse, LANDING_CRASH, MODES } from './course.js';
import { drawAircraft } from './aircraft.js';
import { drawInstruments } from './instruments.js';
import { drawHud } from './hud.js';
import {
  ACTION_CONFIRM, ACTION_MODE_1, ACTION_MODE_2, ACTION_MODE_3, ACTION_NEXT,
  ACTION_PAUSE, ACTION_PREV, ACTION_RESTART, createInput,
} from './input.js';
import {
  SCREEN_COMPLETE, SCREEN_CRASH, SCREEN_MENU, SCREEN_PAUSED, SCREEN_PLAY,
  drawCompleteScreen, drawCrashScreen, drawMenuScreen, drawPausedScreen, menuLayout,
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
  // Close behind the plane and only a little above it, so the aircraft sits high in
  // the frame — fully clear of the instrument panel at the foot of the screen — and
  // fills a good share of it.
  const desired = {
    x: flight.pos.x - fwd.x * 15.5,
    y: flight.pos.y - fwd.y * 15.5 + 3.0,
    z: flight.pos.z - fwd.z * 15.5,
  };
  const groundBelow = desired.y;
  if (groundBelow < 4) desired.y = 4;
  const target = {
    x: flight.pos.x + fwd.x * 55,
    y: flight.pos.y + fwd.y * 55 + 1.2,
    z: flight.pos.z + fwd.z * 55,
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
function renderFrame(screen, elapsed, cameraOverride, menuSelected = 0) {
  const cam = chaseCamera(screen === 'shot' || screen === SCREEN_MENU, cameraOverride);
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
  if (screen === SCREEN_MENU) {
    drawMenuScreen(context, width, height, menuSelected, readBest());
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
  if (overlay === 'menu') {
    // The mission-select screen, the second sortie highlighted: the menu exactly as
    // the player meets it, over the valley at dusk.
    renderFrame(SCREEN_MENU, 12, undefined, 1);
  } else if (overlay === 'complete') {
    // Parked on the runway: view the plane from its rear quarter, aimed above it so
    // the aircraft sits in the clear band between the debrief panel and the instruments.
    const back = headingVector(flight.heading + 2.45, 0);
    const position = {
      x: flight.pos.x - back.x * 22,
      y: flight.pos.y + 3.6,
      z: flight.pos.z - back.z * 22,
    };
    const target = { x: flight.pos.x, y: flight.pos.y + 6.0, z: flight.pos.z };
    renderFrame(SCREEN_COMPLETE, 12, { position, target, roll: 0 });
  } else {
    renderFrame('shot', 12);
  }
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_MENU;
  let menuSelected = 0;
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let announcedScore = course.score;

  function announce(message) {
    status.textContent = message;
  }

  function startSortie(modeId) {
    course.reset(modeId);
    if (modeId === 'landing-drill') flight.startOnFinal();
    else flight.reset();
    camera.position = null;
    screen = SCREEN_PLAY;
    audio.start();
    announce(modeId === 'landing-drill'
      ? 'Landing drill. You are on final: ease her onto the runway.'
      : 'Flying. Thread the rings, then land on the runway.');
  }

  function backToMenu() {
    flight.reset();
    course.reset();
    camera.position = null;
    screen = SCREEN_MENU;
    announce('Valley Wings. Choose a sortie.');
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
    const click = input.takeClick();
    if (screen === SCREEN_MENU) {
      if (actions & ACTION_PREV) menuSelected = (menuSelected + MODES.length - 1) % MODES.length;
      if (actions & ACTION_NEXT) menuSelected = (menuSelected + 1) % MODES.length;
      const direct = [ACTION_MODE_1, ACTION_MODE_2, ACTION_MODE_3].findIndex((bit) => actions & bit);
      if (direct >= 0) {
        startSortie(MODES[direct].id);
      } else if (click) {
        const { cards } = menuLayout(width, height);
        const hit = cards.findIndex((card) => click.x >= card.x && click.x <= card.x + card.w
          && click.y >= card.y && click.y <= card.y + card.h);
        if (hit >= 0) startSortie(MODES[hit].id);
        // A click elsewhere on the menu launches the highlighted sortie.
        else startSortie(MODES[menuSelected].id);
      } else if (actions & ACTION_CONFIRM) {
        startSortie(MODES[menuSelected].id);
      }
      return;
    }
    if (actions & ACTION_CONFIRM) audio.start();
    if ((actions & ACTION_RESTART) && screen !== SCREEN_MENU) startSortie(course.mode);
    else if ((actions & ACTION_CONFIRM) && (screen === SCREEN_CRASH || screen === SCREEN_COMPLETE)) startSortie(course.mode);
    else if ((actions & ACTION_PAUSE) && (screen === SCREEN_CRASH || screen === SCREEN_COMPLETE)) backToMenu();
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
      if (screen === SCREEN_MENU) {
        // The menu idles over the valley: the parked plane's propeller turns over.
        flight.propAngle += frameSeconds * 30;
      }
    }
    audio.update(flight);
    renderFrame(screen, elapsed, undefined, menuSelected);
  }

  announce('Valley Wings. Choose a sortie: ring run, time trial, or the landing drill.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
