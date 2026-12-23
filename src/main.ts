import './style.css';
import { accountPage, badge, bindAccount, rankCard } from './account';
import { DEMO, account, api } from './api';
import { authPage, bindAuth, setMode } from './auth';
import { mountBlocos } from './blocos/ui';
import { drawRiver, posed } from './boto/art';
import { newRiver } from './boto/engine';
import { mountBoto } from './boto/ui';
import { GAMES, type GameInfo, type Session } from './catalog';
import { draw } from './corrida/art';
import { newRun } from './corrida/engine';
import { mountCorrida } from './corrida/ui';
import { busy, click, each, esc, get, on, when } from './dom';
import { levelOf } from './hash';
import { bindMoney, forgetCharge, moneyPage, type Money } from './money';
import { drawSlide } from './pinguim/art';
import { newSlide } from './pinguim/engine';
import { mountPinguim } from './pinguim/ui';
import { drawTower } from './pitanga/art';
import { newFall } from './pitanga/engine';
import { mountPitanga } from './pitanga/ui';
import { rankOf } from './rank';
import { bindSoundButtons, sfx, soundButtons, startMusic, stopMusic, unlockSound } from './sound';
import type { Entry, FinishReply, Kind, StartReply } from './types';
import { ENTRIES, ENTRY_MIN, LEVEL_MAX, brl, levelFor, parseBrl, plain, prizeFor } from './wallet';

type GameId = GameInfo['id'];
interface State {
  phase: 'menu' | 'play' | 'sending' | 'result';
  game: GameId;
  paid: boolean; // false = treino
  entry: number; // em centavos; define o nível
  goal: number; // posição na lista de metas do jogo
  match: string; // número da partida no servidor
  seed: string;
  log: unknown; // jogadas, para o servidor refazer a partida
  score: number;
  payout: number;
  points: number;
}
declare global {
  interface Window { claude?: { hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void } } }
}

const KEY = 'fliperama.v4';
const MOUNT = { blocos: mountBlocos, corrida: mountCorrida, pinguim: mountPinguim, pitanga: mountPitanga, boto: mountBoto };
const $app = document.getElementById('app')!;
const $live = document.getElementById('live')!;
const s: State = { phase: 'menu', game: 'boto', paid: true, entry: 100, goal: 0, match: '', seed: '', log: null, score: 0, payout: 0, points: 0 };
let session: Session | null = null;
let filter: 'tudo' | 'partidas' | 'deposito' | 'saque' = 'tudo';
let genre = 'Todos';

const info = (id: GameId = s.game) => GAMES.find((g) => g.id === id)!;
const goal = () => info().goals[s.goal];
const balance = () => account.me?.balance ?? 0;
const KIND_LABEL: Record<Kind, string> = { deposito: 'Depósito de teste', saque: 'Saque de teste', entrada: 'Entrada', premio: 'Prêmio', estorno: 'Devolução' };
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ entry: s.entry })); } catch { /* sem armazenamento */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Number.isSafeInteger(d?.entry) && d.entry >= ENTRY_MIN) s.entry = d.entry;
  } catch { /* começa do zero */ }
}

// ---------- navegação ----------
const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PAGES = [
  { id: 'inicio', name: 'Início', icon: icon('M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10') },
  { id: 'jogos', name: 'Jogos', icon: icon('M7 8h10a5 5 0 0 1 5 6c-.4 3-3.500 4-5 2l-1-1H8l-1 1c-1.500 2-4.600 1-5-2a5 5 0 0 1 5-6ZM7 10.500v3M5.500 12h3M16 11h.01M18 13h.01') },
  { id: 'deposito', name: 'Depósito', icon: icon('M12 3v11m-4-4 4 4 4-4M4 16v4h16v-4') },
  { id: 'saque', name: 'Saque', icon: icon('M12 14V3M8 7l4-4 4 4M4 16v4h16v-4') },
  { id: 'extrato', name: 'Extrato', icon: icon('M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6M9 12h6') },
  { id: 'conta', name: 'Conta', icon: icon('M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c.5-4 3.500-6 8-6s7.500 2 8 6') },
];
type View = { page: string; game?: GameId };
function view(): View {
  const h = location.hash.slice(1);
  const g = GAMES.find((x) => h === `jogo-${x.id}`);
  if (g) return { page: 'jogo', game: g.id };
  if (h === 'entrar' && !account.me) return { page: 'entrar' };
  return { page: PAGES.some((p) => p.id === h) ? h : 'inicio' };
}
const links = (current: string) => PAGES.map((p) =>
  `<a href="#${p.id}"${p.id === current ? ' aria-current="page"' : ''}>${p.icon}<span>${p.name}</span></a>`).join('');

