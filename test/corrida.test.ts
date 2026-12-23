import { describe, expect, it } from 'vitest';
import { bot } from '../scripts/bot';
import { FIRST_ROW, LASTS, MAX_TICKS, ROW_GAP, TRAM, newRun, replayRun, rowAt, step } from '../src/corrida/engine';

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
  it('bonde bloqueia a faixa inteira, mas nunca o caminho entre duas faixas livres', () => {
    let trams = 0;
    for (let s = 0; s < 40; s++) for (let n = 0; n < 150; n++) {
      const row = rowAt(`b${s}.${(s % 4) + 1}`, n), next = rowAt(`b${s}.${(s % 4) + 1}`, n + 1);
      row.lanes.forEach((kind, lane) => {
        if (kind !== 'tram') return;
        trams++;
        expect(lane < Math.min(row.coinLane, next.coinLane) || lane > Math.max(row.coinLane, next.coinLane)).toBe(true);
      });
    }
    expect(trams).toBeGreaterThan(500);
    const n = Array.from({ length: 80 }, (_, i) => i).find((i) => rowAt('t', i).lanes.includes('tram'))!;
    const r = newRun('t'), lane = rowAt('t', n).lanes.indexOf('tram');
    Object.assign(r, { z: FIRST_ROW + n * ROW_GAP + TRAM - 1, lane, x: lane, y: 2.5, vy: 1 });
    const flying = { ...structuredClone(r), fly: LASTS.fly };
    step(r); step(flying);
    expect([r.dead, flying.dead]).toEqual([true, false]);
  });
  it('boia salva uma vez, e a botinha passa por cima do quiosque', () => {
    const n = Array.from({ length: 80 }, (_, i) => i).find((i) => rowAt('q', i).lanes.includes('wall'))!;
    const lane = rowAt('q', n).lanes.indexOf('wall'), z = FIRST_ROW + n * ROW_GAP;
    const start = (more: object) => Object.assign(newRun('q'), { z: z - 2.6, lane, x: lane }, more);
    const past = (r: ReturnType<typeof newRun>, jump: boolean) => { step(r, jump ? 'up' : undefined); while (!r.dead && r.z < z + 1) step(r); return r; };
    expect(past(start({}), true).dead).toBe(true);
    expect(past(start({ boots: 100 }), true).dead).toBe(false);
    const saved = past(start({ shield: 1 }), false);
    expect([saved.dead, saved.shield]).toEqual([false, 0]);
    expect(saved.grace).toBeGreaterThan(0);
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
