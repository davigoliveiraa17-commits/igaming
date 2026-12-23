import { mountArcade } from '../arcade';
import type { Mount } from '../catalog';
import { levelOf } from '../hash';
import { sfx } from '../sound';
import { draw } from './art';
import { FIRST_ROW, ITEMS, MAX_TICKS, ROW_GAP, newRun, rowAt, replayRun, speed, step, type Action, type Input } from './engine';

const NAMES = { magnet: 'Ímã', boots: 'Botinha', shield: 'Boia', double: 'Moeda em dobro', fly: 'Asa-delta' };
const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'up',
};

export const mountCorrida: Mount = (host, match) => {
  const old = match.saved as { inputs: Input[]; tick: number } | undefined;
  const run = (old && replayRun(match.seed, old.inputs, old.tick)) || newRun(match.seed);
  const level = levelOf(match.seed), queue: Action[] = [];
  let prev = { z: run.z, x: run.x, y: run.y }, foot = 0;
  const send = (a: Action) => { if (queue.length < 3) queue.push(a); };

  return mountArcade(host, match, {
    song: 'corrida', label: 'Capivara correndo no calçadão', unit: 'moedas', maxTicks: MAX_TICKS,
    tick: () => run.tick, count: () => run.coins, dead: () => run.dead,
    pace: () => (speed(run.tick, level) / 11) * 0.35 + 0.65,
    phase: () => 1 + Math.floor(run.tick / 1800),
    save: () => ({ inputs: run.inputs, tick: run.tick }),
    // As moedas que valem são as da corrida refeita, como um servidor faria.
    score: () => replayRun(match.seed, run.inputs, run.tick)?.coins ?? 0,
    paused: () => { queue.length = 0; },
    paint(ctx, W, H, a, time, sparks, calm) {
      const mix = (from: number, to: number) => from + (to - from) * a;
      const view = { ...run, z: mix(prev.z, run.z), x: mix(prev.x, run.x), y: mix(prev.y, run.y) };
      draw(ctx, W, H, view, 0, time, sparks, calm ? 0 : (speed(run.tick, level) - 11) / 15, true);
    },
    advance(kit) {
      const action = queue.shift(), { coins, y, vy, z, shield, fly } = run, had = ITEMS.map((k) => run[k]);
      const burst = (n: number, color: string, h: number) => kit.burst(n, color, (run.x - 1) * 2.1, h, run.z + 0.4);
      prev = { z: run.z, x: run.x, y };
      step(run, action);
      const stride = Math.floor((run.z * 1.9) / Math.PI);
      if (stride !== foot) { foot = stride; if (run.y === 0 && run.slide === 0 && !run.dead) sfx.step(foot % 2 === 0); }
      if (action === 'left' || action === 'right') sfx.lane();
      if (action === 'down') sfx.slide();
      if (vy === 0 && run.vy > 0) { sfx.jump(); if (run.springy) sfx.launch(60); }
      if (y > 0 && run.y === 0) { sfx.land(); burst(9, '#f6d08c', 0.1); }
      if (run.y === 0 && run.slide > 6 && run.tick % 3 === 0) burst(2, '#f6d08c', 0.1);
      ITEMS.forEach((k, i) => { if (run[k] > had[i]) { sfx.power(); burst(14, '#ff4f5e', 1.2); kit.show(NAMES[k]); } });
      if (shield && !run.shield) { sfx.smash(); navigator.vibrate?.(60); burst(22, '#ff5a2a', 0.9); kit.show('A boia salvou!'); }
      if (fly === 60) sfx.fading();
      const soon = Math.floor((run.z + 24 - FIRST_ROW) / ROW_GAP); // o sino avisa que vem bonde
      if (soon > Math.floor((z + 24 - FIRST_ROW) / ROW_GAP) && soon >= 0 && rowAt(run.seed, soon).lanes.includes('tram')) sfx.bell();
      if (run.coins > coins) { burst(7, '#ffcf2e', run.y + 0.9); kit.picked(run.coins, run.tick); }
      if (run.dead) burst(20, '#fff', 0.9);
    },
    key(e, down) {
      const a = KEYS[e.key];
      if (a && down && !e.repeat) send(a);
      return !!a;
    },
    bind({ canvas, live }) {
      // Um gesto vale assim que o dedo anda o bastante; dá para emendar outro sem soltar.
      let from: [number, number] | null = null;
      canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => {
        if (!from) return;
        const dx = e.clientX - from[0], dy = e.clientY - from[1];
        if (Math.hypot(dx, dy) < 26) return;
        if (live()) send(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
        from = [e.clientX, e.clientY];
      });
      for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; });
    },
  });
};
