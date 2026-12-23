import './style.css';
import { MATCH_MS, SIZE, canPlace, fullLines, hasMove, newGame, play, replay, type Game, type Shape } from './engine';
import { DEPOSIT_LIMIT, ENTRIES, brl, settle, type Settlement } from './wallet';

type Phase = 'home' | 'ready' | 'play' | 'result';
interface State {
  phase: Phase;
  mode: 'duel' | 'practice';
  entry: number;
  wallets: [number, number];
  player: 0 | 1;
  seed: string;
  game: Game | null;
  elapsed: number;
  scores: number[];
  settlement: Settlement | null;
}
declare global {
  interface Window { claude?: { hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void } } }
}

const KEY = 'ladrilho.v1';
const $app = document.getElementById('app')!;
const $live = document.getElementById('live')!;
const fresh = (): State => ({
  phase: 'home', mode: 'duel', entry: 100, wallets: [DEPOSIT_LIMIT, DEPOSIT_LIMIT],
  player: 0, seed: '', game: null, elapsed: 0, scores: [], settlement: null,
});
let s: State = fresh();
let tick = 0;
let since = 0; // instante em que o relógio voltou a andar
let selected: number | null = null;
let cellPx = 40;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ wallets: s.wallets, entry: s.entry })); } catch { /* sem armazenamento */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(d?.wallets) && d.wallets.length === 2 && d.wallets.every((n: unknown) => Number.isInteger(n) && (n as number) >= 0)) s.wallets = d.wallets;
    if (ENTRIES.includes(d?.entry)) s.entry = d.entry;
  } catch { /* começa do zero */ }
}

const newSeed = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(8))].map((n) => a[n % 32]).join('');
};
const now = () => Math.min(MATCH_MS, Math.floor(s.elapsed + performance.now() - since));
const pieceHtml = (shape: Shape, px: number) => {
  const h = Math.max(...shape.cells.map((c) => c[0])) + 1, w = Math.max(...shape.cells.map((c) => c[1])) + 1;
  return `<span class="piece" style="grid-template:repeat(${h},${px}px)/repeat(${w},${px}px)">${shape.cells
    .map(([r, c]) => `<i class="tile t${shape.color}" style="grid-area:${r + 1}/${c + 1}"></i>`).join('')}</span>`;
};
const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);

// ---------- telas ----------
function render() {
  cancelAnimationFrame(tick);
  ({ home, ready, play: playing, result })[s.phase]();
}

function home() {
  const art = '1100223311042233500422065554400615544666';
  const poor = s.wallets.some((w) => w < s.entry);
  const example = settle(s.entry, [1, 0]);
  $app.innerHTML = `
    <h1>Ladrilho</h1>
    <div class="hero" aria-hidden="true">${[...art].map((c) => `<i${c === '0' ? '' : ` class="tile t${c}"`}></i>`).join('')}</div>
    <section class="panel">
      <p>Encaixe as peças e complete linhas. Os dois jogam com as mesmas peças, 2 minutos cada. Quem pontuar mais leva.</p>
      <div class="entries" role="group" aria-label="Valor da entrada">${ENTRIES.map((e) =>
        `<button data-e="${e}" aria-pressed="${e === s.entry}">${brl(e)}</button>`).join('')}</div>
      <dl>
        <div><dt>Prêmio de quem vencer</dt><dd>${brl(example.pot - example.fee)}</dd></div>
        <div><dt>Taxa da plataforma</dt><dd>${brl(example.fee)}</dd></div>
        <div><dt>Saldo do jogador 1</dt><dd>${brl(s.wallets[0])}</dd></div>
        <div><dt>Saldo do jogador 2</dt><dd>${brl(s.wallets[1])}</dd></div>
      </dl>
      <button class="big" id="duel" ${poor ? 'disabled' : ''}>Começar duelo</button>
      ${s.wallets.some((w) => w < DEPOSIT_LIMIT) ? `<button class="plain" id="fill">Completar saldos até ${brl(DEPOSIT_LIMIT)}</button>` : ''}
      <button class="plain" id="practice">Treinar sem entrada</button>
      <p class="small">Protótipo com créditos fictícios. Nenhum valor é cobrado ou pago.</p>
    </section>`;
  document.querySelectorAll<HTMLButtonElement>('[data-e]').forEach((b) =>
    b.addEventListener('click', () => { s.entry = Number(b.dataset.e); save(); render(); }));
  on('fill', () => { s.wallets = s.wallets.map((w) => Math.max(w, DEPOSIT_LIMIT)) as [number, number]; save(); render(); });
  on('duel', () => {
    s.wallets = [s.wallets[0] - s.entry, s.wallets[1] - s.entry];
    save();
    Object.assign(s, { mode: 'duel', seed: newSeed(), player: 0, scores: [], settlement: null, phase: 'ready' });
    render();
  });
  on('practice', () => {
    Object.assign(s, { mode: 'practice', seed: newSeed(), player: 0, scores: [], settlement: null });
    start();
  });
}

