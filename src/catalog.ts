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
  id: 'boto' | 'pitanga' | 'corrida' | 'pinguim' | 'blocos'; name: string; type: 'Bolhas' | 'Queda' | 'Corrida' | 'Blocos';
  unit: string; yours: string; short: string; how: string; goals: Goal[];
}

/** Metas iguais para todo mundo, calibradas com `npm run simular`. */
export const GAMES: GameInfo[] = [
  {
    id: 'boto', name: 'Sopra, Boto', type: 'Bolhas', unit: 'bolhas', yours: 'Suas bolhas',
    short: 'Mire, sopre e junte três bolhas iguais.',
    how: 'Arraste o dedo para mirar e solte para soprar. Três ou mais bolhas iguais estouram, e as que ficam soltas também contam. Toque no boto para trocar de bolha. Quando acabam os sopros sem estourar, desce uma fileira. Não deixe chegar à linha.',
    goals: [{ points: 120, percent: 120 }, { points: 200, percent: 150 }, { points: 300, percent: 200 }],
  },
  {
    id: 'pitanga', name: 'Cai, Pitanga', type: 'Queda', unit: 'andares', yours: 'Seus andares',
    short: 'Gire a torre de frutas e caia pelos vãos.',
    how: 'Arraste o dedo para os lados para girar a torre e deixar a pitanga cair pelos vãos. Não encoste nos espinhos roxos. Passando três andares seguidos, ela embala e quebra o próximo. Cada andar também enche a barra do mergulho: cheia, a pitanga atravessa dez andares sem perigo.',
    goals: [{ points: 70, percent: 120 }, { points: 120, percent: 150 }, { points: 180, percent: 200 }],
  },
  {
    id: 'pinguim', name: 'Deslize Polar', type: 'Corrida', unit: 'peixes', yours: 'Seus peixes',
    short: 'Lance o pinguim e desça o gelo pegando peixes.',
    how: 'Puxe o pinguim para baixo e solte para lançar. Depois, arraste o dedo para os lados. Desvie do gelo e dos bonecos de neve, e use a rampa vermelha para saltar a fenda. O turbo quebra os blocos.',
    goals: [{ points: 150, percent: 120 }, { points: 300, percent: 150 }, { points: 450, percent: 200 }],
  },
  {
    id: 'corrida', name: 'Corre, Capivara', type: 'Corrida', unit: 'moedas', yours: 'Suas moedas',
    short: 'Corra no calçadão de Copacabana e desvie dos bondes.',
    how: 'Deslize o dedo para os lados para trocar de faixa, para cima para pular e para baixo para abaixar. No caminho há cinco itens: o ímã puxa moedas, a botinha pula por cima do quiosque, a boia salva de uma batida, a moeda vermelha vale em dobro e a asa-delta voa sobre tudo.',
    goals: [{ points: 100, percent: 120 }, { points: 300, percent: 150 }, { points: 500, percent: 200 }],
  },
  {
    id: 'blocos', name: 'Ladrilho', type: 'Blocos', unit: 'pontos', yours: 'Seus pontos',
    short: 'Encaixe os azulejos e faça combos.',
    how: 'Arraste as peças para o tabuleiro e complete linhas e colunas. Limpar várias de uma vez ou em sequência vale mais. A cada oito linhas vem o Blocão: nove peças seguidas só com quadrados, retângulos e barras.',
    goals: [{ points: 300, percent: 120 }, { points: 500, percent: 150 }, { points: 700, percent: 200 }],
  },
];
