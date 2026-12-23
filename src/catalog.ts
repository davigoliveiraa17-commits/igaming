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

export interface GameInfo { id: 'blocos' | 'corrida'; name: string; unit: string; how: string; goals: Goal[] }

/** Metas iguais para todo mundo, calibradas com `npm run simular`. */
export const GAMES: GameInfo[] = [
  {
    id: 'corrida', name: 'Corre, Capivara', unit: 'moedas',
    how: 'Deslize para os lados para trocar de faixa, para cima para pular e para baixo para abaixar. O ímã puxa as moedas das outras faixas. Chegue à meta sem bater, em até 2 minutos.',
    goals: [{ points: 80, percent: 120 }, { points: 160, percent: 150 }, { points: 260, percent: 200 }],
  },
  {
    id: 'blocos', name: 'Ladrilho', unit: 'pontos',
    how: 'Encaixe as peças e complete linhas e colunas. Bata a meta em até 2 minutos.',
    goals: [{ points: 300, percent: 120 }, { points: 450, percent: 150 }, { points: 600, percent: 200 }],
  },
];
