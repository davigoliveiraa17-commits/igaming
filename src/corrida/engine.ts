// Regras da corrida, em passos fixos de 1/60 s. Sem DOM e sem relógio: com o código
// da partida e os comandos, o servidor refaz a corrida e confere as moedas.
import { hash, levelOf } from '../hash.ts';

export const TPS = 60;
export const MAX_TICKS = 120 * TPS;
export const LANES = 3;
export const FIRST_ROW = 40;
export const ROW_GAP = 18;
export const COINS = 4;
export const TRAM = 12; // comprimento do bonde, em metros
/** Itens, sempre nesta ordem e na mesma distância para todo mundo. A duração está em passos; a boia dura até a primeira batida. */
export const ITEMS = ['magnet', 'boots', 'shield', 'double', 'fly'] as const;
export type Item = (typeof ITEMS)[number];
export const LASTS: Record<Item, number> = { magnet: 6 * TPS, boots: 9 * TPS, shield: 1, double: 8 * TPS, fly: 4 * TPS };
const GRACE = 80; // passos sem perigo depois que a boia salva ou a asa-delta pousa

export type Action = 'left' | 'right' | 'up' | 'down';
export type Obstacle = 'none' | 'low' | 'high' | 'wall' | 'tram'; // pular, abaixar, desviar, desviar do bonde inteiro
export interface Input { tick: number; action: Action }
export interface Row { z: number; lanes: Obstacle[]; coinLane: number }
export interface Run {
  seed: string; tick: number; z: number; lane: number; x: number; y: number; vy: number;
  slide: number; jumpSoon: number; springy: boolean;
  magnet: number; boots: number; shield: number; double: number; fly: number; grace: number; coins: number; taken: number[]; dead: boolean; inputs: Input[];
}

const cache = new Map<string, Row>();
const safeLane = (seed: string, n: number) => hash(`${seed}:${n}:livre`) % LANES;
/** Fileira n da pista. Depende só do código da partida; sempre sobra uma faixa sem quiosque. */
export function rowAt(seed: string, n: number): Row {
  const key = `${seed}:${n}`;
  let row = cache.get(key);
  if (!row) {
    if (cache.size > 2000) cache.clear();
    const safe = safeLane(seed, n), then = safeLane(seed, n + 1);
    // O bonde nunca fica no caminho entre a faixa livre desta fileira e a da próxima.
    const clear = (lane: number) => lane < Math.min(safe, then) || lane > Math.max(safe, then);
    // Quanto mais longe e maior o nível, mais fileiras pedem pulo ou deslize e mais quiosques aparecem.
    const hard = Math.min(36, Math.floor(n / 4) + (levelOf(seed) - 1) * 8);
    const lanes = Array.from({ length: LANES }, (_, lane): Obstacle => {
      const r = hash(`${key}:${lane}`) % 100;
      if (lane === safe) return r < 26 + hard / 2 ? 'low' : r < 48 + hard ? 'high' : 'none';
      if (n > 1 && clear(lane) && hash(`${key}:${lane}:bonde`) % 100 < 45) return 'tram';
      return r < 42 + hard ? 'wall' : r < 64 + hard * 0.7 ? 'low' : r < 82 + hard * 0.4 ? 'high' : 'none';
    });
    row = { z: FIRST_ROW + n * ROW_GAP, lanes, coinLane: safe };
    cache.set(key, row);
  }
  return row;
}
/** Moedas ficam na faixa sem quiosque. A última mostra o que fazer: no alto do pulo ou rente ao chão. */
export function coinAt(row: Row, k: number): { z: number; y: number } {
  if (k < COINS - 1) return { z: row.z - 13 + k * 3, y: 0.75 };
  const kind = row.lanes[row.coinLane];
  return kind === 'low' ? { z: row.z, y: 1.9 } : kind === 'high' ? { z: row.z, y: 0.45 } : { z: row.z - 4, y: 0.75 };
}
/** De 7 em 7 fileiras aparece um item. */
export const itemAt = (n: number): Item | null => (n % 7 === 4 ? ITEMS[Math.floor(n / 7) % ITEMS.length] : null);
export const itemZ = (row: Row) => row.z - 8.5;

