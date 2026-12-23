// Extrato em créditos FICTÍCIOS. O saldo é sempre a soma dos lançamentos.
import { DEPOSIT_MIN, WITHDRAW_MIN } from './wallet';

export type Kind = 'inicial' | 'deposito' | 'saque' | 'entrada' | 'premio';
export interface Entry { at: number; kind: Kind; amount: number; note?: string } // valor em centavos, com sinal
export const KIND_LABEL: Record<Kind, string> = {
  inicial: 'Saldo inicial', deposito: 'Depósito simulado', saque: 'Saque simulado', entrada: 'Entrada', premio: 'Prêmio',
};
const MAX = 300;

export const balanceOf = (list: Entry[]) => list.reduce((sum, e) => sum + e.amount, 0);

/** Acrescenta um lançamento. Null se o valor for inválido ou deixar o saldo negativo. */
export function add(list: Entry[], kind: Kind, amount: number, at: number, note?: string): Entry[] | null {
  if (!Number.isInteger(amount) || amount === 0) return null;
  if ((amount < 0) !== (kind === 'saque' || kind === 'entrada')) return null;
  if (kind === 'deposito' && amount < DEPOSIT_MIN) return null;
  if (kind === 'saque' && -amount < WITHDRAW_MIN) return null;
  if (balanceOf(list) + amount < 0) return null;
  const next = [...list, { at, kind, amount, ...(note ? { note } : {}) }];
  if (next.length <= MAX) return next;
  // Junta os mais antigos em um só, para o saldo continuar batendo.
  const old = next.slice(0, next.length - MAX + 1);
  return [{ at: old.at(-1)!.at, kind: 'inicial', amount: balanceOf(old), note: 'Lançamentos antigos somados' }, ...next.slice(old.length)];
}

export function valid(data: unknown): data is Entry[] {
  return Array.isArray(data) && data.length > 0 && data.every((e) =>
    Number.isInteger(e?.amount) && Number.isFinite(e?.at) && Object.hasOwn(KIND_LABEL, e?.kind) && (e.note === undefined || typeof e.note === 'string')) && balanceOf(data) >= 0;
}
/** Resultado das partidas: prêmios menos entradas. */
export const matchResult = (list: Entry[]) => balanceOf(list.filter((e) => e.kind === 'entrada' || e.kind === 'premio'));