function render(saved?: unknown) {
  session?.stop();
  session = null;
  stopMusic();
  document.body.className = `${s.phase} ${s.game}`;
  if (s.phase === 'menu') menu();
  else if (s.phase === 'sending') sending();
  else if (s.phase === 'result') result();
  else {
    startMusic(s.game);
    session = MOUNT[s.game]($app, { seed: s.seed, goal: goal().points, saved, say: (text) => { $live.textContent = text; }, onEnd });
  }
}

const PRIVATE: Record<string, string> = {
  deposito: 'Para depositar, entre na sua conta.', saque: 'Para sacar, entre na sua conta.', extrato: 'Para ver seu extrato, entre na sua conta.', conta: '', entrar: 'Você precisa de uma conta para jogar.',
};
let back = '#inicio'; // para onde voltar depois de entrar
function menu() {
  const v = view(), current = v.page === 'jogo' ? 'jogos' : v.page, me = account.me;
  if (v.game && v.game !== s.game) { s.game = v.game; s.goal = 0; }
  if (v.page !== 'deposito' || !me) forgetCharge();
  const body: Record<string, () => string> = { inicio: homePage, jogos: gamesPage, jogo: gamePage, deposito: () => moneyPage('deposito'), saque: () => moneyPage('saque'), extrato: statementPage, conta: accountPage };
  const locked = !me && v.page in PRIVATE;
  $app.innerHTML = `
    <header class="top"><div class="wrap">
      <a class="brand" href="#inicio">Fliperama</a>
      <nav class="links" aria-label="Seções">${links(current)}</nav>
      ${me ? `<a class="money" href="#extrato"><small>Saldo de teste</small><b>${brl(balance())}</b></a>
      <a class="add" href="#deposito">Depositar</a>`
      : '<button class="ghost" data-door="entrar">Entrar</button><button class="add" data-door="criar">Criar conta</button>'}
    </div></header>
    <div class="page wrap">${locked ? authPage(PRIVATE[v.page]) : body[v.page]()}
      <p class="foot">Protótipo em fase de testes. Nenhum valor é cobrado, pago ou enviado.${DEMO ? ' Nesta demonstração, os dados ficam só neste aparelho.' : ''} As regras são iguais para todos: a dificuldade depende só do valor da entrada e do andamento da partida.</p></div>
    <nav class="tabs" aria-label="Seções">${links(current)}</nav>`;
  paintCovers();
  bindMenu();
}

// ---------- capas ----------
const TILES = '1100223311042233500422065554400615544666';
const cover = (id: GameId) => (id === 'blocos'
  ? `<span class="art hero">${[...TILES].map((c) => `<i${c === '0' ? '' : ` class="tile t${c}"`}></i>`).join('')}</span>`
  : `<canvas class="art" data-art="${id}"></canvas>`);
function paintCovers() {
  document.querySelectorAll<HTMLCanvasElement>('[data-art]').forEach((c) => {
    const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    c.width = r.width * d; c.height = r.height * d;
    const ctx = c.getContext('2d')!;
    ctx.scale(d, d);
    if (c.dataset.art === 'corrida') draw(ctx, r.width, r.height, { ...newRun('CAPA'), z: 26 }, 0, 0);
    else if (c.dataset.art === 'pitanga') drawTower(ctx, r.width, r.height, { ...newFall('CAPA'), next: 7, depth: 19.6, rot: 420, v: -3 }, 0, { cam: 19.6 });
    else if (c.dataset.art === 'boto') drawRiver(ctx, r.width, r.height, posed(newRiver('CAPA')), 1, { cover: true });
    else drawSlide(ctx, r.width, r.height, { ...newSlide('CAPA'), z: 34, x: -0.6, vx: -4 }, 0.6);
  });
}
const card = (g: GameInfo) => `<a class="card" href="#jogo-${g.id}">${cover(g.id)}
  <span class="info"><b>${g.name}</b><small>${g.short}</small><em>Jogar</em></span></a>`;

