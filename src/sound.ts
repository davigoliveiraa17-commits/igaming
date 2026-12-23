// Música e efeitos originais, gerados na hora pelo navegador. Nenhum arquivo de áudio.
type Channel = 'music' | 'fx';
export type Song = 'corrida' | 'blocos' | 'pinguim' | 'pitanga' | 'boto';
const KEY = { music: 'fliperama.musica', fx: 'fliperama.som' };
const LABEL = { music: 'Música', fx: 'Efeitos' };
const on = { music: true, fx: true };
try { for (const c of ['music', 'fx'] as const) on[c] = localStorage.getItem(KEY[c]) !== '0'; } catch { /* sem armazenamento */ }

let ctx: AudioContext | null = null;
let bus: Record<Channel, GainNode>;
let hiss: AudioBuffer;

/** O navegador só libera áudio depois de um toque; chame dentro de um clique. */
export function unlockSound() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const limit = ctx.createDynamicsCompressor();
      limit.connect(ctx.destination);
      const make = (c: Channel) => { const g = ctx!.createGain(); g.gain.value = on[c] ? 1 : 0; g.connect(limit); return g; };
      bus = { music: make('music'), fx: make('fx') };
      hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx?.suspend() : ctx?.resume())?.catch(() => {}); });
    }
    void ctx.resume().catch(() => {});
  } catch { ctx = null; }
}

function note(c: Channel, freq: number, at: number, length: number, type: OscillatorType, volume: number, to = freq) {
  if (!ctx || !on[c] || ctx.state !== 'running') return;
  const t = Math.max(at, ctx.currentTime), osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(bus[c]);
  osc.start(t); osc.stop(t + length + 0.02);
}
function noise(c: Channel, at: number, length: number, volume: number, freq: number, to = freq, kind: BiquadFilterType = 'bandpass') {
  if (!ctx || !on[c] || ctx.state !== 'running') return;
  const t = Math.max(at, ctx.currentTime), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = hiss; src.loop = true;
  f.type = kind; f.frequency.setValueAtTime(freq, t);
  if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(f).connect(gain).connect(bus[c]);
  src.start(t, Math.random() * 0.3); src.stop(t + length);
}
const now = () => ctx?.currentTime ?? 0;
const fx = (freq: number, delay: number, length: number, type: OscillatorType, volume: number, to?: number) => note('fx', freq, now() + delay, length, type, volume, to);
const air = (delay: number, length: number, volume: number, freq: number, to?: number, kind?: BiquadFilterType) => noise('fx', now() + delay, length, volume, freq, to, kind);
const semi = (n: number) => 2 ** (n / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const sfx = {
  // corrida
  coin: (streak: number) => { const f = 880 * semi(SCALE[Math.min(streak, SCALE.length - 1)]); fx(f, 0, 0.07, 'square', 0.05); fx(f * 1.5, 0.05, 0.2, 'triangle', 0.13); },
  step: (left: boolean) => { fx(left ? 120 : 105, 0, 0.05, 'sine', 0.13, 60); air(0, 0.03, 0.05, 1800); },
  jump: () => { fx(240, 0, 0.2, 'sine', 0.18, 620); air(0, 0.18, 0.1, 500, 2400); },
  land: () => { fx(150, 0, 0.11, 'sine', 0.24, 55); air(0, 0.09, 0.14, 700, 250); },
  slide: () => air(0, 0.36, 0.24, 2600, 450),
  lane: () => { air(0, 0.13, 0.17, 700, 2800); fx(330, 0, 0.07, 'sine', 0.07, 450); },
  power: () => [523, 659, 784, 1047].forEach((f, i) => fx(f, i * 0.06, 0.2, 'triangle', 0.15)),
  mark: () => [784, 1175].forEach((f, i) => fx(f, i * 0.09, 0.3, 'triangle', 0.14)),
  level: () => [392, 523, 698].forEach((f, i) => fx(f, i * 0.07, 0.22, 'triangle', 0.13)),
  bell: () => [0, 0.16].forEach((t) => { fx(1480, t, 0.3, 'sine', 0.07); fx(2217, t, 0.18, 'sine', 0.035); }),
  crash: () => { fx(170, 0, 0.4, 'sawtooth', 0.18, 40); air(0, 0.3, 0.4, 900, 120, 'lowpass'); },
  // pinguim
  stretch: (power: number) => fx(140 + power * 2.4, 0, 0.07, 'triangle', 0.13, 170 + power * 2.6),
  launch: (power: number) => { fx(180, 0, 0.3, 'triangle', 0.24, 500 + power * 5); air(0, 0.55, 0.3, 500, 3800); },
  // pitanga
  bounce: () => { fx(300, 0, 0.12, 'sine', 0.22, 520); fx(150, 0, 0.07, 'triangle', 0.14, 90); },
  smash: () => { fx(120, 0, 0.25, 'sine', 0.32, 45); air(0, 0.22, 0.32, 1400, 300); [660, 990].forEach((f, i) => fx(f, 0.03 + i * 0.05, 0.2, 'triangle', 0.11)); },
  dive: () => { fx(180, 0, 0.5, 'sawtooth', 0.1, 1400); air(0, 0.9, 0.28, 400, 5200); [523, 784, 1047, 1568].forEach((f, i) => fx(f, 0.08 + i * 0.07, 0.35, 'triangle', 0.15)); },
  through: (n: number) => { fx(150 + n * 14, 0, 0.12, 'sine', 0.24, 60); air(0, 0.09, 0.2, 1200 + n * 200, 500); },
  fading: () => [1047, 880, 698].forEach((f, i) => fx(f, i * 0.14, 0.12, 'square', 0.05)),
  // boto
  blow: () => { fx(260, 0, 0.13, 'sine', 0.2, 760); air(0, 0.14, 0.12, 900, 2600); },
  stick: () => { fx(340, 0, 0.09, 'sine', 0.2, 170); fx(1100, 0, 0.03, 'sine', 0.05); },
  pops: (count: number, streak: number) => {
    const root = 523 * semi(Math.min(streak - 1, 6) * 2);
    for (let i = 0; i < Math.min(count, 9); i++) { const f = root * semi(SCALE[i]); fx(f, i * 0.045, 0.1, 'sine', 0.17, f * 1.5); air(i * 0.045, 0.02, 0.07, 3600); }
  },
  tumble: (count: number) => { for (let i = 0; i < Math.min(count, 8); i++) fx(880 * semi(-SCALE[i]), 0.16 + i * 0.05, 0.12, 'triangle', 0.1, 440 * semi(-SCALE[i])); },
  descend: () => { fx(150, 0.05, 0.25, 'sine', 0.24, 85); air(0.05, 0.25, 0.1, 500, 200); },
  // blocos
  pick: () => { fx(420, 0, 0.07, 'sine', 0.16, 640); air(0, 0.02, 0.08, 3200); },
  hover: () => fx(900, 0, 0.025, 'sine', 0.05),
  back: () => fx(360, 0, 0.13, 'sine', 0.12, 210),
  drop: (cells: number) => { fx(230 - cells * 9, 0, 0.12, 'sine', 0.3, 80); fx(700, 0, 0.03, 'triangle', 0.1); air(0, 0.04, 0.15, 1500); },
  clear: (lines: number, streak: number) => {
    const root = 440 * semi(Math.min(streak - 1, 7) * 2);
    for (let i = 0; i < 3 + lines * 2; i++) fx(root * semi(SCALE[Math.min(i, 10)]), i * 0.05, 0.28, 'triangle', 0.13);
    air(0, 0.4, 0.12, 1200, 6000);
  },
  // os dois
  tap: () => fx(520, 0, 0.05, 'sine', 0.1, 700),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => { fx(f, i * 0.1, 0.35, 'triangle', 0.16); fx(f / 2, i * 0.1, 0.3, 'sine', 0.1); }),
  end: () => { fx(392, 0, 0.3, 'sine', 0.11); fx(294, 0.18, 0.45, 'sine', 0.11); },
};

