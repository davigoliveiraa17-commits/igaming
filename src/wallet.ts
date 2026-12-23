// Créditos FICTÍCIOS, sempre em centavos inteiros.

export const DEPOSIT_LIMIT = 200;
export const ENTRIES = [50, 100, 200];
export const FEE_PERCENT = 10;

export interface Settlement { pot: number; fee: number; payouts: [number, number]; winner: 0 | 1 | null }

/** O prêmio é conhecido antes da partida. Em empate, as duas entradas voltam e não há taxa. */
export function settle(entry: number, scores: [number, number]): Settlement {
  if (!ENTRIES.includes(entry)) throw new Error('entrada inválida');
  const pot = entry * 2;
  if (scores[0] === scores[1]) return { pot, fee: 0, payouts: [entry, entry], winner: null };
  const fee = Math.floor((pot * FEE_PERCENT) / 100);
  const winner = scores[0] > scores[1] ? 0 : 1;
  return { pot, fee, payouts: winner === 0 ? [pot - fee, 0] : [0, pot - fee], winner };
}

export const brl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
