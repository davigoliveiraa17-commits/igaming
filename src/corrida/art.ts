// Desenho da corrida em canvas 2D com perspectiva. Só lê o estado, nunca muda as regras.
import { COINS, FIRST_ROW, ROW_GAP, coinAt, hasMagnet, magnetZ, rowAt, type Run } from './engine';

const LANE = 2.1; // largura da faixa em metros
const VIEW = 95;

export interface Spark { x: number; y: number; z: number; vx: number; vy: number; life: number; color: string }

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, run: Run, ahead: number, time: number, sparks: Spark[] = [], rush = 0) {
  const z0 = run.z + ahead;
  const hor = H * 0.3, f = Math.min(W * 1.05, H * 0.78) * (1 - rush * 0.13), camH = 3.7, camZ = z0 - 5.2;
  const at = (x: number, y: number, z: number) => {
    const k = f / Math.max(0.6, z - camZ);
    return { x: W / 2 + (x - (run.x - 1) * LANE * 0.45) * k, y: hor + (camH - y) * k, k };
  };
  const poly = (color: string, pts: { x: number; y: number }[]) => {
    ctx.fillStyle = color; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, rot = 0) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7); ctx.fill();
  };
  const box = (color: string, x: number, y: number, w: number, h: number, r: number | number[] = 0) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  };

  // céu, sol, morros e mar
  const sky = ctx.createLinearGradient(0, 0, 0, hor);
  sky.addColorStop(0, '#ff8a5c'); sky.addColorStop(1, '#ffd98a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hor + 1);
  oval('#fff1c4', W * 0.72, hor * 0.62, W * 0.085, W * 0.085);
  const hill = (color: string, x: number, w: number, h: number) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - w, hor);
    ctx.bezierCurveTo(x - w * 0.5, hor, x - w * 0.55, hor - h, x, hor - h);
    ctx.bezierCurveTo(x + w * 0.5, hor - h, x + w * 0.45, hor, x + w, hor); ctx.fill();
  };
  hill('#d9748a', W * 0.42, W * 0.4, hor * 0.24);
  hill('#a94f7d', W * 0.12, W * 0.22, hor * 0.52); hill('#a94f7d', W * 0.33, W * 0.17, hor * 0.3);
  hill('#8a3d72', W * 0.98, W * 0.3, hor * 0.36);
  ctx.fillStyle = '#1f9aa8'; ctx.fillRect(0, hor, W, H - hor);
  // areia à direita e à esquerda, calçadão no meio
  const far = camZ + VIEW + 40, near = camZ + 0.7, side = 1.5 * LANE + 0.35;
  poly('#f6d08c', [at(-13, 0, far), at(40, 0, far), at(40, 0, near), at(-13, 0, near)]);
  poly('#fbe3b0', [at(-side - 0.5, 0, far), at(side + 0.5, 0, far), at(side + 0.5, 0, near), at(-side - 0.5, 0, near)]);
  poly('#fffaf0', [at(-side, 0, far), at(side, 0, far), at(side, 0, near), at(-side, 0, near)]);
  // ondas de pedra
  const start = Math.floor(camZ / 4) * 4;
  for (let z = start + 56; z >= start; z -= 4) {
    const front: { x: number; y: number }[] = [], back: { x: number; y: number }[] = [];
    for (let i = 0; i <= 18; i++) {
      const x = -side + (i / 18) * side * 2, wave = Math.sin((i / 18) * Math.PI * 4) * 0.8;
      front.push(at(x, 0, Math.max(near, z + wave))); back.unshift(at(x, 0, Math.max(near, z + 1.7 + wave)));
    }
    poly('#5c4a63', [...front, ...back]);
  }
  for (const x of [-LANE / 2, LANE / 2]) poly('rgb(255 250 240 / .75)', [at(x - 0.05, 0, camZ + 60), at(x + 0.05, 0, camZ + 60), at(x + 0.05, 0, near), at(x - 0.05, 0, near)]);

  // objetos do mais longe para o mais perto
  const items: { z: number; paint(): void }[] = [];
  for (let z = Math.ceil(camZ / 13) * 13; z < camZ + VIEW; z += 13) {
    const right = (z / 13) % 2 === 0;
    if (z > camZ + 1.5) items.push({ z, paint: () => (right ? palm(5.4, z) : parasol(-5.6, z)) });
  }
  const first = Math.max(0, Math.floor((camZ - FIRST_ROW) / ROW_GAP));
  const taken = new Set(run.taken);
  for (let n = first; n < first + 7; n++) {
    const row = rowAt(run.seed, n);
    if (row.z > camZ + 1 && row.z < camZ + VIEW) row.lanes.forEach((kind, lane) => {
      if (kind !== 'none') items.push({ z: row.z, paint: () => obstacle(kind, (lane - 1) * LANE, row.z) });
    });
    for (let k = 0; k < COINS; k++) {
      const { z, y } = coinAt(row, k);
      if (z > camZ + 1 && z < camZ + VIEW && !taken.has(n * COINS + k)) items.push({ z, paint: () => coin((row.coinLane - 1) * LANE, y, z, k) });
    }
    const mz = magnetZ(row);
    if (hasMagnet(n) && mz > z0 && mz < camZ + VIEW) items.push({ z: mz, paint: () => magnet((row.coinLane - 1) * LANE, mz) });
  }
  items.push({ z: z0, paint: capybara });
  items.sort((a, b) => b.z - a.z).forEach((i) => i.paint());
  for (const p of sparks) if (p.z > camZ + 1) {
    const q = at(p.x, p.y, p.z);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
    oval(p.color, q.x, q.y, q.k * 0.08, q.k * 0.08);
  }
  ctx.globalAlpha = 1;
  if (rush > 0.1 && !run.dead) { // riscos de vento, mais fortes com a velocidade
    ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const q = (time * (1.1 + (i % 4) * 0.2) + i * 0.37) % 1, a = i * 2.4, r = Math.max(W, H) * (0.42 + q * 0.4);
      ctx.globalAlpha = rush * 0.45 * (1 - q); ctx.lineWidth = 1 + q * 2.5;
      ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r, H * 0.42 + Math.sin(a) * r);
      ctx.lineTo(W / 2 + Math.cos(a) * r * 1.13, H * 0.42 + Math.sin(a) * r * 1.13); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function coin(x: number, y: number, z: number, k: number) {
    const p = at(x, y, z), r = p.k * 0.34, w = Math.max(0.25, Math.abs(Math.cos(time * 4 + k * 0.5)));
    const s = at(x, 0, z);
    oval('rgb(60 30 60 / .25)', s.x, s.y, r * 0.8, r * 0.25);
    oval('#c97a00', p.x + r * 0.12, p.y, r * w, r); oval('#ffcf2e', p.x, p.y, r * w, r); oval('#fff0a3', p.x, p.y, r * w * 0.55, r * 0.58);
  }
  function magnet(x: number, z: number) {
    const p = at(x, 1.35 + Math.sin(time * 3) * 0.1, z), u = p.k;
    oval('rgb(255 255 255 / .55)', p.x, p.y, u * 0.55, u * 0.55);
    ctx.lineWidth = u * 0.2; ctx.lineCap = 'butt';
    ctx.strokeStyle = '#ff4f5e'; ctx.beginPath(); ctx.arc(p.x, p.y + u * 0.05, u * 0.25, 0, Math.PI); ctx.stroke();
    box('#ff4f5e', p.x - u * 0.35, p.y - u * 0.15, u * 0.2, u * 0.21); box('#ff4f5e', p.x + u * 0.15, p.y - u * 0.15, u * 0.2, u * 0.21);
    box('#fff', p.x - u * 0.35, p.y - u * 0.32, u * 0.2, u * 0.18); box('#fff', p.x + u * 0.15, p.y - u * 0.32, u * 0.2, u * 0.18);
  }
  function palm(x: number, z: number) {
    const b = at(x, 0, z), t = at(x - 0.5, 5.2, z), u = b.k;
    ctx.strokeStyle = '#7b4a3a'; ctx.lineWidth = u * 0.34; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.quadraticCurveTo(b.x + u * 0.5, (b.y + t.y) / 2, t.x, t.y); ctx.stroke();
    for (const [a, c] of [[-2.8, '#157a5b'], [-0.4, '#157a5b'], [-2.2, '#23a06f'], [-0.95, '#23a06f'], [2.9, '#0f6249'], [0.25, '#0f6249']] as const) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(t.x, t.y);
      const ex = t.x + Math.cos(a) * u * 2.3, ey = t.y + Math.sin(a) * u * 1.3 + u * 0.8;
      ctx.quadraticCurveTo(t.x + Math.cos(a) * u * 1.3, t.y + Math.sin(a) * u * 1.7 - u * 0.4, ex, ey);
      ctx.quadraticCurveTo(t.x + Math.cos(a) * u, t.y + Math.sin(a) * u * 0.7 + u * 0.3, t.x, t.y); ctx.fill();
    }
  }
  function parasol(x: number, z: number) {
    const b = at(x, 0, z), u = b.k;
    box('#fff', b.x - u * 0.05, b.y - u * 2.3, u * 0.1, u * 2.3);
    ['#ff4f5e', '#fff', '#ff4f5e', '#fff', '#ff4f5e'].forEach((c, i) => {
      const a = b.x - u * 1.4 + i * u * 0.56;
      poly(c, [{ x: b.x, y: b.y - u * 3 }, { x: a, y: b.y - u * 2.1 }, { x: a + u * 0.56, y: b.y - u * 2.1 }]);
    });
  }
  function obstacle(kind: string, x: number, z: number) {
    const b = at(x, 0, z), u = b.k;
    oval('rgb(60 30 60 / .3)', b.x, b.y, u * 1, u * 0.22);
    if (kind === 'wall') { // quiosque de coco: desviar
      box('#0c7f78', b.x - u * 0.92, b.y - u * 1.35, u * 1.84, u * 1.35, u * 0.08);
      box('#0a645f', b.x - u * 0.92, b.y - u * 0.35, u * 1.84, u * 0.35, u * 0.08);
      box('#3c2340', b.x - u * 0.84, b.y - u * 2.1, u * 1.68, u * 0.8);
      for (const i of [-0.5, 0, 0.5]) { oval('#4aa83f', b.x + i * u, b.y - u * 1.5, u * 0.23, u * 0.22); oval('#d9f2b4', b.x + i * u, b.y - u * 1.62, u * 0.1, u * 0.05); }
      for (let i = 0; i < 6; i++) box(i % 2 ? '#fff' : '#ff4f5e', b.x - u * 1.02 + i * u * 0.34, b.y - u * 2.5, u * 0.345, u * 0.5, [0, 0, u * 0.16, u * 0.16]);
      if (u > 14) { ctx.fillStyle = '#fff'; ctx.font = `800 ${u * 0.42}px 'Baloo 2', sans-serif`; ctx.textAlign = 'center'; ctx.fillText('COCO', b.x, b.y - u * 0.55); }
    } else if (kind === 'low') { // castelo de areia: pular
      box('#d99a45', b.x - u * 0.9, b.y - u * 0.5, u * 1.8, u * 0.5, u * 0.06);
      for (const i of [-0.65, 0, 0.65]) { box('#eab765', b.x + i * u - u * 0.23, b.y - u * 0.78, u * 0.46, u * 0.78, u * 0.05); box('#d99a45', b.x + i * u - u * 0.06, b.y - u * 0.8, u * 0.12, u * 0.14); }
      poly('#ff4f5e', [{ x: b.x, y: b.y - u * 1.15 }, { x: b.x + u * 0.32, y: b.y - u * 1.02 }, { x: b.x, y: b.y - u * 0.9 }]);
      box('#7b4a3a', b.x - u * 0.03, b.y - u * 1.15, u * 0.05, u * 0.4);
    } else { // faixa alta: abaixar
      for (const i of [-0.95, 0.87]) box('#fff', b.x + i * u, b.y - u * 2.2, u * 0.09, u * 2.2);
      box('#5a2fb0', b.x - u * 0.95, b.y - u * 2.2, u * 1.9, u * 1.25, u * 0.06);
      const y = b.y - u * 1.58;
      ctx.strokeStyle = '#ffcf2e'; ctx.lineWidth = u * 0.15; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, y - u * 0.36); ctx.lineTo(b.x, y + u * 0.36);
      ctx.moveTo(b.x - u * 0.3, y + u * 0.08); ctx.lineTo(b.x, y + u * 0.38); ctx.lineTo(b.x + u * 0.3, y + u * 0.08); ctx.stroke();
    }
  }
  function capybara() {
    const x = (run.x - 1) * LANE, g = at(x, 0, z0), p = at(x, run.y, z0), u = p.k * 0.92;
    const low = run.slide > 0 && run.y === 0, sq = low ? 0.55 : 1, air = run.y > 0;
    const beat = Math.sin(z0 * 1.9), bob = air || low ? 0 : Math.abs(beat) * u * 0.07;
    oval('rgb(60 30 60 / .32)', g.x, g.y, u * 0.62 * (1 - run.y * 0.2), u * 0.17);
    if (run.magnet > 0 && (run.magnet > 90 || run.magnet % 20 < 12)) {
      ctx.strokeStyle = '#ff4f5e'; ctx.lineWidth = u * 0.07;
      for (const i of [0, 0.5]) { const q = (time * 1.4 + i) % 1; ctx.globalAlpha = q; ctx.beginPath(); ctx.arc(p.x, p.y - u * 0.7, u * (1.7 - q), 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    ctx.save(); ctx.translate(p.x, p.y - bob); ctx.rotate((run.lane - run.x) * 0.16);
    if (run.dead) ctx.rotate(0.5);
    for (const s of [-1, 1]) { // pernas
      const lift = air ? 0.14 : low ? 0 : Math.max(0, beat * s) * 0.2;
      box('#5e3322', s * u * 0.3 - u * 0.13, -u * (0.34 + lift), u * 0.26, u * 0.34, u * 0.1);
    }
    const top = -u * 1.08 * sq - u * 0.12;
    box('#8a5230', -u * 0.56, top, u * 1.12, u * 1.02 * sq, u * 0.42 * sq);
    box('#a9693f', -u * 0.5, top, u * 0.82, u * 0.78 * sq, u * 0.38 * sq);
    oval('#6e3f27', 0, top + u * 0.86 * sq, u * 0.1, u * 0.07); // rabinho
    const hy = top - u * 0.16 * sq; // cabeça, vista de trás
    for (const s of [-1, 1]) { oval('#6e3f27', s * u * 0.31, hy - u * 0.2, u * 0.12, u * 0.14); oval('#d08a6a', s * u * 0.31, hy - u * 0.19, u * 0.06, u * 0.08); }
    box('#a9693f', -u * 0.37, hy - u * 0.26, u * 0.74, u * 0.6, u * 0.24);
    box('#0fa3a0', -u * 0.35, hy - u * 0.4, u * 0.7, u * 0.3, [u * 0.22, u * 0.22, u * 0.04, u * 0.04]); // boné
    box('#0b7f7c', -u * 0.35, hy - u * 0.18, u * 0.7, u * 0.08); oval('#ffcf2e', 0, hy - u * 0.27, u * 0.07, u * 0.07);
    ctx.restore();
  }
}
