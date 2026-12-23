import './style.css';
import { mountBlocos } from './blocos/ui';
import { GAMES, type GameInfo, type Session } from './catalog';
import { draw } from './corrida/art';
import { newRun } from './corrida/engine';
import { mountCorrida } from './corrida/ui';
import { bindSoundButtons, sfx, soundButtons, startMusic, stopMusic, unlockSound } from './sound';
import { DEPOSIT_LIMIT, ENTRIES, brl, prizeFor, settle } from './wallet';

interface State {
  phase: 'home' | 'play' | 'result';
  game: GameInfo['id'];
  paid: boolean; // false = treino
  entry: number;
  goal: number; // posição na lista de metas do jogo
  balance: number;
  seed: string;
  score: number;
  payout: number;
}
declare global {
  interface Window { claude?: { hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void } } }
}

const KEY = 'ladrilho.v2';
const MOUNT = { blocos: mountBlocos, corrida: mountCorrida };
const $app = document.getElementById('app')!;
const $live = document.getElementById('live')!;
const s: State = { phase: 'home', game: 'corrida', paid: true, entry: 100, goal: 0, balance: DEPOSIT_LIMIT, seed: '', score: 0, payout: 0 };
let session: Session | null = null;

const info = () => GAMES.find((g) => g.id === s.game)!;
const goal = () => info().goals[s.goal];
const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);
const newSeed = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(8))].map((n) => a[n % 32]).join('');
};

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ balance: s.balance, entry: s.entry, goal: s.goal, game: s.game })); } catch { /* sem armazenamento */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Number.isInteger(d?.balance) && d.balance >= 0) s.balance = d.balance;
    if (GAMES.some((g) => g.id === d?.game)) s.game = d.game;
    if (goal() && info().goals[d?.goal]) s.goal = d.goal;
    if (ENTRIES.includes(d?.entry)) s.entry = d.entry;
  } catch { /* começa do zero */ }
}

function render(saved?: unknown) {
  session?.stop();
  stopMusic();
  session = null;
  document.body.className = `${s.game} ${s.phase}`;
  if (s.phase === 'home') home();
  else if (s.phase === 'result') result();
  else {
    startMusic(s.game);
    session = MOUNT[s.game]($app, {
      seed: s.seed, goal: goal().points, saved,
      say: (text) => { $live.textContent = text; },
      onEnd,
    });
  }
}

function home() {
  const tiles = '1100223311042233500422065554400615544666';
  const poor = s.balance < s.entry;
  $app.innerHTML = `
    <div class="row"><h1>Fliperama</h1><div class="stat">Saldo fictício<b>${brl(s.balance)}</b></div></div>
    <div class="games" role="group" aria-label="Jogo">${GAMES.map((g) => `<button data-game="${g.id}" aria-pressed="${g.id === s.game}">
      ${g.id === 'corrida' ? '<canvas id="cover-art"></canvas>' : `<span class="hero">${[...tiles].map((c) => `<i${c === '0' ? '' : ` class="tile t${c}"`}></i>`).join('')}</span>`}
      <b>${g.name}</b></button>`).join('')}</div>
    <section class="panel">
      <p>${info().how}</p>
      <div class="entries" role="group" aria-label="Valor da entrada">${ENTRIES.map((e) =>
        `<button data-e="${e}" aria-pressed="${e === s.entry}">${brl(e)}</button>`).join('')}</div>
      <div class="entries" role="group" aria-label="Meta">${info().goals.map((g, i) =>
        `<button data-g="${i}" aria-pressed="${i === s.goal}">${g.points} ${info().unit}<small>recebe ${brl(prizeFor(s.entry, g))}</small></button>`).join('')}</div>
      <button class="big" id="go" ${poor ? 'disabled' : ''}>${poor ? 'Saldo insuficiente' : `Jogar por ${goal().points} ${info().unit}`}</button>
      <div class="two"><button class="plain" id="practice">Treinar grátis</button>
      <button class="plain" id="deposit">Depositar ${brl(DEPOSIT_LIMIT)}</button></div>
      ${soundButtons()}
      <p class="small">Se não bater a meta, perde a entrada. Protótipo com créditos fictícios: nenhum valor é cobrado ou pago. O treino tem a mesma dificuldade.</p>
    </section>`;
  const pick = (name: string, fn: (v: string) => void) => document.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) =>
    b.addEventListener('click', () => {
      fn(b.dataset[name]!); unlockSound(); sfx.tap(); save(); render();
      document.querySelector<HTMLElement>(`[data-${name}="${b.dataset[name]}"]`)?.focus({ preventScroll: true });
    }));
  pick('game', (v) => { s.game = v as GameInfo['id']; });
  pick('e', (v) => { s.entry = Number(v); });
  pick('g', (v) => { s.goal = Number(v); });
  on('deposit', () => { s.balance += DEPOSIT_LIMIT; unlockSound(); sfx.tap(); save(); render(); });
  bindSoundButtons();
  on('go', () => begin(true));
  on('practice', () => begin(false));
  const c = document.getElementById('cover-art') as HTMLCanvasElement;
  c.width = 360; c.height = 300;
  draw(c.getContext('2d')!, 360, 300, { ...newRun('CAPA'), z: 26 }, 0, 0);
}

