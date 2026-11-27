// The cockpit: four lit flight instruments on a dark panel at the foot of the screen —
// airspeed indicator, artificial horizon, altimeter and compass — plus fuel and throttle
// readouts. Dials glow amber and cyan on near-black glass, needles answer the flight
// model every frame, and each gauge carries a digital readout so it reads at a glance.
import { FLIGHT } from './config.js';
import { clamp } from './flight.js';

/** Unit conversions the dials are marked in: metres to feet, metres/second to knots. */
export const toFeet = (metres) => metres * 3.28084;
export const toKnots = (ms) => ms * 1.94384;

/** Draw the whole instrument panel for the current flight state. */
export function drawInstruments(context, flight, width, height) {
  const panelY = height - 140;
  drawPanel(context, width, panelY, height);
  const cy = panelY + 54;
  const r = 44;
  const xs = [width / 2 - 213, width / 2 - 71, width / 2 + 71, width / 2 + 213];
  drawAirspeedGauge(context, xs[0], cy, r, toKnots(flight.speed));
  drawArtificialHorizon(context, xs[1], cy, r, flight.pitch, flight.roll);
  drawAltimeterGauge(context, xs[2], cy, r, toFeet(flight.pos.y));
  drawCompassGauge(context, xs[3], cy, r, flight.heading);
  drawFuelAndThrottle(context, width / 2 + 300, panelY + 20, flight);
}

function drawPanel(context, width, panelY, height) {
  context.save();
  const gradient = context.createLinearGradient(0, panelY, 0, height);
  gradient.addColorStop(0, 'rgba(10,14,20,0.88)');
  gradient.addColorStop(1, 'rgba(6,8,12,0.96)');
  context.fillStyle = gradient;
  const x = width / 2 - 430;
  context.beginPath();
  context.roundRect(x, panelY, 860, height - panelY + 12, 16);
  context.fill();
  context.strokeStyle = 'rgba(120,180,220,0.35)';
  context.lineWidth = 1.5;
  context.stroke();
  context.restore();
}

/**
 * The dark glass face and glowing rim every gauge shares. The caption is NOT drawn on
 * the dial: it sits in the clear band below it (see digitalReadout), where neither the
 * needle nor the dial's own numbers can ever reach it.
 */
function gaugeFace(context, x, y, r, label) {
  context.save();
  const face = context.createRadialGradient(x, y, r * 0.15, x, y, r);
  face.addColorStop(0, '#1a222c');
  face.addColorStop(0.85, '#0b0f14');
  face.addColorStop(1, '#05070a');
  context.fillStyle = face;
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(255,176,32,0.75)';
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = 'rgba(140,200,240,0.25)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(x, y, r - 3.5, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = 'rgba(160,200,235,0.78)';
  context.font = '600 10px system-ui, sans-serif';
  context.textAlign = 'center';
  context.fillText(label, x, y + r + 34);
  context.restore();
}

/** Map a value onto a 270-degree dial: min at lower-left, max at lower-right. */
function dialAngle(value, min, max) {
  const t = clamp((value - min) / (max - min), 0, 1);
  return Math.PI * 0.75 + t * Math.PI * 1.5;
}

