import { levelOf } from '../src/hash.ts';
import { FIRST_ROW, ROW_GAP, TPS, rowAt, speed, type Action, type Run } from '../src/corrida/engine.ts';
import { FIRST_ROW as ICE_FIRST, ROW_GAP as ICE_GAP, SLOTS, rowAt as iceRow, speed as speedOf, type Slide } from '../src/pinguim/engine.ts';
import { FLOOR_GAP, SEGS, floorAt, frontSeg, newFall, step as fallStep, type Fall } from '../src/pitanga/engine.ts';
import { group, trace, type River } from '../src/boto/engine.ts';

/** Corredor simulado. `skill(n)` devolve se ele reage à fileira n. */
export function bot(run: Run, skill: (n: number) => boolean = () => true): Action | undefined {
  const n = Math.max(0, Math.ceil((run.z - 0.7 - FIRST_ROW) / ROW_GAP));
  const row = rowAt(run.seed, n);
  if (!skill(n)) return undefined;
  if (run.lane !== row.coinLane) return run.lane > row.coinLane ? 'left' : 'right';
  const dist = (row.z - run.z) / speed(run.tick, levelOf(run.seed)), kind = row.lanes[row.coinLane];
  if (dist * TPS <= 17 && dist > 0) {
    if (kind === 'low' && run.y === 0) return 'up';
    if (kind === 'high' && run.slide === 0) return 'down';
  }
  return undefined;
}

/** Pinguim simulado: segue a trilha de peixes. */
export function slideBot(s: Slide, skill: (n: number) => boolean = () => true): number | undefined {
  const ahead = s.z + speedOf(s.tick, s.power, levelOf(s.seed)) * 0.13;
  const n = Math.max(0, Math.ceil((s.z - 0.8 - ICE_FIRST) / ICE_GAP));
  if (!skill(n)) return undefined;
  const row = iceRow(s.seed, n), t = Math.max(0, Math.min(1, (ahead - (row.z - 15.5)) / 12)), ease = t * t * (3 - 2 * t);
  return Math.round((SLOTS[row.from] + (SLOTS[row.safe] - SLOTS[row.from]) * ease) * 100);
}

/** Pitanga simulada: gira até o vão mais perto e espera antes do espinho se não der tempo de passar. */
export function fallBot(turnSpeed = 110, wait = 0, careful: (bounce: number) => boolean = () => true) {
  let bounce = -1, floor = -1, since = 0;
  return (f: Fall): number => {
    if (f.next !== floor || f.bounces !== bounce) { floor = f.next; bounce = f.bounces; since = f.tick; }
    if (f.tick - since < wait) return f.rot;
    const { start, width, segs } = floorAt(f.seed, f.next);
    const center = (start + width / 2) * (3600 / SEGS), turn = (x: number) => ((x % 3600) + 3600) % 3600;
    const right = turn(center - (900 - f.rot)), diff = right <= 1800 ? right : right - 3600; // caminho curto até o vão
    if (diff === 0) return f.rot;
    const move = -Math.sign(diff) * Math.min(turnSpeed, Math.abs(diff)), rot = Math.round(f.rot + move);
    const thorn = (r: number) => segs[frontSeg(r)] === 'thorn';
    if (thorn(f.rot) || !thorn(rot) || !careful(f.bounces)) return rot;
    let d = f.depth, v = f.v, left = 0; // passos até tocar o andar
    while (left < 60 && (v <= 0 || d < f.next * FLOOR_GAP)) { v = Math.min(15, v + 25 / 60); d += v / 60; left++; }
    let need = 1;
    while (thorn(f.rot + move * need)) need++;
    return need + 1 < left ? rot : f.rot;
  };
}
export const fallGame = (seed: string, play: (f: Fall) => number, ticks: number) => {
  const f = newFall(seed);
  while (!f.dead && f.tick < ticks) fallStep(f, play(f));
  return f;
};

/** Boto simulado: testa direções com as duas bolhas e escolhe a que estoura mais. `shaky` é o erro da mão. */
export function bubbleBot(wait = 0, shaky = 0, choices = 41) {
  let ready = 0, landings = -1;
  return (r: River): { dx: number; dy: number } | { swap: true } | undefined => {
    if (r.ball) return undefined;
    if (r.landings !== landings) { landings = r.landings; ready = r.tick + wait; }
    if (r.tick < ready) return undefined;
    let best = { value: -Infinity, dx: 0, dy: -1000, swap: false };
    for (let i = 0; i < choices; i++) {
      const a = ((i / (choices - 1)) * 2 - 1) * 1.38, dx = Math.round(Math.sin(a) * 1000), dy = -Math.round(Math.cos(a) * 1000);
      const { at } = trace(r, dx, dy);
      for (const swap of [false, true]) {
        const same = group(r, at, r.hold[swap ? 1 : 0]).length;
        const value = (same >= 3 ? 10 + same + (r.top - at.row < 5 ? 3 : 0) : same) - (r.top - at.row) * 0.6 - (swap ? 0.3 : 0);
        if (value > best.value) best = { value, dx, dy, swap };
      }
    }
    if (best.swap) return { swap: true };
    const a = Math.max(-1.38, Math.min(1.38, Math.atan2(best.dx, -best.dy) + (Math.random() * 2 - 1) * shaky));
    return { dx: Math.round(Math.sin(a) * 1000), dy: -Math.round(Math.cos(a) * 1000) };
  };
}