function begin(paid: boolean) {
  unlockSound();
  if (paid) {
    if (s.balance < s.entry) return;
    s.balance -= s.entry;
    save();
  }
  Object.assign(s, { paid, seed: newSeed(), phase: 'play' });
  render();
}

function onEnd(score: number) {
  if (s.phase !== 'play') return;
  s.score = score;
  s.payout = s.paid ? settle(s.entry, goal(), score) : 0;
  s.balance += s.payout;
  s.phase = 'result';
  save();
  render();
  // Só a meta batida é comemorada; a derrota tem um som neutro.
  if (score >= goal().points) { sfx.win(); confetti(); } else sfx.end();
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.innerHTML = Array.from({ length: 46 }, (_, i) =>
    `<i class="t${(i % 6) + 1}" style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.5}s;--r:${Math.round(Math.random() * 720 - 360)}deg;--x:${Math.round(Math.random() * 120 - 60)}px"></i>`).join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
}

function result() {
  const g = goal(), won = s.score >= g.points, unit = info().unit;
  $app.innerHTML = `<section class="panel">
      <h2>${won ? 'Meta batida' : 'Não bateu a meta'}</h2>
      <div class="score"><div class="${won ? 'win' : ''}">${unit === 'moedas' ? 'Suas' : 'Seus'} ${unit}<b>${s.score}</b></div><div>Meta<b>${g.points}</b></div></div>
      ${s.paid ? `<dl>
        <div><dt>Entrada paga</dt><dd>${brl(s.entry)}</dd></div>
        <div><dt>Prêmio recebido</dt><dd>${brl(s.payout)}</dd></div>
        <div><dt>Saldo fictício</dt><dd>${brl(s.balance)}</dd></div>
      </dl>` : '<p>Treino: nada foi cobrado.</p>'}
      <button class="big" id="home">Voltar ao início</button>
      <button class="plain" id="again" ${s.paid && s.balance < s.entry ? 'disabled' : ''}>${s.paid ? `Jogar de novo por ${brl(s.entry)}` : 'Treinar de novo'}</button>
      <p class="small">Código da partida: ${s.seed}. Créditos fictícios.</p></section>`;
  on('home', () => { s.phase = 'home'; render(); });
  on('again', () => begin(s.paid));
}

function boot(data: unknown) {
  load();
  const d = data as { state?: State; saved?: unknown } | undefined;
  if (d?.state && GAMES.some((g) => g.id === d.state!.game)) Object.assign(s, d.state);
  render(d?.saved);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ state: s, saved: session?.save() }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
