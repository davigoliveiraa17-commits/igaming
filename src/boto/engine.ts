// Regras do jogo de bolhas, em passos fixos de 1/60 s. Sem DOM e sem relógio, como nos outros jogos.
// Medidas em bolhas: o rio tem 10 de largura e o y cresce para baixo, a partir da superfície.
import { hash, levelOf } from '../hash.ts';

export const TPS = 60;
export const MAX_TICKS = 120 * TPS;
export const WIDTH = 10;
export const ROW_H = Math.sqrt(3) / 2;
export const COLORS = 5;
export const LINE = 12; // a partida acaba se uma bolha parar nesta fileira
export const SHOOT = { x: WIDTH / 2, y: 13 };
/** Sopros sem estourar que fazem descer uma fileira. Diminui a cada 50 s e nos níveis altos. */
export const missLimit = (seed: string, tick: number) => Math.max(2, (levelOf(seed) < 3 ? 4 : 3) - Math.floor(tick / (50 * TPS)));
const START_ROWS = 7, MIN_ROWS = 6, SPEED = 0.15, SUBSTEPS = 3, REACH = 0.86;

export interface Cell { row: number; col: number }
export interface Bubble extends Cell { color: number }
export interface Ball { x: number; y: number; vx: number; vy: number; color: number }
/** Sopro na direção (dx, dy), em inteiros, ou troca das duas bolhas. */
export type Input = { tick: number; dx: number; dy: number } | { tick: number; swap: true };
export interface Landing { at: Bubble; popped: Bubble[]; fallen: Bubble[]; rows: number; top: number }
export interface River {
  seed: string; tick: number; cells: Map<number, number>; top: number; ball: Ball | null; hold: [number, number]; drawn: number;
  count: number; misses: number; streak: number; landings: number; last: Landing | null; dead: boolean; inputs: Input[];
}

// As fileiras têm número fixo e crescente; a de cima é sempre `top`. Assim, descer é só somar um ao topo.
const key = (row: number, col: number) => (row + 1000) * 16 + col;
const odd = (row: number) => row & 1;
export const colsIn = (row: number) => WIDTH - odd(row);
export const xOf = (c: Cell) => c.col + 0.5 + odd(c.row) * 0.5;
export const yOf = (row: number, top: number) => (top - row) * ROW_H + 0.5;
export const bubbles = (r: River): Bubble[] => [...r.cells].map(([k, color]) => ({ row: Math.floor(k / 16) - 1000, col: k % 16, color }));

const rowColors = (seed: string, row: number) => {
  const list: number[] = [];
  // Os grupinhos da mesma cor ficam mais raros ao longo da partida e por nível.
  const alike = Math.max(18, 48 - Math.max(0, Math.floor(row / 2)) - (levelOf(seed) - 1) * 7);
  for (let c = 0; c < colsIn(row); c++) {
    const h = hash(`${seed}:rio:${row}:${c}`);
    list.push(c && h % 100 < alike ? list[c - 1] : ((h >>> 8) % COLORS) + 1);
  }
  return list;
};
const nextColor = (seed: string, n: number) => (hash(`${seed}:sopro:${n}`) % COLORS) + 1;
function addRow(r: River) {
  r.top++;
  rowColors(r.seed, r.top).forEach((color, c) => r.cells.set(key(r.top, c), color));
}

export function newRiver(seed: string): River {
  const r: River = {
    seed, tick: 0, cells: new Map(), top: -1, ball: null, hold: [nextColor(seed, 0), nextColor(seed, 1)], drawn: 2,
    count: 0, misses: 0, streak: 0, landings: 0, last: null, dead: false, inputs: [],
  };
  for (let i = 0; i < START_ROWS; i++) addRow(r);
  return r;
}

export function around({ row, col }: Cell): Cell[] {
  const s = odd(row);
  return [[row, col - 1], [row, col + 1], [row + 1, col - 1 + s], [row + 1, col + s], [row - 1, col - 1 + s], [row - 1, col + s]]
    .filter(([a, b]) => b >= 0 && b < colsIn(a)).map(([a, b]) => ({ row: a, col: b }));
}
const nearRows = (r: River, y: number) => { const n = r.top - Math.round((y - 0.5) / ROW_H); return [n - 1, n, n + 1].filter((row) => row <= r.top); };

function move(b: Ball) {
  b.x += b.vx; b.y += b.vy;
  if (b.x < 0.5) { b.x = 1 - b.x; b.vx = -b.vx; } else if (b.x > WIDTH - 0.5) { b.x = 2 * WIDTH - 1 - b.x; b.vx = -b.vx; }
}
function touches(r: River, b: Ball): boolean {
  if (b.y <= 0.5) return true;
  for (const row of nearRows(r, b.y)) for (let col = 0; col < colsIn(row); col++) {
    if (!r.cells.has(key(row, col))) continue;
    const dx = xOf({ row, col }) - b.x, dy = yOf(row, r.top) - b.y;
    if (dx * dx + dy * dy < REACH * REACH) return true;
  }
  return false;
}
/** Casa livre mais perto, encostada na superfície ou em outra bolha. */
function dock(r: River, b: Ball): Cell {
  let best: Cell = { row: r.top, col: 0 }, near = Infinity;
  for (const row of nearRows(r, b.y)) for (let col = 0; col < colsIn(row); col++) {
    if (r.cells.has(key(row, col))) continue;
    if (row !== r.top && !around({ row, col }).some((n) => r.cells.has(key(n.row, n.col)))) continue;
    const dx = xOf({ row, col }) - b.x, dy = yOf(row, r.top) - b.y, d = dx * dx + dy * dy;
    if (d < near) { near = d; best = { row, col }; }
  }
  return best;
}
export const validAim = (dx: number, dy: number) =>
  Number.isInteger(dx) && Number.isInteger(dy) && Math.abs(dx) <= 1000 && dy < 0 && dy >= -1000 && -dy * 6 >= Math.abs(dx);
