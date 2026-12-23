import './style.css';
import { MATCH_MS, SIZE, canPlace, fullLines, hasMove, newGame, play, replay, type Game, type Shape } from './engine';
import { DEPOSIT_LIMIT, ENTRIES, GOALS, brl, prizeFor, settle } from './wallet';

type Phase = 'home' | 'play' | 'result';
interface State {
  phase: Phase;
  paid: boolean; // false = treino
  entry: number;
  goal: number; // posição em GOALS
  balance: number;
  seed: string;
  game: Game | null;
  elapsed: number;
  score: number;
  payout: number;
}
declare global {
  interface Window { claude?: { hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void } } }
}

const KEY = 'ladrilho.v2';
const $app = document.getElementById('app')!;
const $live = document.getElementById('live')!;
const fresh = (): State => ({
  phase: 'home', paid: true, entry: 100, goal: 0, balance: DEPOSIT_LIMIT,
  seed: '', game: null, elapsed: 0, score: 0, payout: 0,
});
let s: State = fresh();
let tick = 0;
let since = 0; // instante em que o relógio voltou a andar
let selected: number | null = null;
let cellPx = 40;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ balance: s.balance, entry: s.entry, goal: s.goal })); } catch { /* sem armazenamento */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Number.isInteger(d?.balance) && d.balance >= 0) s.balance = d.balance;
    if (GOALS[d?.goal]) s.goal = d.goal;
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
  ({ home, play: playing, result })[s.phase]();
}

function home() {
  const art = '1100223311042233500422065554400615544666';
  const goal = GOALS[s.goal];
  $app.innerHTML = `
    <div class="row"><h1>Ladrilho</h1><div class="stat">Saldo fictício<b>${brl(s.balance)}</b></div></div>
    <div class="hero" aria-hidden="true">${[...art].map((c) => `<i${c === '0' ? '' : ` class="tile t${c}"`}></i>`).join('')}</div>
    <section class="panel">
      <p>Encaixe as peças e complete linhas. Bata a meta em 2 minutos e receba o prêmio. Se não bater, perde a entrada.</p>
      <div class="entries" role="group" aria-label="Valor da entrada">${ENTRIES.map((e) =>
        `<button data-e="${e}" aria-pressed="${e === s.entry}">${brl(e)}</button>`).join('')}</div>
      <div class="entries" role="group" aria-label="Meta de pontos">${GOALS.map((g, i) =>
        `<button data-g="${i}" aria-pressed="${i === s.goal}">${g.points} pontos<small>recebe ${brl(prizeFor(s.entry, g))}</small></button>`).join('')}</div>
      <button class="big" id="go" ${s.balance < s.entry ? 'disabled' : ''}>${s.balance < s.entry ? 'Saldo insuficiente' : `Jogar por ${goal.points} pontos`}</button>
      <div class="two"><button class="plain" id="practice">Treinar grátis</button>
      <button class="plain" id="deposit">Depositar ${brl(DEPOSIT_LIMIT)}</button></div>
      <p class="small">Protótipo com créditos fictícios. Nenhum valor é cobrado ou pago. O treino usa as mesmas regras e a mesma dificuldade.</p>
    </section>`;
  document.querySelectorAll<HTMLButtonElement>('[data-e]').forEach((b) =>
    b.addEventListener('click', () => { s.entry = Number(b.dataset.e); save(); render(); }));
  document.querySelectorAll<HTMLButtonElement>('[data-g]').forEach((b) =>
    b.addEventListener('click', () => { s.goal = Number(b.dataset.g); save(); render(); }));
  on('deposit', () => { s.balance += DEPOSIT_LIMIT; save(); render(); });
  on('go', () => begin(true));
  on('practice', () => begin(false));
}

function begin(paid: boolean) {
  if (paid) {
    if (s.balance < s.entry) return;
    s.balance -= s.entry;
    save();
  }
  s.paid = paid;
  s.seed = newSeed();
  start();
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
    <div class="row"><div class="stat">Meta ${GOALS[s.goal].points}<b id="score">${g.score}</b></div>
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
  if (s.game.score >= GOALS[s.goal].points || !hasMove(s.game)) finish();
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
  s.score = replay(s.seed, s.game!.moves)?.score ?? 0;
  s.payout = s.paid ? settle(s.entry, GOALS[s.goal], s.score) : 0;
  s.balance += s.payout;
  save();
  s.phase = 'result';
  render();
}

function result() {
  const goal = GOALS[s.goal];
  const won = s.score >= goal.points;
  const short = s.balance < s.entry;
  $app.innerHTML = `<section class="panel">
      <h2>${won ? 'Meta batida' : 'Não bateu a meta'}</h2>
      <div class="score"><div class="${won ? 'win' : ''}">Seus pontos<b>${s.score}</b></div><div>Meta<b>${goal.points}</b></div></div>
      ${s.paid ? `<dl>
        <div><dt>Entrada paga</dt><dd>${brl(s.entry)}</dd></div>
        <div><dt>Prêmio recebido</dt><dd>${brl(s.payout)}</dd></div>
        <div><dt>Saldo fictício</dt><dd>${brl(s.balance)}</dd></div>
      </dl>` : '<p>Treino: nada foi cobrado.</p>'}
      <button class="big" id="home">Voltar ao início</button>
      <button class="plain" id="again" ${s.paid && short ? 'disabled' : ''}>${s.paid ? `Jogar de novo por ${brl(s.entry)}` : 'Treinar de novo'}</button>
      <p class="small">Código das peças: ${s.seed}. Créditos fictícios.</p></section>`;
  on('home', () => { s.phase = 'home'; render(); });
  on('again', () => begin(s.paid));
}

addEventListener('resize', () => {
  const c = document.querySelector('.cell');
  if (c) cellPx = c.getBoundingClientRect().width + 3;
});

// ---------- início ----------
function boot(data: unknown) {
  load();
  if (data && typeof data === 'object' && 'phase' in data && 'balance' in data) s = { ...fresh(), ...(data as State) };
  since = performance.now();
  render();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...s, elapsed: s.phase === 'play' ? now() : s.elapsed }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
