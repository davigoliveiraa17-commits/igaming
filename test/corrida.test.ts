import { describe, expect, it } from 'vitest';
import { bot } from '../scripts/bot';
import { MAX_TICKS, newRun, replayRun, rowAt, step } from '../src/corrida/engine';

const full = (seed: string) => { const r = newRun(seed); while (!r.dead && r.tick < MAX_TICKS) step(r, bot(r)); return r; };

describe('corrida', () => {
  it('toda pista pode ser vencida até o fim', () => {
    for (let n = 0; n < 240; n++) {
      const r = full(`pista-${n}.${(n % 4) + 1}`);
      expect(r.dead, `pista-${n} em z=${r.z}`).toBe(false);
      expect(r.coins).toBeGreaterThan(300);
    }
  });
  it('mesmo código dá a mesma pista', () => {
    const rows = (s: string) => JSON.stringify(Array.from({ length: 50 }, (_, n) => rowAt(s, n)));
    expect(rows('A')).toBe(rows('A'));
    expect(rows('A')).not.toBe(rows('B'));
  });
  it('ímã pega moedas de outra faixa e o pulo antecipado vale ao cair', () => {
    const r = newRun('ima');
    r.lane = r.x = (rowAt('ima', 0).coinLane + 1) % 3; r.z = 26.9;
    const sem = structuredClone(r);
    r.magnet = 60;
    for (let i = 0; i < 6; i++) { step(r); step(sem); }
    expect([r.coins, sem.coins]).toEqual([1, 0]);
    const j = newRun('pulo');
    step(j, 'up');
    while (j.y > 0.3 || j.vy > 0) step(j);
    step(j, 'up');
    let high = 0;
    for (let i = 0; i < 25; i++) { step(j); high = Math.max(high, j.y); }
    expect(high).toBeGreaterThan(1);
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