function drawTicks(context, x, y, r, min, max, step, format) {
  context.save();
  context.fillStyle = 'rgba(220,238,250,0.9)';
  context.strokeStyle = 'rgba(220,238,250,0.75)';
  context.font = `600 ${Math.round(r * 0.19)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let v = min; v <= max + 0.001; v += step) {
    const a = dialAngle(v, min, max);
    const inner = r * 0.78;
    const outer = r * 0.9;
    context.beginPath();
    context.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    context.lineTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer);
    context.lineWidth = 2;
    context.stroke();
    context.fillText(format(v), x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
  }
  context.restore();
}

function drawNeedle(context, x, y, r, angle, colour = '#ffb020') {
  context.save();
  context.strokeStyle = colour;
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x - Math.cos(angle) * r * 0.18, y - Math.sin(angle) * r * 0.18);
  context.lineTo(x + Math.cos(angle) * r * 0.82, y + Math.sin(angle) * r * 0.82);
  context.stroke();
  context.fillStyle = '#dfe9f2';
  context.beginPath();
  context.arc(x, y, 3.5, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

/**
 * The gauge's exact value in a boxed digital window below the dial, the way a glass
 * cockpit shows it: an opaque dark window with a thin rim, so the text stands clear of
 * the needle, the tick numbers and the caption under it — nothing overlaps anything.
 */
function digitalReadout(context, x, y, text) {
  context.save();
  context.font = '700 13px ui-monospace, monospace';
  const w = context.measureText(text).width + 14;
  context.beginPath();
  context.roundRect(x - w / 2, y - 9, w, 18, 4);
  context.fillStyle = 'rgba(3,9,7,0.94)';
  context.fill();
  context.strokeStyle = 'rgba(124,231,196,0.45)';
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = '#7ce7c4';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, x, y + 1);
  context.restore();
}

function drawAirspeedGauge(context, x, y, r, knots) {
  gaugeFace(context, x, y, r, 'AIRSPEED');
  drawTicks(context, x, y, r, 0, 120, 20, (v) => String(v));
  // The stall band, marked red where the wing gives up.
  context.save();
  context.strokeStyle = 'rgba(255,70,50,0.85)';
  context.lineWidth = 3.5;
  context.beginPath();
  context.arc(x, y, r * 0.84, dialAngle(0, 0, 120), dialAngle(toKnots(FLIGHT.stallSpeed), 0, 120));
  context.stroke();
  context.restore();
  drawNeedle(context, x, y, r, dialAngle(knots, 0, 120));
  digitalReadout(context, x, y + r + 11, `${Math.round(knots)} KT`);
}

function drawArtificialHorizon(context, x, y, r, pitch, roll) {
  gaugeFace(context, x, y, r, 'HORIZON');
  context.save();
  context.beginPath();
  context.arc(x, y, r * 0.86, 0, Math.PI * 2);
  context.clip();
  context.translate(x, y);
  context.rotate(-roll);
  const pitchPixels = pitch * 130;
  context.fillStyle = '#3f74a8';
  context.fillRect(-r, -r + pitchPixels, r * 2, r * 2);
  context.fillStyle = '#8a6a42';
  context.fillRect(-r, pitchPixels, r * 2, r * 2);
  context.strokeStyle = 'rgba(255,255,255,0.9)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-r, pitchPixels);
  context.lineTo(r, pitchPixels);
  context.stroke();
  context.strokeStyle = 'rgba(255,255,255,0.55)';
  context.lineWidth = 1.5;
  for (const mark of [-20, -10, 10, 20]) {
    const yy = pitchPixels - mark * 1.6;
    const half = mark % 20 === 0 ? r * 0.32 : r * 0.2;
    context.beginPath();
    context.moveTo(-half, yy);
    context.lineTo(half, yy);
    context.stroke();
  }
  context.restore();
  // The fixed aircraft symbol the horizon moves behind.
  context.save();
  context.strokeStyle = '#ffb020';
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x - r * 0.52, y);
  context.lineTo(x - r * 0.16, y);
  context.lineTo(x - r * 0.16, y + r * 0.12);
  context.moveTo(x + r * 0.52, y);
  context.lineTo(x + r * 0.16, y);
  context.lineTo(x + r * 0.16, y + r * 0.12);
  context.stroke();
  context.fillStyle = '#ffb020';
  context.beginPath();
  context.arc(x, y, 2.6, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawAltimeterGauge(context, x, y, r, feet) {
  gaugeFace(context, x, y, r, 'ALTIMETER');
  drawTicks(context, x, y, r, 0, 1000, 100, (v) => String(v / 100));
  drawNeedle(context, x, y, r, dialAngle(feet % 1000, 0, 1000), '#7ce7c4');
  drawNeedle(context, x, y, r * 0.55, dialAngle(Math.floor(feet / 1000) * 100, 0, 1000), '#dfe9f2');
  digitalReadout(context, x, y + r + 11, `${Math.round(feet)} FT`);
}

function drawCompassGauge(context, x, y, r, heading) {
  gaugeFace(context, x, y, r, 'HEADING');
  context.save();
  context.beginPath();
  context.arc(x, y, r * 0.86, 0, Math.PI * 2);
  context.clip();
  context.translate(x, y);
  context.rotate(-heading);
  const cardinals = [[0, 'N'], [Math.PI / 2, 'E'], [Math.PI, 'S'], [Math.PI * 1.5, 'W']];
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg * Math.PI) / 180 - Math.PI / 2;
    context.strokeStyle = 'rgba(220,238,250,0.7)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    context.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
    context.stroke();
  }
  for (const [a0, letter] of cardinals) {
    const a = a0 - Math.PI / 2;
    context.fillStyle = letter === 'N' ? '#ff6a55' : 'rgba(230,242,250,0.95)';
    context.font = `700 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
    context.fillText(letter, Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52);
  }
  context.restore();
  // The lubber line the card is read against.
  context.save();
  context.fillStyle = '#ffb020';
  context.beginPath();
  context.moveTo(x, y - r * 0.97);
  context.lineTo(x - 5, y - r * 0.8);
  context.lineTo(x + 5, y - r * 0.8);
  context.closePath();
  context.fill();
  context.restore();
  const degrees = Math.round(((heading * 180) / Math.PI % 360 + 360) % 360);
  digitalReadout(context, x, y + r + 11, `${String(degrees).padStart(3, '0')}°`);
}

/** Fuel as a vertical tank bar and throttle as a horizontal power bar, right of the gauges. */
function drawFuelAndThrottle(context, x, y, flight) {
  context.save();
  context.fillStyle = 'rgba(190,220,245,0.85)';
  context.font = '600 11px system-ui, sans-serif';
  context.textAlign = 'left';
  context.fillText('FUEL', x, y + 4);
  const fuelHeight = 62;
  context.strokeStyle = 'rgba(160,200,235,0.6)';
  context.lineWidth = 1.5;
  context.strokeRect(x, y + 10, 16, fuelHeight);
  const level = (flight.fuel / FLIGHT.fuelCapacity) * fuelHeight;
  context.fillStyle = flight.fuel < 22 ? '#ff5a45' : '#57c96b';
  context.fillRect(x + 2, y + 10 + fuelHeight - level, 12, level);
  context.fillStyle = 'rgba(190,220,245,0.85)';
  context.fillText('THR', x + 30, y + 4);
  context.strokeRect(x + 30, y + 10, 74, 10);
  context.fillStyle = '#ffb020';
  context.fillRect(x + 31.5, y + 11.5, 71 * (flight.engineOut ? 0 : flight.throttle), 7);
  context.fillStyle = flight.engineOut ? '#ff5a45' : 'rgba(190,220,245,0.85)';
  context.font = '600 11px system-ui, sans-serif';
  context.fillText(flight.engineOut ? 'ENGINE OUT' : `${Math.round(flight.throttle * 100)}% PWR`, x + 30, y + 36);
  context.restore();
}
