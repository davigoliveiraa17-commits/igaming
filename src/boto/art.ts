// Desenho do rio, das bolhas e do boto em canvas 2D. Só lê o estado.
import type { Spark } from '../arcade';
import { LINE, ROW_H, SHOOT, WIDTH, bubbles, colsIn, missLimit, xOf, yOf, type Cell, type River } from './engine';

export interface Pop { x: number; y: number; color: number; at: number; fall: boolean }
interface Look {
  top?: number; // topo mostrado, com fração enquanto a fileira desce
  ball?: { x: number; y: number }; sparks?: Spark[]; pops?: Pop[]; bump?: { cell: Cell; at: number };
  aim?: { dx: number; dy: number; path?: { x: number; y: number }[]; at?: Cell }; blow?: number; cover?: boolean;
}
// cor, sombra, brilho; cada cor também tem um sinal próprio
export const TINTS = [['', '', ''], ['#ffc928', '#d98a00', '#fff0b0'], ['#f4465a', '#a81434', '#ffb3b8'], ['#37c978', '#128048', '#b5f5cf'], ['#8f5cf0', '#5428ad', '#dac6ff'], ['#f1f5ff', '#94a6cf', '#ffffff']];
export const HUD = 2.4; // espaço do placar, em bolhas

/** Escala e origem do rio na tela; a tela usa a mesma conta para saber onde o dedo está. */
export function frame(W: number, H: number, cover = false) {
  const u = cover ? Math.min(W, H * 1.2) / WIDTH : Math.min(W / WIDTH, H / (HUD + SHOOT.y + 2.1));
  return { u, x0: (W - u * WIDTH) / 2, y0: cover ? H - u * (SHOOT.y + 2.1) : Math.min(u * HUD, H - u * (SHOOT.y + 2.1)) };
}

