// Sons gerados na hora pelo navegador; nenhum arquivo de áudio.
const KEY = 'fliperama.som';
let ctx: AudioContext | null = null;
let on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* sem armazenamento */ }

export const soundOn = () => on;
export function toggleSound() {
  on = !on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* sem armazenamento */ }
}
/** O navegador só libera áudio depois de um toque; chame dentro de um clique. */
export function unlockSound() {
  try { ctx ??= new AudioContext(); void ctx.resume().catch(() => {}); } catch { /* sem áudio */ }
}
function note(freq: number, at: number, length: number, type: OscillatorType, volume: number, to = freq) {
  if (!ctx || !on || ctx.state !== 'running') return;
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length);
}
export const sfx = {
  coin: (n: number) => note(740 * 2 ** ((n % 8) / 12), 0, 0.12, 'triangle', 0.12),
  jump: () => note(260, 0, 0.18, 'sine', 0.16, 560),
  slide: () => note(380, 0, 0.16, 'sine', 0.13, 170),
  lane: () => note(300, 0, 0.06, 'sine', 0.08, 380),
  power: () => [523, 659, 880].forEach((f, i) => note(f, i * 0.07, 0.16, 'triangle', 0.14)),
  crash: () => note(190, 0, 0.35, 'sawtooth', 0.16, 45),
  drop: () => note(210, 0, 0.08, 'triangle', 0.18, 130),
  clear: (level: number) => [0, 4, 7, 12].forEach((s, i) => note(392 * 2 ** ((s + Math.min(level, 6)) / 12), i * 0.055, 0.2, 'triangle', 0.13)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, 0.28, 'triangle', 0.15)),
};
