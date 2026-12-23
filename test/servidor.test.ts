import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bot } from '../scripts/bot';
import { cleanLogin, createApp, isAdult, type App } from '../server/app';
import { apiHandler } from '../server/http';
import { crc16, testCode } from '../server/pix';
import { sqliteStore } from '../server/sqlite';
import { memoryStore, type Store } from '../server/store';
import { openVault, type Vault } from '../server/vault';
import { newRun, step } from '../src/corrida/engine';
import type { Me } from '../src/types';

const T0 = Date.UTC(2026, 11, 23, 15), MIN = 60_000, DAY = 24 * 60 * MIN;
const ANA = { login: 'Ana@Exemplo.com', password: 'senha-de-teste', birth: '1990-05-10' };
let clock = T0, vault: Vault;

/** Corrida jogada pelo robô até bater a meta, como o navegador mandaria. */
function run(seed: string, coins: number) {
  const r = newRun(seed);
  while (!r.dead && r.coins < coins && r.tick < 7200) step(r, bot(r, () => true));
  return { inputs: r.inputs, tick: r.tick, coins: r.coins };
}

describe.each([['memória', () => memoryStore()], ['sqlite', () => sqliteStore(':memory:')]] as [string, () => Store][])('plataforma com %s', (_name, make) => {
  let app: App, store: Store, token: string;
  const call = async (name: string, body: object = {}, t: string | undefined = token) => {
    const r = await app.call(name, body, { token: t, ip: '1' });
    return { ...r, body: r.body as any };
  };
  const me = async () => (await call('me')).body.me as Me;
  const hook = async (event: object, at = Date.now()) => { const b = JSON.stringify(event); return (await app.webhook(b, { 'x-signature': await vault.sign(b, at) })).status; };
  const fund = async (amount: number) => { const { charge } = (await call('deposit', { amount })).body; await call('test-pay', { id: charge.id }); return charge; };

  beforeEach(async () => {
    clock = T0;
    vault = await openVault('ab'.repeat(32));
    store = make();
    app = await createApp({ store, vault, now: () => clock, payoutWait: 5, passwordRounds: 10 });
    token = (await call('register', ANA, '')).token!;
  });

  it('cria conta, entra, sai e não guarda dado pessoal aberto', async () => {
    expect((await me()).login).toBe('a••••@exemplo.com');
    expect((await me()).balance).toBe(0);
    expect(JSON.stringify([...store.list('users', {}), ...store.list('sessions', {})])).not.toMatch(/ana@|senha-de|1990/i);
    expect(JSON.stringify(store.list('sessions', {}))).not.toContain(token);
    expect((await call('register', { ...ANA, login: 'ana@exemplo.com ' }, '')).status).toBe(409);
    expect((await call('login', { login: 'ANA@exemplo.com', password: 'errada-errada' }, '')).status).toBe(401);
    const other = (await call('login', { login: 'ANA@exemplo.com', password: ANA.password }, '')).token!;
    expect((await call('me', {}, other)).body.me).not.toBeNull();
    await call('logout', {}, other);
    expect((await call('me', {}, other)).body.me).toBeNull();
    clock += 8 * DAY;
    expect((await call('me')).body.me).toBeNull();
  });
  it('recusa menor de idade, senha curta e acesso sem login', async () => {
    expect((await call('register', { login: '11987654321', password: 'senha-de-teste', birth: '2008-12-24' }, '')).status).toBe(403);
    expect((await call('register', { login: '11987654321', password: 'curta', birth: '1990-01-01' }, '')).status).toBe(400);
    expect((await call('register', { login: '(11) 98765-4321', password: 'senha-de-teste', birth: '2008-12-23' }, '')).status).toBe(200);
    for (const name of ['start', 'deposit', 'withdraw', 'pix-key', 'finish']) expect((await call(name, {}, '')).status).toBe(401);
    expect((await call('constructor')).status).toBe(404);
  });
  it('bloqueia depois de cinco senhas erradas', async () => {
    for (let i = 0; i < 5; i++) expect((await call('login', { login: ANA.login, password: 'errada-errada' }, '')).status).toBe(401);
    expect((await call('login', ANA, '')).status).toBe(429);
    clock += 16 * MIN;
    expect((await call('login', ANA, '')).status).toBe(200);
  });

  it('só credita depósito com aviso assinado, uma vez e no valor certo', async () => {
    expect((await call('deposit', { amount: 199 })).status).toBe(400);
    expect((await call('deposit', { amount: 200.5 })).status).toBe(400);
    const { charge } = (await call('deposit', { amount: 1000 })).body;
    expect(charge.code).toContain('TESTE SEM VALOR');
    expect((await call('deposit', { amount: 1000 })).body.charge.id).toBe(charge.id);
    const paid = { id: 'aviso-1', type: 'charge.paid', ref: charge.id, amount: 1000 };
    expect((await app.webhook(JSON.stringify(paid), { 'x-signature': `${Date.now()}.${'0'.repeat(64)}` })).status).toBe(401);
    expect(await hook(paid, Date.now() - 10 * MIN)).toBe(401);
    expect(await hook({ ...paid, amount: 5000 })).toBe(422);
    expect((await me()).balance).toBe(0);
    expect(await hook(paid)).toBe(200);
    expect(await hook(paid)).toBe(200);
    expect(await hook({ ...paid, id: 'aviso-2' })).toBe(200);
    expect((await me()).balance).toBe(1000);
  });
  it('uma conta não mexe no depósito nem na partida de outra', async () => {
    const bia = (await call('register', { ...ANA, login: '21987654321' }, '')).token!;
    const { charge } = (await call('deposit', { amount: 1000 })).body;
    expect((await call('test-pay', { id: charge.id }, bia)).status).toBe(404);
    const { match } = (await call('start', { game: 'corrida', goal: 0, entry: 100, paid: false })).body;
    expect((await call('finish', { match, log: null }, bia)).status).toBe(404);
  });

  it('saque vai para a chave cadastrada, não repete e volta se falhar', async () => {
    await fund(3000);
    expect((await call('withdraw', { amount: 1000, request: 'pedido-0001' })).body.error).toMatch(/Cadastre/);
    expect((await call('pix-key', { type: 'cpf', key: '123' })).status).toBe(400);
    expect((await call('pix-key', { type: 'cpf', key: '123.456.789-01' })).body.me.key).toEqual({ type: 'cpf', mask: '•••• 8901' });
    const row = store.list('users', {})[0];
    expect(row.key_enc).not.toContain('12345678901');
    expect(await vault.open(row.key_enc!, row.id)).toBe('12345678901');
    expect((await call('pix-key', { type: 'email', key: 'x@y.com' })).status).toBe(403);
    expect((await call('pix-key', { type: 'email', key: 'x@y.com', password: ANA.password })).status).toBe(200);

    expect((await call('withdraw', { amount: 999, request: 'pedido-0001' })).status).toBe(400);
    expect((await call('withdraw', { amount: 3001, request: 'pedido-0001' })).status).toBe(409);
    await Promise.all([1, 2, 3].map(() => call('withdraw', { amount: 1000, request: 'pedido-0001' })));
    expect((await me()).balance).toBe(2000);
    await vi.waitFor(async () => expect((await me()).payouts[0].status).toBe('paid'));

    await call('withdraw', { amount: 2000, request: 'pedido-0002' });
    const p = store.list('payouts', { status: 'processing' })[0];
    expect(await hook({ id: 'falha', type: 'payout.failed', ref: p.id, amount: 2000 })).toBe(200);
    await new Promise((r) => setTimeout(r, 30)); // o aviso de sucesso atrasado não muda mais nada
    expect((await me()).balance).toBe(2000);
    expect((await me()).payouts[0].status).toBe('failed');
  });

  it('cobra a entrada, refaz a partida e paga o prêmio uma vez', async () => {
    expect((await call('start', { game: 'corrida', goal: 0, entry: 100, paid: true })).status).toBe(409);
    await fund(500);
    const { match, seed, me: after } = (await call('start', { game: 'corrida', goal: 0, entry: 100, paid: true })).body;
    expect(after.balance).toBe(400);
    const log = run(seed, 100);
    expect(log.coins).toBeGreaterThanOrEqual(100);
    clock += Math.ceil((log.tick * 1000) / 60);
    const first = (await call('finish', { match, log: { ...log, score: 9999 } })).body;
    expect(first).toMatchObject({ score: log.coins, payout: 120, points: 10 });
    expect((await call('finish', { match, log })).body.me.balance).toBe(520);
  });
  it('recusa partida mais rápida que o relógio, jogada impossível e log quebrado', async () => {
    await fund(500);
    const open = async () => (await call('start', { game: 'corrida', goal: 0, entry: 100, paid: true })).body;
    let g = await open();
    expect((await call('finish', { match: g.match, log: run(g.seed, 100) })).status).toBe(422);
    clock += 5 * MIN;
    expect((await call('finish', { match: g.match, log: run(g.seed, 100) })).status).toBe(422);
    for (const [game, log] of [['blocos', { moves: [{ slot: 9, row: 0, col: 0, t: 1 }] }], ['boto', {}], ['pinguim', { power: 1, steers: [null], tick: 3 }], ['pitanga', 'x'], ['corrida', { inputs: {}, tick: 1e9 }]] as const) {
      g = (await call('start', { game, goal: 0, entry: 100, paid: false })).body;
      clock += 3 * MIN;
      expect((await call('finish', { match: g.match, log })).status, game).toBe(422);
    }
    expect((await me()).balance).toBe(400);
  });
  it('começar outra partida encerra a anterior', async () => {
    const start = async () => (await call('start', { game: 'corrida', goal: 0, entry: 100, paid: false })).body.match;
    const one = await start(), two = await start();
    expect((await call('finish', { match: one, log: null })).status).toBe(409);
    expect((await call('finish', { match: two, log: null })).body).toMatchObject({ score: 0, payout: 0, points: 0 });
  });
  it('treino vale pontos de nível, sem prêmio, com teto por dia', async () => {
    const win = async () => {
      const { match, seed } = (await call('start', { game: 'corrida', goal: 1, entry: 100, paid: false })).body;
      const log = run(seed, 300);
      clock += Math.ceil((log.tick * 1000) / 60);
      return (await call('finish', { match, log })).body;
    };
    const got = [];
    for (let i = 0; i < 6; i++) got.push((await win()).points);
    expect(got).toEqual([20, 20, 20, 20, 20, 0]);
    expect((await me()).balance).toBe(0);
    clock += DAY;
    expect((await win()).points).toBe(20);
    expect((await me()).points).toBe(120);
  });
});

