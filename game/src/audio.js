// audio.js — all sound is synthesised with WebAudio oscillators and filtered
// noise: stone rumble, granite clicks, brush scratch, score chime. No assets.

let audioContext = null;
let sweepNoise = null;

export function ensureAudio() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audioContext = new Ctor();
  return audioContext;
}

function tone(freqFrom, freqTo, seconds, type, gainPeak, when = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + seconds);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export function playThrowSound(weight) {
  tone(140 + weight * 160, 60, 0.5, 'sine', 0.12);
  tone(900, 300, 0.25, 'triangle', 0.03);
}

export function playStoneClick(impactSpeed) {
  const strength = Math.min(1, impactSpeed / 320);
  if (strength < 0.04) return;
  tone(2100 + strength * 900, 1200, 0.09, 'square', 0.05 + strength * 0.11);
  tone(320, 140, 0.16, 'sine', 0.08 * strength);
}

export function playScoreChime(points) {
  const notes = [523, 659, 784, 1047];
  for (let i = 0; i < Math.min(4, 1 + points); i++) {
    tone(notes[i], notes[i], 0.35, 'triangle', 0.09, i * 0.13);
  }
}

export function playButtonSound() {
  tone(660, 880, 0.09, 'triangle', 0.05);
}

// Looping brush scratch while sweeping; call setSweepingSound(false) to stop.
export function setSweepingSound(on) {
  const ctx = ensureAudio();
  if (!ctx) return;
  if (on && !sweepNoise) {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    sweepNoise = { source, gain };
  } else if (!on && sweepNoise) {
    try { sweepNoise.source.stop(); } catch { /* already stopped */ }
    sweepNoise = null;
  }
}