// ---------- páginas ----------
function homePage() {
  const g = GAMES[0], me = account.me, last = (me?.ledger ?? []).filter((e) => e.kind === 'entrada' || e.kind === 'premio').slice(0, 4);
  return `<a class="banner" href="#jogo-${g.id}">${cover(g.id)}<span><small>Jogo novo</small><h1>${g.name}</h1><p>${g.short}</p><em>Jogar agora</em></span></a>
    ${me ? `<a class="sheet slim" href="#conta">${rankCard()}</a>` : ''}
    <div class="head"><h2>Jogos em destaque</h2><a href="#jogos">Ver todos</a></div>
    <div class="cards">${GAMES.map(card).join('')}</div>
    ${me ? `<div class="head"><h2>Suas últimas partidas</h2>${last.length ? '<a href="#extrato">Ver extrato</a>' : ''}</div>
    <section class="sheet">${last.length ? rows(last) : '<p>Suas partidas pagas aparecem aqui.</p>'}</section>` : ''}`;
}
function gamesPage() {
  const types = ['Todos', ...new Set(GAMES.map((g) => g.type))];
  return `<div class="head"><h1>Jogos</h1></div>
    <div class="chips" role="group" aria-label="Tipo de jogo">${types.map((t) => `<button data-genre="${t}" aria-pressed="${t === genre}">${t}</button>`).join('')}</div>
    <div class="cards">${GAMES.filter((g) => genre === 'Todos' || g.type === genre).map(card).join('')}</div>`;
}
function gamePage() {
  const g = info(view().game);
  return `<div class="game"><div class="poster">${cover(g.id)}</div><section class="sheet">
      <h1>${g.name}</h1><p>${g.how}</p>
      <h2>Quanto você quer apostar?</h2>
      <div class="entries four" role="group" aria-label="Sugestões de entrada">${ENTRIES.map((e) => `<button data-e="${e}">${brl(e)}</button>`).join('')}</div>
      <label class="field" for="entry">Valor da entrada
        <span><i>R$</i><input id="entry" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0,00" value="${plain(s.entry)}" aria-describedby="error"></span></label>
      <div class="level"><b id="level" role="status"></b>
        <ol aria-label="Níveis por valor da entrada">${LEVEL_MAX.map((max, i) =>
          `<li data-level="${i + 1}"><b>Nível ${i + 1}</b>${max < Infinity ? `até ${brl(max)}` : `acima de ${brl(LEVEL_MAX[i - 1])}`}</li>`).join('')}</ol>
        <p class="small">Quanto maior a entrada, mais difícil o jogo começa, e ele fica mais difícil até o fim da partida. A porcentagem do prêmio é a mesma em todos os níveis.</p></div>
      <h2>Meta em até 2 minutos</h2>
      <div class="entries" role="group" aria-label="Meta">${g.goals.map((t, i) =>
        `<button data-g="${i}">${t.points} ${g.unit}<small></small></button>`).join('')}</div>
      <p class="error" id="error" role="alert"></p>
      ${account.me ? `<button class="big" id="go">Jogar</button>
      <button class="plain" id="practice">Treinar grátis</button>` : `<button class="big" data-door="criar">Criar conta para jogar</button>
      <button class="plain" data-door="entrar">Já tenho conta</button>`}
      <p class="small">Se não bater a meta, você perde a entrada. O treino é igual ao jogo pago do mesmo nível. A partida precisa terminar em até 1 hora, contando as pausas.</p>
      ${soundButtons()}</section></div>`;
}
function statementPage() {
  const { totals, ledger } = account.me!, net = totals.entrada + totals.premio;
  const list = ledger.filter((e) => filter === 'tudo' || (filter === 'partidas' ? e.kind === 'entrada' || e.kind === 'premio' : e.kind === filter || (filter === 'saque' && e.kind === 'estorno')));
  const tabs = [['tudo', 'Tudo'], ['partidas', 'Partidas'], ['deposito', 'Depósitos'], ['saque', 'Saques']];
  return `<div class="head"><h1>Extrato</h1></div>
    <dl class="sums"><div><dt>Saldo</dt><dd>${brl(balance())}</dd></div><div><dt>Depósitos</dt><dd>${brl(totals.deposito)}</dd></div>
      <div><dt>Saques</dt><dd>${brl(-totals.saque - totals.estorno)}</dd></div><div><dt>Resultado nas partidas</dt><dd>${signed(net)}</dd></div></dl>
    <div class="chips" role="group" aria-label="Filtro">${tabs.map(([id, name]) => `<button data-filter="${id}" aria-pressed="${id === filter}">${name}</button>`).join('')}</div>
    <section class="sheet">${list.length ? rows(list) : '<p>Nada por aqui ainda.</p>'}</section>`;
}
const signed = (v: number) => (v > 0 ? `+${brl(v)}` : v < 0 ? `−${brl(-v)}` : brl(0));
const rows = (list: Entry[]) => `<ul class="rows">${list.map((e) =>
  `<li><span><b>${KIND_LABEL[e.kind]}</b><small>${e.note ? `${esc(e.note)}, ` : ''}${when(e.at)}</small></span><strong class="${e.amount > 0 ? 'in' : ''}">${signed(e.amount)}</strong></li>`).join('')}</ul>`;

