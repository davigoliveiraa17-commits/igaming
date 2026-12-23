import { FIRST_ROW, ROW_GAP, TPS, rowAt, speed, type Action, type Run } from '../src/corrida/engine.ts';
import { FIRST_ROW as ICE_FIRST, ROW_GAP as ICE_GAP, SLOTS, rowAt as iceRow, speed as speedOf, type Slide } from '../src/pinguim/engine.ts';

/** Corredor simulado. `skill(n)` devolve se ele reage à fileira n. */
export function bot(run: Run, skill: (n: number) => boolean = () => true): Action | undefined {
  const n = Math.max(0, Math.ceil((run.z - 0.7 - FIRST_ROW) / ROW_GAP));
  const row = rowAt(run.seed, n);
  if (!skill(n)) return undefined;
  if (run.lane !== row.coinLane) return run.lane > row.coinLane ? 'left' : 'right';
  const dist = (row.z - run.z) / speed(run.tick), kind = row.lanes[row.coinLane];
  if (dist * TPS <= 17 && dist > 0) {
    if (kind === 'low' && run.y === 0) return 'up';
    if (kind === 'high' && run.slide === 0) return 'down';
  }
  return undefined;
}

/** Pinguim simulado: segue a trilha de peixes. */
export function slideBot(s: Slide, skill: (n: number) => boolean = () => true): number | undefined {
  const ahead = s.z + speedOf(s.tick, s.power) * 0.13;
  const n = Math.max(0, Math.ceil((s.z - 0.8 - ICE_FIRST) / ICE_GAP));
  if (!skill(n)) return undefined;
  const row = iceRow(s.seed, n), t = Math.max(0, Math.min(1, (ahead - (row.z - 15.5)) / 12)), ease = t * t * (3 - 2 * t);
  return Math.round((SLOTS[row.from] + (SLOTS[row.safe] - SLOTS[row.from]) * ease) * 100);
}
