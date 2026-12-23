// Tela comum aos jogos de corrida: canvas, relógio em passos fixos, pausa, placar e efeitos.
import type { Match, Session } from './catalog';
import { levelOf } from './hash';
import { bindSoundButtons, setPace, sfx, soundButtons, startMusic, stopMusic, type Song } from './sound';

export const TPS = 60;
export interface Spark { x: number; y: number; z: number; vx: number; vy: number; life: number; color: string }
export interface Kit {
  canvas: HTMLCanvasElement;
  /** Falso quando a partida está pausada ou já terminou. */
  live(): boolean;
  show(text: string): void;
  burst(count: number, color: string, x: number, y: number, z: number): void;
  /** Som, brilho e aviso ao pegar um item da meta. */
  picked(total: number, tick: number): void;
}
export interface Arcade {
  song: Song; label: string; unit: string;
  tick(): number; maxTicks: number; count(): number; dead(): boolean;
  pace(): number;
  /** Trecho da partida; ao mudar, a tela avisa que ficou mais difícil. */
  phase(): number;
  /** Um passo das regras. */
  advance(kit: Kit): void;
  /** Desenha a fração `a` entre o passo anterior e o atual. */
  paint(ctx: CanvasRenderingContext2D, W: number, H: number, a: number, time: number, sparks: Spark[], calm: boolean): void;
  bind(kit: Kit): void;
  key(e: KeyboardEvent, down: boolean): boolean;
  paused?(): void;
  /** Falso enquanto espera a pessoa lançar. */
  started?(): boolean;
  score(): number;
  save(): unknown;
}

export function mountArcade(host: HTMLElement, { seed, goal, saved, say, onEnd }: Match, game: Arcade): Session {
  host.innerHTML = `<div class="track" id="track"><canvas id="canvas" role="img" aria-label="${game.label}"></canvas>
    <div class="row hud"><div class="stat">Nível ${levelOf(seed)}, meta ${goal}<b id="score">0</b></div>
      <button class="ghost" id="pause">Pausar</button>
      <div class="stat">Tempo<b id="time"></b></div></div>
    <div class="note" id="note" aria-hidden="true"></div>
    <div class="cover" id="cover" hidden><h2>Pausado</h2><button class="big" id="resume">Continuar</button>${soundButtons()}<button class="plain" id="quit">Encerrar partida</button></div></div>`;
  const $ = (id: string) => document.getElementById(id)!;
  const track = $('track'), canvas = $('canvas') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sparks: Spark[] = [];
  let counted = game.count(), streak = 0, lastPick = -999, quality = 2, slow = 0, frames = 0, shown = -1, shownSec = -1, noteTimer = 0, phase = game.phase();
  let frame = 0, last = performance.now(), rest = 0, paused = false, over = false, W = 0, H = 0, endAt = 0;

  const kit: Kit = {
    canvas,
    live: () => !paused && !endAt && !over,
    show(text) {
      const el = $('note');
      el.textContent = text; el.className = 'note'; void el.offsetWidth; el.classList.add('go');
      clearTimeout(noteTimer); noteTimer = window.setTimeout(() => { el.textContent = ''; }, 1000);
    },
    burst(count, color, x, y, z) {
      if (calm) return;
      for (let i = 0; i < count; i++) sparks.push({ x, y, z, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 5, life: 0.4, color });
    },
    picked(total, tick) {
      streak = tick - lastPick < 75 ? streak + 1 : 0;
      lastPick = tick;
      sfx.coin(streak % 11);
      $('score').animate?.([{ scale: 1.3 }, { scale: 1 }], 160);
      const mark = Math.floor(total / 50) * 50;
      if (mark > counted && total < goal) { sfx.mark(); kit.show(`${mark} ${game.unit}`); }
      counted = total;
    },
  };
  const size = () => {
    const r = track.getBoundingClientRect(), d = Math.min(quality, devicePixelRatio || 1);
    W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  const setPause = (on: boolean) => {
    if (over || endAt) return;
    if (on !== paused) { if (on) stopMusic(); else { startMusic(game.song); setPace(game.pace()); } }
    paused = on; $('cover').hidden = !on; last = performance.now(); rest = 0;
    game.paused?.();
    if (on) $('resume').focus({ preventScroll: true });
  };
  const down = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setPause(!paused); return; }
    if (!kit.live() || (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter'))) return;
    if (game.key(e, true)) e.preventDefault();
  };
  const up = (e: KeyboardEvent) => { game.key(e, false); };
  const hide = () => { if (document.hidden) setPause(true); };
  const ended = () => game.dead() || game.count() >= goal || game.tick() >= game.maxTicks;

  function loop(t: number) {
    if (over) return;
    const gap = Math.min(100, Math.max(0, t - last)), dt = gap / 1000;
    if (kit.live()) {
      if (game.started?.() ?? true) rest += gap;
      while (rest >= 1000 / TPS && !ended()) { game.advance(kit); if (game.phase() > phase && !ended()) { phase = game.phase(); sfx.level(); kit.show(`Fase ${phase}`); } rest -= 1000 / TPS; if (game.tick() % 60 === 0) setPace(game.pace()); }
      if (ended()) {
        endAt = t + 700; rest = 1000 / TPS; stopMusic();
        if (game.dead()) { sfx.crash(); navigator.vibrate?.(120); }
      }
    }
    if (!paused) {
      // Em aparelho mais lento, baixa a nitidez para manter o movimento liso.
      if (dt > 0.022) slow++;
      if (++frames === 90) { if (slow > 30 && quality > 1) { quality -= 0.5; size(); } frames = slow = 0; }
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 9 * dt; p.life -= dt; }
      sparks = sparks.filter((p) => p.life > 0);
    }
    last = t;
    const shake = game.dead() && endAt && !calm ? Math.max(0, endAt - t - 350) / 25 : 0;
    ctx.save();
    ctx.translate(Math.sin(t / 14) * shake, Math.cos(t / 11) * shake);
    // Desenha entre o passo anterior e o atual: liso em telas de 60, 90 ou 120 Hz.
    game.paint(ctx, W, H, Math.min(1, (rest * TPS) / 1000), t / 1000, sparks, calm);
    ctx.restore();
    const sec = Math.ceil((game.maxTicks - game.tick()) / TPS);
    if (shown !== game.count()) $('score').textContent = String((shown = game.count()));
    if (shownSec !== sec) $('time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    shownSec = sec;
    if (endAt && t >= endAt) finish(); else frame = requestAnimationFrame(loop);
  }
  function finish() {
    if (over) return;
    stop();
    onEnd(game.score());
  }
  function stop() {
    over = true;
    cancelAnimationFrame(frame); clearTimeout(noteTimer);
    removeEventListener('resize', size); removeEventListener('keydown', down); removeEventListener('keyup', up);
    document.removeEventListener('visibilitychange', hide);
  }
  addEventListener('resize', size); addEventListener('keydown', down); addEventListener('keyup', up);
  document.addEventListener('visibilitychange', hide);
  $('pause').addEventListener('click', () => setPause(true));
  $('resume').addEventListener('click', () => { setPause(false); $('resume').blur(); });
  $('quit').addEventListener('click', finish);
  bindSoundButtons();
  game.bind(kit);
  size();
  say(`Partida iniciada no nível ${levelOf(seed)}. Meta de ${goal} ${game.unit}.`);
  if (saved) setPause(true);
  frame = requestAnimationFrame(loop);
  return { save: () => game.save(), stop };
}