// ---------- ações ----------
function bindMenu() {
  const pick = (name: string, fn: (v: string) => void) => document.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) =>
    b.addEventListener('click', () => {
      const v = b.dataset[name]!;
      fn(v); unlockSound(); sfx.tap(); save();
      const y = scrollY;
      render();
      scrollTo(0, y);
      document.querySelector<HTMLElement>(`[data-${name}="${v}"]`)?.focus({ preventScroll: true });
    }));
  pick('genre', (v) => { genre = v; });
  pick('filter', (v) => { filter = v as typeof filter; });
  const page = view().page;
  each('door', (b, to) => b.addEventListener('click', () => {
    click();
    if (page !== 'entrar') back = `#${view().game ? `jogo-${view().game}` : page}`;
    setMode(to as 'entrar' | 'criar');
    if (location.hash === '#entrar') render(); else location.hash = '#entrar';
  }));
  bindAuth(() => { if (account.me && location.hash === '#entrar') location.hash = back; else render(); });
  if (page === 'jogo') bindEntry();
  if (account.me && (page === 'deposito' || page === 'saque')) bindMoney(page as Money, render);
  if (account.me && page === 'conta') bindAccount(render);
  bindSoundButtons();
}

/** Nível, prêmios e botões acompanham o valor enquanto a pessoa digita. */
function bindEntry() {
  const field = get<HTMLInputElement>('entry'), error = get('error');
  const go = document.getElementById('go') as HTMLButtonElement | null, practice = document.getElementById('practice') as HTMLButtonElement | null;
  const every = (name: string, fn: (b: HTMLElement, v: number) => void) => each(name, (b, v) => fn(b, Number(v)));
  const refresh = () => {
    const cents = parseBrl(field.value), ok = cents !== null && cents >= ENTRY_MIN, level = ok ? levelFor(cents) : 0;
    if (ok) s.entry = cents;
    const poor = ok && !!account.me && cents > balance();
    error.innerHTML = !ok ? `A entrada mínima é de ${brl(ENTRY_MIN)}.`
      : poor ? `Seu saldo é de ${brl(balance())}. Escolha um valor menor, treine grátis ou <a href="#deposito">faça um depósito de teste</a>.` : '';
    field.toggleAttribute('aria-invalid', false);
    if (!ok || poor) field.setAttribute('aria-invalid', 'true');
    document.getElementById('level')!.textContent = ok ? `Você vai jogar no nível ${level}` : 'Digite um valor para ver o nível';
    every('level', (li, v) => { if (v === level) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current'); });
    every('e', (b, v) => b.setAttribute('aria-pressed', String(v === cents)));
    every('g', (b, v) => {
      b.setAttribute('aria-pressed', String(v === s.goal));
      b.querySelector('small')!.textContent = ok ? `recebe ${brl(prizeFor(cents, info().goals[v]))}` : '';
    });
    if (!go || !practice) return;
    go.disabled = !ok || poor; practice.disabled = !ok;
    go.textContent = ok ? `Jogar por ${brl(cents)}` : 'Jogar';
    practice.textContent = ok ? `Treinar grátis no nível ${level}` : 'Treinar grátis';
  };
  const tap = (fn: () => void) => () => { unlockSound(); sfx.tap(); fn(); refresh(); save(); };
  every('e', (b, v) => b.addEventListener('click', tap(() => { field.value = plain(v); })));
  every('g', (b, v) => b.addEventListener('click', tap(() => { s.goal = v; })));
  field.addEventListener('input', refresh);
  field.addEventListener('change', save);
  on('go', () => busy('go', () => begin(true)));
  on('practice', () => busy('practice', () => begin(false)));
  refresh();
}

/** O servidor cobra a entrada e sorteia o código da partida, também no treino. */
async function begin(paid: boolean) {
  unlockSound();
  const { match, seed } = await api<StartReply>('start', { game: s.game, goal: s.goal, entry: s.entry, paid });
  Object.assign(s, { paid, match, seed, log: null, phase: 'play' });
  scrollTo(0, 0);
  render();
}

function onEnd(score: number) {
  if (s.phase !== 'play') return;
  Object.assign(s, { score, log: session?.save() ?? null, phase: 'sending' });
  render();
}
/** Quem decide o resultado é o servidor, que refaz a partida com as jogadas. */
async function send() {
  const { score, payout, points } = await api<FinishReply>('finish', { match: s.match, log: s.log });
  Object.assign(s, { score, payout, points, log: null, phase: 'result' });
  render();
  // Só a meta batida é comemorada; a derrota tem um som neutro.
  if (score >= goal().points) { sfx.win(); confetti(); } else sfx.end();
}
function sending() {
  $app.innerHTML = `<section class="sheet end"><h1>Conferindo a partida</h1><p id="state" role="status">Só um instante.</p>
    <div id="after" class="stack" hidden><button class="big" id="retry">Tentar de novo</button><button class="plain" id="home">Sair da partida</button></div></section>`;
  const go = async () => {
    get('after').hidden = true;
    try { await send(); } catch (e) {
      if (!document.getElementById('state')) return;
      get('state').textContent = (e as Error).message;
      get('after').hidden = false;
      get('retry').hidden = [401, 404, 409, 422].includes((e as { status?: number }).status ?? 0);
    }
  };
  on('retry', go);
  on('home', () => leave(`#jogo-${s.game}`));
  void go();
}
const leave = (hash: string) => { s.phase = 'menu'; if (location.hash === hash) render(); else location.hash = hash; };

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
  const g = goal(), won = s.score >= g.points, total = account.me?.points ?? 0, rank = rankOf(total), up = s.points > 0 && rankOf(total - s.points).id !== rank.id;
  $app.innerHTML = `<section class="sheet end">
      <h1>${won ? 'Meta batida' : 'Não bateu a meta'}</h1>
      <div class="score"><div class="${won ? 'win' : ''}">${info().yours}<b>${s.score}</b></div><div>Meta<b>${g.points}</b></div></div>
      ${s.paid ? `<dl>
        <div><dt>Entrada paga</dt><dd>${brl(s.entry)}</dd></div>
        <div><dt>Prêmio recebido</dt><dd>${brl(s.payout)}</dd></div>
        <div><dt>Saldo de teste</dt><dd>${brl(balance())}</dd></div>
      </dl>` : '<p>Treino: nada foi cobrado.</p>'}
      ${up ? `<p class="up">${badge(rank.id)}<b>Você chegou ao nível ${rank.name}</b></p>` : ''}
      <p>${won ? (s.points ? `+${s.points} pontos no seu nível de usuário. ` : 'Você já fez todos os pontos de hoje. ') : ''}Dificuldade da partida: nível ${levelOf(s.seed)}.</p>
      <button class="big" id="home">Voltar ao jogo</button>
      <button class="plain" id="games">Ver outros jogos</button>
      <p class="small">Código da partida: ${s.seed}. Valores de teste.</p></section>`;
  on('home', () => leave(`#jogo-${s.game}`));
  on('games', () => leave('#jogos'));
}

addEventListener('hashchange', () => {
  if (s.phase === 'play' || s.phase === 'sending') return; // a partida só termina pelo próprio jogo
  s.phase = 'menu';
  render();
  scrollTo(0, 0);
});
let width = innerWidth;
addEventListener('resize', () => { if (s.phase === 'menu' && innerWidth !== width) paintCovers(); width = innerWidth; });

async function boot(data: unknown) {
  load();
  try { await api('me'); } catch { /* sem conexão: a pessoa vê os jogos e tenta de novo ao entrar */ }
  const d = data as { state?: State; saved?: unknown } | undefined;
  if (account.me && typeof d?.state?.match === 'string' && GAMES.some((g) => g.id === d.state!.game)) Object.assign(s, d.state);
  render(d?.saved);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ state: s, saved: session?.save() }));
if (hot?.ready) hot.ready((d) => void boot(d)); else void boot(hot?.data);
