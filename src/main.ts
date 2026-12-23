import './style.css';
import { mountBlocos } from './blocos/ui';
import { drawRiver, posed } from './boto/art';
import { newRiver } from './boto/engine';
import { mountBoto } from './boto/ui';
import { GAMES, type GameInfo, type Session } from './catalog';
import { draw } from './corrida/art';
import { newRun } from './corrida/engine';
import { mountCorrida } from './corrida/ui';
import { levelOf, withLevel } from './hash';
import { KIND_LABEL, add, balanceOf, matchResult, valid, type Entry, type Kind } from './ledger';
import { drawSlide } from './pinguim/art';
import { newSlide } from './pinguim/engine';
import { mountPinguim } from './pinguim/ui';
import { drawTower } from './pitanga/art';
import { newFall } from './pitanga/engine';
import { mountPitanga } from './pitanga/ui';
import { bindSoundButtons, sfx, soundButtons, startMusic, stopMusic, unlockSound } from './sound';
import { DEPOSITS, DEPOSIT_MIN, ENTRIES, ENTRY_MIN, LEVEL_MAX, PIX, START, WITHDRAW_MIN, brl, levelFor, parseBrl, plain, prizeFor, settle, type PixType } from './wallet';

type GameId = GameInfo['id'];
interface State {
  phase: 'menu' | 'play' | 'result';
  game: GameId;
  paid: boolean; // false = treino
  entry: number; // em centavos; define o nível
  goal: number; // posição na lista de metas do jogo
  ledger: Entry[];
  seed: string;
  score: number;
  payout: number;
}
declare global {
  interface Window { claude?: { hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void } } }
}

const KEY = 'fliperama.v3', OLD_KEY = 'ladrilho.v2';
const MOUNT = { blocos: mountBlocos, corrida: mountCorrida, pinguim: mountPinguim, pitanga: mountPitanga, boto: mountBoto };
const $app = document.getElementById('app')!;
const $live = document.getElementById('live')!;
const opening = (amount: number): Entry[] => [{ at: Date.now(), kind: 'inicial', amount }];
const s: State = { phase: 'menu', game: 'boto', paid: true, entry: 100, goal: 0, ledger: opening(START), seed: '', score: 0, payout: 0 };
let session: Session | null = null;
let filter: 'tudo' | 'partidas' | 'deposito' | 'saque' = 'tudo';
let genre = 'Todos';
let pixType: PixType = 'cpf';
let notice = '';

const info = (id: GameId = s.game) => GAMES.find((g) => g.id === id)!;
const goal = () => info().goals[s.goal];
const balance = () => balanceOf(s.ledger);
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const newSeed = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(8))].map((n) => a[n % 32]).join('');
};
function post(kind: Kind, value: number, note?: string): boolean {
  const next = add(s.ledger, kind, value, Date.now(), note);
  if (!next) return false;
  s.ledger = next;
  save();
  return true;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ ledger: s.ledger, entry: s.entry })); } catch { /* sem armazenamento */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (valid(d?.ledger)) s.ledger = d.ledger;
    else { // traz o saldo da versão anterior
      const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null');
      if (Number.isInteger(old?.balance) && old.balance >= 0) s.ledger = opening(old.balance);
    }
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
];
type View = { page: string; game?: GameId };
function view(): View {
  const h = location.hash.slice(1);
  const g = GAMES.find((x) => h === `jogo-${x.id}`);
  if (g) return { page: 'jogo', game: g.id };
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
  else if (s.phase === 'result') result();
  else {
    startMusic(s.game);
    session = MOUNT[s.game]($app, { seed: s.seed, goal: goal().points, saved, say: (text) => { $live.textContent = text; }, onEnd });
  }
}

