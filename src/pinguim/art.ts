// Desenho da descida no gelo em canvas 2D com perspectiva. Só lê o estado.
import type { Spark } from '../arcade';
import { CRACK, FIRST_ROW, FISH, ROW_GAP, SLOTS, fishAt, hasTurbo, rowAt, type Row, type Slide } from './engine';

const VIEW = 85, HALF = 4.7;
interface Look { sparks?: Spark[]; pull?: number; rush?: number }

export function drawSlide(ctx: CanvasRenderingContext2D, W: number, H: number, s: Slide, time: number, look: Look = {}) {
  const { sparks = [], pull = -1, rush = 0 } = look;
  const back = pull > 0 ? pull * 0.012 : 0; // o elástico puxa o pinguim para trás
  const hor = H * 0.3, f = Math.min(W * 0.92, H * 0.72) * (1 - rush * 0.12), camH = 4.3, camZ = s.z - 5.6;
  const bend = Math.sin(s.z / 85) * 0.0016, dip = 0.0006;
  const at = (x: number, y: number, z: number) => {
    const d = Math.max(0.6, z - camZ), k = f / d;
    return { x: W / 2 + (x - s.x * 0.42 + bend * d * d) * k, y: hor + (camH - y - dip * d * d) * k, k };
  };
  type P = { x: number; y: number };
  const poly = (color: string | CanvasGradient, pts: P[]) => {
    ctx.fillStyle = color; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, rot = 0) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, 7); ctx.fill();
  };
  /** Faixa ao longo da pista entre dois lados, seguindo a curva. */
  const strip = (color: string, x0: number, x1: number, y0 = 0, y1 = 0, a = camZ + 0.7, b = camZ + VIEW) => {
    const l: P[] = [], r: P[] = [], n = 14;
    for (let i = 0; i <= n; i++) { const z = a + (b - a) * (i / n) ** 2; l.push(at(x0, y0, z)); r.unshift(at(x1, y1, z)); }
    poly(color, [...l, ...r]);
  };

  // noite polar clareando, aurora, montanhas de gelo e mar
  const sky = ctx.createLinearGradient(0, 0, 0, hor + 30);
  sky.addColorStop(0, '#2a1f6b'); sky.addColorStop(0.55, '#7a4fb5'); sky.addColorStop(1, '#ffb3c1');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hor + 40);
  for (const [c, y, h] of [['#46f0b4', 0.32, 0.2], ['#7fe8ff', 0.46, 0.14]] as const) {
    ctx.fillStyle = c; ctx.globalAlpha = 0.3; ctx.beginPath();
    for (let i = 0; i <= 16; i++) ctx.lineTo((i / 16) * W, hor * (y + Math.sin(i * 0.6 + time * 0.35) * 0.09));
    for (let i = 16; i >= 0; i--) ctx.lineTo((i / 16) * W, hor * (y - h + Math.sin(i * 0.6 + time * 0.35 + 0.4) * 0.09));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const drift = -bend * W * 60, base = hor + H * 0.03;
  const peak = (x: number, w: number, h: number) => {
    const cx = x * W + drift, top = base - h * hor;
    poly('#b9d3ff', [{ x: cx - w * W, y: base }, { x: cx - w * W * 0.12, y: top }, { x: cx + w * W, y: base }]);
    poly('#fff', [{ x: cx - w * W, y: base }, { x: cx - w * W * 0.12, y: top }, { x: cx - w * W * 0.02, y: top + h * hor * 0.4 }, { x: cx - w * W * 0.3, y: base }]);
  };
  peak(0.08, 0.3, 0.5); peak(0.9, 0.34, 0.62); peak(0.42, 0.18, 0.26);
  ctx.fillStyle = '#2457b8'; ctx.fillRect(0, base - 1, W, H);
  // margens de neve e canaleta de gelo
  strip('#eef7ff', -HALF - 7, HALF + 7);
  strip('#c9e2ff', -HALF - 0.9, HALF + 0.9, 0.5, 0.5); strip('#fff', -HALF - 0.9, -HALF - 0.25, 0.55, 0.55); strip('#fff', HALF + 0.25, HALF + 0.9, 0.55, 0.55);
  strip('#8fd0f7', -HALF, HALF);
  for (let z = Math.ceil(camZ / 8) * 8 + VIEW - 8; z > camZ; z -= 8) if ((z / 8) % 2) strip('#a6dcfb', -HALF, HALF, 0, 0, Math.max(camZ + 0.7, z), z + 8);
  for (const x of [-2.9, -0.7, 1.8]) strip('rgb(255 255 255 / .4)', x, x + 0.14);

  const items: { z: number; paint(): void }[] = [];
  for (let z = Math.ceil(camZ / 11) * 11; z < camZ + VIEW; z += 11) if (z > camZ + 1.5) items.push({ z, paint: () => tree((z / 11) % 2 ? HALF + 2.6 : -HALF - 2.4, z) });
  const taken = new Set(s.taken), first = Math.max(0, Math.floor((camZ - FIRST_ROW) / ROW_GAP));
  for (let n = first; n < first + 7; n++) {
    const row = rowAt(s.seed, n);
    if (row.kind === 'crack') { if (row.z + CRACK > camZ + 1) items.push({ z: row.z + CRACK, paint: () => crack(row) }); }
    else if (row.z > camZ + 1) row.blocks.forEach((b, i) => {
      if (!b || (row.z < s.z && s.turbo > 0 && Math.abs(s.x - SLOTS[i]) < 1.4)) return;
      items.push({ z: row.z, paint: () => ((n + i) % 3 ? ice(SLOTS[i], row.z) : snowman(SLOTS[i], row.z)) });
    });
    for (let k = 0; k < FISH; k++) {
      const p = fishAt(row, k);
      if (p.z > camZ + 3 && !taken.has(n * FISH + k)) items.push({ z: p.z, paint: () => fish(p.x, p.y, p.z, k) });
    }
    const t = row.z - 5;
    if (hasTurbo(n) && t > s.z) items.push({ z: t, paint: () => turbo(fishAt(row, 2).x, t) });
  }
  items.push({ z: s.z - back, paint: penguin });
  items.filter((i) => i.z < camZ + VIEW).sort((a, b) => b.z - a.z).forEach((i) => i.paint());
  for (const p of sparks) if (p.z > camZ + 1) {
    const q = at(p.x, p.y, p.z);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
    oval(p.color, q.x, q.y, q.k * 0.08, q.k * 0.08);
  }
  // flocos de neve que passam mais rápido com a velocidade
  if (!s.dead) for (let i = 0; i < 26; i++) {
    const q = (time * (0.25 + rush * 0.9 + (i % 5) * 0.05) + i * 0.381) % 1, a = i * 2.4, r = Math.max(W, H) * (0.08 + q * q * 0.75);
    ctx.globalAlpha = 0.75 * Math.min(1, q * 4) * (1 - q * 0.5);
    oval('#fff', W / 2 + Math.cos(a) * r, hor + Math.sin(a) * r, 1 + q * 2.6, 1 + q * 2.6);
  }
  ctx.globalAlpha = 1;
  if (pull >= 0) {
    const y = H * 0.4;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c2f73'; ctx.lineWidth = 7;
    ctx.font = "800 30px 'Baloo 2', sans-serif";
    const text = pull > 12 ? 'Solte para lançar' : 'Puxe para baixo';
    ctx.strokeText(text, W / 2, y); ctx.fillText(text, W / 2, y);
    ctx.fillStyle = '#1c2f73'; ctx.beginPath(); ctx.roundRect(W / 2 - 90, y + 16, 180, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffc928'; ctx.beginPath(); ctx.roundRect(W / 2 - 87, y + 19, Math.max(12, 174 * (pull / 100)), 12, 6); ctx.fill();
  }

  function tree(x: number, z: number) {
    const b = at(x, 0.4, z), u = b.k;
    oval('#cfe2fa', b.x, b.y, u * 1.2, u * 0.25);
    ctx.fillStyle = '#5b3d55'; ctx.fillRect(b.x - u * 0.12, b.y - u * 0.6, u * 0.24, u * 0.6);
    for (const [y, w] of [[0.4, 1.15], [1.2, 0.9], [1.95, 0.62]]) {
      poly('#1b6f7a', [{ x: b.x - u * w, y: b.y - u * y }, { x: b.x, y: b.y - u * (y + 1.35) }, { x: b.x + u * w, y: b.y - u * y }]);
      poly('#fff', [{ x: b.x - u * w * 0.5, y: b.y - u * (y + 0.68) }, { x: b.x, y: b.y - u * (y + 1.38) }, { x: b.x + u * w * 0.5, y: b.y - u * (y + 0.68) }, { x: b.x, y: b.y - u * (y + 0.5) }]);
    }
  }
  function ice(x: number, z: number) {
    const b = at(x, 0, z), u = b.k, q = (dx: number, dy: number) => ({ x: b.x + dx * u, y: b.y - dy * u });
    oval('rgb(20 50 120 / .3)', b.x, b.y, u * 0.95, u * 0.2);
    poly('#4aa5e8', [q(-0.8, 0), q(-0.66, 1.15), q(0.1, 1.65), q(0.7, 1.05), q(0.8, 0)]);
    poly('#9ee0ff', [q(-0.8, 0), q(-0.66, 1.15), q(0.1, 1.65), q(0.05, 0.75), q(-0.1, 0)]);
    poly('#e8faff', [q(-0.66, 1.15), q(0.1, 1.65), q(0.7, 1.05), q(0.05, 0.85)]);
  }
  function snowman(x: number, z: number) {
    const b = at(x, 0, z), u = b.k;
    oval('rgb(20 50 120 / .3)', b.x, b.y, u * 0.95, u * 0.2);
    oval('#c4dcf7', b.x, b.y - u * 0.55, u * 0.78, u * 0.6); oval('#fff', b.x - u * 0.08, b.y - u * 0.6, u * 0.66, u * 0.52);
    oval('#c4dcf7', b.x, b.y - u * 1.4, u * 0.48, u * 0.44); oval('#fff', b.x - u * 0.05, b.y - u * 1.43, u * 0.41, u * 0.38);
    ctx.fillStyle = '#e83f6f'; ctx.fillRect(b.x - u * 0.42, b.y - u * 1.14, u * 0.84, u * 0.17);
    for (const i of [-0.16, 0.14]) oval('#26305e', b.x + i * u, b.y - u * 1.52, u * 0.05, u * 0.06);
    poly('#ff8a2b', [{ x: b.x - u * 0.02, y: b.y - u * 1.47 }, { x: b.x + u * 0.36, y: b.y - u * 1.37 }, { x: b.x - u * 0.02, y: b.y - u * 1.34 }]);
    ctx.fillStyle = '#26305e'; ctx.fillRect(b.x - u * 0.45, b.y - u * 1.82, u * 0.9, u * 0.09); ctx.fillRect(b.x - u * 0.29, b.y - u * 2.2, u * 0.58, u * 0.42);
  }
  function crack(row: Row) {
    const near = Math.max(row.z, camZ + 0.7), far = row.z + CRACK, a: P[] = [], b: P[] = [];
    for (let i = 0; i <= 12; i++) { const x = -HALF + (i / 12) * HALF * 2, j = i % 2 ? 0.35 : -0.1; a.push(at(x, 0, Math.max(near, near + j))); b.unshift(at(x, 0, far + j)); }
    poly('#123a8c', [...a, ...b]);
    poly('#0b2766', [...a, ...a.map((p) => ({ x: p.x, y: p.y - (a[0].y - b[0].y) * 0.35 })).reverse()]);
    const x = SLOTS[row.safe], z0 = row.z - 3.4, z1 = row.z - 0.3;
    if (z1 < camZ + 1) return;
    const n = Math.max(z0, camZ + 0.8);
    poly('#d8324f', [at(x - 1.15, 0, z1), at(x + 1.15, 0, z1), at(x + 1.15, 0.75, z1), at(x - 1.15, 0.75, z1)]);
    poly('#ff5a6e', [at(x - 1.15, 0, n), at(x + 1.15, 0, n), at(x + 1.15, 0.75, z1), at(x - 1.15, 0.75, z1)]);
    for (const t of [0.2, 0.55]) {
      const p = (dx: number, q: number) => at(x + dx, q * 0.75, z0 + (z1 - z0) * q);
      if (z0 + (z1 - z0) * t > camZ + 1) poly('#fff', [p(-0.75, t), p(0, t + 0.22), p(0.75, t), p(0.75, t + 0.13), p(0, t + 0.36), p(-0.75, t + 0.13)]);
    }
  }
  function fish(x: number, y: number, z: number, k: number) {
    const p = at(x, y + 0.12 + Math.sin(time * 5 + k) * 0.07, z), g = at(x, 0, z), u = p.k * 0.42;
    oval('rgb(20 50 120 / .22)', g.x, g.y, u * 0.8, u * 0.18);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(time * 5 + k) * 0.18);
    poly('#f07818', [{ x: u * 0.5, y: 0 }, { x: u * 1.15, y: -u * 0.5 }, { x: u * 1.15, y: u * 0.5 }]);
    oval('#ff9a2e', 0, 0, u * 0.8, u * 0.5); oval('#ffd27a', -u * 0.1, u * 0.14, u * 0.52, u * 0.26);
    oval('#fff', -u * 0.42, -u * 0.12, u * 0.15, u * 0.15); oval('#26305e', -u * 0.45, -u * 0.12, u * 0.08, u * 0.08);
    ctx.restore();
  }
  function turbo(x: number, z: number) {
    const p = at(x, 1.1 + Math.sin(time * 3) * 0.1, z), u = p.k;
    oval('rgb(255 255 255 / .6)', p.x, p.y, u * 0.62, u * 0.62); oval('#ff8a2b', p.x, p.y, u * 0.5, u * 0.5);
    const q = (dx: number, dy: number) => ({ x: p.x + dx * u, y: p.y + dy * u });
    poly('#fff', [q(0.1, -0.38), q(-0.24, 0.06), q(-0.02, 0.06), q(-0.1, 0.38), q(0.24, -0.08), q(0.02, -0.08)]);
  }
  function penguin() {
    const z = s.z - back, g = at(s.x, 0, z), p = at(s.x, s.y, z), u = p.k * 0.95, air = s.y > 0;
    if (pull >= 0) { // elástico do lançamento
      ctx.strokeStyle = '#e83f6f'; ctx.lineWidth = u * 0.11; ctx.lineCap = 'round';
      const l = at(-1.7, 0.9, s.z + 0.5), r = at(1.7, 0.9, s.z + 0.5);
      for (const q of [l, r]) { ctx.fillStyle = '#5b3d55'; ctx.fillRect(q.x - q.k * 0.12, q.y - q.k * 0.1, q.k * 0.24, q.k * 1.05); }
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.quadraticCurveTo(p.x, p.y + u * 0.35, r.x, r.y); ctx.stroke();
    }
    oval('rgb(20 50 120 / .35)', g.x, g.y, u * 0.75 * (1 - s.y * 0.15), u * 0.2);
    if (s.turbo > 0 && (s.turbo > 60 || s.turbo % 16 < 10)) {
      ctx.globalAlpha = 0.45; oval('#ffb03a', p.x, p.y - u * 0.5, u * 1.15, u * 0.95); ctx.globalAlpha = 1;
      for (const i of [-1, 1]) poly('#ff8a2b', [{ x: p.x + i * u * 0.16, y: p.y - u * 0.1 }, { x: p.x + i * u * 0.5, y: p.y - u * 0.1 }, { x: p.x + i * u * 0.33, y: p.y + u * (0.55 + Math.sin(time * 40) * 0.15) }]);
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.max(-0.4, Math.min(0.4, s.vx * 0.045)) + (s.dead ? 0.8 : 0));
    const wag = Math.sin(time * 14) * 0.12, up = air ? 0.55 : 0;
    for (const i of [-1, 1]) { // nadadeiras
      ctx.save(); ctx.translate(i * u * 0.55, -u * 0.55); ctx.rotate(i * (0.95 - up + wag)); oval('#1d2552', 0, u * 0.22, u * 0.15, u * 0.42); ctx.restore();
    }
    oval('#1d2552', 0, -u * 0.52, u * 0.66, u * 0.56); oval('#33407e', -u * 0.14, -u * 0.62, u * 0.44, u * 0.36);
    for (const i of [-1, 1]) oval('#ff9a2e', i * u * 0.3, -u * 0.08 + (i * wag * u) / 2, u * 0.2, u * 0.13, i * 0.3); // patas
    oval('#1d2552', 0, -u * 1.08, u * 0.42, u * 0.38); oval('#33407e', -u * 0.09, -u * 1.16, u * 0.25, u * 0.2);
    ctx.fillStyle = '#e83f6f'; ctx.beginPath(); ctx.roundRect(-u * 0.44, -u * 0.92, u * 0.88, u * 0.19, u * 0.09); ctx.fill(); // cachecol
    poly('#c62a58', [{ x: u * 0.2, y: -u * 0.8 }, { x: u * 0.42, y: -u * 0.8 }, { x: u * (0.75 + wag), y: -u * 0.38 }, { x: u * (0.5 + wag), y: -u * 0.34 }]);
    ctx.restore();
  }
}
