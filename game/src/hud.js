// The head-up display: the three numbers a pilot scans for — altitude, speed, heading —
// big across the top; a bordered mission panel beside them carrying the sortie's name,
// the current objective with its progress, the score and the fuel state; a centre
// reticle with a steering cue to the next target; and the warnings and messages the
// sortie speaks with (STALL, LOW FUEL, ring confirmations, landing calls).
import { toFeet, toKnots } from './instruments.js';
import { PAR_TIME, formatClock } from './course.js';
import { RUNWAY } from './terrain.js';

/** Draw the full HUD for a frame of flight. */
export function drawHud(context, flight, course, width, height, time) {
  drawTopStrip(context, flight, course, width);
  drawReticleAndCue(context, flight, course, width, height);
  drawWarnings(context, flight, width, height, time);
  if (course.messageTime > 0 && course.message) drawMessage(context, course.message, width, height);
}

function drawTopStrip(context, flight, course, width) {
  context.save();
  context.fillStyle = 'rgba(8,12,18,0.72)';
  context.fillRect(0, 0, width, 64);
  context.fillStyle = 'rgba(120,180,220,0.4)';
  context.fillRect(0, 64, width, 1.5);
  const blocks = [
    ['ALT', `${Math.round(toFeet(flight.pos.y))} FT`],
    ['SPD', `${Math.round(toKnots(flight.speed))} KT`],
    ['HDG', `${String(Math.round(((flight.heading * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0')}°`],
  ];
  context.textBaseline = 'alphabetic';
  blocks.forEach(([label, value], i) => {
    const x = 26 + i * 168;
    context.fillStyle = 'rgba(160,200,235,0.8)';
    context.font = '600 12px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText(label, x, 22);
    context.fillStyle = '#f4f9fd';
    context.font = '700 30px ui-monospace, monospace';
    context.fillText(value, x, 54);
  });
  drawMissionPanel(context, flight, course, width);
  context.restore();
}

/**
 * The mission panel: a bordered card at the top right that always answers the three
 * questions a spectator asks — what sortie is this, what is the pilot doing now, and
 * how is it going. Objective with a segment progress bar, score, fuel and the clock.
 */
function drawMissionPanel(context, flight, course, width) {
  const panelW = 348;
  const x = width - panelW - 12;
  const y = 7;
  const h = 50;
  context.save();
  context.beginPath();
  context.roundRect(x, y, panelW, h, 8);
  context.fillStyle = 'rgba(8,14,20,0.8)';
  context.fill();
  context.strokeStyle = 'rgba(255,176,32,0.5)';
  context.lineWidth = 1.2;
  context.stroke();
  const target = course.target();
  const objective = course.finished
    ? 'SORTIE COMPLETE'
    : target ? `RING ${course.nextRing + 1} OF ${course.rings.length}` : 'FINAL APPROACH — RUNWAY';
  // First row: the objective in amber, the score at the panel's right edge.
  context.textAlign = 'left';
  context.fillStyle = '#ffb020';
  context.font = '700 15.5px system-ui, sans-serif';
  context.fillText(objective, x + 12, y + 21);
  context.textAlign = 'right';
  context.fillStyle = '#f4f9fd';
  context.font = '700 15.5px ui-monospace, monospace';
  context.fillText(`SCORE ${course.score}`, x + panelW - 12, y + 21);
  // Second row: one segment per ring (flown green, next amber, to come dim), then
  // the fuel state and the clock. The drill has no rings left to fly: it names itself.
  if (course.mode === 'landing-drill') {
    context.textAlign = 'left';
    context.fillStyle = 'rgba(230,242,250,0.9)';
    context.font = '600 12.5px system-ui, sans-serif';
    context.fillText('LANDING DRILL', x + 12, y + 41);
  } else {
    const segW = 15;
    const segGap = 4;
    course.rings.forEach((ring, i) => {
      const sx = x + 12 + i * (segW + segGap);
      context.beginPath();
      context.roundRect(sx, y + 32, segW, 7, 3);
      if (ring.passed) context.fillStyle = '#37d67a';
      else if (i === course.nextRing) context.fillStyle = '#ffb020';
      else context.fillStyle = 'rgba(160,200,235,0.3)';
      context.fill();
    });
  }
  const fuel = Math.max(0, Math.round(flight.fuel));
  context.textAlign = 'right';
  context.font = '600 13px ui-monospace, monospace';
  context.fillStyle = flight.engineOut || fuel < 22 ? '#ff5a45' : fuel < 50 ? '#ffb020' : 'rgba(230,242,250,0.92)';
  const clock = course.mode === 'time-trial'
    ? `${formatClock(course.time)} / ${formatClock(PAR_TIME)}`
    : formatClock(course.time);
  context.fillText(`FUEL ${fuel}%   ${clock}`, x + panelW - 12, y + 41);
  context.restore();
}

