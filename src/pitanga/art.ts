// Desenho da torre de frutas em canvas 2D. Só lê o estado.
import type { Spark } from '../arcade';
import { DIVE, FLOOR_GAP, FULL, SEGS, SMASH, floorAt, frontSeg, type Fall } from './engine';

export interface Splash { floor: number; angle: number; size: number }
export interface Gone { floor: number; rot: number; at: number }
interface Look { cam?: number; sparks?: Spark[]; splashes?: Splash[]; gone?: Gone[]; squash?: number; calm?: boolean; bar?: boolean }

// miolo, miolo claro, casca, casca escura
const FRUITS = [
  ['#ffb545', '#ffd382', '#f58220', '#c95f0c'], // laranja
  ['#d3ec74', '#eaf7b4', '#63ad3a', '#40802a'], // limão
  ['#fff6e2', '#ffffff', '#8a5a3c', '#613c27'], // coco
  ['#ffe04f', '#fff09c', '#d79a1c', '#a56f10'], // abacaxi
];
const STEP = (Math.PI * 2) / SEGS;

export function drawTower(ctx: CanvasRenderingContext2D, W: number, H: number, f: Fall, time: number, look: Look = {}) {
  const { cam = f.depth, sparks = [], splashes = [], gone = [], squash = 0, calm = false, bar = false } = look;
  const cx = W / 2, R = Math.min(W * 0.41, H * 0.27), unit = R / 2.6, r = R * 0.24, thick = unit * 0.5;
  const yOf = (depth: number) => H * 0.4 + (depth - cam) * unit * 1.18;
  const tiltAt = (y: number) => 0.2 + 0.2 * Math.max(0, Math.min(1.3, y / H)); // mais de cima quanto mais embaixo
  type P = [number, number];
  const poly = (color: string, pts: P[]) => {
    ctx.fillStyle = color; ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath(); ctx.fill();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, rot = 0) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, 7); ctx.fill();
  };

  // mata ao fundo: luz de cima, folhas em três distâncias
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#c9f2a5'); sky.addColorStop(0.45, '#3fb58a'); sky.addColorStop(1, '#0c5a63');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgb(255 255 220 / .16)';
  for (const x of [0.08, 0.42, 0.78]) { ctx.beginPath(); ctx.moveTo(W * x, 0); ctx.lineTo(W * (x + 0.16), 0); ctx.lineTo(W * (x + 0.02), H); ctx.lineTo(W * (x - 0.3), H); ctx.fill(); }
  for (const [color, speed, size, inset] of [['#2f9f7c', 0.18, 0.2, 0.1], ['#1b7f70', 0.4, 0.27, 0.02], ['#0c5f5e', 0.75, 0.34, -0.06]] as const) {
    const gap = H * 0.27, shift = (cam * unit * speed) % gap, s = Math.min(W, H * 0.7) * size;
    for (let i = -1; i < 6; i++) for (const side of [-1, 1]) {
      const y = i * gap - shift + (side > 0 ? gap / 2 : 0), x = side < 0 ? W * inset : W * (1 - inset);
      const sway = Math.sin(time * 0.8 + i) * 0.04;
      for (const a of [-0.7, -0.1, 0.5]) {
        ctx.save(); ctx.translate(x - side * -s * 0.1, y); ctx.scale(-side, 1); ctx.rotate(a + sway);
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.45, -s * 0.3, s, 0); ctx.quadraticCurveTo(s * 0.45, s * 0.3, 0, 0); ctx.fill();
        ctx.restore();
      }
    }
  }

  // andares do mais baixo para o mais alto
  const last = f.next + Math.ceil(H / (FLOOR_GAP * unit * 1.18)) + 1;
  for (let n = last; n >= f.next; n--) floor(n, f.rot, 1, 1);
  const top = yOf(f.next * FLOOR_GAP);
  trunk(-20, top + r * tiltAt(top), true);
  front(f.next);
  for (const g of gone) { // andar vencido se abre e some
    const q = (time - g.at) / 0.38;
    if (q >= 0 && q < 1) floor(g.floor, g.rot, 1 + q * 0.55, 1 - q, q * unit * 1.6);
  }
  for (const p of sparks) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
    oval(p.color, cx + p.x * unit * 0.55, yOf(-p.y), unit * 0.13, unit * 0.13);
  }
  ctx.globalAlpha = 1;
  if (f.dive && !calm) { // riscos de velocidade nos dois lados
    ctx.fillStyle = 'rgb(255 244 190 / .5)';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 0.618) % 1) * W, long = H * (0.1 + (i % 4) * 0.05);
      if (Math.abs(x - cx) > R * 0.35) ctx.fillRect(x, H - ((time * H * (2 + (i % 3) * 0.5) + i * H * 0.23) % (H + long)), 3, long);
    }
  }
  fruit();
  if (bar) meter();

  function trunk(y0: number, y1: number, round: boolean) {
    if (y1 < y0) return;
    const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    g.addColorStop(0, '#7c4a2d'); g.addColorStop(0.35, '#b9794a'); g.addColorStop(1, '#5c3421');
    ctx.fillStyle = g; ctx.fillRect(cx - r, y0, r * 2, y1 - y0);
    if (round) oval('#7c4a2d', cx, y1, r, r * tiltAt(y1));
    ctx.fillStyle = 'rgb(66 34 20 / .5)'; // veios que giram com a torre
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (f.rot / 1800) * Math.PI;
      if (Math.sin(a) > 0.1) ctx.fillRect(cx + Math.cos(a) * r - 1.5, y0, 1 + 3 * Math.sin(a), y1 - y0);
    }
  }
  function floor(n: number, rot: number, grow: number, alpha: number, lift = 0) {
    const y = yOf(n * FLOOR_GAP) - lift;
    if (y > H + R || y < -R) return;
    const tilt = tiltAt(y), segs = floorAt(f.seed, n).segs, [flesh, light, rind, dark] = FRUITS[n % FRUITS.length];
    const turn = (rot / 1800) * Math.PI, at = (a: number, d: number, dy = 0): P => [cx + Math.cos(a) * d * grow, y + Math.sin(a) * d * grow * tilt + dy];
    const arc = (a0: number, a1: number, d: number, dy = 0) => Array.from({ length: 5 }, (_, i) => at(a0 + ((a1 - a0) * i) / 4, d, dy));
    ctx.globalAlpha = alpha;
    const order = segs.map((kind, s) => ({ kind, s, a: s * STEP + turn })).filter((o) => o.kind !== 'gap')
      .sort((p, q) => Math.sin(p.a + STEP / 2) - Math.sin(q.a + STEP / 2));
    let drawn = alpha < 1 || n === f.next; // o tronco deste andar é pintado entre a metade de trás e a da frente
    for (const { kind, s, a } of order) {
      const b = a + STEP, thorn = kind === 'thorn', mid = (a + b) / 2;
      if (!drawn && Math.sin(mid) > 0) { trunk(yOf((n - 1) * FLOOR_GAP), y, false); drawn = true; }
      // cortes voltados para o vão
      for (const [edge, side] of [[a, -1], [b, 1]] as const) {
        if (segs[(s + side + SEGS) % SEGS] === 'gap') poly(thorn ? '#3a1450' : dark, [at(edge, r), at(edge, R), at(edge, R, thick), at(edge, r, thick)]);
      }
      if (Math.sin(a) > -0.05 || Math.sin(b) > -0.05) {
        poly(thorn ? '#3a1450' : rind, [...arc(a, b, R), ...arc(a, b, R, thick).reverse()]);
        poly(thorn ? '#2a0c3c' : dark, [...arc(a, b, R, thick * 0.62), ...arc(a, b, R, thick).reverse()]);
      }
      poly(thorn ? '#6b2a8c' : rind, [...arc(a, b, R), ...arc(a, b, r * 0.9).reverse()]);
      if (!thorn) {
        poly(light, [...arc(a, b, R * 0.93), ...arc(a, b, r * 0.9).reverse()]);
        poly(flesh, [...arc(a + 0.045, b - 0.045, R * 0.88), ...arc(a + 0.1, b - 0.1, R * 0.34).reverse()]);
      }
    }
    if (!drawn) trunk(yOf((n - 1) * FLOOR_GAP), y, false);
    for (const p of splashes) if (p.floor === n) { // marca de suco onde a fruta quicou
      const a = p.angle + turn, [x, sy] = at(a, R * 0.72);
      for (const [dx, dy, k] of [[0, 0, 1], [0.8, 0.5, 0.35], [-0.9, 0.2, 0.4], [0.2, -0.9, 0.3], [-0.4, 1, 0.28]] as const) oval('#e2263c', x + dx * unit * 0.42, sy + dy * unit * 0.42 * tilt, unit * 0.36 * k * p.size, unit * 0.36 * k * p.size * tilt);
    }
    for (const { kind, a } of order) if (kind === 'thorn') for (const [t, d] of [[0.2, 0.55], [0.5, 0.42], [0.8, 0.55], [0.17, 0.85], [0.5, 0.8], [0.83, 0.85]] as const) {
      const [x, sy] = at(a + STEP * t, R * d), h = unit * 0.5, w = unit * 0.13;
      poly('#c79be0', [[x - w, sy], [x, sy - h], [x, sy]]); poly('#9a5fbd', [[x, sy], [x, sy - h], [x + w, sy]]);
    }
    ctx.globalAlpha = 1;
  }
  /** Sombra da fruta no andar de baixo, para mostrar onde ela vai cair. */
  function front(n: number) {
    const y = yOf(n * FLOOR_GAP);
    if (floorAt(f.seed, n).segs[frontSeg(f.rot)] === 'gap') return;
    const high = Math.max(0, Math.min(1, (n * FLOOR_GAP - f.depth) / 2.5)), w = unit * 0.5 * (1 - high * 0.45);
    ctx.globalAlpha = 0.32 * (1 - high * 0.5);
    oval('#2a0c1c', cx, y + R * 0.72 * tiltAt(y), w, w * 0.42);
    ctx.globalAlpha = 1;
  }
  /** Barra do mergulho: enche andar por andar e esvazia enquanto ele dura. */
  function meter() {
    const w = Math.min(W * 0.62, 300), h = 16, x = cx - w / 2, y = 112, part = f.dive ? f.dive / DIVE : f.energy / FULL;
    const pill = (color: string, px: number, py: number, pw: number, ph: number) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, ph / 2); ctx.fill(); };
    ctx.font = "800 15px 'Baloo 2', sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#0b3d3f';
    const text = f.dive ? (f.dive <= 3 ? `Acaba em ${f.dive}` : 'Mergulho!') : 'Mergulho';
    ctx.strokeText(text, cx, y - 6); ctx.fillStyle = '#fff'; ctx.fillText(text, cx, y - 6);
    pill('#0b3d3f', x - 3, y - 1, w + 6, h + 6); pill('rgb(255 255 255 / .25)', x, y + 2, w, h);
    if (part > 0) pill(f.dive ? (f.dive <= 3 ? '#ff5a47' : '#ffe04f') : '#ffb01f', x, y + 2, Math.max(h, w * part), h);
  }
  function fruit() {
    const plane = yOf(f.depth), size = unit * 0.46, hot = f.run >= SMASH || f.dive > 0;
    const y = plane + R * 0.72 * tiltAt(yOf(f.next * FLOOR_GAP)) - size * (1 - squash * 0.35), stretch = Math.max(-0.05, Math.min(0.28, f.v * 0.018));
    if (f.dive) { // cometa: halo e cauda longa, que encolhem nos três últimos andares
      const k = f.dive <= 3 ? 0.55 + f.dive * 0.12 : 1;
      for (let i = 9; i > 0; i--) { ctx.globalAlpha = 0.75 * (1 - i / 10); oval(i % 2 ? '#ffe04f' : '#ff6a1f', cx + Math.sin(time * 24 + i) * size * 0.2, y - i * size * 1.05 * k, size * (1.7 - i * 0.13) * k, size * 1.5 * k); }
      ctx.globalAlpha = 0.9; oval('#fff3b0', cx, y, size * 1.95 * k, size * 1.95 * k); ctx.globalAlpha = 1; oval('#ffc928', cx, y, size * 1.6 * k, size * 1.6 * k);
    }
    if (f.run > 0 || hot) for (let i = 5; i > 0; i--) { // rastro da queda
      ctx.globalAlpha = (hot ? 0.5 : 0.24) * (1 - i / 6);
      oval(hot ? (i % 2 ? '#ffb01f' : '#ff6a1f') : '#ff8c8c', cx + (hot ? Math.sin(time * 30 + i * 2) * size * 0.16 : 0), y - i * size * 0.62, size * (1.1 - i * 0.13), size * (1.1 - i * 0.1));
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(cx, y);
    if (hot) oval('rgb(255 196 40 / .55)', 0, 0, size * 1.45, size * 1.5);
    if (f.dead) ctx.rotate(0.6);
    ctx.scale(1 - stretch * 0.5 + squash * 0.35, 1 + stretch - squash * 0.35);
    for (const x of [-0.56, 0.56]) oval('#b3142b', x * size, 0, size * 0.52, size * 0.86); // gomos da pitanga
    for (const x of [-0.27, 0.27]) oval('#d81f37', x * size, 0, size * 0.52, size * 0.95);
    oval('#f23a4c', 0, 0, size * 0.34, size);
    oval('#ff9aa0', -size * 0.36, -size * 0.38, size * 0.14, size * 0.24, 0.4);
    ctx.fillStyle = '#2f7d32'; ctx.fillRect(-size * 0.05, -size * 1.4, size * 0.1, size * 0.5);
    for (const s of [-1, 1]) { ctx.save(); ctx.translate(0, -size * 0.95); ctx.rotate(s * (0.95 + stretch)); oval(s > 0 ? '#57b947' : '#3f9a3a', 0, -size * 0.36, size * 0.17, size * 0.42); ctx.restore(); }
    ctx.restore();
  }
}