function launch(color: number, dx: number, dy: number): Ball {
  const size = Math.sqrt(dx * dx + dy * dy);
  return { ...SHOOT, vx: (dx / size) * SPEED, vy: (dy / size) * SPEED, color };
}
/** Caminho que a bolha vai fazer e onde vai parar, para desenhar a mira. */
export function trace(r: River, dx: number, dy: number): { path: { x: number; y: number }[]; at: Cell } {
  const b = launch(0, dx, dy), path = [{ x: b.x, y: b.y }];
  do { move(b); path.push({ x: b.x, y: b.y }); } while (!touches(r, b));
  return { path, at: dock(r, b) };
}
/** Bolhas da mesma cor ligadas à casa, contando com ela. */
export function group(r: River, start: Cell, color: number): Bubble[] {
  const seen = new Set([key(start.row, start.col)]), out: Bubble[] = [{ row: start.row, col: start.col, color }];
  for (const c of out) for (const n of around(c)) {
    const k = key(n.row, n.col);
    if (!seen.has(k) && r.cells.get(k) === color) { seen.add(k); out.push({ ...n, color }); }
  }
  return out;
}
/** Bolhas que perderam a ligação com a superfície. */
function loose(r: River): Bubble[] {
  const held: Cell[] = [], seen = new Set<number>();
  const visit = (c: Cell) => { const k = key(c.row, c.col); if (r.cells.has(k) && !seen.has(k)) { seen.add(k); held.push(c); } };
  for (let col = 0; col < colsIn(r.top); col++) visit({ row: r.top, col });
  for (const c of held) around(c).forEach(visit);
  return bubbles(r).filter((b) => !seen.has(key(b.row, b.col)));
}
function land(r: River, b: Ball) {
  const at = { ...dock(r, b), color: b.color }, top = r.top;
  const same = group(r, at, b.color), popped = same.length >= 3 ? same : [];
  r.cells.set(key(at.row, at.col), b.color);
  for (const c of popped) r.cells.delete(key(c.row, c.col));
  const fallen = popped.length ? loose(r) : [];
  for (const c of fallen) r.cells.delete(key(c.row, c.col));
  r.count += popped.length + fallen.length;
  if (popped.length) r.streak++; else { r.streak = 0; r.misses++; }
  if (r.misses >= missLimit(r.seed, r.tick)) { r.misses = 0; addRow(r); }
  const lowest = () => Math.min(r.top + 1, ...bubbles(r).map((c) => c.row));
  while (r.top - lowest() + 1 < MIN_ROWS) addRow(r); // nunca faltam bolhas
  r.dead = r.top - lowest() >= LINE;
  r.landings++;
  r.last = { at, popped, fallen, rows: r.top - top, top };
}

type Command = { dx: number; dy: number } | { swap: true };
/** Aceita um comando agora? Só com a boca livre e em uma direção permitida. */
export const allowed = (r: River, c: Command) => !r.dead && !r.ball && r.tick < MAX_TICKS && ('swap' in c || validAim(c.dx, c.dy));

/** Avança um passo, alterando o rio recebido. Comando proibido é ignorado. */
export function step(r: River, command?: Command): void {
  if (r.dead || r.tick >= MAX_TICKS) return;
  if (command && allowed(r, command)) {
    r.inputs.push({ tick: r.tick, ...command });
    if ('swap' in command) r.hold = [r.hold[1], r.hold[0]];
    else { r.ball = launch(r.hold[0], command.dx, command.dy); r.hold = [r.hold[1], nextColor(r.seed, r.drawn++)]; }
  }
  r.tick++;
  for (let i = 0; i < SUBSTEPS && r.ball; i++) {
    move(r.ball);
    if (touches(r, r.ball)) { const b = r.ball; r.ball = null; land(r, b); }
  }
}

/** Refaz a partida até o passo informado. Null se algum comando não for possível. */
export function replayRiver(seed: string, inputs: Input[], ticks: number): River | null {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > MAX_TICKS) return null;
  const r = newRiver(seed);
  let i = 0;
  while (r.tick < ticks && !r.dead) {
    const next = inputs[i]?.tick === r.tick ? inputs[i++] : undefined;
    if (next && !allowed(r, next)) return null;
    step(r, next && ('swap' in next ? { swap: true } : { dx: next.dx, dy: next.dy }));
  }
  return i === inputs.length && r.tick === ticks ? r : null;
}