/** Metros por segundo. Depende só do nível e do tempo de corrida. */
export const speed = (tick: number, level: number) => Math.min(27, 9.5 + level * 1.5 + (tick / TPS) * 0.16);

export const newRun = (seed: string): Run => ({
  seed, tick: 0, z: 0, lane: 1, x: 1, y: 0, vy: 0, slide: 0, jumpSoon: 0, springy: false,
  magnet: 0, boots: 0, shield: 0, double: 0, fly: 0, grace: 0, coins: 0, taken: [], dead: false, inputs: [],
});

/** Avança um passo, alterando a corrida recebida. */
export function step(run: Run, action?: Action): void {
  if (run.dead || run.tick >= MAX_TICKS) return;
  if (action) {
    run.inputs.push({ tick: run.tick, action });
    if (action === 'left') run.lane = Math.max(0, run.lane - 1);
    if (action === 'right') run.lane = Math.min(LANES - 1, run.lane + 1);
    if (action === 'up') run.jumpSoon = 10; // um toque pouco antes de cair ainda vale
    if (action === 'down') { run.slide = 36; run.jumpSoon = 0; if (run.y > 0) run.vy = -14; }
  }
  if (run.jumpSoon > 0) {
    run.jumpSoon--;
    // Com a botinha o pulo passa por cima do quiosque e dura o mesmo tempo.
    if (run.y === 0) { run.springy = run.boots > 0; run.vy = run.springy ? 17 : 9.5; run.slide = 0; run.jumpSoon = 0; }
  }
  for (const k of ['magnet', 'boots', 'double', 'grace'] as const) if (run[k] > 0) run[k]--;
  const from = run.z;
  run.z += speed(run.tick, levelOf(run.seed)) / TPS;
  run.tick++;
  const dx = run.lane - run.x;
  run.x = Math.abs(dx) <= 1 / 7 ? run.lane : run.x + Math.sign(dx) / 7;
  if (run.fly > 0) {
    run.y += (3 - run.y) * 0.1; run.vy = 0; run.springy = false; run.slide = 0;
    if (--run.fly === 0) { run.vy = -3; run.grace = GRACE; }
  } else if (run.vy !== 0 || run.y > 0) {
    run.y += run.vy / TPS;
    run.vy -= (run.springy ? 56 : 30) / TPS;
    if (run.y <= 0) { run.y = 0; run.vy = 0; }
  } else if (run.slide > 0) run.slide--;

  const near = Math.max(0, Math.floor((run.z - FIRST_ROW) / ROW_GAP));
  let hit = false;
  for (const n of [near, near + 1]) {
    const row = rowAt(run.seed, n);
    if (run.z > row.z - 0.6 && run.z < row.z + TRAM + 0.6) {
      row.lanes.forEach((kind, lane) => {
        if (Math.abs(run.x - lane) >= 0.6) return;
        if (kind === 'tram') hit = true;
        if (run.z >= row.z + 0.6) return;
        if ((kind === 'wall' && run.y < 1.7) || (kind === 'low' && run.y < 0.7) || (kind === 'high' && (run.slide === 0 || run.y > 0))) hit = true;
      });
    }
    const item = itemAt(n), z = itemZ(row);
    if (item && from < z && run.z >= z && Math.abs(run.x - row.coinLane) < 0.5) run[item] = LASTS[item];
    for (let k = 0; k < COINS; k++) {
      const { z, y } = coinAt(row, k);
      const reach = Math.abs(run.x - row.coinLane) < 0.5 && Math.abs(run.y + 0.75 - y) < (run.springy ? 1.8 : 0.9);
      if (from < z && run.z >= z && (reach || run.magnet > 0 || run.fly > 0)) {
        run.coins += run.double > 0 ? 2 : 1;
        run.taken.push(n * COINS + k);
      }
    }
  }
  if (!hit || run.fly > 0 || run.grace > 0) return;
  if (run.shield) { run.shield = 0; run.grace = GRACE; } else run.dead = true;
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
