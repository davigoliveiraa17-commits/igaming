import { mountArcade, type Kit } from '../arcade';
import type { Mount } from '../catalog';
import { sfx } from '../sound';
import { TINTS, drawRiver, frame, type Pop } from './art';
import { MAX_TICKS, SHOOT, allowed, newRiver, replayRiver, step, trace, validAim, xOf, yOf, type Input } from './engine';

type Aim = { dx: number; dy: number };
export const mountBoto: Mount = (host, match) => {
  const old = match.saved as { inputs: Input[]; tick: number } | undefined;
  const r = (old && replayRiver(match.seed, old.inputs, old.tick)) || newRiver(match.seed);
  let prev = r.ball && { x: r.ball.x, y: r.ball.y }, aim: Aim = { dx: 0, dy: -1000 }, aiming = false, turning = 0;
  let command: Aim | { swap: true } | undefined, top = r.top, clock = 0, pops: Pop[] = [], bump: { cell: { row: number; col: number }; at: number } | undefined, blown = -9;
  let seen = '', way: ReturnType<typeof trace> | undefined;

  /** Direção do bico até o ponto da tela, em inteiros de até 1000. Null se for baixa demais. */
  const point = (canvas: HTMLCanvasElement, e: PointerEvent): Aim | null => {
    const b = canvas.getBoundingClientRect(), { u, x0, y0 } = frame(b.width, b.height);
    const x = (e.clientX - b.left - x0) / u - SHOOT.x, y = (e.clientY - b.top - y0) / u - SHOOT.y, size = Math.hypot(x, y);
    if (size < 0.8) return null;
    const a = { dx: Math.round((x / size) * 1000), dy: Math.round((y / size) * 1000) };
    return validAim(a.dx, a.dy) ? a : null;
  };
  const swap = () => { if (allowed(r, { swap: true })) { command = { swap: true }; sfx.pick(); } };
  const shoot = () => { if (allowed(r, aim)) command = aim; };

  function landed(kit: Kit, before: number) {
    const l = r.last!, y = (row: number) => yOf(row, l.top), at = clock;
    bump = { cell: l.at, at };
    // Estoura em onda, a partir de onde a bolha encostou; as soltas caem em seguida.
    const far = (c: { row: number; col: number }) => Math.hypot(xOf(c) - xOf(l.at), (c.row - l.at.row) * 0.87);
    for (const c of l.popped) pops.push({ x: xOf(c), y: y(c.row), color: c.color, at: at + far(c) * 0.05, fall: false });
    for (const c of l.fallen) pops.push({ x: xOf(c), y: y(c.row), color: c.color, at: at + 0.1 + Math.random() * 0.12, fall: true });
    for (const c of l.popped.slice(0, 14)) kit.burst(4, TINTS[c.color][2], xOf(c), -y(c.row), 0);
    if (l.popped.length) {
      sfx.pops(l.popped.length, r.streak); navigator.vibrate?.(20);
      if (l.fallen.length) sfx.tumble(l.fallen.length);
      document.getElementById('score')!.animate?.([{ scale: 1.3 }, { scale: 1 }], 160);
      const gain = l.popped.length + l.fallen.length, mark = Math.floor(r.count / 50) * 50;
      if (mark > before && r.count < match.goal) { sfx.mark(); kit.show(`${mark} bolhas`); }
      else if (r.streak > 2) kit.show(`Combo ${r.streak}`);
      else if (gain > 7) kit.show(`+${gain}`);
      match.say(`${gain} bolhas. Total ${r.count}.`);
    } else sfx.stick();
    if (l.rows) sfx.descend();
  }

  return mountArcade(host, match, {
    song: 'boto', label: 'Boto soprando bolhas coloridas para o alto do rio', unit: 'bolhas', maxTicks: MAX_TICKS,
    tick: () => r.tick, count: () => r.count, dead: () => r.dead,
    pace: () => 1 + (r.tick / MAX_TICKS) * 0.12,
    phase: () => 1 + Math.floor(r.tick / 3000),
    save: () => ({ inputs: r.inputs, tick: r.tick }),
    // As bolhas que valem são as da partida refeita, como um servidor faria.
    score: () => replayRiver(match.seed, r.inputs, r.tick)?.count ?? 0,
    paused: () => { aiming = false; turning = 0; command = undefined; },
    paint(ctx, W, H, a, time, sparks, calm) {
      const dt = Math.min(0.1, clock ? time - clock : 0);
      clock = time;
      top = calm ? r.top : r.top - (r.top - top) * Math.exp(-dt * 9);
      if (r.top - top < 0.004) top = r.top;
      pops = calm ? [] : pops.filter((p) => time - p.at < 0.8);
      const id = `${r.landings}:${aim.dx}:${aim.dy}`;
      if (!r.ball && id !== seen) { seen = id; way = trace(r, aim.dx, aim.dy); }
      const from = prev ?? SHOOT, ball = r.ball ? { x: from.x + (r.ball.x - from.x) * a, y: from.y + (r.ball.y - from.y) * a } : undefined;
      const show = !r.ball && !r.dead && top === r.top;
      drawRiver(ctx, W, H, r, time, {
        top, ball, sparks, pops, bump: calm ? undefined : bump, blow: time - blown < 0.25 ? (time - blown) / 0.25 : 0,
        aim: { ...aim, ...(show ? way : {}) },
      });
    },
    advance(kit) {
      if (turning) {
        const a = Math.max(-1.38, Math.min(1.38, Math.atan2(aim.dx, -aim.dy) + turning * 0.022));
        aim = { dx: Math.round(Math.sin(a) * 1000), dy: -Math.round(Math.cos(a) * 1000) };
      }
      const { landings, count } = r;
      if (command && !('swap' in command)) { sfx.blow(); blown = clock; prev = { ...SHOOT }; } else prev = r.ball && { x: r.ball.x, y: r.ball.y };
      const wall = r.ball?.vx ?? 0;
      step(r, command);
      command = undefined;
      if (r.ball && wall * r.ball.vx < 0) sfx.hover();
      if (r.landings > landings) landed(kit, count);
    },
    key(e, down) {
      const dir = e.key === 'ArrowLeft' || e.key === 'a' ? -1 : e.key === 'ArrowRight' || e.key === 'd' ? 1 : 0;
      if (dir) { if (down) turning = dir; else if (turning === dir) turning = 0; return true; }
      if (!down) return false;
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') { if (!e.repeat) shoot(); return true; }
      if (e.key === 'ArrowDown' || e.key === 's') { if (!e.repeat) swap(); return true; }
      return false;
    },
    bind({ canvas, live }) {
      canvas.addEventListener('pointerdown', (e) => {
        if (!live()) return;
        const a = point(canvas, e);
        if (!a) { swap(); return; } // toque no boto ou embaixo dele
        aim = a; aiming = true;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!live() || (!aiming && e.pointerType !== 'mouse')) return;
        const a = point(canvas, e);
        if (a) aim = a;
      });
      canvas.addEventListener('pointerup', (e) => {
        if (!aiming) return;
        aiming = false;
        if (live() && point(canvas, e)) shoot(); // soltar embaixo cancela
      });
      canvas.addEventListener('pointercancel', () => { aiming = false; });
    },
  });
};
