// Juiz: refaz a partida com as jogadas recebidas. O placar do navegador nunca é usado.
import { replay } from '../src/blocos/engine.ts';
import { replayRiver } from '../src/boto/engine.ts';
import type { GameInfo } from '../src/catalog.ts';
import { replayRun } from '../src/corrida/engine.ts';
import { replaySlide } from '../src/pinguim/engine.ts';
import { replayFall } from '../src/pitanga/engine.ts';

const TICK = 1000 / 60, SLACK = 2000;
/** `ms` é o tempo de jogo que as jogadas ocupam. */
type Judged = { score: number; ms: number };
type Log = Record<string, any>;
const judge = (score: number | undefined, ms: number): Judged | null => (score === undefined ? null : { score, ms });
const RULES: Record<GameInfo['id'], (seed: string, log: Log) => Judged | null> = {
  blocos: (seed, l) => judge(l.moves.length > 2000 ? undefined : replay(seed, l.moves)?.score, l.moves.at(-1)?.t ?? 0),
  corrida: (seed, l) => judge(replayRun(seed, l.inputs, l.tick)?.coins, l.tick * TICK),
  pinguim: (seed, l) => judge(replaySlide(seed, l.power, l.steers, l.tick)?.fish, l.tick * TICK),
  pitanga: (seed, l) => judge(replayFall(seed, l.turns, l.tick)?.passed, l.tick * TICK),
  boto: (seed, l) => judge(replayRiver(seed, l.inputs, l.tick)?.count, l.tick * TICK),
};
/** Pontuação da partida, ou null se as jogadas não forem possíveis nas regras ou no tempo que passou. */
export function scoreOf(game: GameInfo['id'], seed: string, log: unknown, elapsed: number): number | null {
  if (log === null) return 0; // encerrou antes de começar
  try {
    const r = RULES[game](seed, log as Log);
    return r && r.ms <= elapsed + SLACK ? r.score : null;
  } catch { return null; }
}
