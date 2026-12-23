// Estima quantas partidas batem cada meta, com jogadores simulados. Uso: npm run simular
// É só um ponto de partida: as metas precisam ser revistas com partidas de pessoas reais.
import { SIZE, canPlace, newGame, play, type Game, type Placed } from '../src/blocos/engine.ts';
import { MAX_TICKS as RIVER_TICKS, newRiver, step as flow } from '../src/boto/engine.ts';
import { MAX_TICKS, newRun, step } from '../src/corrida/engine.ts';
import { MAX_TICKS as ICE_TICKS, newSlide, step as slide } from '../src/pinguim/engine.ts';
import { bot, bubbleBot, fallBot, fallGame, slideBot } from './bot.ts';

const MATCHES = 400;
const TARGETS = [100, 150, 200, 250, 300, 350, 400, 500, 600];
const PLAYERS = [
  { name: 'iniciante', seconds: 4, noise: 14 },
  { name: 'médio', seconds: 3, noise: 7 },
  { name: 'bom', seconds: 2, noise: 2 },
  { name: 'muito rápido', seconds: 1.4, noise: 0 },
];

// Olha uma jogada à frente e prefere tabuleiro limpo; "noise" imita descuido.
function choose(g: Game, noise: number, t: number): Placed | null {
  let top: Placed | null = null, best = -Infinity;
  for (let slot = 0; slot < g.hand.length; slot++) {
    const shape = g.hand[slot];
    if (!shape) continue;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const row = Math.floor(i / SIZE), col = i % SIZE;
      if (!canPlace(g.board, shape, row, col)) continue;
      const r = play(g, { slot, row, col, t })!, b = r.game.board;
      let edges = 0;
      for (let k = 0; k < b.length; k++) {
        if (k % SIZE < SIZE - 1 && !b[k] !== !b[k + 1]) edges++;
        if (k < b.length - SIZE && !b[k] !== !b[k + SIZE]) edges++;
      }
      const value = r.gained - edges * 0.7 - b.filter(Boolean).length * 0.4 + Math.random() * noise;
      if (value > best) { best = value; top = r; }
    }
  }
  return top;
}

console.log('Ladrilho (pontos)');
for (const p of PLAYERS) {
  const scores = Array.from({ length: MATCHES }, (_, n) => {
    let g = newGame(`simulacao-${n}`);
    for (let t = p.seconds * 1000; t <= 120_000; t += p.seconds * 1000) {
      const r = choose(g, p.noise, t);
      if (!r) break;
      g = r.game;
    }
    return g.score;
  });
  console.log(p.name.padEnd(13), TARGETS.map((x) => `${x}: ${Math.round((100 * scores.filter((s) => s >= x).length) / MATCHES)}%`).join('  '));
}

// Nos jogos de corrida, a chance de falhar em cada fileira é uma suposição, não uma medida.
console.log('Corre, Capivara (moedas)');
for (const [name, miss] of [['iniciante', 0.05], ['médio', 0.025], ['bom', 0.01], ['muito bom', 0.004]] as const) {
  const coins = Array.from({ length: MATCHES }, (_, n) => {
    const r = newRun(`simulacao-${n}`);
    const luck = new Map<number, boolean>();
    while (!r.dead && r.tick < MAX_TICKS) {
      step(r, bot(r, (row) => { if (!luck.has(row)) luck.set(row, Math.random() >= miss); return luck.get(row)!; }));
    }
    return r.coins;
  });
  console.log(name.padEnd(13), [80, 160, 260, 400].map((x) => `${x}: ${Math.round((100 * coins.filter((c) => c >= x).length) / MATCHES)}%`).join('  '));
}

console.log('Deslize Polar (peixes)');
for (const [name, miss] of [['iniciante', 0.05], ['médio', 0.025], ['bom', 0.01], ['muito bom', 0.004]] as const) {
  const fish = Array.from({ length: MATCHES }, (_, n) => {
    const s = newSlide(`simulacao-${n}`, 70);
    const luck = new Map<number, boolean>();
    while (!s.dead && s.tick < ICE_TICKS) {
      slide(s, slideBot(s, (row) => { if (!luck.has(row)) luck.set(row, Math.random() >= miss); return luck.get(row)!; }));
    }
    return s.fish;
  });
  console.log(name.padEnd(13), [100, 200, 320, 450].map((x) => `${x}: ${Math.round((100 * fish.filter((c) => c >= x).length) / MATCHES)}%`).join('  '));
}

console.log('Cai, Pitanga (andares)');
for (const [name, turn, wait, miss] of [['iniciante', 35, 24, 0.12], ['médio', 50, 18, 0.05], ['bom', 70, 13, 0.02], ['muito bom', 90, 9, 0.008]] as const) {
  const floors = Array.from({ length: MATCHES }, (_, n) => {
    const luck = new Map<number, boolean>();
    const careful = (b: number) => { if (!luck.has(b)) luck.set(b, Math.random() >= miss); return luck.get(b)!; };
    return fallGame(`simulacao-${n}`, fallBot(turn, wait, careful), 7200).passed;
  });
  console.log(name.padEnd(13), [30, 50, 70, 90, 110, 130, 150].map((x) => `${x}: ${Math.round((100 * floors.filter((c) => c >= x).length) / MATCHES)}%`).join('  '));
}

console.log('Sopra, Boto (bolhas)');
for (const [name, seconds, shaky] of [['iniciante', 2.6, 0.13], ['médio', 1.7, 0.07], ['bom', 1.1, 0.035], ['muito bom', 0.7, 0.015]] as const) {
  const popped = Array.from({ length: 100 }, (_, n) => {
    const r = newRiver(`simulacao-${n}`), play = bubbleBot(seconds * 60, shaky);
    while (!r.dead && r.tick < RIVER_TICKS) flow(r, play(r));
    return r.count;
  });
  console.log(name.padEnd(13), [60, 120, 200, 300, 400].map((x) => `${x}: ${popped.filter((c) => c >= x).length}%`).join('  '));
}