function ready() {
  $app.innerHTML = `<section class="panel">
    <h2>${s.player === 0 ? 'Jogador 1, sua vez' : 'Passe o celular para o jogador 2'}</h2>
    <p>${s.player === 0 ? 'O relógio começa quando você tocar no botão.'
      : 'As peças serão as mesmas, na mesma ordem. A pontuação do jogador 1 aparece só no final.'}</p>
    <button class="big" id="go">Estou pronto</button></section>`;
  on('go', start);
}

function start() {
  s.game = newGame(s.seed);
  s.elapsed = 0;
  s.phase = 'play';
  selected = null;
  since = performance.now();
  render();
}

function playing() {
  const g = s.game!;
  $app.innerHTML = `
    <div class="row"><div class="stat">Pontos<b id="score">${g.score}</b></div>
      <button class="ghost" id="quit">Encerrar</button>
      <div class="stat" id="clock">Tempo<b id="time"></b></div></div>
    <div class="bar"><i id="bar"></i></div>
    <div class="board" id="board" role="group" aria-label="Tabuleiro 8 por 8">${g.board.map((_, i) =>
      `<button class="cell" data-i="${i}" aria-label="Linha ${Math.floor(i / SIZE) + 1}, coluna ${(i % SIZE) + 1}"></button>`).join('')}</div>
    <div class="tray" id="tray">${[0, 1, 2].map((n) => `<button class="slot" data-n="${n}"></button>`).join('')}</div>`;
  cellPx = document.querySelector('.cell')!.getBoundingClientRect().width + 3;
  document.querySelectorAll<HTMLElement>('.cell').forEach((c) => c.addEventListener('click', () => {
    if (selected !== null) tapPlace(Number(c.dataset.i));
  }));
  document.querySelectorAll<HTMLElement>('.slot').forEach(bindDrag);
  on('quit', () => { // pede um segundo toque para não encerrar sem querer
    const b = document.getElementById('quit')!;
    if (b.dataset.sure) { finish(); return; }
    b.dataset.sure = '1';
    b.textContent = 'Encerrar mesmo?';
    setTimeout(() => { delete b.dataset.sure; b.textContent = 'Encerrar'; }, 2500);
  });
  paint();
  loop();
}

function paint(cleared: number[] = []) {
  const g = s.game!;
  document.querySelectorAll<HTMLElement>('.cell').forEach((c, i) => {
    c.className = `cell${g.board[i] ? ` tile t${g.board[i]}` : ''}${cleared.includes(i) ? ' pop' : ''}`;
  });
  document.querySelectorAll<HTMLButtonElement>('.slot').forEach((b, n) => {
    const shape = g.hand[n];
    const fits = !!shape && g.board.some((_, i) => canPlace(g.board, shape, Math.floor(i / SIZE), i % SIZE));
    b.innerHTML = shape ? pieceHtml(shape, 19) : '';
    b.disabled = !shape;
    b.className = `slot${shape && !fits ? ' off' : ''}`;
    b.setAttribute('aria-pressed', String(selected === n));
    b.setAttribute('aria-label', shape ? `Peça ${n + 1}, ${shape.cells.length} casas${fits ? '' : ', não cabe agora'}` : 'Peça já usada');
  });
  document.getElementById('score')!.textContent = String(g.score);
}

function loop() {
  const left = MATCH_MS - now();
  const sec = Math.ceil(left / 1000);
  document.getElementById('time')!.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  document.getElementById('bar')!.style.transform = `scaleX(${left / MATCH_MS})`;
  document.getElementById('clock')!.classList.toggle('hurry', sec <= 15);
  if (left <= 0) finish(); else tick = requestAnimationFrame(loop);
}

function place(slot: number, row: number, col: number): boolean {
  const done = play(s.game!, { slot, row, col, t: now() });
  if (!done) return false;
  s.game = done.game;
  selected = null;
  paint(done.cleared);
  $live.textContent = `${done.gained} pontos. Total ${done.game.score}.`;
  if (!hasMove(s.game)) finish();
  return true;
}

// Toque na peça e depois na casa: a casa recebe o primeiro bloco da peça.
function tapPlace(i: number) {
  const shape = s.game!.hand[selected!];
  if (!shape) return;
  const [r, c] = shape.cells[0];
  if (!place(selected!, Math.floor(i / SIZE) - r, (i % SIZE) - c)) $live.textContent = 'A peça não cabe nessa casa.';
}