// ---------- música ----------
// Um passo é uma semicolcheia; cada lista tem 16 passos por compasso. "." é pausa.
const parse = (s: string) => s.trim().split(/\s+/).map((x) => (x === '.' ? null : Number(x)));
const SONGS = {
  corrida: {
    bpm: 116, root: 220,
    // baixo por compasso (semitons) e melodia de oito compassos
    bass: [0, 0, 5, 5, -2, -2, 3, -5],
    chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [5, 8, 12], [-2, 2, 5], [-2, 2, 5], [3, 7, 10], [-5, -1, 2]],
    lead: parse(`12 . . 15 . . 12 . 10 . 7 . . 10 . .   12 . . 15 . . 17 . 15 . 12 . . . . .
      17 . . 20 . . 17 . 15 . 12 . . 15 . .   17 . 15 . 12 . . 8 . . 12 . . . . .
      14 . . 17 . . 14 . 10 . 14 . . 17 . .   14 . . 10 . . 5 . 10 . 14 . . . . .
      15 . . 19 . . 15 . 10 . 15 . . 19 . .   14 . 11 . 7 . 11 . 14 . 17 . 19 . . .`),
  },
  pinguim: {
    bpm: 124, root: 262,
    bass: [0, 7, 9, 5, 0, 7, 5, 7],
    chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12], [0, 4, 7], [7, 11, 14], [5, 9, 12], [7, 11, 14]],
    lead: parse(`12 . 16 . 19 . . 16 . . 14 . 16 . . .   14 . 11 . 7 . . 11 . . 14 . 19 . . .
      21 . 16 . 12 . . 16 . . 21 . 19 . . .   17 . 21 . 24 . . 21 . . 17 . 16 . 14 .
      12 . 19 . 16 . . 19 . . 24 . 19 . . .   14 . 19 . 23 . . 19 . . 14 . 11 . . .
      17 . 16 . 17 . . 21 . . 17 . 12 . . .   14 . 16 . 17 . 19 . 23 . . . . . . .`),
  },
  pitanga: {
    bpm: 108, root: 233,
    bass: [0, 9, 2, 7, 0, 9, 5, 7],
    chords: [[4, 7, 11], [9, 12, 16], [5, 9, 12], [5, 11, 14], [4, 7, 11], [9, 12, 16], [5, 9, 16], [5, 11, 14]],
    lead: parse(`. . 19 . . 16 . 14 . . 16 . 12 . . .   . . 16 . . 12 . 9 . . 12 . . . . .
      . . 17 . . 14 . 12 . . 14 . 9 . . .   . . 14 . . 17 . 19 . . 23 . . . . .
      . . 24 . . 19 . 16 . . 19 . 14 . . .   . . 21 . . 16 . 12 . . 16 . . . . .
      . . 17 . 16 . 17 . 21 . . 17 . . 14 .   . . 19 . . 17 . 14 . . 11 . . . . .`),
  },
  boto: {
    bpm: 118, root: 247,
    bass: [0, 0, 7, 7, 5, 5, 7, 0],
    chords: [[0, 4, 7], [0, 4, 7], [2, 5, 11], [2, 5, 11], [5, 9, 12], [5, 9, 12], [2, 7, 11], [0, 4, 7]],
    lead: parse(`7 . . 7 . 9 . 7 . . 4 . . . 0 .   4 . . 4 . 5 . 4 . . 0 . . . . .
      5 . . 5 . 7 . 5 . . 2 . . . -1 .   2 . . 5 . . 7 . 11 . . 7 . . . .
      9 . . 9 . 12 . 9 . . 5 . . . 9 .   12 . . 9 . 7 . 5 . . 9 . . . . .
      11 . . 7 . 9 . 11 . . 14 . . 11 . .   12 . . 7 . . 4 . 0 . . . . . . .`),
  },
  blocos: {
    bpm: 88, root: 196,
    bass: [0, 9, 5, 7, 0, 4, 5, 7],
    chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14], [0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]],
    lead: parse(`. . . . 16 . . . 14 . . . 12 . . .   . . . . 12 . . . 16 . . . . . . .
      . . . . 17 . . . 16 . . . 12 . . .   . . . . 14 . . . 11 . . . . . . .
      . . . . 19 . . . 16 . . . 12 . . .   . . . . 16 . . . 11 . . . . . . .
      . . . . 12 . 14 . 16 . . . 21 . . .   19 . . . 14 . . . . . . . . . . .`),
  },
};
let timer = 0, song: Song | null = null, pos = 0, next = 0, pace = 1;

