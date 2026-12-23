import { describe, expect, it } from 'vitest';
import { bubbleBot } from '../scripts/bot';
import { LINE, MAX_TICKS, bubbles, colsIn, group, missLimit, newRiver, replayRiver, step, trace, type River } from '../src/boto/engine';

const run = (seed: string, play = bubbleBot(14)) => {
  const r = newRiver(seed);
  while (!r.dead && r.tick < MAX_TICKS) step(r, play(r));
  return r;
};
const shoot = (r: River, dx: number, dy: number) => { step(r, { dx, dy }); while (r.ball) step(r); };

describe('bolhas', () => {
  it('a mira mostra exatamente onde a bolha para, e a conta das bolhas fecha', () => {
    for (let n = 0; n < 12; n++) {
      const r = newRiver(`mira-${n}`);
      for (let k = 0; k < 25 && !r.dead; k++) {
        const a = ((k * 37 + n * 11) % 160) / 60 - 1.33, dx = Math.round(Math.sin(a) * 1000), dy = -Math.round(Math.cos(a) * 1000);
        const { at } = trace(r, dx, dy), color = r.hold[0], before = r.cells.size, count = r.count, size = group(r, at, color).length;
        shoot(r, dx, dy);
        const l = r.last!;
        expect([l.at.row, l.at.col, l.at.color]).toEqual([at.row, at.col, color]);
        expect(l.popped.length).toBe(size >= 3 ? size : 0);
        expect(r.count - count).toBe(l.popped.length + l.fallen.length);
        let added = 0;
        for (let i = 1; i <= l.rows; i++) added += colsIn(l.top + i);
        expect(r.cells.size).toBe(before + 1 - (r.count - count) + added);
        expect(bubbles(r).every((b) => b.col >= 0 && b.col < colsIn(b.row) && b.row <= r.top)).toBe(true);
      }
    }
  });
  it('sopros sem estourar fazem descer uma fileira e, no fim, encerram a partida', () => {
    const r = newRiver('erro');
    let quiet = 0;
    for (let k = 0; k < 200 && !r.dead; k++) {
      const top = r.top;
      shoot(r, 0, -1000);
      quiet += r.last!.popped.length ? 0 : 1;
      if (quiet >= missLimit('erro', r.tick)) { expect(r.top).toBeGreaterThan(top); quiet = 0; }
    }
    expect(r.dead).toBe(true);
    expect(r.top - Math.min(...bubbles(r).map((b) => b.row))).toBeGreaterThanOrEqual(LINE);
  });
  it('a maior meta pode ser batida em todos os níveis', () => {
    for (let n = 0; n < 12; n++) {
      const r = run(`rio-${n}.${(n % 4) + 1}`);
      expect(r.count, `rio-${n}`).toBeGreaterThanOrEqual(300);
    }
  }, 30_000);
  it('refaz a partida e recusa comando impossível', () => {
    const r = run('replay', bubbleBot(40, 0.05));
    expect(replayRiver('replay', r.inputs, r.tick)!.count).toBe(r.count);
    const shot = { tick: 0, dx: 0, dy: -1000 };
    expect(replayRiver('replay', [shot, { ...shot, tick: 2 }], 60)).toBeNull(); // bolha ainda no ar
    expect(replayRiver('replay', [{ tick: 0, dx: 1000, dy: -10 }], 60)).toBeNull();
    expect(replayRiver('replay', [{ tick: 0, dx: 0, dy: 1000 }], 60)).toBeNull();
    expect(replayRiver('replay', [{ tick: 0, dx: 0.5, dy: -1000 }], 60)).toBeNull();
  });
});