export function drawRiver(ctx: CanvasRenderingContext2D, W: number, H: number, r: River, time: number, look: Look = {}) {
  const { top = r.top, ball, sparks = [], pops = [], bump, aim, blow = 0, cover = false } = look;
  const { u, x0, y0 } = frame(W, H, cover), X = (x: number) => x0 + x * u, Y = (y: number) => y0 + y * u;
  const oval = (color: string, x: number, y: number, rx: number, ry: number, rot = 0) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, 7); ctx.fill();
  };

  // água, luz e peixes ao fundo
  const water = ctx.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, '#35b7c9'); water.addColorStop(0.5, '#1c6fa6'); water.addColorStop(1, '#173a78');
  ctx.fillStyle = water; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgb(210 255 250 / .1)';
  for (let i = 0; i < 4; i++) {
    const x = W * (0.1 + i * 0.28) + Math.sin(time * 0.4 + i) * u * 0.4;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + W * 0.13, 0); ctx.lineTo(x - W * 0.04, H); ctx.lineTo(x - W * 0.26, H); ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    const dir = i % 2 ? 1 : -1, s = u * (0.3 + (i % 3) * 0.1), span = W + s * 8;
    const x = (((i * 0.37 * span + time * dir * u * 0.35) % span) + span) % span - s * 4, y = Y(SHOOT.y - 3.8 + ((i * 1.7) % 4));
    oval('rgb(12 46 98 / .45)', x, y, s, s * 0.45);
    ctx.beginPath(); ctx.moveTo(x - dir * s * 0.8, y); ctx.lineTo(x - dir * s * 1.6, y - s * 0.45); ctx.lineTo(x - dir * s * 1.6, y + s * 0.45); ctx.fill();
  }
  // leito do rio e plantas
  const bed = Y(SHOOT.y + 2.2);
  for (let i = 0; i < 16; i++) {
    const x = (i / 15) * W, tall = u * (1 + ((i * 7) % 5) * 0.38), side = Math.abs(x - W / 2) / (W / 2);
    if (side < 0.42) continue;
    ctx.strokeStyle = i % 2 ? '#15806f' : '#1c9a78'; ctx.lineWidth = u * 0.17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + Math.sin(time + i) * u * 0.25, bed - tall * 0.5, x + Math.sin(time * 1.1 + i) * u * 0.55, bed - tall); ctx.stroke();
  }
  if (!cover) {
    // limite do perigo
    ctx.strokeStyle = 'rgb(255 255 255 / .45)'; ctx.lineWidth = 2; ctx.setLineDash([u * 0.28, u * 0.24]);
    ctx.beginPath(); ctx.moveTo(X(0), Y(LINE * ROW_H + 0.07)); ctx.lineTo(X(WIDTH), Y(LINE * ROW_H + 0.07)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const b of bubbles(r)) {
    let x = X(xOf(b)), y = Y(yOf(b.row, top));
    if (y < -u || y > H + u) continue;
    if (bump && time - bump.at < 0.22) { // as vizinhas cedem um pouco com a batida
      const dx = xOf(b) - xOf(bump.cell), dy = (bump.cell.row - b.row) * ROW_H, d = Math.hypot(dx, dy), q = (time - bump.at) / 0.22;
      if (d > 0 && d < 2.3) { const k = Math.sin(q * Math.PI) * 0.12 * (2.4 - d) * u; x += (dx / d) * k; y += (dy / d) * k; }
    }
    bubble(x, y, u * 0.5, b.color);
  }
  // vitórias-régias na superfície, por cima da primeira fileira
  if (!cover) {
    ctx.fillStyle = '#0f7f8f'; ctx.fillRect(0, 0, W, Y(0) - u * 0.1);
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * (W / 6), y = Y(-0.12) + Math.sin(time * 1.3 + i) * 1.5;
      oval('#0f5f45', x, y + 3, W / 10.5, u * 0.2); oval('#2fa866', x, y, W / 10.5, u * 0.18);
    }
  }

  if (aim?.path && aim.at) {
    ctx.fillStyle = 'rgb(255 255 255 / .85)';
    let along = (time * 1.4) % 0.55 - 0.55;
    for (let i = 1; i < aim.path.length; i++) {
      const p = aim.path[i]; along += 0.15;
      if (along >= 0.55) { along -= 0.55; if (i > 5) { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), u * 0.075, 0, 7); ctx.fill(); } }
    }
    ctx.strokeStyle = TINTS[r.hold[0]][0]; ctx.lineWidth = Math.max(2, u * 0.08);
    ctx.beginPath(); ctx.arc(X(xOf(aim.at)), Y(yOf(aim.at.row, top)), u * 0.43, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgb(255 255 255 / .22)'; ctx.fill();
  }

  boto();
  ctx.fillStyle = '#0f2b5c'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, bed + u * 0.3);
  ctx.quadraticCurveTo(W * 0.25, bed - u * 0.15, W / 2, bed + u * 0.4); ctx.quadraticCurveTo(W * 0.78, bed + u * 0.8, W, bed + u * 0.1); ctx.lineTo(W, H); ctx.fill();
  for (let i = 0; i < 9; i++) oval(i % 2 ? '#1a3d78' : '#16356b', W * ((i * 0.29 + 0.06) % 1), bed + u * (0.75 + (i % 3) * 0.75), u * (0.3 + (i % 4) * 0.13), u * (0.16 + (i % 4) * 0.06)); // pedras
  if (!cover) spare();
  if (ball) bubble(X(ball.x), Y(ball.y), u * 0.5, r.ball?.color ?? 1);
  for (const p of pops) {
    const q = time - p.at;
    if (q < 0) { bubble(X(p.x), Y(p.y), u * 0.5, p.color); continue; }
    if (p.fall) { // solta e desce girando
      if (q < 0.75) { ctx.globalAlpha = 1 - q / 0.75; bubble(X(p.x + Math.sin(p.x * 9) * q), Y(p.y - q * 1.5 + q * q * 17), u * 0.5, p.color); }
    } else if (q < 0.26) {
      const k = q / 0.26;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = TINTS[p.color][2]; ctx.lineWidth = u * 0.13 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), u * (0.45 + k * 0.4), 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const p of sparks) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); oval(p.color, X(p.x), Y(-p.y), u * 0.09, u * 0.09); }
  ctx.globalAlpha = 1;

  function bubble(x: number, y: number, s: number, color: number) {
    const [main, dark, light] = TINTS[color];
    oval(dark, x, y, s * 0.96, s * 0.96); oval(main, x - s * 0.03, y - s * 0.06, s * 0.88, s * 0.87);
    ctx.fillStyle = dark; ctx.beginPath(); // sinal de cada cor
    const m = s * 0.4, cy = y + s * 0.06;
    if (color === 1) for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, d = i % 2 ? m * 0.6 : m * 1.15; ctx.lineTo(x + Math.cos(a) * d, cy + Math.sin(a) * d); }
    else if (color === 2) { ctx.moveTo(x, cy + m); ctx.bezierCurveTo(x - m * 1.9, cy - m * 0.2, x - m * 0.7, cy - m * 1.3, x, cy - m * 0.35); ctx.bezierCurveTo(x + m * 0.7, cy - m * 1.3, x + m * 1.9, cy - m * 0.2, x, cy + m); }
    else if (color === 3) { ctx.moveTo(x - m, cy + m); ctx.quadraticCurveTo(x - m * 1.1, cy - m, x + m, cy - m); ctx.quadraticCurveTo(x + m * 1.1, cy + m, x - m, cy + m); }
    else if (color === 4) { ctx.moveTo(x, cy - m * 1.15); ctx.lineTo(x + m, cy); ctx.lineTo(x, cy + m * 1.15); ctx.lineTo(x - m, cy); }
    else { ctx.arc(x, cy, m * 0.95, 0, Math.PI * 2); ctx.moveTo(x + m * 0.45, cy); ctx.arc(x, cy, m * 0.45, 0, Math.PI * 2, true); }
    ctx.fill();
    oval(light, x - s * 0.36, y - s * 0.5, s * 0.24, s * 0.13, -0.6); oval(light, x + s * 0.5, y + s * 0.42, s * 0.08, s * 0.08);
  }
  /** O boto fica embaixo e aponta o bico para a mira. */
  function boto() {
    const x = X(SHOOT.x), y = Y(SHOOT.y), turn = aim ? Math.atan2(aim.dx, -aim.dy) : 0, puff = Math.sin(Math.min(1, blow) * Math.PI);
    ctx.save(); ctx.translate(x, y + u * 0.15 + (blow ? puff * u * 0.18 : Math.sin(time * 2) * u * 0.04));
    ctx.save(); ctx.translate(0, u * 1.75); // corpo, que some atrás do leito
    for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(-0.2 + Math.sin(time * 2.4) * 0.12); ctx.fillStyle = '#d9628f'; ctx.beginPath(); ctx.moveTo(u * 0.7, 0); ctx.quadraticCurveTo(u * 2, -u * 0.45, u * 2.2, u * 0.5); ctx.quadraticCurveTo(u * 1.3, u * 0.35, u * 0.7, u * 0.7); ctx.fill(); ctx.restore(); }
    oval('#f08bb0', 0, u * 0.9, u * 1.25, u * 1.6); oval('#ffd3e0', 0, u * 1.5, u * 0.75, u * 1.3);
    ctx.restore();
    ctx.translate(0, u * 1.4); ctx.rotate(turn * 0.5); ctx.translate(0, -u * 1.4);
    const w = u * (0.2 + puff * 0.1); // bico comprido
    ctx.fillStyle = '#e27aa2'; ctx.beginPath(); ctx.moveTo(-u * 0.42, u * 1.3); ctx.quadraticCurveTo(-u * 0.18, u, -w, u * 0.36); ctx.quadraticCurveTo(0, u * 0.24, w, u * 0.36); ctx.quadraticCurveTo(u * 0.18, u, u * 0.42, u * 1.3); ctx.fill();
    oval('#f79bbd', 0, u * 1.5, u * (0.92 + puff * 0.08), u * 0.66); oval('#ffb9d1', 0, u * 1.27, u * 0.42, u * 0.24);
    for (const s of [-1, 1]) {
      oval('#fff', s * u * 0.52, u * 1.4, u * 0.17, u * 0.19); oval('#2a1238', s * u * 0.52, u * 1.37, u * 0.1, u * 0.12); oval('#fff', s * u * 0.49, u * 1.33, u * 0.035, u * 0.035);
      oval('#f0668f', s * u * 0.62, u * 1.68, u * 0.13, u * 0.07);
    }
    ctx.restore();
    if (!r.ball || cover) bubble(x, y, u * 0.5 * (r.dead ? 0.8 : 1), r.hold[0]);
  }
  /** Próxima bolha e quantos sopros sem estourar faltam para descer uma fileira. */
  function spare() {
    const limit = missLimit(r.seed, r.tick), lx = X(SHOOT.x - 2.75);
    for (let i = 0; i < limit; i++) oval(i < limit - r.misses ? '#fff' : 'rgb(255 255 255 / .25)', lx + (i - (limit - 1) / 2) * u * 0.42, Y(SHOOT.y + 1), u * 0.14, u * 0.14);
    const nx = X(SHOOT.x + 2.75), ny = Y(SHOOT.y + 1);
    oval('rgb(255 255 255 / .18)', nx, ny, u * 0.62, u * 0.62); bubble(nx, ny, u * 0.4, r.hold[1]);
    ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.max(12, u * 0.34)}px 'Baloo 2', sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Trocar', nx, ny - u * 0.78); ctx.fillText('Sopros', lx, ny - u * 0.78);
  }
}
/** Partida parada para a capa: poucas fileiras, com uma falha no meio. */
export function posed(r: River): River {
  const cells = new Map(r.cells);
  for (let row = -1; row > -6; row--) for (let c = 0; c < colsIn(row); c++) if (Math.abs(c - 4.5) > 1.2 - row * 0.62) cells.set((row + 1000) * 16 + c, ((c >> 1) + Math.abs(row)) % 5 + 1);
  return { ...r, cells, hold: [2, 1] };
}
