import { describe, expect, it } from 'vitest';
import { MATCH_MS, SHAPES, SIZE, canPlace, handFor, hasMove, newGame, play, replay, type Game } from '../src/engine';
import { ENTRIES, GOALS, settle } from '../src/wallet';

function greedy(seed: string, limit = 400): Game {
  let g = newGame(seed);
  for (let n = 0; n < limit && hasMove(g); n++) {
    search: for (let slot = 0; slot < 3; slot++) {
      const s = g.hand[slot];
      if (!s) continue;
      for (let i = 0; i < SIZE * SIZE; i++) {
        const row = Math.floor(i / SIZE), col = i % SIZE;
        if (canPlace(g.board, s, row, col)) { g = play(g, { slot, row, col, t: n * 100 })!.game; break search; }
      }
    }
  }
  return g;
}

describe('justiça', () => {
  it('mesmo código dá as mesmas peças; códigos diferentes, não', () => {
    const seq = (s: string) => JSON.stringify(Array.from({ length: 20 }, (_, r) => handFor(s, r)));
    expect(seq('ABC')).toBe(seq('ABC'));
    expect(seq('ABC')).not.toBe(seq('ABD'));
  });
  it('sorteia todas as peças com frequência parecida', () => {
    const count = new Map(SHAPES.map((s) => [s, 0]));
    for (let r = 0; r < 23_000 / 3; r++) for (const s of handFor('freq', r)) count.set(s, count.get(s)! + 1);
    for (const n of count.values()) { expect(n).toBeGreaterThan(800); expect(n).toBeLessThan(1200); }
  });
});

describe('regras', () => {
  it('limpa linha e coluna juntas e pontua', () => {
    const g = newGame('x');
    g.hand = [SHAPES[0], SHAPES[0], SHAPES[0]];
    for (let k = 1; k < SIZE; k++) { g.board[k] = 1; g.board[k * SIZE] = 1; }
    const r = play(g, { slot: 0, row: 0, col: 0, t: 0 })!;
    expect(r.cleared).toHaveLength(15);
    expect(r.gained).toBe(1 + 40);
    expect(r.game.board.every((c) => c === 0)).toBe(true);
  });
  it('recusa jogada fora do tabuleiro, ocupada, repetida ou fora do tempo', () => {
    const g = newGame('x');
    g.hand = [SHAPES[0], SHAPES[0], SHAPES[0]];
    expect(play(g, { slot: 0, row: 8, col: 0, t: 0 })).toBeNull();
    expect(play(g, { slot: 0, row: 0, col: 0, t: MATCH_MS + 1 })).toBeNull();
    const next = play(g, { slot: 0, row: 0, col: 0, t: 50 })!.game;
    expect(play(next, { slot: 1, row: 0, col: 0, t: 60 })).toBeNull();
    expect(play(next, { slot: 0, row: 1, col: 1, t: 60 })).toBeNull();
    expect(play(next, { slot: 1, row: 1, col: 1, t: 10 })).toBeNull();
  });
  it('refaz a partida com a mesma pontuação e detecta jogada adulterada', () => {
    const g = greedy('replay');
    expect(g.moves.length).toBeGreaterThan(5);
    expect(replay('replay', g.moves)!.score).toBe(g.score);
    expect(replay('replay', [...g.moves, g.moves.at(-1)!])).toBeNull();
  });
});

describe('créditos', () => {
  it('paga o prêmio só a partir da meta, em centavos inteiros', () => {
    for (const e of ENTRIES) for (const g of GOALS) {
      expect(settle(e, g, g.points - 1)).toBe(0);
      expect(settle(e, g, g.points)).toBe((e * g.percent) / 100);
    }
    expect(settle(100, GOALS[0], 300)).toBe(120);
    expect(() => settle(999, GOALS[0], 300)).toThrow();
  });
});
