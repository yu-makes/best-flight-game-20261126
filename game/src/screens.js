// The full-screen states drawn over the 3D view: the mission-select menu with its three
// sortie cards, the pause veil, the crash report and the flight-complete debrief. Each is
// a translucent panel so the valley stays visible behind it — the game showing itself,
// even at rest.
import { MODES, formatClock } from './course.js';

/** Screen identifiers the game loop switches between. */
export const SCREEN_MENU = 'menu';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CRASH = 'crash';
export const SCREEN_COMPLETE = 'complete';

/**
 * The menu's geometry, shared by the painter and by click hit-testing: the panel and
 * the three sortie cards inside it, for a canvas of the given size.
 */
export function menuLayout(width, height) {
  const panelW = Math.min(920, width - 48);
  const panelH = 486;
  const panel = { x: width / 2 - panelW / 2, y: height / 2 - panelH / 2 - 6, w: panelW, h: panelH };
  const gap = 16;
  const cardW = (panelW - 72 - gap * 2) / 3;
  const cardH = 196;
  const cardsY = panel.y + 140;
  const cards = MODES.map((mode, i) => ({
    x: panel.x + 36 + i * (cardW + gap),
    y: cardsY,
    w: cardW,
    h: cardH,
  }));
  return { panel, cards };
}

/**
 * The mission-select screen: the game's name over three flyable sorties. The selected
 * card burns amber; the pilot picks with the arrow keys, the digit keys or a click,
 * and ENTER launches the highlighted sortie.
 */
export function drawMenuScreen(context, width, height, selected, best) {
  veil(context, width, height, 0.38);
  const { panel, cards } = menuLayout(width, height);
  panelBox(context, panel.x, panel.y, panel.w, panel.h);
  const cx = width / 2;
  context.save();
  context.textAlign = 'center';
  context.fillStyle = '#ffd97a';
  context.font = '800 54px system-ui, sans-serif';
  context.fillText('VALLEY WINGS', cx, panel.y + 76);
  context.fillStyle = 'rgba(230,242,250,0.95)';
  context.font = '600 18px system-ui, sans-serif';
  context.fillText('One valley, three sorties. Pick your flight.', cx, panel.y + 110);
  cards.forEach((card, i) => drawModeCard(context, card, MODES[i], i, i === selected));
  context.fillStyle = 'rgba(210,230,245,0.92)';
  context.font = '600 15.5px system-ui, sans-serif';
  context.fillText('Choose with ↑ ↓, the keys 1–3, or a click — ENTER takes off', cx, panel.y + 386);
  context.fillStyle = 'rgba(160,200,235,0.85)';
  context.font = '600 14.5px system-ui, sans-serif';
  context.fillText('Steer with the mouse or arrow keys · Throttle Shift / Ctrl or the wheel · Pause P', cx, panel.y + 414);
  if (best > 0) {
    context.fillStyle = 'rgba(230,242,250,0.75)';
    context.font = '600 15px system-ui, sans-serif';
    context.fillText(`Best sortie: ${best} points`, cx, panel.y + 452);
  }
  context.restore();
}

/** One sortie card: its key chip, name, two-line brief and the small print under it. */
function drawModeCard(context, card, mode, index, isSelected) {
  context.save();
  context.beginPath();
  context.roundRect(card.x, card.y, card.w, card.h, 12);
  context.fillStyle = isSelected ? 'rgba(255,176,32,0.13)' : 'rgba(14,22,32,0.88)';
  context.fill();
  context.strokeStyle = isSelected ? '#ffb020' : 'rgba(140,200,240,0.35)';
  context.lineWidth = isSelected ? 3 : 1.5;
  context.stroke();
  // The digit chip the keyboard shortcut answers to.
  context.beginPath();
  context.roundRect(card.x + 16, card.y + 16, 28, 28, 7);
  context.fillStyle = isSelected ? '#ffb020' : 'rgba(140,200,240,0.18)';
  context.fill();
  context.fillStyle = isSelected ? '#14100a' : 'rgba(220,238,250,0.9)';
  context.font = '800 16px system-ui, sans-serif';
  context.textAlign = 'center';
  context.fillText(String(index + 1), card.x + 30, card.y + 36);
  context.textAlign = 'left';
  context.fillStyle = isSelected ? '#ffd97a' : '#f4f9fd';
  context.font = '800 22px system-ui, sans-serif';
  context.fillText(mode.name, card.x + 16, card.y + 82);
  context.fillStyle = 'rgba(230,242,250,0.92)';
  context.font = '600 15px system-ui, sans-serif';
  context.fillText(mode.lines[0], card.x + 16, card.y + 112);
  context.fillText(mode.lines[1], card.x + 16, card.y + 134);
  context.fillStyle = isSelected ? 'rgba(255,217,122,0.95)' : 'rgba(160,200,235,0.8)';
  context.font = '700 11.5px system-ui, sans-serif';
  context.fillText(mode.detail, card.x + 16, card.y + 170);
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
  const progress = course.mode === 'landing-drill'
    ? 'On final approach'
    : `Rings flown: ${course.nextRing} of ${course.rings.length}`;
  context.fillText(`${progress}    Score: ${course.score}`, width / 2, height / 2);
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
  context.font = '700 21px ui-monospace, monospace';
  context.fillText(`SCORE ${course.score}`, width / 2, height / 2 + 8);
  context.font = '600 16px ui-monospace, monospace';
  context.fillStyle = 'rgba(210,230,245,0.9)';
  const progress = course.mode === 'landing-drill'
    ? 'Final approach flown'
    : `Rings ${course.nextRing}/${course.rings.length}`;
  context.fillText(`${course.modeName()} · ${progress} · Time ${formatClock(course.time)} · Fuel left ${Math.round(flight.fuel)}%`, width / 2, height / 2 + 40);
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

function panelBox(context, x, y, w, h) {
  context.save();
  context.fillStyle = 'rgba(10,16,24,0.88)';
  context.strokeStyle = 'rgba(255,176,32,0.5)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.roundRect(x, y, w, h, 14);
  context.fill();
  context.stroke();
  context.restore();
}

function panel(context, cx, cy, w, h) {
  panelBox(context, cx - w / 2, cy - h / 2, w, h);
}
