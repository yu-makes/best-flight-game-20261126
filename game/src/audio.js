// Sound, synthesised live with WebAudio — no audio files. A propeller engine whose pitch
// and volume follow the throttle, wind rush that grows with airspeed, a bright chime for
// a ring flown clean, a soft thud for a touchdown and a crunch for a crash. The context
// starts on the pilot's first key or click, as browsers require.

/** Create the sound engine; every method is safe to call before it has started. */
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;

  /** Start the context and the continuous engine/wind loops (idempotent). */
  function start() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    context = new AudioCtor();
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(context.destination);
    engineOsc.start();
    const noise = noiseSource(context);
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = context.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(context.destination);
    noise.start();
  }

  /** Follow the flight state: engine note from throttle, wind from airspeed. */
  function update(flight) {
    if (!context) return;
    const power = flight.engineOut ? 0 : flight.throttle;
    const t = context.currentTime;
    engineOsc.frequency.setTargetAtTime(52 + power * 68 + flight.speed * 0.22, t, 0.08);
    engineGain.gain.setTargetAtTime(flight.crashed ? 0 : 0.015 + power * 0.05, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.12, flight.speed * 0.0013), t, 0.15);
  }

  /** A two-note chime when a ring is flown. */
  function ringChime() {
    blip(880, 0.09, 0.12);
    setTimeout(() => blip(1318, 0.14, 0.1), 70);
  }

  /** A low thud for rubber meeting runway. */
  function touchdownThud() {
    blip(82, 0.16, 0.22, 'sine');
  }

  /** A burst of noise for an arrival the airframe did not survive. */
  function crashCrunch() {
    if (!context) return;
    const noise = noiseSource(context);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.3, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.5);
    noise.connect(gain).connect(context.destination);
    noise.start();
    noise.stop(context.currentTime + 0.55);
    if (engineGain) engineGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
  }

  function blip(frequency, seconds, volume, type = 'triangle') {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start();
    osc.stop(context.currentTime + seconds + 0.02);
  }

  return { start, update, ringChime, touchdownThud, crashCrunch };
}

function noiseSource(context) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}
