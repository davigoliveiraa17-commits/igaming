// Regras do jogo de blocos. Sem DOM e sem relógio próprio: o mesmo código pode
// rodar no servidor para refazer a partida e conferir a pontuação.

import { hash, levelOf } from '../hash.ts';

export const SIZE = 8;
export const HAND = 3;
export const MATCH_MS = 120_000;

export interface Shape { cells: [number, number][]; color: number }
export interface Move { slot: number; row: number; col: number; t: number }
export interface Game {
  seed: string;
  board: number[]; // 0 = vazio, 1..6 = cor
  hand: (Shape | null)[];
  round: number;
  score: number;
  streak: number;
  moves: Move[];
}

const PATTERNS = [
  '1', '11', '1/1', '111', '1/1/1', '1111', '1/1/1/1', '11/11', '111/111/111',
  '10/11', '01/11', '11/10', '11/01', '100/100/111', '001/001/111',
  '111/010', '010/111', '110/011', '011/110', '10/10/11', '01/01/11', '111/111', '11/11/11',
];
export const SHAPES: Shape[] = PATTERNS.map((p, i) => ({
  color: (i % 6) + 1,
  cells: p.split('/').flatMap((line, r) =>
    [...line].flatMap((ch, c) => (ch === '1' ? [[r, c] as [number, number]] : []))),
}));

const BIG = SHAPES.filter((s) => s.cells.length > 4);
/** Chance de uma peça vir do grupo das grandes, em %. Sobe a cada rodada e a cada nível. */
export const bigChance = (level: number, round: number) => Math.min(60, (level - 1) * 12 + round);
/** As peças dependem só do código da partida e da rodada, nunca de como a pessoa joga. */
export function handFor(seed: string, round: number): Shape[] {
  return Array.from({ length: HAND }, (_, slot) => {
    const h = hash(`${seed}:${round}:${slot}`), big = hash(`${seed}:${round}:${slot}:grande`) % 100 < bigChance(levelOf(seed), round);
    return big ? BIG[h % BIG.length] : SHAPES[h % SHAPES.length];
  });
}

export function newGame(seed: string): Game {
  return { seed, board: Array(SIZE * SIZE).fill(0), hand: handFor(seed, 0), round: 0, score: 0, streak: 0, moves: [] };
}

export function canPlace(board: number[], shape: Shape, row: number, col: number): boolean {
  return shape.cells.every(([r, c]) => {
    const y = row + r, x = col + c;
    return y >= 0 && x >= 0 && y < SIZE && x < SIZE && board[y * SIZE + x] === 0;
  });
}

export function hasMove(game: Game): boolean {
  return game.hand.some((shape) => shape !== null &&
    game.board.some((_, i) => canPlace(game.board, shape, Math.floor(i / SIZE), i % SIZE)));
}

/** Linhas e colunas completas, como listas de casas. */
export function fullLines(board: number[]): number[][] {
  const lines: number[][] = [];
  for (let n = 0; n < SIZE; n++) {
    const row = Array.from({ length: SIZE }, (_, k) => n * SIZE + k);
    const col = Array.from({ length: SIZE }, (_, k) => k * SIZE + n);
    for (const line of [row, col]) if (line.every((i) => board[i] !== 0)) lines.push(line);
  }
  return lines;
}

export interface Placed { game: Game; cleared: number[]; gained: number }

/** Aplica uma jogada e devolve um novo estado, ou null se a jogada for inválida. */
export function play(game: Game, move: Move): Placed | null {
  const last = game.moves.at(-1)?.t ?? 0;
  if (![move.slot, move.row, move.col].every(Number.isInteger)) return null;
  if (!(move.t >= last && move.t <= MATCH_MS)) return null;
  const shape = game.hand[move.slot];
  if (!shape || !canPlace(game.board, shape, move.row, move.col)) return null;

  const board = [...game.board];
  for (const [r, c] of shape.cells) board[(move.row + r) * SIZE + move.col + c] = shape.color;
  const lines = fullLines(board);
  const cleared = [...new Set(lines.flat())];
  for (const i of cleared) board[i] = 0;

  const streak = lines.length ? game.streak + 1 : 0;
  const gained = shape.cells.length + 10 * lines.length * lines.length + (streak > 1 ? 5 * (streak - 1) : 0);
  let round = game.round;
  let hand = game.hand.map((s, i) => (i === move.slot ? null : s));
  if (hand.every((s) => s === null)) hand = handFor(game.seed, ++round);
  return {
    game: { seed: game.seed, board, hand, round, score: game.score + gained, streak, moves: [...game.moves, move] },
    cleared, gained,
  };
}

/** Refaz a partida a partir das jogadas. Null significa que alguma jogada não era possível. */
export function replay(seed: string, moves: Move[]): Game | null {
  let game = newGame(seed);
  for (const move of moves) {
    const next = play(game, move);
    if (!next) return null;
    game = next.game;
  }
  return game;
}
