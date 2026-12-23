// Desenho da corrida em canvas 2D com perspectiva. Só lê o estado, nunca muda as regras.
import type { Spark } from '../arcade';
import { COINS, FIRST_ROW, ITEMS, LASTS, ROW_GAP, TRAM, coinAt, itemAt, itemZ, rowAt, type Item, type Run } from './engine';

const LANE = 2.1; // largura da faixa em metros
const VIEW = 95;

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, run: Run, ahead: number, time: number, sparks: Spark[] = [], rush = 0, hud = false) {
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
  // Corcovado com o Cristo à esquerda; Pão de Açúcar e o bondinho à direita
  hill('#d9748a', W * 0.5, W * 0.36, hor * 0.2);
  hill('#a94f7d', W * 0.16, W * 0.27, hor * 0.5);
  const cx = W * 0.16, cy = hor * 0.51, cu = hor * 0.022;
  box('#fff3dc', cx - cu * 0.5, cy - cu * 5, cu, cu * 5); box('#fff3dc', cx - cu * 2.6, cy - cu * 4, cu * 5.2, cu * 0.8); oval('#fff3dc', cx, cy - cu * 5.4, cu * 0.6, cu * 0.75);
  hill('#94467a', W * 0.67, W * 0.13, hor * 0.24); hill('#8a3d72', W * 0.87, W * 0.17, hor * 0.5);
  ctx.strokeStyle = '#5d2a55'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(W * 0.67, hor * 0.76); ctx.quadraticCurveTo(W * 0.77, hor * 0.68, W * 0.87, hor * 0.5); ctx.stroke();
  const ride = (Math.sin(time * 0.25) + 1) / 2, rx = W * (0.67 + 0.2 * ride);
  box('#5d2a55', rx - 4, hor * ((1 - ride) ** 2 * 0.76 + 2 * ride * (1 - ride) * 0.68 + ride ** 2 * 0.5) + 1, 8, 5, 2);
  ctx.fillStyle = '#1f9aa8'; ctx.fillRect(0, hor, W, H - hor);
  // avenida e prédios à esquerda, calçadão no meio, areia e mar à direita
  const far = camZ + VIEW + 40, near = camZ + 0.7, side = 1.5 * LANE + 0.35;
  const strip = (color: string, x0: number, x1: number, y = 0) => poly(color, [at(x0, y, far), at(x1, y, far), at(x1, y, near), at(x0, y, near)]);
  strip('#e9c9a0', -40, -side); strip('#4d4a63', -11.5, -5); strip('#f6d08c', side, 15); strip('#fff', 15, 15.7);
  for (let z = Math.ceil(camZ / 6) * 6; z < camZ + 70; z += 6) if (z > near) poly('#ffcf2e', [at(-8.35, 0, z + 2.6), at(-8.1, 0, z + 2.6), at(-8.1, 0, z), at(-8.35, 0, z)]);
  strip('#d8cbb4', -side - 0.5, side + 0.5); strip('#fffdf6', -side, side);
  // ondas de pedra
  const start = Math.floor(camZ / 4) * 4;
  for (let z = start + 56; z >= start; z -= 4) {
    const front: { x: number; y: number }[] = [], back: { x: number; y: number }[] = [];
    for (let i = 0; i <= 32; i++) {
      const x = -side + (i / 32) * side * 2, wave = Math.sin((i / 32) * Math.PI * 5) * 0.85;
      front.push(at(x, 0, Math.max(near, z + wave))); back.unshift(at(x, 0, Math.max(near, z + 1.7 + wave)));
    }
    poly('#35304a', [...front, ...back]);
  }
  for (const x of [-LANE / 2, LANE / 2]) poly('rgb(255 255 255 / .8)', [at(x - 0.05, 0, camZ + 60), at(x + 0.05, 0, camZ + 60), at(x + 0.05, 0, near), at(x - 0.05, 0, near)]);

  // objetos do mais longe para o mais perto
  const items: { z: number; paint(): void }[] = [];
  for (let z = Math.ceil(camZ / 13) * 13; z < camZ + VIEW; z += 13) {
    const right = (z / 13) % 2 === 0;
    if (z > camZ + 1.5) items.push({ z, paint: () => { if (right) palm(-4.3, z); else if ((z / 13) % 6 === 3) tower(6.6, z); else parasol(6, z, (z / 13) % 4 === 1 ? '#ff4f5e' : '#1f7fd1'); } });
  }
  for (let z = Math.ceil((camZ - 11) / 12) * 12; z < camZ + VIEW; z += 12) items.push({ z: z + 0.01, paint: () => building(z) });
  const first = Math.max(0, Math.floor((camZ - FIRST_ROW) / ROW_GAP));
  const taken = new Set(run.taken);
  for (let n = first; n < first + 7; n++) {
    const row = rowAt(run.seed, n);
    if (row.z < camZ + VIEW) row.lanes.forEach((kind, lane) => {
      const x = (lane - 1) * LANE;
      if (kind === 'tram') {
        if (row.z + TRAM > camZ + 1.2) items.push({ z: row.z - 0.01, paint: () => tram(x, row.z) });
      } else if (kind !== 'none' && row.z > camZ + 1) items.push({ z: row.z, paint: () => obstacle(kind, x, row.z) });
    });
    for (let k = 0; k < COINS; k++) {
      const { z, y } = coinAt(row, k);
      if (z > camZ + 1 && z < camZ + VIEW && !taken.has(n * COINS + k)) items.push({ z, paint: () => coin((row.coinLane - 1) * LANE, y, z, k) });
    }
    const item = itemAt(n), iz = itemZ(row);
    if (item && iz > z0 && iz < camZ + VIEW) items.push({ z: iz, paint: () => {
      const p = at((row.coinLane - 1) * LANE, 1.35 + Math.sin(time * 3) * 0.1, iz);
      oval('rgb(255 255 255 / .8)', p.x, p.y, p.k * 0.62, p.k * 0.62); icon(item, p.x, p.y, p.k);
    } });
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

  if (hud) meters();

  function coin(x: number, y: number, z: number, k: number) {
    const p = at(x, y, z), r = p.k * 0.34, w = Math.max(0.25, Math.abs(Math.cos(time * 4 + k * 0.5)));
    const s = at(x, 0, z);
    oval('rgb(60 30 60 / .25)', s.x, s.y, r * 0.8, r * 0.25);
    const two = run.double > 0;
    oval(two ? '#b01e4a' : '#c97a00', p.x + r * 0.12, p.y, r * w, r); oval(two ? '#ff5a7d' : '#ffcf2e', p.x, p.y, r * w, r); oval(two ? '#ffd0da' : '#fff0a3', p.x, p.y, r * w * 0.55, r * 0.58);
  }
  /** Desenho de cada item, usado na pista e no placar. `u` é um metro na tela. */
  function icon(item: Item, x: number, y: number, u: number) {
    if (item === 'magnet') {
      ctx.lineWidth = u * 0.2; ctx.lineCap = 'butt';
      ctx.strokeStyle = '#ff4f5e'; ctx.beginPath(); ctx.arc(x, y + u * 0.05, u * 0.25, 0, Math.PI); ctx.stroke();
      for (const s of [-0.35, 0.15]) { box('#ff4f5e', x + s * u, y - u * 0.15, u * 0.2, u * 0.21); box('#5b6b91', x + s * u, y - u * 0.32, u * 0.2, u * 0.18); }
    } else if (item === 'boots') {
      box('#ffb01f', x - u * 0.28, y - u * 0.38, u * 0.3, u * 0.5, u * 0.05); box('#ffb01f', x - u * 0.28, y - u * 0.03, u * 0.62, u * 0.26, [u * 0.04, u * 0.18, u * 0.05, u * 0.05]);
      box('#fff', x - u * 0.3, y - u * 0.4, u * 0.34, u * 0.11, u * 0.04);
      ctx.strokeStyle = '#1746a2'; ctx.lineWidth = u * 0.06; ctx.lineJoin = 'round'; ctx.beginPath(); // mola na sola
      for (let i = 0; i < 6; i++) ctx.lineTo(x - u * 0.24 + i * u * 0.105, y + u * (i % 2 ? 0.42 : 0.26)); ctx.stroke();
    } else if (item === 'shield') {
      ctx.lineWidth = u * 0.2;
      for (let i = 0; i < 8; i++) { ctx.strokeStyle = i % 2 ? '#fff' : '#ff5a2a'; ctx.beginPath(); ctx.arc(x, y, u * 0.32, (i * Math.PI) / 4, ((i + 1.05) * Math.PI) / 4); ctx.stroke(); }
      ctx.strokeStyle = '#a8351a'; ctx.lineWidth = u * 0.03; for (const q of [0.42, 0.22]) { ctx.beginPath(); ctx.arc(x, y, u * q, 0, 7); ctx.stroke(); }
    } else if (item === 'double') {
      oval('#b01e4a', x + u * 0.04, y + u * 0.03, u * 0.42, u * 0.42); oval('#ff5a7d', x, y, u * 0.42, u * 0.42);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${u * 0.5}px 'Baloo 2', sans-serif`; ctx.textAlign = 'center'; ctx.fillText('2x', x, y + u * 0.17);
    } else glider(x, y + u * 0.1, u * 0.24);
  }
  function glider(x: number, y: number, u: number) {
    ctx.strokeStyle = '#3c2340'; ctx.lineWidth = Math.max(1, u * 0.09); ctx.beginPath(); ctx.moveTo(x - u * 0.55, y + u * 1.1); ctx.lineTo(x, y - u * 0.5); ctx.lineTo(x + u * 0.55, y + u * 1.1); ctx.closePath(); ctx.stroke();
    ['#ff4f5e', '#ffcf2e', '#0fa3a0', '#1f7fd1'].forEach((c, i) => {
      const e = [-2.2, -1, 0, 1, 2.2], low = [0.35, 0.02, 0.12, 0.02, 0.35];
      poly(c, [{ x, y: y - u * 1.15 }, { x: x + e[i] * u, y: y + low[i] * u }, { x: x + e[i + 1] * u, y: y + low[i + 1] * u }]);
    });
  }
  /** Itens ligados e quanto falta de cada um. */
  function meters() {
    ITEMS.filter((k) => run[k] > 0).forEach((k, i) => {
      const x = 34 + i * 48, y = 118, part = k === 'shield' ? 1 : run[k] / LASTS[k];
      oval('rgb(8 31 84 / .72)', x, y, 22, 22); oval('#fff', x, y, 16, 16); icon(k, x, y, 25);
      ctx.strokeStyle = part < 0.25 ? '#ff5a47' : '#ffc928'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); ctx.stroke();
    });
  }
  /** Bonde amarelo com trilhos; ocupa a faixa inteira por doze metros. */
  function tram(x: number, z: number) {
    const a = Math.max(near, z), b = z + TRAM, w = 0.95, h = 2.85, q = (px: number, py: number, pz: number) => at(px, py, pz);
    for (const s of [-0.6, 0.6]) poly('#8b8296', [q(x + s - 0.06, 0, b), q(x + s + 0.06, 0, b), q(x + s + 0.06, 0, Math.max(near, z - 10)), q(x + s - 0.06, 0, Math.max(near, z - 10))]);
    poly('rgb(30 20 50 / .35)', [q(x - 1.1, 0, b), q(x + 1.1, 0, b), q(x + 1.1, 0, a), q(x - 1.1, 0, a)]);
    const camX = (run.x - 1) * LANE * 0.45, s = x > camX ? -w : w; // lado que a câmera enxerga
    const wall = (color: string, y0: number, y1: number, z0: number, z1: number) => poly(color, [q(x + s, y0, z0), q(x + s, y1, z0), q(x + s, y1, z1), q(x + s, y0, z1)]);
    wall('#d99a12', 0.25, h, a, b); wall('#1a5a9e', 0.75, 0.95, a, b); wall('#3c2340', 1.3, 2.45, a, b);
    for (let i = 0; i <= 6; i++) { const pz = z + i * (TRAM / 6); if (pz >= a) wall('#ffc928', 1.25, 2.5, Math.max(a, pz - 0.14), Math.max(a, Math.min(b, pz + 0.14))); }
    poly('#fff6dd', [q(x - w - 0.12, h, b), q(x + w + 0.12, h, b), q(x + w + 0.12, h, a), q(x - w - 0.12, h, a)]);
    poly('#d9cdb0', [q(x - 0.35, h + 0.12, b), q(x + 0.35, h + 0.12, b), q(x + 0.35, h + 0.12, a), q(x - 0.35, h + 0.12, a)]);
    if (z < near) return; // a frente já ficou para trás
    const g = at(x, 0, z), u = g.k;
    box('#2a2338', g.x - u * 0.8, g.y - u * 0.4, u * 1.6, u * 0.36, u * 0.06);
    box('#ffc928', g.x - u * w, g.y - u * 2.75, u * w * 2, u * 2.5, [u * 0.3, u * 0.3, u * 0.1, u * 0.1]);
    box('#1a5a9e', g.x - u * w, g.y - u * 0.98, u * w * 2, u * 0.2);
    for (const i of [-0.78, -0.24, 0.3]) box('#2f3f63', g.x + i * u, g.y - u * 2.2, u * 0.48, u * 0.86, u * 0.07);
    box('#8fd0e0', g.x - u * 0.7, g.y - u * 2.1, u * 0.12, u * 0.6, u * 0.05); box('#8fd0e0', g.x - u * 0.16, g.y - u * 2.1, u * 0.12, u * 0.6, u * 0.05);
    box('#fff', g.x - u * 0.6, g.y - u * 2.62, u * 1.2, u * 0.32, u * 0.05);
    if (u > 14) { ctx.fillStyle = '#1a3f7a'; ctx.font = `800 ${u * 0.29}px 'Baloo 2', sans-serif`; ctx.textAlign = 'center'; ctx.fillText('BONDE', g.x, g.y - u * 2.36); }
    oval('#fff', g.x, g.y - u * 0.66, u * 0.17, u * 0.17); oval('#fff3a8', g.x, g.y - u * 0.66, u * 0.11, u * 0.11);
    box('#fff6dd', g.x - u * 1.07, g.y - u * 2.92, u * 2.14, u * 0.17, u * 0.08);
  }
  /** Prédios da orla, do outro lado da avenida. */
  function building(z: number) {
    const i = Math.abs(z / 12), tall = 7 + ((i * 5) % 4) * 1.7, x = -12.5, a = Math.max(near, z + 0.6), b = z + 11.2;
    if (b < near + 0.5) return;
    const [wall, face, glass] = [['#fff1dc', '#e4c9ae', '#7d9bb8'], ['#f7c6a8', '#dba184', '#7a86ad'], ['#d9e6e8', '#b3c6cd', '#6b8bab']][i % 3];
    const p = (px: number, y: number, pz: number) => at(px, y, pz);
    poly(wall, [p(x, 0, a), p(x, tall, a), p(x, tall, b), p(x, 0, b)]);
    for (let y = 1.6; y < tall - 0.8; y += 1.6) poly(glass, [p(x, y, a + 0.4), p(x, y + 0.75, a + 0.4), p(x, y + 0.75, b - 0.4), p(x, y, b - 0.4)]);
    if (z + 0.6 >= near) poly(face, [p(x, 0, a), p(x, tall, a), p(x - 14, tall, a), p(x - 14, 0, a)]);
  }
  /** Posto de salva-vidas na areia. */
  function tower(x: number, z: number) {
    const b = at(x, 0, z), u = b.k;
    box('#fff', b.x - u * 0.3, b.y - u * 2.6, u * 0.6, u * 2.6); box('#e8462f', b.x - u * 1.1, b.y - u * 3.7, u * 2.2, u * 1.1, u * 0.12);
    box('#2f3f63', b.x - u * 0.95, b.y - u * 3.45, u * 1.9, u * 0.42, u * 0.06); box('#fff', b.x - u * 1.25, b.y - u * 3.85, u * 2.5, u * 0.2, u * 0.08);
    if (u > 12) { ctx.fillStyle = '#fff'; ctx.font = `800 ${u * 0.44}px 'Baloo 2', sans-serif`; ctx.textAlign = 'center'; ctx.fillText('POSTO', b.x, b.y - u * 2.72); }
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
  function parasol(x: number, z: number, tint: string) {
    const b = at(x, 0, z), u = b.k;
    box('#fff', b.x - u * 0.05, b.y - u * 2.3, u * 0.1, u * 2.3);
    [tint, '#fff', tint, '#fff', tint].forEach((c, i) => {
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
    if (run.fly > 0) glider(p.x, p.y - u * 1.9, u * 0.85);
    if (run.grace > 0 && run.fly === 0) ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 12); // protegida por um instante
    ctx.save(); ctx.translate(p.x, p.y - bob); ctx.rotate((run.lane - run.x) * 0.16);
    if (run.dead) ctx.rotate(0.5);
    for (const s of [-1, 1]) { // pernas
      const lift = air ? 0.14 : low ? 0 : Math.max(0, beat * s) * 0.2;
      box('#5e3322', s * u * 0.3 - u * 0.13, -u * (0.34 + lift), u * 0.26, u * 0.34, u * 0.1);
      if (run.boots > 0) { box('#ffb01f', s * u * 0.3 - u * 0.17, -u * (0.3 + lift), u * 0.34, u * 0.32, u * 0.08); box('#1746a2', s * u * 0.3 - u * 0.17, -u * (0.05 + lift), u * 0.34, u * 0.07); }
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
    if (run.shield) for (let i = 0; i < 10; i++) { ctx.strokeStyle = i % 2 ? '#fff' : '#ff5a2a'; ctx.lineWidth = u * 0.17; ctx.beginPath(); ctx.ellipse(0, top + u * 0.62 * sq, u * 0.68, u * 0.2, 0, (i * Math.PI) / 5, ((i + 1.05) * Math.PI) / 5); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