function menu() {
  const v = view(), current = v.page === 'jogo' ? 'jogos' : v.page;
  const body = { inicio: homePage, jogos: gamesPage, jogo: gamePage, deposito: () => moneyPage('deposito'), saque: () => moneyPage('saque'), extrato: statementPage }[v.page]!;
  if (v.game && v.game !== s.game) { s.game = v.game; s.goal = 0; }
  $app.innerHTML = `
    <header class="top"><div class="wrap">
      <a class="brand" href="#inicio">Fliperama</a>
      <nav class="links" aria-label="Seções">${links(current)}</nav>
      <a class="money" href="#extrato"><small>Saldo fictício</small><b>${brl(balance())}</b></a>
      <a class="add" href="#deposito">Depositar</a>
    </div></header>
    <div class="page wrap">${body()}
      <p class="foot">Protótipo com créditos fictícios. Nenhum valor é cobrado, pago ou enviado. As regras são iguais para todos: a dificuldade depende só do valor da entrada e do andamento da partida.</p></div>
    <nav class="tabs" aria-label="Seções">${links(current)}</nav>`;
  notice = '';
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
  const g = GAMES[0], last = s.ledger.filter((e) => e.kind === 'entrada' || e.kind === 'premio').slice(-4).reverse();
  return `<a class="banner" href="#jogo-${g.id}">${cover(g.id)}<span><small>Jogo novo</small><h1>${g.name}</h1><p>${g.short}</p><em>Jogar agora</em></span></a>
    <div class="head"><h2>Jogos em destaque</h2><a href="#jogos">Ver todos</a></div>
    <div class="cards">${GAMES.map(card).join('')}</div>
    <div class="head"><h2>Suas últimas partidas</h2>${last.length ? '<a href="#extrato">Ver extrato</a>' : ''}</div>
    <section class="sheet">${last.length ? rows(last) : '<p>Suas partidas aparecem aqui depois que você jogar a primeira.</p>'}</section>`;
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
      <button class="big" id="go">Jogar</button>
      <button class="plain" id="practice">Treinar grátis</button>
      <p class="small">Se não bater a meta, você perde a entrada. O treino é igual ao jogo pago do mesmo nível.</p>
      ${soundButtons()}</section></div>`;
}
type Money = 'deposito' | 'saque';
function moneyPage(kind: Money) {
  const out = kind === 'saque', have = balance();
  const past = s.ledger.filter((e) => e.kind === kind).slice(-5).reverse();
  const field = (value: string) => `<label class="field" for="value">${out ? 'Valor do saque' : 'Outro valor'}
      <span><i>R$</i><input id="value" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0,00" value="${value}" aria-describedby="error"></span></label>`;
  return `<div class="head"><h1>${out ? 'Saque' : 'Depósito'}</h1></div>
    ${notice ? `<p class="ok" role="status">${notice}</p>` : ''}
    <div class="split"><section class="sheet">
      <h2>${out ? 'Quanto você quer sacar?' : 'Quanto você quer depositar?'}</h2>
      ${out ? `<div class="have"><span>Saldo disponível<b>${brl(have)}</b></span><button class="plain" id="all" ${have < WITHDRAW_MIN ? 'disabled' : ''}>Usar tudo</button></div>
      ${field('')}
      <p class="small">Saque mínimo de ${brl(WITHDRAW_MIN)}.${have < WITHDRAW_MIN ? ' Seu saldo está abaixo disso.' : ''}</p>
      <h2>Tipo de chave Pix</h2>
      <div class="entries keys" role="group" aria-label="Tipo de chave Pix">${Object.entries(PIX).map(([id, k]) =>
        `<button data-pix="${id}" aria-pressed="${id === pixType}">${k.name}</button>`).join('')}</div>
      <label class="field" for="key">Sua chave
        <span><input id="key" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" aria-describedby="error"></span></label>
      <button class="link" id="test">Preencher com uma chave de teste</button>`
      : `<div class="entries" role="group" aria-label="Valores prontos">${DEPOSITS.map((v) => `<button data-amount="${v}">${brl(v)}</button>`).join('')}</div>
      ${field(plain(DEPOSIT_MIN))}
      <p class="small">Depósito mínimo de ${brl(DEPOSIT_MIN)}.</p>`}
      <p class="error" id="error" role="alert"></p>
      <button class="big" id="confirm">${out ? 'Sacar' : 'Depositar'}</button>
      <p class="sim">${out ? '<b>Simulação.</b> Nenhum dinheiro é enviado. A chave não é guardada nem enviada, então prefira a chave de teste.'
        : '<b>Simulação.</b> Nada é cobrado. O valor entra na hora no saldo fictício.'}</p>
    </section><section class="sheet"><h2>${out ? 'Últimos saques' : 'Últimos depósitos'}</h2>
      ${past.length ? rows(past) : `<p>${out ? 'Nenhum saque ainda.' : 'Nenhum depósito ainda.'}</p>`}</section></div>`;
}
/** Os campos mudam sem redesenhar a página, para não perder o que foi digitado. */
function bindMoney(kind: Money) {
  const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const out = kind === 'saque', value = get<HTMLInputElement>('value'), key = get<HTMLInputElement>('key'), go = get('confirm'), error = get('error');
  const each = (name: string, fn: (b: HTMLElement, v: string) => void) => document.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) => fn(b, b.dataset[name]!));
  const refresh = () => {
    const cents = parseBrl(value.value);
    error.textContent = '';
    for (const f of [value, key]) f?.removeAttribute('aria-invalid');
    go.textContent = `${out ? 'Sacar' : 'Depositar'}${cents ? ` ${brl(cents)}` : ''}`;
    each('amount', (b, v) => b.setAttribute('aria-pressed', String(Number(v) === cents)));
    each('pix', (b, v) => b.setAttribute('aria-pressed', String(v === pixType)));
    if (key) { key.inputMode = PIX[pixType].mode; key.placeholder = PIX[pixType].test; }
  };
  const fail = (field: HTMLInputElement, text: string) => { error.textContent = text; field.setAttribute('aria-invalid', 'true'); field.focus(); };
  const tap = (fn: () => void) => () => { unlockSound(); sfx.tap(); fn(); refresh(); };
  each('amount', (b, v) => b.addEventListener('click', tap(() => { value.value = plain(Number(v)); })));
  each('pix', (b, v) => b.addEventListener('click', tap(() => { if (v !== pixType) key.value = ''; pixType = v as PixType; })));
  on('all', tap(() => { value.value = plain(balance()); }));
  on('test', tap(() => { key.value = PIX[pixType].test; }));
  const confirm = () => {
    const cents = parseBrl(value.value);
    refresh();
    if (!cents) return fail(value, `Digite o valor que você quer ${out ? 'sacar' : 'depositar'}.`);
    if (!out && cents < DEPOSIT_MIN) return fail(value, `O depósito mínimo é de ${brl(DEPOSIT_MIN)}.`);
    if (out && cents < WITHDRAW_MIN) return fail(value, `O saque mínimo é de ${brl(WITHDRAW_MIN)}.`);
    if (out && cents > balance()) return fail(value, `Você tem ${brl(balance())} disponíveis para sacar.`);
    if (out && !PIX[pixType].ok(key.value.trim())) return fail(key, PIX[pixType].help);
    if (!post(kind, out ? -cents : cents)) return;
    unlockSound(); sfx.tap();
    notice = out ? `Saque simulado de ${brl(cents)}. Nenhum dinheiro foi enviado.` : `${brl(cents)} fictícios entraram no seu saldo.`;
    render();
    scrollTo(0, 0);
  };
  on('confirm', confirm);
  for (const f of [value, key]) {
    f?.addEventListener('input', refresh);
    f?.addEventListener('keydown', (e) => { if (e.key === 'Enter') confirm(); });
  }
  refresh();
}
function statementPage() {
  const total = (k: Kind) => balanceOf(s.ledger.filter((e) => e.kind === k)), net = matchResult(s.ledger);
  const list = s.ledger.filter((e) => filter === 'tudo' || (filter === 'partidas' ? e.kind === 'entrada' || e.kind === 'premio' : e.kind === filter)).reverse();
  const tabs = [['tudo', 'Tudo'], ['partidas', 'Partidas'], ['deposito', 'Depósitos'], ['saque', 'Saques']];
  return `<div class="head"><h1>Extrato</h1></div>
    <dl class="sums"><div><dt>Saldo</dt><dd>${brl(balance())}</dd></div><div><dt>Depósitos</dt><dd>${brl(total('deposito'))}</dd></div>
      <div><dt>Saques</dt><dd>${brl(Math.abs(total('saque')))}</dd></div><div><dt>Resultado nas partidas</dt><dd>${signed(net)}</dd></div></dl>
    <div class="chips" role="group" aria-label="Filtro">${tabs.map(([id, name]) => `<button data-filter="${id}" aria-pressed="${id === filter}">${name}</button>`).join('')}</div>
    <section class="sheet">${list.length ? rows(list) : '<p>Nada por aqui ainda.</p>'}</section>`;
}
const signed = (v: number) => (v > 0 ? `+${brl(v)}` : v < 0 ? `−${brl(-v)}` : brl(0));
const when = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const rows = (list: Entry[]) => `<ul class="rows">${list.map((e) =>
  `<li><span><b>${KIND_LABEL[e.kind]}</b><small>${e.note ? `${esc(e.note)}, ` : ''}${when(e.at)}</small></span><strong class="${e.amount > 0 ? 'in' : ''}">${signed(e.amount)}</strong></li>`).join('')}</ul>`;

