// The full-screen states drawn over the 3D view: the title card with its controls table,
// the pause veil, the crash report and the flight-complete debrief. Each is a translucent
// panel so the valley stays visible behind it — the game showing itself, even at rest.

/** Screen identifiers the game loop switches between. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CRASH = 'crash';
export const SCREEN_COMPLETE = 'complete';

/** The title card: the game's name, what the sortie asks, and how to fly it. */
export function drawTitleScreen(context, width, height, best) {
  veil(context, width, height, 0.42);
  panel(context, width / 2, height / 2 - 24, 720, 400);
  context.save();
  context.textAlign = 'center';
  context.fillStyle = '#ffd97a';
  context.font = '800 54px system-ui, sans-serif';
  context.fillText('VALLEY WINGS', width / 2, height / 2 - 138);
  context.fillStyle = 'rgba(230,242,250,0.95)';
  context.font = '600 19px system-ui, sans-serif';
  context.fillText('Thread the eight glowing rings of the valley — then land on the runway.', width / 2, height / 2 - 102);
  const rows = [
    ['Pitch', 'Mouse, ↑ / ↓ or W / S'],
    ['Roll & turn', 'Mouse, ← / → or A / D'],
    ['Throttle', 'Shift / Ctrl, Q / E, or the mouse wheel'],
    ['Pause', 'P or Esc'],
    ['Fly again', 'R'],
  ];
  context.font = '600 16px system-ui, sans-serif';
  rows.forEach(([action, keys], i) => {
    const y = height / 2 - 58 + i * 27;
    context.textAlign = 'right';
    context.fillStyle = 'rgba(160,200,235,0.9)';
    context.fillText(action, width / 2 - 18, y);
    context.textAlign = 'left';
    context.fillStyle = 'rgba(240,247,252,0.96)';
    context.fillText(keys, width / 2 + 18, y);
  });
  context.textAlign = 'center';
  context.fillStyle = '#7ce7c4';
  context.font = '700 21px system-ui, sans-serif';
  context.fillText('Press SPACE or click to take off', width / 2, height / 2 + 108);
  if (best > 0) {
    context.fillStyle = 'rgba(230,242,250,0.75)';
    context.font = '600 15px system-ui, sans-serif';
    context.fillText(`Best sortie: ${best} points`, width / 2, height / 2 + 140);
  }
  context.restore();
}

/** The pause veil: the sortie waits, exactly where it was left. */
export function drawPausedScreen(context, width, height) {
  veil(context, width, height, 0.45);
  context.save();
  context.textAlign = 'center';
  context.fillStyle = '#f4f9fd';
  context.font = '800 40px system-ui, sans-serif';
  context.fillText('PAUSED', width / 2, height / 2 - 8);
  context.fillStyle = 'rgba(230,242,250,0.85)';
  context.font = '600 17px system-ui, sans-serif';
  context.fillText('Press P, Esc or Space to keep flying', width / 2, height / 2 + 28);
  context.restore();
}

/** The crash report: what happened, what it cost, and the way back up. */
export function drawCrashScreen(context, width, height, course) {
  veil(context, width, height, 0.5);
  panel(context, width / 2, height / 2, 520, 210);
  context.save();
  context.textAlign = 'center';
  context.fillStyle = '#ff7a5e';
  context.font = '800 38px system-ui, sans-serif';
  context.fillText('CRASHED', width / 2, height / 2 - 48);
  context.fillStyle = 'rgba(240,247,252,0.95)';
  context.font = '600 17px system-ui, sans-serif';
  context.fillText(`Rings flown: ${course.nextRing} of ${course.rings.length}    Score: ${course.score}`, width / 2, height / 2);
  context.fillStyle = '#7ce7c4';
  context.font = '700 19px system-ui, sans-serif';
  context.fillText('Press R or Space to fly again', width / 2, height / 2 + 52);
  context.restore();
}

/** The debrief: verdict, score breakdown and the invitation to beat it. */
export function drawCompleteScreen(context, width, height, course, flight) {
  veil(context, width, height, 0.3);
  panel(context, width / 2, height / 2, 560, 250);
  context.save();
  context.textAlign = 'center';
  context.fillStyle = '#ffd97a';
  context.font = '800 36px system-ui, sans-serif';
  context.fillText('FLIGHT COMPLETE', width / 2, height / 2 - 72);
  context.fillStyle = 'rgba(240,247,252,0.96)';
  context.font = '600 18px system-ui, sans-serif';
  const verdictLine = course.verdict === 'perfect' ? 'A smooth, straight touchdown on the runway.' : 'Down on the runway — firmly, but down.';
  context.fillText(verdictLine, width / 2, height / 2 - 34);
  const clock = `${Math.floor(course.time / 60)}:${String(Math.floor(course.time % 60)).padStart(2, '0')}`;
  context.font = '700 21px ui-monospace, monospace';
  context.fillText(`SCORE ${course.score}`, width / 2, height / 2 + 8);
  context.font = '600 16px ui-monospace, monospace';
  context.fillStyle = 'rgba(210,230,245,0.9)';
  context.fillText(`Rings ${course.nextRing}/${course.rings.length} · Time ${clock} · Fuel left ${Math.round(flight.fuel)}%`, width / 2, height / 2 + 40);
  context.fillStyle = '#7ce7c4';
  context.font = '700 19px system-ui, sans-serif';
  context.fillText('Press R or Space to fly the valley again', width / 2, height / 2 + 84);
  context.restore();
}

function veil(context, width, height, alpha) {
  context.save();
  context.fillStyle = `rgba(6,10,16,${alpha})`;
  context.fillRect(0, 0, width, height);
  context.restore();
}

function panel(context, cx, cy, w, h) {
  context.save();
  context.fillStyle = 'rgba(10,16,24,0.88)';
  context.strokeStyle = 'rgba(255,176,32,0.5)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.roundRect(cx - w / 2, cy - h / 2, w, h, 14);
  context.fill();
  context.stroke();
  context.restore();
}
