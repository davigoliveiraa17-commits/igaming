import { mountArcade } from '../arcade';
import type { Mount } from '../catalog';
import { sfx } from '../sound';
import { drawTower, type Gone, type Splash } from './art';
import { DIVE, FLOOR_GAP, MAX_TICKS, SMASH, newFall, replayFall, step, type Turn } from './engine';

const CONFETTI = ['#ffb545', '#d3ec74', '#fff6e2', '#ffe04f'];

export const mountPitanga: Mount = (host, match) => {
  const old = match.saved as { turns: Turn[]; tick: number } | undefined;
  const f = (old && replayFall(match.seed, old.turns, old.tick)) || newFall(match.seed);
  let prev = { depth: f.depth, rot: f.rot }, aim = f.aim, held = 0, cam = f.depth, squash = 0, clock = 0;
  let splashes: Splash[] = [], gone: Gone[] = [];

  return mountArcade(host, match, {
    song: 'pitanga', label: 'Pitanga descendo uma torre de frutas', unit: 'andares', maxTicks: MAX_TICKS,
    tick: () => f.tick, count: () => f.passed, dead: () => f.dead,
    pace: () => 1 + Math.min(0.18, f.next / 700) + (f.dive ? 0.2 : 0),
    phase: () => 1 + Math.floor(f.passed / 28),
    save: () => ({ turns: f.turns, tick: f.tick }),
    // Os andares que valem são os da queda refeita, como um servidor faria.
    score: () => replayFall(match.seed, f.turns, f.tick)?.passed ?? 0,
    paused: () => { held = 0; },
    paint(ctx, W, H, a, time, sparks, calm) {
      const dt = Math.min(0.1, clock ? time - clock : 0);
      clock = time;
      const mix = (from: number, to: number) => from + (to - from) * a;
      const view = { ...f, depth: mix(prev.depth, f.depth), rot: mix(prev.rot, f.rot) };
      // A câmera só desce: acompanha a queda e fica firme enquanto a fruta quica.
      cam = Math.max(cam, view.depth, cam + (f.next * FLOOR_GAP - 1.7 - cam) * (1 - Math.exp(-dt * 7)));
      squash = Math.max(0, squash - dt * 7);
      gone = gone.filter((g) => time - g.at < 0.4);
      drawTower(ctx, W, H, view, time, { cam, sparks, splashes, gone: calm ? [] : gone, squash: calm ? 0 : squash, calm, bar: true });
    },
    advance(kit) {
      const { next, bounces, smashed, run, dive, dives } = f;
      if (held) aim += held * 55;
      prev = { depth: f.depth, rot: f.rot };
      step(f, aim);
      const y = -next * FLOOR_GAP;
      if (f.next > next) {
        gone.push({ floor: next, rot: f.rot, at: clock });
        kit.burst(f.smashed > smashed ? 26 : dive ? 14 : 5, CONFETTI[next % 4], 0, y - 0.8, 0);
        kit.picked(f.passed, f.tick);
        if (dive) sfx.through(DIVE - f.dive);
        if (f.run === SMASH && !dive && run < SMASH) { sfx.power(); kit.show('Embalou!'); }
      }
      if (f.dives > dives) { sfx.dive(); navigator.vibrate?.([30, 40, 60]); kit.show('Mergulho!'); match.say('Mergulho: dez andares sem perigo.'); }
      if (dive > 3 && f.dive === 3) sfx.fading();
      if (f.smashed > smashed) { sfx.smash(); navigator.vibrate?.(40); kit.show('Quebrou!'); }
      if (f.bounces > bounces) {
        squash = 1;
        if (f.smashed === smashed) {
          sfx.bounce();
          splashes.push({ floor: next, angle: ((900 - f.rot) / 1800) * Math.PI, size: 0.8 + Math.random() * 0.4 });
          splashes = splashes.slice(-24);
        }
        kit.burst(5, '#e2263c', 0, y - 1, 0);
      }
      if (f.dead) kit.burst(26, '#e2263c', 0, y - 0.8, 0);
    },
    key(e, down) {
      // A seta empurra a frente da torre para o mesmo lado.
      const dir = e.key === 'ArrowLeft' || e.key === 'a' ? 1 : e.key === 'ArrowRight' || e.key === 'd' ? -1 : 0;
      if (!dir) return false;
      if (down) held = dir; else if (held === dir) held = 0;
      return true;
    },
    bind({ canvas, live }) {
      let x: number | null = null;
      canvas.addEventListener('pointerdown', (e) => { x = e.clientX; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => {
        if (x === null) return;
        if (live()) aim = Math.round(aim - ((e.clientX - x) / Math.min(480, canvas.clientWidth)) * 3000);
        x = e.clientX;
      });
      for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { x = null; });
    },
  });
};
