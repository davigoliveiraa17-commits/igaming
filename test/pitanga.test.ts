import { describe, expect, it } from 'vitest';
import { fallBot, fallGame } from '../scripts/bot';
import { DIVE, FLOOR_GAP, FULL, MAX_TICKS, SEGS, floorAt, frontSeg, newFall, replayFall, step } from '../src/pitanga/engine';

describe('pitanga', () => {
  it('toda torre pode ser vencida até o fim', () => {
    for (let n = 0; n < 200; n++) {
      const f = fallGame(`torre-${n}.${(n % 4) + 1}`, fallBot(), MAX_TICKS);
      expect(f.dead, `torre-${n} no andar ${f.next}`).toBe(false);
      expect(f.passed).toBeGreaterThan(200);
    }
  });
  it('nunca há espinho embaixo do vão de cima, e ficar parado nunca mata', () => {
    for (let n = 0; n < 60; n++) {
      for (let i = 1; i < 200; i++) {
        const up = floorAt(`x${n}.${(n % 4) + 1}`, i - 1), here = floorAt(`x${n}.${(n % 4) + 1}`, i);
        expect(here.segs.filter((g) => g === 'gap')).toHaveLength(here.width);
        for (let s = 0; s < SEGS; s++) if (up.segs[s] === 'gap') expect(here.segs[s]).not.toBe('thorn');
      }
      expect(fallGame(`x${n}`, (f) => f.rot, MAX_TICKS).dead).toBe(false);
    }
  });
  it('espinho derruba, mas três andares seguidos quebram o próximo', () => {
    const n = Array.from({ length: 50 }, (_, i) => i).find((i) => floorAt('t', i).segs.includes('thorn'))!;
    const rot = 900 - (floorAt('t', n).segs.indexOf('thorn') * 300 + 150);
    const at = (run: number) => Object.assign(newFall('t'), { next: n, depth: n * FLOOR_GAP - 0.2, v: 5, rot, aim: rot, run });
    expect(floorAt('t', n).segs[frontSeg(rot)]).toBe('thorn');
    const slow = at(2), fast = at(3);
    for (let i = 0; i < 5; i++) { step(slow); step(fast); }
    expect([slow.dead, fast.dead, fast.next, fast.smashed]).toEqual([true, false, n + 1, 1]);
  });
  it('barra cheia solta um mergulho que atravessa tudo e termina sem perigo', () => {
    for (let n = 0; n < 80; n++) {
      const f = newFall(`m${n}.4`);
      const gap = Array.from({ length: 40 }, (_, i) => i + 10).find((i) => floorAt(f.seed, i).segs.includes('thorn'))!;
      const rot = 900 - (floorAt(f.seed, gap).segs.indexOf('gap') * 300 + 150);
      Object.assign(f, { next: gap, depth: gap * FLOOR_GAP - 0.1, v: 5, rot, aim: rot, energy: FULL - 1, run: 0 });
      while (!f.dive) step(f);
      expect([f.dives, f.energy]).toEqual([1, 0]);
      const from = f.next, bounces = f.bounces;
      while (f.dive) step(f);
      expect(f.next - from).toBe(DIVE);
      while (f.bounces === bounces && f.next < from + DIVE + 1) step(f); // o andar seguinte também é seguro
      expect(f.dead).toBe(false);
    }
  });
  it('refaz a queda e recusa comando impossível', () => {
    const f = fallGame('replay', fallBot(60, 8), MAX_TICKS);
    expect(replayFall('replay', f.turns, f.tick)!.passed).toBe(f.passed);
    expect(replayFall('replay', [...f.turns, { tick: MAX_TICKS, aim: 1 }], f.tick)).toBeNull();
    expect(replayFall('replay', [{ tick: 0, aim: 0.5 }], 10)).toBeNull();
  });
});
