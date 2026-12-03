// Lantern Market Tycoon — sound effects, synthesized live with WebAudio.
// No audio files, no network: every blip is an oscillator shaped here.

let ctx = null;
let muted = false;

function audio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, startAt, dur, type, vol) {
  const ac = audio();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ac.currentTime + startAt);
  gain.gain.linearRampToValueAtTime(vol, ac.currentTime + startAt + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + startAt + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(ac.currentTime + startAt);
  osc.stop(ac.currentTime + startAt + dur + 0.05);
}

export function playSfx(name) {
  if (muted) return;
  if (name === 'coin') {
    tone(1320, 0, 0.09, 'sine', 0.12);
    tone(1760, 0.07, 0.14, 'sine', 0.1);
  } else if (name === 'build') {
    tone(220, 0, 0.12, 'triangle', 0.16);
    tone(330, 0.08, 0.16, 'triangle', 0.14);
  } else if (name === 'pop') {
    tone(660, 0, 0.07, 'square', 0.06);
    tone(880, 0.05, 0.09, 'square', 0.05);
  } else if (name === 'bad') {
    tone(180, 0, 0.22, 'sawtooth', 0.07);
    tone(140, 0.15, 0.3, 'sawtooth', 0.06);
  } else if (name === 'jingle') {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.1));
  } else if (name === 'click') {
    tone(900, 0, 0.04, 'square', 0.04);
  }
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

/** Drain the world's queued sound requests (called once per frame). */
export function drainSfx(world) {
  while (world.sfx.length > 0) {
    const name = world.sfx.shift();
    if (!world.muted) playSfx(name);
  }
}
