import type { Mount } from '../catalog';
import { bindSoundButtons, setPace, sfx, soundButtons, startMusic, stopMusic } from '../sound';
import { draw, type Spark } from './art';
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
    <div class="note" id="note" aria-hidden="true"></div>
    <div class="cover" id="cover" hidden><h2>Pausado</h2><button class="big" id="resume">Continuar</button>${soundButtons()}<button class="plain" id="quit">Encerrar corrida</button></div></div>`;
  const $ = (id: string) => document.getElementById(id)!;
  const track = $('track'), canvas = $('canvas') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const queue: Action[] = [];
  let sparks: Spark[] = [];
  let prev = { z: run.z, x: run.x, y: run.y };
  let foot = 0, streak = 0, lastCoin = -999, quality = 2, slow = 0, frames = 0, shownCoins = -1, shownSec = -1, noteTimer = 0;
  let frame = 0, last = performance.now(), rest = 0, paused = false, over = false, W = 0, H = 0, endAt = 0;

  const size = () => {
    const r = track.getBoundingClientRect(), d = Math.min(quality, devicePixelRatio || 1);
    W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  const setPause = (on: boolean) => {
    if (over || endAt) return;
    if (on !== paused) { if (on) stopMusic(); else { startMusic('corrida'); setPace(speed(run.tick) / 11 * 0.35 + 0.65); } }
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
      while (rest >= 1000 / TPS && !run.dead && run.coins < goal && run.tick < MAX_TICKS) { advance(); rest -= 1000 / TPS; }
      if (run.dead || run.coins >= goal || run.tick >= MAX_TICKS) { endAt = t + 700; rest = 0; stopMusic(); prev = { z: run.z, x: run.x, y: run.y }; if (run.dead) { sfx.crash(); navigator.vibrate?.(120); } }
    }
    if (!paused) {
      const dt = Math.min(0.1, Math.max(0, t - last) / 1000);
      // Em aparelho mais lento, baixa a nitidez para manter o movimento liso.
      if (dt > 0.022) slow++;
      if (++frames === 90) { if (slow > 30 && quality > 1) { quality -= 0.5; size(); } frames = slow = 0; }
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 9 * dt; p.life -= dt; }
      sparks = sparks.filter((p) => p.life > 0);
    }
    last = t;
    const shake = run.dead && endAt && !calm ? Math.max(0, endAt - t - 350) / 25 : 0;
    ctx.save();
    ctx.translate(Math.sin(t / 14) * shake, Math.cos(t / 11) * shake);
    // Desenha entre o passo anterior e o atual: liso em telas de 60, 90 ou 120 Hz.
    const a = Math.min(1, (rest * TPS) / 1000), mix = (from: number, to: number) => from + (to - from) * a;
    draw(ctx, W, H, { ...run, z: mix(prev.z, run.z), x: mix(prev.x, run.x), y: mix(prev.y, run.y) }, 0, paused ? 0 : t / 1000, sparks, calm ? 0 : (speed(run.tick) - 11) / 15);
    ctx.restore();
    const sec = Math.ceil((MAX_TICKS - run.tick) / TPS);
    if (shownCoins !== run.coins) $('score').textContent = String((shownCoins = run.coins));
    if (shownSec !== sec) $('time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    shownSec = sec;
    if (endAt && t >= endAt) finish(); else frame = requestAnimationFrame(loop);
  }
  function show(text: string) {
    const el = $('note');
    el.textContent = text; el.className = 'note'; void el.offsetWidth; el.classList.add('go');
    clearTimeout(noteTimer); noteTimer = window.setTimeout(() => { el.textContent = ''; }, 1000);
  }
  function burst(count: number, color: string, y: number) {
    if (calm) return;
    for (let i = 0; i < count; i++) sparks.push({ x: (run.x - 1) * 2.1, y, z: run.z + 0.4, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 5, life: 0.4, color });
  }
  /** Um passo das regras, com som e efeito para o que mudou. */
  function advance() {
    const action = queue.shift(), { coins, magnet, y, vy } = run;
    prev = { z: run.z, x: run.x, y };
    step(run, action);
    if (run.tick % 60 === 0) setPace(speed(run.tick) / 11 * 0.35 + 0.65);
    const stride = Math.floor((run.z * 1.9) / Math.PI);
    if (stride !== foot) { foot = stride; if (run.y === 0 && run.slide === 0 && !run.dead) sfx.step(foot % 2 === 0); }
    if (action === 'left' || action === 'right') sfx.lane();
    if (action === 'down') sfx.slide();
    if (vy === 0 && run.vy > 0) sfx.jump();
    if (y > 0 && run.y === 0) { sfx.land(); burst(9, '#f6d08c', 0.1); }
    if (run.y === 0 && run.slide > 6 && run.tick % 3 === 0) burst(2, '#f6d08c', 0.1);
    if (run.magnet > magnet) { sfx.power(); burst(14, '#ff4f5e', 1.2); show('Ímã'); }
    if (run.coins > coins) {
      streak = run.tick - lastCoin < 75 ? streak + 1 : 0;
      lastCoin = run.tick;
      sfx.coin(streak % 11); burst(7, '#ffcf2e', run.y + 0.9);
      $('score').animate?.([{ scale: 1.3 }, { scale: 1 }], 160);
      if (run.coins % 50 === 0 && run.coins < goal) { sfx.mark(); show(`${run.coins} moedas`); }
    }
    if (run.dead) burst(20, '#fff', 0.9);
  }
  function finish() {
    if (over) return;
    stop();
    // As moedas que valem são as da corrida refeita, como um servidor faria.
    onEnd(replayRun(seed, run.inputs, run.tick)?.coins ?? 0);
  }
  function stop() {
    over = true;
    cancelAnimationFrame(frame); clearTimeout(noteTimer);
    removeEventListener('resize', size); removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide);
  }
  addEventListener('resize', size); addEventListener('keydown', key); document.addEventListener('visibilitychange', hide);
  $('pause').addEventListener('click', () => setPause(true));
  $('resume').addEventListener('click', () => { setPause(false); $('resume').blur(); });
  $('quit').addEventListener('click', finish);
  bindSoundButtons();
  size();
  say(`Corrida iniciada. Meta de ${goal} moedas.`);
  if (old) setPause(true);
  frame = requestAnimationFrame(loop);
  return { save: () => ({ inputs: run.inputs, tick: run.tick }), stop };
};
