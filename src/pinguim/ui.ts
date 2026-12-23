import { mountArcade } from '../arcade';
import type { Mount } from '../catalog';
import { levelOf } from '../hash';
import { sfx } from '../sound';
import { drawSlide } from './art';
import { EDGE, MAX_TICKS, newSlide, replaySlide, speed, step, type Steer } from './engine';

export const mountPinguim: Mount = (host, match) => {
  const old = match.saved as { power: number; steers: Steer[]; tick: number } | undefined;
  const s = (old && replaySlide(match.seed, old.power, old.steers, old.tick)) || newSlide(match.seed);
  const level = levelOf(match.seed);
  let prev = { z: s.z, x: s.x, y: s.y };
  let launched = s.tick > 0, pull = 0, aim = s.aim, held = 0, lastSwish = 0;
  const limit = (x: number) => Math.round(Math.max(-EDGE * 100, Math.min(EDGE * 100, x)));
  const launch = (power: number) => { if (launched) return; s.power = Math.round(power); pull = 0; launched = true; sfx.launch(s.power); };

  return mountArcade(host, match, {
    song: 'pinguim', label: 'Pinguim deslizando de barriga no gelo', unit: 'peixes', maxTicks: MAX_TICKS,
    tick: () => s.tick, count: () => s.fish, dead: () => s.dead,
    pace: () => (speed(s.tick, 0, level) / 12) * 0.3 + 0.7,
    phase: () => 1 + Math.floor(s.tick / 1800),
    started: () => launched,
    save: () => (launched ? { power: s.power, steers: s.steers, tick: s.tick } : undefined),
    // Os peixes que valem são os da descida refeita, como um servidor faria.
    score: () => replaySlide(match.seed, s.power, s.steers, s.tick)?.fish ?? 0,
    paused: () => { held = 0; pull = 0; },
    paint(ctx, W, H, a, time, sparks, calm) {
      const mix = (from: number, to: number) => from + (to - from) * a;
      const view = { ...s, z: mix(prev.z, s.z), x: mix(prev.x, s.x), y: mix(prev.y, s.y) };
      drawSlide(ctx, W, H, view, time, { sparks, pull: launched ? -1 : pull, rush: calm ? 0 : Math.min(1, (speed(s.tick, s.power, level) - 12) / 13) });
    },
    advance(kit) {
      const { fish, turbo, y, vy, vx } = s;
      if (held) aim = limit(aim + held * 13);
      prev = { z: s.z, x: s.x, y };
      step(s, aim);
      const burst = (n: number, color: string, h: number) => kit.burst(n, color, s.x, h, s.z + 0.3);
      if (vy === 0 && s.vy > 0) sfx.jump();
      if (y > 0 && s.y === 0) { sfx.land(); burst(12, '#fff', 0.1); }
      if (Math.abs(s.vx) > 4 && Math.abs(vx) <= 4 && s.tick - lastSwish > 14) { lastSwish = s.tick; sfx.lane(); }
      if (s.y === 0 && s.tick % (Math.abs(s.vx) > 3 ? 2 : 6) === 0) burst(1, '#fff', 0.1);
      if (s.turbo > turbo) { sfx.power(); burst(16, '#ff8a2b', 0.8); kit.show('Turbo'); }
      if (s.fish > fish) { burst(6, '#ffb03a', s.y + 0.5); kit.picked(s.fish, s.tick); }
      if (s.dead) burst(22, '#bfefff', 0.6);
    },
    key(e, down) {
      const dir = e.key === 'ArrowLeft' || e.key === 'a' ? -1 : e.key === 'ArrowRight' || e.key === 'd' ? 1 : 0;
      if (dir) { if (down) held = dir; else if (held === dir) held = 0; return true; }
      if (e.key === ' ' || e.key === 'Enter') { if (down) launch(70); return true; }
      return false;
    },
    bind({ canvas, live }) {
      let from: { x: number; y: number; aim: number } | null = null;
      canvas.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, aim }; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => {
        if (!from || !live()) return;
        if (!launched) {
          const next = Math.max(0, Math.min(100, (e.clientY - from.y) / 1.5));
          if (Math.floor(next / 12) !== Math.floor(pull / 12)) sfx.stretch(next);
          pull = next;
        } else {
          // Atravessar meia tela com o dedo cobre a pista toda, em qualquer tamanho de aparelho.
          aim = limit(from.aim + ((e.clientX - from.x) / Math.min(480, canvas.clientWidth)) * EDGE * 100 * 3.2);
          if (Math.abs(aim) === EDGE * 100) from = { x: e.clientX, y: e.clientY, aim };
        }
      });
      canvas.addEventListener('pointerup', () => { from = null; if (!launched && live() && pull > 12) launch(pull); else pull = 0; });
      canvas.addEventListener('pointercancel', () => { from = null; pull = 0; });
    },
  });
};
