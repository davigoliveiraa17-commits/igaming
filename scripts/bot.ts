import { FIRST_ROW, ROW_GAP, TPS, rowAt, speed, type Action, type Run } from '../src/corrida/engine.ts';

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