function bindDrag(slot: HTMLElement) {
  const n = Number(slot.dataset.n);
  let suppress = false;
  slot.addEventListener('click', () => {
    if (suppress) { suppress = false; return; }
    if (!s.game!.hand[n]) return;
    selected = selected === n ? null : n;
    paint();
  });
  slot.addEventListener('pointerdown', (down) => {
    const shape = s.game?.hand[n];
    if (!shape || down.button !== 0) return;
    suppress = false;
    slot.setPointerCapture(down.pointerId);
    const h = Math.max(...shape.cells.map((c) => c[0])) + 1, w = Math.max(...shape.cells.map((c) => c[1])) + 1;
    const lift = down.pointerType === 'mouse' ? 0 : 60; // o dedo não cobre a peça
    let ghost: HTMLElement | null = null;
    let target: [number, number] | null = null;
    const move = (e: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
        ghost = document.createElement('div');
        ghost.className = 'drag';
        ghost.innerHTML = pieceHtml(shape, cellPx - 3);
        (ghost.firstElementChild as HTMLElement).style.gap = '3px';
        document.body.append(ghost);
        slot.classList.add('off');
      }
      const x = e.clientX - (w * cellPx) / 2, y = e.clientY - lift - (h * cellPx) / 2;
      ghost.style.transform = `translate(${x}px,${y}px)`;
      const first = document.querySelector('.cell')!.getBoundingClientRect();
      const row = Math.round((y - first.top) / cellPx), col = Math.round((x - first.left) / cellPx);
      target = canPlace(s.game!.board, shape, row, col) ? [row, col] : null;
      aim(shape, target);
    };
    const stop = (e: PointerEvent) => {
      slot.removeEventListener('pointermove', move);
      slot.removeEventListener('pointerup', stop);
      slot.removeEventListener('pointercancel', stop);
      if (!ghost) return;
      ghost.remove();
      suppress = true;
      setTimeout(() => { suppress = false; }, 0);
      if (s.phase !== 'play') return;
      if (e.type !== 'pointerup' || !target || !place(n, ...target)) paint();
    };
    slot.addEventListener('pointermove', move);
    slot.addEventListener('pointerup', stop);
    slot.addEventListener('pointercancel', stop);
  });
}

function aim(shape: Shape, target: [number, number] | null) {
  const cells = document.querySelectorAll('.cell');
  cells.forEach((c) => c.classList.remove('aim'));
  if (!target) return;
  const next = [...s.game!.board];
  const mine = shape.cells.map(([r, c]) => (target[0] + r) * SIZE + target[1] + c);
  for (const i of mine) next[i] = shape.color;
  for (const i of [...mine, ...fullLines(next).flat()]) cells[i].classList.add('aim');
}

function finish() {
  if (s.phase !== 'play') return;
  cancelAnimationFrame(tick);
  document.querySelectorAll('.drag').forEach((d) => d.remove());
  // A pontuação que vale é a refeita a partir das jogadas, como um servidor faria.
  s.scores.push(replay(s.seed, s.game!.moves)?.score ?? 0);
  if (s.mode === 'duel' && s.player === 0) {
    s.player = 1;
    s.phase = 'ready';
  } else {
    if (s.mode === 'duel') {
      s.settlement = settle(s.entry, [s.scores[0], s.scores[1]]);
      s.wallets = [s.wallets[0] + s.settlement.payouts[0], s.wallets[1] + s.settlement.payouts[1]];
      save();
    }
    s.phase = 'result';
  }
  render();
}

function result() {
  const r = s.settlement;
  $app.innerHTML = r ? `<section class="panel">
      <h2>${r.winner === null ? 'Empate' : `Jogador ${r.winner + 1} venceu`}</h2>
      <div class="score">${s.scores.map((n, i) => `<div class="${r.winner === i ? 'win' : ''}">Jogador ${i + 1}<b>${n}</b></div>`).join('')}</div>
      <dl>
        <div><dt>Entradas somadas</dt><dd>${brl(r.pot)}</dd></div>
        <div><dt>Taxa da plataforma</dt><dd>${brl(r.fee)}</dd></div>
        <div><dt>${r.winner === null ? 'Devolvido a cada um' : 'Prêmio'}</dt><dd>${brl(Math.max(...r.payouts))}</dd></div>
      </dl>
      <button class="big" id="home">Voltar ao início</button>
      <p class="small">Código das peças: ${s.seed}. Créditos fictícios.</p></section>`
    : `<section class="panel"><h2>Fim do treino</h2><div class="score" style="grid-template-columns:1fr"><div class="win">Pontos<b>${s.scores[0]}</b></div></div>
      <button class="big" id="again">Treinar de novo</button><button class="plain" id="home">Voltar ao início</button></section>`;
  on('home', () => { s.phase = 'home'; render(); });
  on('again', () => { s.seed = newSeed(); s.scores = []; start(); });
}

addEventListener('resize', () => {
  const c = document.querySelector('.cell');
  if (c) cellPx = c.getBoundingClientRect().width + 3;
});

// ---------- início ----------
function boot(data: unknown) {
  load();
  if (data && typeof data === 'object' && 'phase' in data) s = { ...fresh(), ...(data as State) };
  since = performance.now();
  render();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...s, elapsed: s.phase === 'play' ? now() : s.elapsed }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