function playStep(name: Song, i: number, t: number, len: number) {
  const s = SONGS[name], bar = Math.floor(i / 16) % 8, k = i % 16, lead = s.lead[i % 128];
  const m = (f: number, d: number, type: OscillatorType, v: number, to?: number) => note('music', f, t, d, type, v, to);
  if (name === 'corrida') {
    if (k % 4 === 0) m(130, 0.14, 'sine', 0.24, 42); // surdo
    noise('music', t, 0.04, k % 4 === 2 ? 0.06 : 0.028, 7500, 7500, 'highpass'); // chocalho
    if ([3, 6, 10, 12].includes(k)) m(1250, 0.04, 'triangle', 0.045); // tamborim
    if ([0, 3, 6, 8, 11, 14].includes(k)) m((s.root / 4) * semi(s.bass[bar]), len * 2, 'triangle', 0.2);
    if ([2, 5, 10, 13].includes(k)) for (const n of s.chords[bar]) m(s.root * semi(n), len * 1.1, 'triangle', 0.03); // cavaquinho
    if (lead !== null) { m(s.root * semi(lead), len * 2.6, 'square', 0.026); m(s.root * 2 * semi(lead), len * 2, 'sine', 0.045); }
  } else if (name === 'pinguim') {
    if (k === 0 || k === 8 || k === 11) m(120, 0.13, 'sine', 0.22, 45);
    if (k === 4 || k === 12) noise('music', t, 0.11, 0.07, 1900);
    if (k % 2 === 0) noise('music', t, 0.035, k % 4 === 0 ? 0.045 : 0.025, 8500, 8500, 'highpass'); // guizo
    if (k % 4 === 0 || k === 14) m((s.root / 4) * semi(s.bass[bar]), len * 2.6, 'triangle', 0.19);
    if (k % 4 === 2) for (const n of s.chords[bar]) m(s.root * semi(n), len * 1.4, 'triangle', 0.03);
    if (lead !== null) { m(s.root * 2 * semi(lead), len * 4, 'sine', 0.06); m(s.root * 8 * semi(lead), len * 1.6, 'sine', 0.011); } // sinos
  } else if (name === 'pitanga') { // balanço de bossa com marimba
    if (k % 8 === 0) m(110, 0.13, 'sine', 0.2, 50);
    if ([0, 3, 6, 10, 13].includes(k)) noise('music', t, 0.025, 0.09, 2300);
    if (k % 2 === 0) noise('music', t, 0.03, 0.022, 7800, 7800, 'highpass');
    if (k % 8 === 0 || k % 8 === 6) m((s.root / 4) * semi(s.bass[bar] + (k % 8 === 6 ? 7 : 0)), len * 4, 'triangle', 0.19);
    if ([2, 5, 8, 11, 14].includes(k)) for (const n of s.chords[bar]) m(s.root * semi(n), len * 1.5, 'sine', 0.04);
    if (lead !== null) { m(s.root * semi(lead), len * 3.2, 'sine', 0.09); m(s.root * 4 * semi(lead), len * 0.8, 'sine', 0.02); }
  } else if (name === 'boto') { // roda de carimbó, com tambor grave, maracas e flauta
    if (k === 0 || k === 6 || k === 8 || k === 14) m(k % 8 === 0 ? 120 : 165, 0.15, 'sine', k % 8 === 0 ? 0.23 : 0.13, k % 8 === 0 ? 55 : 95);
    noise('music', t, 0.03, k % 4 === 0 ? 0.045 : 0.022, 6500, 6500, 'highpass');
    if (k === 0 || k === 6 || k === 10) m((s.root / 4) * semi(s.bass[bar]), len * 3, 'triangle', 0.18);
    if (k === 4 || k === 7 || k === 12 || k === 15) for (const n of s.chords[bar]) m(s.root * semi(n), len * 1.2, 'triangle', 0.03);
    if (lead !== null) { m(s.root * 2 * semi(lead), len * 2.8, 'sine', 0.07); m(s.root * 4 * semi(lead), len * 1.6, 'sine', 0.012); }
  } else {
    if (k === 0) m((s.root / 2) * semi(s.bass[bar] > 6 ? s.bass[bar] - 12 : s.bass[bar]), len * 14, 'sine', 0.15);
    if (k % 2 === 0) m(s.root * semi(s.chords[bar][[0, 1, 2, 1][(k / 2) % 4]]), len * 5, 'sine', 0.05);
    if (k === 8) noise('music', t, 0.06, 0.02, 5000, 5000, 'highpass');
    if (lead !== null) { m(s.root * 2 * semi(lead), len * 7, 'sine', 0.055); m(s.root * 4 * semi(lead), len * 3, 'sine', 0.014); }
  }
}
export function startMusic(name: Song) {
  stopMusic();
  song = name; pos = 0; pace = 1; next = now() + 0.08;
  // Agenda as notas um pouco antes da hora, para a música não engasgar com a tela.
  timer = window.setInterval(() => {
    if (!ctx || !song || ctx.state !== 'running') return;
    if (next < ctx.currentTime - 0.2) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.18) {
      const len = 60 / (SONGS[song].bpm * pace) / 4;
      playStep(song, pos++, next, len);
      next += len;
    }
  }, 40);
}
export function stopMusic() { clearInterval(timer); song = null; }
/** Na corrida, a música acompanha a velocidade. */
export const setPace = (p: number) => { pace = p; };

// ---------- botões ----------
export const soundButtons = () => `<div class="two">${(['music', 'fx'] as const).map((c) =>
  `<button class="plain" data-sound="${c}" aria-pressed="${on[c]}">${LABEL[c]}: ${on[c] ? 'sim' : 'não'}</button>`).join('')}</div>`;
export function bindSoundButtons() {
  document.querySelectorAll<HTMLElement>('[data-sound]').forEach((b) => b.addEventListener('click', () => {
    const c = b.dataset.sound as Channel;
    on[c] = !on[c];
    try { localStorage.setItem(KEY[c], on[c] ? '1' : '0'); } catch { /* sem armazenamento */ }
    unlockSound();
    if (ctx) bus[c].gain.setTargetAtTime(on[c] ? 1 : 0, ctx.currentTime, 0.03);
    b.setAttribute('aria-pressed', String(on[c]));
    b.textContent = `${LABEL[c]}: ${on[c] ? 'sim' : 'não'}`;
    sfx.tap();
  }));
}
