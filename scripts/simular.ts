// Estima quantas partidas batem cada meta, com jogadores simulados. Uso: npm run simular
// ou, para um jogo e outras metas: npm run simular -- boto 100,200,300
// É só um ponto de partida: as metas precisam ser revistas com partidas de pessoas reais.
import { SIZE, canPlace, newGame, play, type Game, type Placed } from '../src/blocos/engine.ts';
import { MAX_TICKS as RIVER_TICKS, newRiver, step as flow } from '../src/boto/engine.ts';
import { MAX_TICKS, TPS, newRun, speed, step } from '../src/corrida/engine.ts';
import { MAX_TICKS as ICE_TICKS, newSlide, speed as iceSpeed, step as slide } from '../src/pinguim/engine.ts';
import { bot, bubbleBot, fallBot, fallGame, slideBot } from './bot.ts';
import { GAMES } from '../src/catalog.ts';
import { LEVELS, levelOf } from '../src/hash.ts';

const PLAYERS = ['iniciante', 'médio', 'bom', 'muito bom'];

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

/** Sorteia uma vez por fileira se o jogador falha nela. */
const slips = (chance: (n: number) => number) => {
  const luck = new Map<number, boolean>();
  return (n: number) => { if (!luck.has(n)) luck.set(n, Math.random() >= chance(n)); return luck.get(n)!; };
};
// As chances de falhar são suposições, não medidas: crescem com a velocidade, que encurta o tempo de reação.
const PLAY: Record<string, { matches: number; run(seed: string, player: number): number }> = {
  blocos: { matches: 100, run(seed, p) {
    const seconds = [4, 3, 2, 1.4][p], noise = [14, 7, 2, 0][p];
    let g = newGame(seed);
    for (let t = seconds * 1000; t <= 120_000; t += seconds * 1000) {
      const r = choose(g, noise, t);
      if (!r) break;
      g = r.game;
    }
    return g.score;
  } },
  corrida: { matches: 300, run(seed, p) {
    const r = newRun(seed), level = levelOf(seed), miss = [0.05, 0.025, 0.01, 0.004][p];
    const sees = slips(() => miss * (speed(r.tick, level) / 14) ** 2.5);
    while (!r.dead && r.tick < MAX_TICKS) step(r, bot(r, sees));
    return r.coins;
  } },
  pinguim: { matches: 300, run(seed, p) {
    const s = newSlide(seed, 70), level = levelOf(seed), miss = [0.05, 0.025, 0.01, 0.004][p];
    const sees = slips(() => miss * (iceSpeed(s.tick, 0, level) / 15) ** 2.5);
    while (!s.dead && s.tick < ICE_TICKS) slide(s, slideBot(s, sees));
    return s.fish;
  } },
  pitanga: { matches: 300, run(seed, p) {
    return fallGame(seed, fallBot([35, 50, 70, 90][p], [24, 18, 13, 9][p], slips(() => [0.12, 0.05, 0.02, 0.008][p])), 120 * TPS).passed;
  } },
  boto: { matches: 40, run(seed, p) {
    const r = newRiver(seed), play = bubbleBot([2.6, 1.7, 1.1, 0.7][p] * TPS, [0.13, 0.07, 0.035, 0.015][p], 31);
    while (!r.dead && r.tick < RIVER_TICKS) flow(r, play(r));
    return r.count;
  } },
};
for (const game of GAMES.filter((g) => !process.argv[2] || g.id === process.argv[2])) {
  const { matches, run } = PLAY[game.id], goals = process.argv[3]?.split(',').map(Number) ?? game.goals.map((g) => g.points);
  console.log(`\n${game.name}: partidas que batem ${goals.join(' / ')} ${game.unit}`);
  for (let level = 1; level <= LEVELS; level++) {
    console.log(`  nível ${level}  `, PLAYERS.map((name, p) => {
      const scores = Array.from({ length: matches }, (_, n) => run(`simulacao-${n}.${level}`, p));
      return `${name} ${goals.map((g) => `${Math.round((100 * scores.filter((s) => s >= g).length) / matches)}%`).join(' ')}`;
    }).join('   '));
  }
}
