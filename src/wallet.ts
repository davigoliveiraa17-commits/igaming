// Créditos FICTÍCIOS, sempre em centavos inteiros.

export const DEPOSIT_MIN = 200;
export const WITHDRAW_MIN = 1000;
export const DEPOSITS = [200, 500, 1000];
export const VALUE_MAX = 1_000_000; // trava técnica contra valor digitado errado
export const ENTRY_MIN = 50;
export const ENTRIES = [100, 200, 500, 1000]; // sugestões; a pessoa pode digitar outro valor
/** Faixas fixas e iguais para todos: até quanto de entrada vale cada nível. */
export const LEVEL_MAX = [200, 500, 1000, Infinity];
export const levelFor = (entry: number) => LEVEL_MAX.findIndex((max) => entry <= max) + 1;

/** Metas iguais para todo mundo. `percent` é quanto da entrada volta ao bater a meta. */
export interface Goal { points: number; percent: number }
export const prizeFor = (entry: number, goal: Goal) => Math.floor((entry * goal.percent) / 100);

/** Quanto a casa paga ao fim da partida. */
export function settle(entry: number, goal: Goal, score: number): number {
  if (!Number.isSafeInteger(entry) || entry < ENTRY_MIN) throw new Error('entrada inválida');
  return score >= goal.points ? prizeFor(entry, goal) : 0;
}

/** Lê um valor digitado ("20", "20,5", "1.000,50") em centavos. Null se não for um valor. */
export function parseBrl(text: string): number | null {
  const t = text.replace(/R\$|\s/g, '');
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{0,2}))?$/.exec(t);
  if (!m) return null;
  const cents = Number(m[1].replaceAll('.', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}
export const plain = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

/** Tipos de chave Pix. Só o formato é conferido. O servidor guarda a chave cifrada e a tela mostra só o final. */
export const PIX = {
  cpf: { name: 'CPF', test: '000.000.000-00', mode: 'numeric', ok: (k: string) => /^\d{11}$/.test(k.replace(/[.\s-]/g, '')), help: 'O CPF tem 11 números.' },
  cnpj: { name: 'CNPJ', test: '00.000.000/0000-00', mode: 'text', ok: (k: string) => /^[\da-z]{12}\d{2}$/i.test(k.replace(/[.\s/-]/g, '')), help: 'O CNPJ tem 14 letras ou números.' },
  email: { name: 'E-mail', test: 'teste@exemplo.com', mode: 'email', ok: (k: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k), help: 'Confira o e-mail, como em nome@exemplo.com.' },
  telefone: { name: 'Telefone', test: '(00) 90000-0000', mode: 'tel', ok: (k: string) => /^(\+?55)?\d{10,11}$/.test(k.replace(/[()\s-]/g, '')), help: 'Coloque o DDD e o número.' },
  aleatoria: { name: 'Aleatória', test: '00000000-0000-4000-8000-000000000000', mode: 'text', ok: (k: string) => /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(k), help: 'A chave aleatória tem 32 letras e números, separados por traços.' },
} as const;
export type PixType = keyof typeof PIX;
/** Chave sem pontuação, como o Pix espera. Só para chaves que já passaram em `ok`. */
export function cleanKey(type: PixType, key: string): string {
  if (type === 'email' || type === 'aleatoria') return key.trim().toLowerCase();
  const k = key.replace(/[()\s./-]/g, '').toUpperCase();
  return type === 'telefone' ? `+55${k.replace(/^\+?55(?=\d{10,11}$)/, '')}` : k;
}
/** Mostra só o bastante para a pessoa reconhecer a própria chave. */
export function maskKey(type: PixType, key: string): string {
  if (type !== 'email') return `•••• ${key.slice(-4)}`;
  const at = key.lastIndexOf('@');
  return `${key[0]}••••${key.slice(at)}`;
}

export const brl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