/** The centre reticle, and around it a chevron pointing the way to the next target. */
function drawReticleAndCue(context, flight, course, width, height) {
  const cx = width / 2;
  const cy = height / 2 - 16;
  context.save();
  context.strokeStyle = 'rgba(124,231,196,0.85)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(cx, cy, 15, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.moveTo(cx - 34, cy);
  context.lineTo(cx - 21, cy);
  context.moveTo(cx + 21, cy);
  context.lineTo(cx + 34, cy);
  context.moveTo(cx, cy - 34);
  context.lineTo(cx, cy - 21);
  context.stroke();
  const goal = course.target() || (course.onFinal() ? { x: RUNWAY.x, y: RUNWAY.height + 30, z: RUNWAY.z } : null);
  if (goal) {
    const bearing = Math.atan2(goal.x - flight.pos.x, -(goal.z - flight.pos.z));
    const relative = signedAngle(bearing - flight.heading);
    const radius = 52;
    const ax = cx + Math.sin(relative) * radius;
    const ay = cy - Math.cos(relative) * radius;
    context.translate(ax, ay);
    context.rotate(relative);
    context.fillStyle = '#ffb020';
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(6.5, 6);
    context.lineTo(0, 2.5);
    context.lineTo(-6.5, 6);
    context.closePath();
    context.fill();
    context.restore();
    const distance = Math.round(Math.hypot(goal.x - flight.pos.x, goal.z - flight.pos.z));
    context.fillStyle = 'rgba(230,242,250,0.85)';
    context.font = '600 13px ui-monospace, monospace';
    context.textAlign = 'center';
    context.fillText(course.target() ? `RING ${distance} M` : `RUNWAY ${distance} M`, cx, cy + 84);
  } else {
    context.restore();
  }
}

function signedAngle(angle) {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Flight-critical warnings, flashing where the pilot cannot miss them. */
function drawWarnings(context, flight, width, height, time) {
  const warnings = [];
  if (flight.stalled) warnings.push('STALL');
  if (flight.engineOut) warnings.push('ENGINE OUT — GLIDE');
  else if (flight.fuel < 22) warnings.push('LOW FUEL');
  if (!flight.onGround && flight.sinkRate > 6.5) warnings.push('SINK RATE');
  if (!warnings.length) return;
  if (Math.floor(time * 2.4) % 2 === 0) return; // blink
  context.save();
  context.fillStyle = '#ff5a45';
  context.font = '800 25px system-ui, sans-serif';
  context.textAlign = 'center';
  context.fillText(warnings.join('   ·   '), width / 2, 104);
  context.restore();
}

function drawMessage(context, message, width, height) {
  context.save();
  context.font = '700 22px system-ui, sans-serif';
  context.textAlign = 'center';
  const w = context.measureText(message).width + 44;
  context.fillStyle = 'rgba(8,14,20,0.78)';
  context.beginPath();
  context.roundRect(width / 2 - w / 2, height - 190, w, 42, 10);
  context.fill();
  context.fillStyle = '#ffd97a';
  context.fillText(message, width / 2, height - 161);
  context.restore();
}