it('entende e-mail e telefone, e confere a idade no dia certo', () => {
  expect(cleanLogin('+55 (11) 98765-4321')).toBe('11987654321');
  expect(cleanLogin('55987654321')).toBe('55987654321'); // DDD 55
  expect(cleanLogin('123')).toBeNull();
  expect(isAdult('2008-12-23', T0)).toBe(true);
  expect(isAdult('2008-12-24', T0)).toBe(false);
  expect(isAdult('2000-02-31', T0)).toBe(false);
});
it('código Pix de teste tem formato certo e chave que não existe', () => {
  expect(crc16('123456789')).toBe('29B1');
  const code = testCode('a'.repeat(24), 1234);
  expect(code).toContain('540512.34');
  expect(code).toContain('00000000-0000-0000-0000-000000000000');
  expect(crc16(code.slice(0, -4))).toBe(code.slice(-4));
});

describe('HTTP', () => {
  let server: Server, url: string;
  beforeEach(async () => {
    vault = await openVault('cd'.repeat(32));
    const app = await createApp({ store: sqliteStore(join(mkdtempSync(join(tmpdir(), 'ig-')), 'x.db')), vault, passwordRounds: 10 });
    const handle = apiHandler(app, false);
    server = createServer(async (q, r) => { if (!(await handle(q, r))) r.end('página'); });
    await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => { server.close(); });
  const send = (path: string, body: string, headers: Record<string, string> = {}) =>
    fetch(url + path, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } });

  it('sessão em cookie protegido, sem aparecer na resposta', async () => {
    const r = await send('/api/register', JSON.stringify(ANA)), cookie = r.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
    const value = cookie.split(';')[0];
    expect(await r.text()).not.toContain(value.split('=')[1]);
    expect((await (await send('/api/me', '{}', { cookie: value })).json()).me.login).toBe('a••••@exemplo.com');
  });
  it('recusa outro site, método errado, corpo grande ou quebrado e aviso falso', async () => {
    expect((await send('/api/me', '{}', { origin: 'https://outro.exemplo' })).status).toBe(403);
    expect((await send('/api/me', '{}', { 'content-type': 'text/plain' })).status).toBe(403);
    expect((await fetch(`${url}/api/me`)).status).toBe(405);
    expect((await send('/api/me', '{')).status).toBe(400);
    expect((await send('/api/me', ' '.repeat(700_000)).catch(() => ({ status: 413 }))).status).toBe(413);
    expect((await send('/webhooks/pix', '{}', { 'x-signature': 'nada' })).status).toBe(401);
  });
});
