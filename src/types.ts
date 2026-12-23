// O que o servidor responde. Valores sempre em centavos.
import type { PixType } from './wallet';

export type Kind = 'deposito' | 'saque' | 'entrada' | 'premio' | 'estorno';
export interface Entry { at: number; kind: Kind; amount: number; note?: string }
export interface Charge { id: string; at: number; amount: number; expires: number; status: 'pending' | 'paid' | 'expired'; code: string }
export interface Payout { at: number; amount: number; status: 'processing' | 'paid' | 'failed'; mask: string }
export interface Me {
  login: string; key: { type: PixType; mask: string } | null;
  balance: number; totals: Record<Kind, number>; ledger: Entry[]; // mais recentes primeiro
  charges: Charge[]; payouts: Payout[]; points: number; pointsToday: number;
}
export interface StartReply { match: string; seed: string }
export interface FinishReply { score: number; payout: number; points: number }
