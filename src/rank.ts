// Níveis de usuário. Contam só metas batidas, iguais no treino e no jogo pago: dinheiro não compra nível.
export const RANKS = [
  { id: 'bronze', name: 'Bronze', from: 0 },
  { id: 'prata', name: 'Prata', from: 200 },
  { id: 'ouro', name: 'Ouro', from: 600 },
  { id: 'diamante', name: 'Diamante', from: 1500 },
];
export const POINTS = [10, 20, 30]; // pela 1ª, 2ª e 3ª meta
export const DAILY_POINTS = 100; // teto por dia, para o nível não pedir horas de jogo
export function rankOf(points: number) {
  const i = RANKS.findLastIndex((r) => points >= r.from), next = RANKS[i + 1];
  return { ...RANKS[i], next, progress: next ? (points - RANKS[i].from) / (next.from - RANKS[i].from) : 1 };
}
