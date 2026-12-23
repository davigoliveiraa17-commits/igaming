import type { Mount } from '../catalog';
import { draw } from './art';
import { MAX_TICKS, TPS, newRun, replayRun, speed, step, type Action, type Input } from './engine';

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'up',
};

export const mountCorrida: Mount = (host, { seed, goal, saved, say, onEnd }) => {
  const old = saved as { inputs: Input[]; tick: number } | undefined;
  const run = (old && replayRun(seed, old.inputs, old.tick)) || newRun(seed);
  host.innerHTML = `<div class="track" id="track"><canvas id="canvas" role="img" aria-label="Capivara correndo no calçadão"></canvas>
    <div class="row hud"><div class="stat">Meta ${goal}<b id="score">0</b></div>
      <button class="ghost" id="pause">Pausar</button>
      <div class="stat">Tempo<b id="time"></b></div></div>
    <div class="cover" id="cover" hidden><h2>Pausado</h2><button class="big" id="resume">Continuar</button><button class="plain" id="quit">Encerrar corrida</button></div></div>`;
  const $ = (id: string) => document.getElementById(id)!;
  const track = $('track'), canvas = $('canvas') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
  const queue: Action[] = [];
  let frame = 0, last = performance.now(), rest = 0, paused = false, over = false, W = 0, H = 0, endAt = 0;

  const size = () => {
    const r = track.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  const setPause = (on: boolean) => {
    if (over || endAt) return;
    paused = on; $('cover').hidden = !on; queue.length = 0; last = performance.now(); rest = 0;
    if (on) $('resume').focus({ preventScroll: true });
  };
  const send = (a: Action) => { if (!paused && !endAt && queue.length < 3) queue.push(a); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setPause(!paused); return; }
    const a = KEYS[e.key];
    if (!a || paused || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
    e.preventDefault();
    if (!e.repeat) send(a);
  };
  const hide = () => { if (document.hidden) setPause(true); };

  // Um gesto vale assim que o dedo anda o bastante; dá para emendar outro sem soltar.
  let from: [number, number] | null = null;
  canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.hypot(dx, dy) < 26) return;
    send(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
    from = [e.clientX, e.clientY];
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; });

  function loop(t: number) {
    if (over) return;
    if (!paused && !endAt) {
      rest += Math.min(100, Math.max(0, t - last));
      while (rest >= 1000 / TPS && !run.dead && run.coins < goal && run.tick < MAX_TICKS) { step(run, queue.shift()); rest -= 1000 / TPS; }
      if (run.dead || run.coins >= goal || run.tick >= MAX_TICKS) { endAt = t + 700; rest = 0; }
    }
    last = t;
    draw(ctx, W, H, run, paused || endAt ? 0 : (rest / 1000) * speed(run.tick), paused ? 0 : t / 1000);
    const sec = Math.ceil((MAX_TICKS - run.tick) / TPS);
    $('score').textContent = String(run.coins);
    $('time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (endAt && t >= endAt) finish(); else frame = requestAnimationFrame(loop);
  }
  function finish() {
    if (over) return;
    stop();
    // As moedas que valem são as da corrida refeita, como um servidor faria.
    onEnd(replayRun(seed, run.inputs, run.tick)?.coins ?? 0);
  }
  function stop() {
    over = true;
    cancelAnimationFrame(frame);
    removeEventListener('resize', size); removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide);
  }
  addEventListener('resize', size); addEventListener('keydown', key); document.addEventListener('visibilitychange', hide);
  $('pause').addEventListener('click', () => setPause(true));
  $('resume').addEventListener('click', () => { setPause(false); $('resume').blur(); });
  $('quit').addEventListener('click', finish);
  size();
  say(`Corrida iniciada. Meta de ${goal} moedas.`);
  if (old) setPause(true);
  frame = requestAnimationFrame(loop);
  return { save: () => ({ inputs: run.inputs, tick: run.tick }), stop };
};
