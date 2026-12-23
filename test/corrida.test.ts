import { describe, expect, it } from 'vitest';
import { bot } from '../scripts/bot';
import { MAX_TICKS, newRun, replayRun, rowAt, step } from '../src/corrida/engine';

const full = (seed: string) => { const r = newRun(seed); while (!r.dead && r.tick < MAX_TICKS) step(r, bot(r)); return r; };

describe('corrida', () => {
  it('toda pista pode ser vencida até o fim', () => {
    for (let n = 0; n < 200; n++) {
      const r = full(`pista-${n}`);
      expect(r.dead, `pista-${n} em z=${r.z}`).toBe(false);
      expect(r.coins).toBeGreaterThan(200);
    }
  });
  it('mesmo código dá a mesma pista', () => {
    const rows = (s: string) => JSON.stringify(Array.from({ length: 50 }, (_, n) => rowAt(s, n)));
    expect(rows('A')).toBe(rows('A'));
    expect(rows('A')).not.toBe(rows('B'));
  });
  it('quem não faz nada bate', () => {
    const r = newRun('parado');
    while (!r.dead && r.tick < MAX_TICKS) step(r);
    expect(r.dead).toBe(true);
  });
  it('refaz a corrida e recusa comando depois do fim', () => {
    const r = full('replay');
    expect(replayRun('replay', r.inputs, r.tick)!.coins).toBe(r.coins);
    expect(replayRun('replay', [...r.inputs, { tick: MAX_TICKS, action: 'up' }], r.tick)).toBeNull();
    expect(replayRun('replay', r.inputs, MAX_TICKS + 1)).toBeNull();
  });
});
