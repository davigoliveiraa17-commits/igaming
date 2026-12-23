// Créditos FICTÍCIOS, sempre em centavos inteiros.

export const DEPOSIT_LIMIT = 200;
export const ENTRIES = [50, 100, 200];

/** Metas iguais para todo mundo. `percent` é quanto da entrada volta ao bater a meta. */
export interface Goal { points: number; percent: number }
export const prizeFor = (entry: number, goal: Goal) => Math.floor((entry * goal.percent) / 100);

/** Quanto a casa paga ao fim da partida. */
export function settle(entry: number, goal: Goal, score: number): number {
  if (!ENTRIES.includes(entry)) throw new Error('entrada inválida');
  return score >= goal.points ? prizeFor(entry, goal) : 0;
}

export const brl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