// ---------- ações ----------
const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);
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
  if (page === 'deposito' || page === 'saque') bindMoney(page);
  if (page === 'jogo') bindEntry();
  bindSoundButtons();
}

/** Nível, prêmios e botões acompanham o valor enquanto a pessoa digita. */
function bindEntry() {
  const field = document.getElementById('entry') as HTMLInputElement, error = document.getElementById('error')!;
  const go = document.getElementById('go') as HTMLButtonElement, practice = document.getElementById('practice') as HTMLButtonElement;
  const each = (name: string, fn: (b: HTMLElement, v: number) => void) => document.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) => fn(b, Number(b.dataset[name])));
  const refresh = () => {
    const cents = parseBrl(field.value), ok = cents !== null && cents >= ENTRY_MIN, level = ok ? levelFor(cents) : 0;
    if (ok) s.entry = cents;
    const poor = ok && cents > balance();
    error.innerHTML = !ok ? `A entrada mínima é de ${brl(ENTRY_MIN)}.`
      : poor ? `Seu saldo é de ${brl(balance())}. Escolha um valor menor, treine grátis ou <a href="#deposito">faça um depósito simulado</a>.` : '';
    field.toggleAttribute('aria-invalid', false);
    if (!ok || poor) field.setAttribute('aria-invalid', 'true');
    document.getElementById('level')!.textContent = ok ? `Você vai jogar no nível ${level}` : 'Digite um valor para ver o nível';
    each('level', (li, v) => { if (v === level) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current'); });
    each('e', (b, v) => b.setAttribute('aria-pressed', String(v === cents)));
    each('g', (b, v) => {
      b.setAttribute('aria-pressed', String(v === s.goal));
      b.querySelector('small')!.textContent = ok ? `recebe ${brl(prizeFor(cents, info().goals[v]))}` : '';
    });
    go.disabled = !ok || poor; practice.disabled = !ok;
    go.textContent = ok ? `Jogar por ${brl(cents)}` : 'Jogar';
    practice.textContent = ok ? `Treinar grátis no nível ${level}` : 'Treinar grátis';
  };
  const tap = (fn: () => void) => () => { unlockSound(); sfx.tap(); fn(); refresh(); save(); };
  each('e', (b, v) => b.addEventListener('click', tap(() => { field.value = plain(v); })));
  each('g', (b, v) => b.addEventListener('click', tap(() => { s.goal = v; })));
  field.addEventListener('input', refresh);
  field.addEventListener('change', save);
  on('go', () => begin(true));
  on('practice', () => begin(false));
  refresh();
}

function begin(paid: boolean) {
  unlockSound();
  if (paid && !post('entrada', -s.entry, `${info().name}, nível ${levelFor(s.entry)}`)) return;
  Object.assign(s, { paid, seed: withLevel(newSeed(), levelFor(s.entry)), phase: 'play' });
  scrollTo(0, 0);
  render();
}

function onEnd(score: number) {
  if (s.phase !== 'play') return;
  s.score = score;
  s.payout = s.paid ? settle(s.entry, goal(), score) : 0;
  if (s.payout) post('premio', s.payout, info().name);
  s.phase = 'result';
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
  const g = goal(), won = s.score >= g.points;
  $app.innerHTML = `<section class="sheet end">
      <h1>${won ? 'Meta batida' : 'Não bateu a meta'}</h1>
      <div class="score"><div class="${won ? 'win' : ''}">${info().yours}<b>${s.score}</b></div><div>Meta<b>${g.points}</b></div></div>
      ${s.paid ? `<dl>
        <div><dt>Entrada paga</dt><dd>${brl(s.entry)}</dd></div>
        <div><dt>Prêmio recebido</dt><dd>${brl(s.payout)}</dd></div>
        <div><dt>Saldo fictício</dt><dd>${brl(balance())}</dd></div>
      </dl>` : '<p>Treino: nada foi cobrado.</p>'}
      <p>Você jogou no nível ${levelOf(s.seed)}.</p>
      <button class="big" id="home">Voltar ao jogo</button>
      <button class="plain" id="games">Ver outros jogos</button>
      <p class="small">Código da partida: ${s.seed}. Créditos fictícios.</p></section>`;
  const leave = (hash: string) => { s.phase = 'menu'; if (location.hash === hash) render(); else location.hash = hash; };
  on('home', () => leave(`#jogo-${s.game}`));
  on('games', () => leave('#jogos'));
}

addEventListener('hashchange', () => {
  if (s.phase === 'play') return; // a partida só termina pelo próprio jogo
  s.phase = 'menu';
  render();
  scrollTo(0, 0);
});
let width = innerWidth;
addEventListener('resize', () => { if (s.phase === 'menu' && innerWidth !== width) paintCovers(); width = innerWidth; });

function boot(data: unknown) {
  load();
  const d = data as { state?: State; saved?: unknown } | undefined;
  if (d?.state && valid(d.state.ledger) && GAMES.some((g) => g.id === d.state!.game)) Object.assign(s, d.state);
  render(d?.saved);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ state: s, saved: session?.save() }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
