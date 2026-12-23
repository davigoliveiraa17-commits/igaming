import { describe, expect, it } from 'vitest';
import { slideBot } from '../scripts/bot';
import { MAX_TICKS, SLOTS, TURBO_TICKS, newSlide, replaySlide, rowAt, step } from '../src/pinguim/engine';

const full = (seed: string, power: number) => { const s = newSlide(seed, power); while (!s.dead && s.tick < MAX_TICKS) step(s, slideBot(s)); return s; };

describe('pinguim', () => {
  it('toda descida pode ser vencida até o fim, com qualquer lançamento', () => {
    for (let n = 0; n < 200; n++) {
      const s = full(`gelo-${n}.${(n % 4) + 1}`, (n * 37) % 101);
      expect(s.dead, `gelo-${n} em z=${s.z}`).toBe(false);
      expect(s.fish).toBeGreaterThan(300);
    }
  });
  it('mesmo código dá a mesma descida, em qualquer ordem de leitura', () => {
    const last = JSON.stringify(rowAt('Z', 40));
    expect(JSON.stringify(rowAt('Z', 40))).toBe(last);
    expect(JSON.stringify(rowAt('Y', 40))).not.toBe(last);
  });
  it('bloco derruba, turbo quebra o bloco e fenda sem rampa derruba', () => {
    const n = Array.from({ length: 30 }, (_, i) => i).find((i) => rowAt('t', i).blocks.some(Boolean))!;
    const row = rowAt('t', n), x = SLOTS[row.blocks.indexOf(true)];
    const hit = Object.assign(newSlide('t'), { z: row.z - 2, x, aim: Math.round(x * 100) });
    const safe = { ...structuredClone(hit), turbo: TURBO_TICKS };
    for (let i = 0; i < 20; i++) { step(hit); step(safe); }
    expect([hit.dead, safe.dead]).toEqual([true, false]);
    const crack = rowAt('t', 4), off = SLOTS[crack.safe > 2 ? 0 : 4];
    const fall = Object.assign(newSlide('t'), { z: crack.z - 2, x: off, aim: off * 100 });
    for (let i = 0; i < 20; i++) step(fall);
    expect(fall.dead).toBe(true);
  });
  it('refaz a descida e recusa comando impossível', () => {
    const s = full('replay', 80);
    expect(replaySlide('replay', 80, s.steers, s.tick)!.fish).toBe(s.fish);
    expect(replaySlide('replay', 101, s.steers, s.tick)).toBeNull();
    expect(replaySlide('replay', 80, [{ tick: 0, x: 900 }], 10)).toBeNull();
  });
});
