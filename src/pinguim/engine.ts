// Regras do pinguim, em passos fixos de 1/60 s. Sem DOM e sem relógio, como na corrida.
import { hash, levelOf } from '../hash.ts';

export const TPS = 60;
export const MAX_TICKS = 120 * TPS;
export const SLOTS = [-3.2, -1.6, 0, 1.6, 3.2];
export const EDGE = 3.9; // até onde dá para ir de lado, em metros
export const FIRST_ROW = 45;
export const ROW_GAP = 15;
export const FISH = 4;
export const CRACK = 4.5; // comprimento da fenda
export const TURBO_TICKS = 4 * TPS;

export type Kind = 'blocks' | 'crack';
export interface Row { z: number; kind: Kind; safe: number; from: number; blocks: boolean[] }
/** `x` é o alvo do dedo em centímetros. O lançamento é um número de 0 a 100. */
export interface Steer { tick: number; x: number }
export interface Slide {
  seed: string; power: number; tick: number; z: number; x: number; vx: number; aim: number;
  y: number; vy: number; turbo: number; fish: number; taken: number[]; dead: boolean; steers: Steer[];
}

const tracks = new Map<string, Row[]>();
/** Fileira n. Depende só do código da partida; a passagem livre anda no máximo duas posições por vez. */
export function rowAt(seed: string, n: number): Row {
  let rows = tracks.get(seed);
  if (!rows) {
    if (tracks.size > 20) tracks.clear();
    tracks.set(seed, (rows = []));
  }
  while (rows.length <= n) {
    const i = rows.length, key = `${seed}:gelo:${i}`, from = rows[i - 1]?.safe ?? 2;
    const hard = Math.min(34, Math.floor(i / 4) + (levelOf(seed) - 1) * 7); // mais blocos ao longo da descida e por nível
    const safe = Math.max(0, Math.min(4, from + (hash(`${key}:passo`) % 5) - 2));
    const kind: Kind = i % 6 === 4 ? 'crack' : 'blocks';
    const blocks = SLOTS.map((_, s) => kind === 'blocks' && s !== safe && hash(`${key}:${s}`) % 100 < 58 + hard);
    rows.push({ z: FIRST_ROW + i * ROW_GAP, kind, safe, from, blocks });
  }
  return rows[n];
}
/** A trilha de peixes desenha a curva até a passagem; na fenda, o último fica no alto do salto. */
export function fishAt(row: Row, k: number): { x: number; y: number; z: number } {
  if (row.kind === 'crack' && k === FISH - 1) return { x: SLOTS[row.safe], y: 1.5, z: row.z + 2.2 };
  const t = (k + 1) / FISH, ease = t * t * (3 - 2 * t);
  return { x: SLOTS[row.from] + (SLOTS[row.safe] - SLOTS[row.from]) * ease, y: 0.4, z: row.z - 12.5 + k * 3 };
}
/** De 10 em 10 fileiras há um turbo que quebra blocos de gelo, igual para todo mundo. */
export const hasTurbo = (n: number) => n % 10 === 7;

/** Metros por segundo. Depende só do nível, do tempo e do lançamento. */
export const speed = (tick: number, power: number, level: number) =>
  Math.min(26, 10.5 + level * 1.5 + (tick / TPS) * 0.14) + 0.06 * power * Math.max(0, 1 - tick / (3 * TPS));

export const newSlide = (seed: string, power = 0): Slide => ({
  seed, power, tick: 0, z: 0, x: 0, vx: 0, aim: 0, y: 0, vy: 0, turbo: 0, fish: 0, taken: [], dead: false, steers: [],
});

/** Avança um passo, alterando a descida recebida. */
export function step(s: Slide, aim?: number): void {
  if (s.dead || s.tick >= MAX_TICKS) return;
  if (aim !== undefined && aim !== s.aim) { s.aim = aim; s.steers.push({ tick: s.tick, x: aim }); }
  const from = s.z;
  s.z += speed(s.tick, s.power, levelOf(s.seed)) / TPS;
  s.tick++;
  // No gelo o corpo persegue o dedo com um pouco de escorregão.
  s.vx += ((s.aim / 100 - s.x) * 95 - s.vx * 15) / TPS;
  s.vx = Math.max(-15, Math.min(15, s.vx));
  s.x = Math.max(-EDGE, Math.min(EDGE, s.x + s.vx / TPS));
  if (s.y > 0 || s.vy !== 0) {
    s.y += s.vy / TPS;
    s.vy -= 18 / TPS;
    if (s.y <= 0) { s.y = 0; s.vy = 0; }
  }
  if (s.turbo > 0) s.turbo--;

  const near = Math.max(0, Math.floor((s.z - FIRST_ROW) / ROW_GAP));
  for (const n of [near, near + 1]) {
    const row = rowAt(s.seed, n);
    if (row.kind === 'crack') {
      const ramp = row.z - 1.2;
      if (from < ramp && s.z >= ramp && Math.abs(s.x - SLOTS[row.safe]) < 1.15) s.vy = 7;
      if (s.z > row.z && s.z < row.z + CRACK && s.y <= 0 && s.vy <= 0) s.dead = true;
    } else if (Math.abs(s.z - row.z) < 0.7 && s.y < 1 && s.turbo === 0) {
      if (row.blocks.some((b, i) => b && Math.abs(s.x - SLOTS[i]) < 0.95)) s.dead = true;
    }
    if (hasTurbo(n) && from < row.z - 5 && s.z >= row.z - 5 && Math.abs(s.x - fishAt(row, 2).x) < 1) s.turbo = TURBO_TICKS;
    for (let k = 0; k < FISH; k++) {
      const f = fishAt(row, k);
      if (from < f.z && s.z >= f.z && Math.abs(s.x - f.x) < 0.85 && Math.abs(s.y + 0.4 - f.y) < 1.2) {
        s.fish++;
        s.taken.push(n * FISH + k);
      }
    }
  }
}

/** Refaz a descida até o passo informado. Null se os comandos não forem possíveis. */
export function replaySlide(seed: string, power: number, steers: Steer[], ticks: number): Slide | null {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > MAX_TICKS || !Number.isInteger(power) || power < 0 || power > 100) return null;
  if (!steers.every((m) => Number.isInteger(m.x) && Math.abs(m.x) <= EDGE * 100)) return null;
  const s = newSlide(seed, power);
  let i = 0;
  while (s.tick < ticks && !s.dead) step(s, steers[i]?.tick === s.tick ? steers[i++].x : undefined);
  return i === steers.length && s.tick === ticks ? s : null;
}
