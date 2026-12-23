// Regras da corrida, em passos fixos de 1/60 s. Sem DOM e sem relógio: com o código
// da partida e os comandos, o servidor refaz a corrida e confere as moedas.
import { hash } from '../hash.ts';

export const TPS = 60;
export const MAX_TICKS = 120 * TPS;
export const LANES = 3;
export const FIRST_ROW = 40;
export const ROW_GAP = 18;
export const COINS = 3;

export type Action = 'left' | 'right' | 'up' | 'down';
export type Obstacle = 'none' | 'low' | 'high' | 'wall'; // pular, abaixar, desviar
export interface Input { tick: number; action: Action }
export interface Row { z: number; lanes: Obstacle[]; coinLane: number }
export interface Run {
  seed: string; tick: number; z: number; lane: number; x: number; y: number; vy: number;
  slide: number; coins: number; taken: number[]; dead: boolean; inputs: Input[];
}

const cache = new Map<string, Row>();
/** Fileira n da pista. Depende só do código da partida; sempre sobra uma faixa sem quiosque. */
export function rowAt(seed: string, n: number): Row {
  const key = `${seed}:${n}`;
  let row = cache.get(key);
  if (!row) {
    if (cache.size > 2000) cache.clear();
    const safe = hash(`${key}:livre`) % LANES;
    const lanes = Array.from({ length: LANES }, (_, lane): Obstacle => {
      const r = hash(`${key}:${lane}`) % 100;
      if (lane === safe) return r < 30 ? 'low' : r < 55 ? 'high' : 'none';
      return r < 45 ? 'wall' : r < 65 ? 'low' : r < 82 ? 'high' : 'none';
    });
    row = { z: FIRST_ROW + n * ROW_GAP, lanes, coinLane: safe };
    cache.set(key, row);
  }
  return row;
}
/** Moedas ficam no trecho antes da fileira, na faixa que não tem quiosque. */
export const coinZ = (row: Row, k: number) => row.z - 13 + k * 3;

/** Metros por segundo. Acelera igual para todo mundo, só com o tempo de corrida. */
export const speed = (tick: number) => Math.min(26, 11 + (tick / TPS) * 0.16);

export const newRun = (seed: string): Run => ({
  seed, tick: 0, z: 0, lane: 1, x: 1, y: 0, vy: 0, slide: 0, coins: 0, taken: [], dead: false, inputs: [],
});

/** Avança um passo, alterando a corrida recebida. */
export function step(run: Run, action?: Action): void {
  if (run.dead || run.tick >= MAX_TICKS) return;
  if (action) {
    run.inputs.push({ tick: run.tick, action });
    if (action === 'left') run.lane = Math.max(0, run.lane - 1);
    if (action === 'right') run.lane = Math.min(LANES - 1, run.lane + 1);
    if (action === 'up' && run.y === 0) { run.vy = 9.5; run.slide = 0; }
    if (action === 'down') { run.slide = 36; if (run.y > 0) run.vy = -14; }
  }
  const from = run.z;
  run.z += speed(run.tick) / TPS;
  run.tick++;
  const dx = run.lane - run.x;
  run.x = Math.abs(dx) <= 1 / 9 ? run.lane : run.x + Math.sign(dx) / 9;
  if (run.vy !== 0 || run.y > 0) {
    run.y += run.vy / TPS;
    run.vy -= 30 / TPS;
    if (run.y <= 0) { run.y = 0; run.vy = 0; }
  } else if (run.slide > 0) run.slide--;

  const near = Math.max(0, Math.floor((run.z - FIRST_ROW) / ROW_GAP));
  for (const n of [near, near + 1]) {
    const row = rowAt(run.seed, n);
    if (Math.abs(run.z - row.z) < 0.6) {
      row.lanes.forEach((kind, lane) => {
        if (Math.abs(run.x - lane) >= 0.6) return;
        if (kind === 'wall' || (kind === 'low' && run.y < 0.7) || (kind === 'high' && (run.slide === 0 || run.y > 0))) run.dead = true;
      });
    }
    for (let k = 0; k < COINS; k++) {
      const z = coinZ(row, k);
      if (from < z && run.z >= z && Math.abs(run.x - row.coinLane) < 0.5 && run.y < 1.6) {
        run.coins++;
        run.taken.push(n * COINS + k);
      }
    }
  }
}

/** Refaz a corrida até o passo informado. Null se os comandos não forem possíveis. */
export function replayRun(seed: string, inputs: Input[], ticks: number): Run | null {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > MAX_TICKS) return null;
  const run = newRun(seed);
  let i = 0;
  while (run.tick < ticks && !run.dead) {
    const input = inputs[i]?.tick === run.tick ? inputs[i++] : undefined;
    step(run, input?.action);
  }
  return i === inputs.length && run.tick === ticks ? run : null;
}
