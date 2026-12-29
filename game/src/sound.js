// sound.js — small generated rink sounds, no audio files: the granite
// click of a take-out, the hush of brushes, a soft chime when an end is
// counted. Everything is synthesised with WebAudio after the first
// interaction, and M mutes it.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, gain, type = 'sine', slideTo = null) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

function noiseBurst(seconds, gain, filterFreq) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}

// Granite on granite, louder the harder the hit.
export function stoneClick(strength) {
  const loud = Math.min(1, strength / 320);
  tone(1900 + loud * 700, 0.09, 0.05 + loud * 0.16, 'triangle', 900);
  noiseBurst(0.05, 0.03 + loud * 0.1, 3200);
}

export function deliveryWhoosh() {
  noiseBurst(0.35, 0.05, 700);
}

export function brushSwish() {
  noiseBurst(0.16, 0.028, 2400);
}

export function endChime(scored) {
  if (scored) {
    tone(660, 0.22, 0.09, 'sine');
    setTimeout(() => tone(880, 0.3, 0.09, 'sine'), 130);
  } else {
    tone(440, 0.3, 0.07, 'sine', 392);
  }
}
