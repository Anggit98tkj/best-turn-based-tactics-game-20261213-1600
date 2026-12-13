// audio.js — tiny synthesized WebAudio cues. No files, no network.
// The context only starts after the first click or key, as browsers require.

let context = null;
let muted = false;

export function unlockAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const Factory = window.AudioContext || window.webkitAudioContext;
  if (Factory) context = new Factory();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, seconds, type, volume, slideTo) {
  if (!context || muted) return;
  const start = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(volume || 0.08, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

function noiseBurst(seconds, volume) {
  if (!context || muted) return;
  const start = context.currentTime;
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  source.connect(gain).connect(context.destination);
  source.start(start);
}

export const sound = {
  select() { tone(660, 0.07, 'triangle', 0.05); },
  step() { tone(220, 0.05, 'sine', 0.03); },
  swing() { noiseBurst(0.12, 0.06); tone(320, 0.1, 'sawtooth', 0.03, 140); },
  hit() { noiseBurst(0.16, 0.12); tone(150, 0.16, 'square', 0.07, 70); },
  crit() { tone(880, 0.12, 'square', 0.07, 1320); noiseBurst(0.2, 0.12); },
  miss() { tone(520, 0.14, 'sine', 0.05, 260); },
  shield() { tone(440, 0.18, 'triangle', 0.07, 660); },
  nova() { noiseBurst(0.4, 0.16); tone(110, 0.4, 'sawtooth', 0.09, 55); },
  mark() { tone(990, 0.1, 'triangle', 0.06); tone(1320, 0.12, 'triangle', 0.05); },
  shadow() { tone(300, 0.2, 'sine', 0.06, 900); },
  death() { tone(240, 0.35, 'triangle', 0.08, 60); },
  beacon() { tone(784, 0.16, 'triangle', 0.07); tone(1046, 0.22, 'triangle', 0.07); },
  victory() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.28, 'triangle', 0.09), i * 140);
    });
  },
  defeat() {
    [392, 330, 262, 196].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.3, 'triangle', 0.08), i * 160);
    });
  },
};
