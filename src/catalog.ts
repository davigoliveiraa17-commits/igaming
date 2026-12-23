import type { Goal } from './wallet';

export interface Session { save(): unknown; stop(): void }
export interface Match {
  seed: string;
  goal: number;
  saved?: unknown;
  say(text: string): void; // leitor de tela
  onEnd(score: number): void;
}
export type Mount = (host: HTMLElement, match: Match) => Session;

export interface GameInfo {
  id: 'corrida' | 'pinguim' | 'blocos'; name: string; type: 'Corrida' | 'Blocos';
  unit: string; yours: string; short: string; how: string; goals: Goal[];
}

/** Metas iguais para todo mundo, calibradas com `npm run simular`. */
export const GAMES: GameInfo[] = [
  {
    id: 'pinguim', name: 'Deslize Polar', type: 'Corrida', unit: 'peixes', yours: 'Seus peixes',
    short: 'Lance o pinguim e desça o gelo pegando peixes.',
    how: 'Puxe o pinguim para baixo e solte para lançar. Depois, arraste o dedo para os lados. Desvie do gelo e dos bonecos de neve, e use a rampa vermelha para saltar a fenda. O turbo quebra os blocos.',
    goals: [{ points: 150, percent: 120 }, { points: 300, percent: 150 }, { points: 450, percent: 200 }],
  },
  {
    id: 'corrida', name: 'Corre, Capivara', type: 'Corrida', unit: 'moedas', yours: 'Suas moedas',
    short: 'Corra no calçadão, pule e desvie dos quiosques.',
    how: 'Deslize o dedo para os lados para trocar de faixa, para cima para pular e para baixo para abaixar. O ímã puxa as moedas das outras faixas.',
    goals: [{ points: 80, percent: 120 }, { points: 160, percent: 150 }, { points: 260, percent: 200 }],
  },
  {
    id: 'blocos', name: 'Ladrilho', type: 'Blocos', unit: 'pontos', yours: 'Seus pontos',
    short: 'Encaixe os azulejos e faça combos.',
    how: 'Arraste as peças para o tabuleiro e complete linhas e colunas. Limpar várias de uma vez ou em sequência vale mais.',
    goals: [{ points: 300, percent: 120 }, { points: 450, percent: 150 }, { points: 600, percent: 200 }],
  },
];
