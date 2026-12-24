// audio.js — every sound is synthesised: bells, hooves, wind, river, UI.
// No audio files ship with the game; WebAudio oscillators and filtered
// noise carry the whole soundscape, and M mutes it.

let ctx = null;
let master = null;
let muted = false;
let windGain = null;
let riverGain = null;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  windGain = startNoiseLoop(420, 0.012);
  riverGain = startNoiseLoop(900, 0.0);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.55;
  return muted;
}

// A looping noise buffer through a band-pass filter: wind and river beds.
function startNoiseLoop(freq, level) {
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = level;
  src.connect(filter).connect(gain).connect(master);
  src.start();
  return gain;
}

// The beds breathe with the world: wind rises on high ground and at speed,
// the river swells as you approach its banks.
export function updateAmbience(windLevel, riverLevel) {
  if (!ctx) return;
  const t = ctx.currentTime;
  windGain.gain.setTargetAtTime(0.008 + windLevel * 0.05, t, 0.4);
  riverGain.gain.setTargetAtTime(riverLevel * 0.09, t, 0.4);
}

function tone(freq, dur, type, level, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// A bell is a stack of inharmonic partials with a long decay; each tower
// gets its own base pitch so the round climbs a scale as you travel.
export function ringBell(step) {
  if (!ctx || muted) return;
  const base = 392 * Math.pow(2, step / 12);
  const partials = [[1, 0.32], [2.02, 0.18], [2.74, 0.12], [3.76, 0.07], [5.4, 0.04]];
  for (const [ratio, level] of partials) {
    tone(base * ratio, 3.4, 'sine', level);
  }
  tone(base * 0.5, 2.2, 'triangle', 0.1);
  // A second, softer strike a beat later, as if the rope settles.
  setTimeout(() => tone(base, 2.6, 'sine', 0.14), 620);
}

export function playStep(onRoad, mounted) {
  const base = mounted ? 90 : 140;
  tone(base + Math.random() * 30, 0.09, 'triangle', onRoad ? 0.05 : 0.035,
       base * 0.6);
}

export function playPickup(kind) {
  const notes = { waystone: 660, plum: 880, letter: 740, herb: 560 };
  const f = notes[kind] || 700;
  tone(f, 0.16, 'sine', 0.14);
  setTimeout(() => tone(f * 1.5, 0.22, 'sine', 0.12), 90);
}

export function playQuest() {
  [523, 659, 784].forEach((f, i) =>
    setTimeout(() => tone(f, 0.35, 'triangle', 0.13), i * 130));
}

export function playTalk() {
  tone(520 + Math.random() * 120, 0.08, 'sine', 0.06);
}

export function playSplash() {
  tone(300, 0.25, 'sine', 0.08, 120);
}

export function playWhistle() {
  tone(1400, 0.28, 'sine', 0.07, 1900);
  setTimeout(() => tone(1900, 0.2, 'sine', 0.06, 1500), 300);
}

// A gentle plucked melody that drifts in while you ride the open road.
// Pentatonic, sparse, and quiet enough to forget it is there.
const SCALE = [262, 294, 330, 392, 440, 523, 587];
let musicTimer = 0;
export function updateMusic(dt, riding) {
  if (!ctx || muted || !riding) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  musicTimer = 1.6 + Math.random() * 2.4;
  const f = SCALE[Math.floor(Math.random() * SCALE.length)];
  tone(f, 1.4, 'triangle', 0.045);
  if (Math.random() < 0.4) {
    setTimeout(() => tone(f * 1.5, 1.1, 'sine', 0.03), 420);
  }
}
