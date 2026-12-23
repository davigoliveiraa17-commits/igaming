// Estima quantas partidas batem cada meta, com jogadores simulados. Uso: npm run simular
// É só um ponto de partida: as metas precisam ser revistas com partidas de pessoas reais.
import { SIZE, canPlace, newGame, play, type Game, type Placed } from '../src/engine.ts';

const GAMES = 400;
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

for (const p of PLAYERS) {
  const scores = Array.from({ length: GAMES }, (_, n) => {
    let g = newGame(`simulacao-${n}`);
    for (let t = p.seconds * 1000; t <= 120_000; t += p.seconds * 1000) {
      const r = choose(g, p.noise, t);
      if (!r) break;
      g = r.game;
    }
    return g.score;
  });
  console.log(p.name.padEnd(13), TARGETS.map((x) => `${x}: ${Math.round((100 * scores.filter((s) => s >= x).length) / GAMES)}%`).join('  '));
}
