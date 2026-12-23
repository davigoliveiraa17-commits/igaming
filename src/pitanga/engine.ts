// Regras da torre, em passos fixos de 1/60 s. Sem DOM e sem relógio, como nos outros jogos.
import { hash, levelOf } from '../hash.ts';

export const TPS = 60;
export const MAX_TICKS = 120 * TPS;
export const SEGS = 12;
export const FLOOR_GAP = 3; // metros entre andares
export const TURN = 120; // giro máximo por passo, em décimos de grau
export const SMASH = 3; // andares seguidos que carregam a quebra
export const FULL = 24; // energia que solta o mergulho
export const DIVE = 10; // andares atravessados no mergulho, sem perigo
const DIVE_SPEED = 22;

export type Seg = 'gap' | 'solid' | 'thorn';
export interface Floor { segs: Seg[]; start: number; width: number }
/** `aim` é o giro pedido pelo dedo, em décimos de grau acumulados. */
export interface Turn { tick: number; aim: number }
export interface Fall {
  seed: string; tick: number; aim: number; rot: number; depth: number; v: number; next: number;
  run: number; passed: number; bounces: number; smashed: number; dead: boolean; turns: Turn[];
  energy: number; dive: number; dives: number; // energia, andares que faltam no mergulho e mergulhos feitos
}

const towers = new Map<string, Floor[]>();
/** Andar n. Depende só do código da partida. Nunca há espinho embaixo do vão do andar de cima. */
export function floorAt(seed: string, n: number): Floor {
  let list = towers.get(seed);
  if (!list) {
    if (towers.size > 20) towers.clear();
    towers.set(seed, (list = []));
  }
  while (list.length <= n) {
    const i = list.length, key = `${seed}:torre:${i}`, above = list[i - 1];
    // Vãos menores e mais espinhos conforme desce; cada nível começa 16 andares à frente.
    const hard = i + (levelOf(seed) - 1) * 16, width = hard < 8 ? 4 : hard < 40 ? 3 : i % (hard < 80 ? 3 : 2) ? 3 : 2;
    // No primeiro andar o vão fica longe da frente: a queda começa em chão firme.
    const start = above ? (above.start + 2 + (hash(`${key}:vao`) % 9)) % SEGS : 5 + (hash(`${key}:vao`) % 5);
    const inGap = (f: { start: number; width: number } | undefined, s: number) => !!f && (s - f.start + SEGS) % SEGS < f.width;
    const segs = Array.from({ length: SEGS }, (_, s): Seg => (inGap({ start, width }, s) ? 'gap' : 'solid'));
    const free = segs.map((_, s) => s).filter((s) => segs[s] === 'solid' && !inGap(above, s));
    const thorns = i < 3 ? 0 : Math.min(5, 1 + Math.floor(hard / 14));
    for (let k = 0; k < thorns && free.length; k++) segs[free.splice(hash(`${key}:espinho:${k}`) % free.length, 1)[0]] = 'thorn';
    list.push({ segs, start, width });
  }
  return list[n];
}
/** Fatia que está na frente, embaixo da fruta. */
export const frontSeg = (rot: number) => Math.floor((((900 - rot) % 3600) + 3600) % 3600 / (3600 / SEGS));

export const newFall = (seed: string): Fall => ({
  seed, tick: 0, aim: 0, rot: 0, depth: -2, v: 0, next: 0, run: 0, passed: 0, bounces: 0, smashed: 0, dead: false, turns: [], energy: 0, dive: 0, dives: 0,
});

/** Avança um passo, alterando a queda recebida. */
export function step(f: Fall, aim?: number): void {
  if (f.dead || f.tick >= MAX_TICKS) return;
  if (aim !== undefined && aim !== f.aim) { f.aim = aim; f.turns.push({ tick: f.tick, aim }); }
  f.tick++;
  f.rot += Math.max(-TURN, Math.min(TURN, f.aim - f.rot));
  f.v = f.dive ? DIVE_SPEED : Math.min(15, f.v + 25 / TPS);
  f.depth += f.v / TPS;
  const plane = f.next * FLOOR_GAP;
  if (f.v <= 0 || f.depth < plane) return;
  if (f.dive) { // mergulho: atravessa tudo; ao acabar, ainda quebra o primeiro andar, para ninguém cair direto no espinho
    f.next++; f.passed++; f.dive--;
    if (!f.dive) { f.v = 5; f.run = SMASH; }
    return;
  }
  const seg = floorAt(f.seed, f.next).segs[frontSeg(f.rot)];
  if (seg === 'gap') {
    f.next++; f.passed++; f.run++;
    f.energy = Math.min(FULL, f.energy + (f.run > 1 ? 2 : 1)); // andares seguidos enchem em dobro
    if (f.energy === FULL) { f.energy = 0; f.dive = DIVE; f.dives++; f.run = 0; }
    return;
  }
  if (f.run >= SMASH) { f.next++; f.passed++; f.smashed++; } // embalada, quebra o andar, com espinho ou não
  else if (seg === 'thorn') { f.dead = true; f.depth = plane; return; }
  f.depth = plane; f.v = -7; f.run = 0; f.bounces++;
}

/** Refaz a queda até o passo informado. Null se os comandos não forem possíveis. */
export function replayFall(seed: string, turns: Turn[], ticks: number): Fall | null {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > MAX_TICKS) return null;
  if (!turns.every((t) => Number.isInteger(t.aim) && Math.abs(t.aim) < 1e8)) return null;
  const f = newFall(seed);
  let i = 0;
  while (f.tick < ticks && !f.dead) step(f, turns[i]?.tick === f.tick ? turns[i++].aim : undefined);
  return i === turns.length && f.tick === ticks ? f : null;
}
