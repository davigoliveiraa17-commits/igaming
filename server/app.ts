// Regras da plataforma: contas, saldo, Pix de teste, partidas e níveis. Não conhece HTTP nem banco.
import { GAMES } from '../src/catalog.ts';
import { withLevel } from '../src/hash.ts';
import { DAILY_POINTS, POINTS } from '../src/rank.ts';
import { DEPOSIT_MIN, ENTRY_MIN, PIX, VALUE_MAX, WITHDRAW_MIN, brl, cleanKey, levelFor, maskKey, settle, type PixType } from '../src/wallet.ts';
import type { Charge, FinishReply, Kind, Me, StartReply } from '../src/types.ts';
import { testProvider, type Headers, type PixProvider } from './pix.ts';
import { scoreOf } from './referee.ts';
import type { Store, Tables } from './store.ts';
import { checkPassword, hashPassword, randomHex, sha256, type Vault } from './vault.ts';

const MIN = 60_000, DAY = 24 * 60 * MIN;
const SESSION = 7 * DAY, CHARGE = 30 * MIN, MATCH = 60 * MIN;
const KINDS: Kind[] = ['deposito', 'saque', 'entrada', 'premio', 'estorno'];
/** Dia em Brasília (UTC−3). */
const dayOf = (at: number) => Math.floor((at - 3 * 60 * MIN) / DAY);

/** Recusa com um texto que pode aparecer para a pessoa. */
export class Refusal extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
const no = (status: number, message: string): never => { throw new Refusal(status, message); };

/** E-mail em minúsculas ou telefone com DDD, só números. Null se não for nenhum dos dois. */
export function cleanLogin(text: unknown): string | null {
  if (typeof text !== 'string' || text.length > 120) return null;
  const t = text.trim().toLowerCase();
  if (t.includes('@')) return PIX.email.ok(t) ? t : null;
  const n = t.replace(/[()\s.-]/g, '').replace(/^\+?55(?=\d{10,11}$)/, '');
  return /^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(n) ? n : null;
}
const maskLogin = (login: string) => maskKey(login.includes('@') ? 'email' : 'telefone', login);
export function isAdult(birth: unknown, now: number): boolean {
  if (typeof birth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return false;
  const d = new Date(`${birth}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== birth || birth < '1900') return false;
  const today = new Date(now - 3 * 60 * MIN).toISOString().slice(0, 10);
  return birth <= `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
}

export interface Reply { status: number; body: unknown; /** Nova sessão, ou null para apagar. */ token?: string | null }
interface Ctx { token?: string; ip: string }
interface Options { store: Store; vault: Vault; now?: () => number; payoutWait?: number; passwordRounds?: number }

export async function createApp({ store, vault, now = Date.now, payoutWait, passwordRounds }: Options) {
  type User = Tables['users'];
  const id = () => randomHex(12);
  const balance = (user: string) => store.sum('ledger', 'amount', { user });
  const post = (user: string, kind: Kind, amount: number, ref: string, note: string | null = null) =>
    store.insert('ledger', { id: id(), user, at: now(), kind, amount, note, ref });
  const money = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : no(400, 'Digite um valor válido.'));
  const nobody = await hashPassword(randomHex(16), passwordRounds); // conferida quando a conta não existe, para o tempo de resposta não revelar isso

  // ---------- limite de tentativas ----------
  const tries = new Map<string, number[]>();
  function limit(key: string, max: number) {
    const t = now(), recent = (tries.get(key) ?? []).filter((at) => t - at < 15 * MIN);
    if (recent.length >= max) no(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
    if (tries.size > 20_000) for (const [k, list] of tries) if (t - list.at(-1)! >= 15 * MIN) tries.delete(k);
    tries.set(key, [...recent, t]);
  }

  // ---------- avisos do provedor ----------
  /** Única porta por onde um depósito é confirmado. Um aviso repetido não muda nada. */
  async function webhook(body: string, headers: Headers): Promise<Reply> {
    const e = await provider.receive(body, headers);
    if (!e) return { status: 401, body: { error: 'assinatura inválida' } };
    const known = store.tx(() => {
      if (store.find('events', { id: e.id })) return true;
      if (e.type === 'charge.paid') {
        const c = store.find('charges', { id: e.ref });
        if (!c || c.amount !== e.amount) return false;
        if (c.status === 'pending') { store.update('charges', c.id, { status: 'paid' }); post(c.user, 'deposito', c.amount, c.id); }
      } else {
        const p = store.find('payouts', { id: e.ref });
        if (!p || p.amount !== e.amount) return false;
        if (p.status === 'processing') {
          store.update('payouts', p.id, { status: e.type === 'payout.paid' ? 'paid' : 'failed' });
          if (e.type === 'payout.failed') post(p.user, 'estorno', p.amount, p.id, 'Saque não concluído');
        }
      }
      store.insert('events', { id: e.id, at: now(), type: e.type });
      return true;
    });
    return known ? { status: 200, body: { ok: true } } : { status: 422, body: { error: 'aviso não corresponde a nenhum pedido' } };
  }
  const test = testProvider(vault, webhook, payoutWait);
  const provider: PixProvider = test;
  const sendPayout = async (p: Tables['payouts']) =>
    provider.payout({ id: p.id, amount: p.amount, keyType: p.key_type, key: await vault.open(p.key_enc, p.user) });
  // Saques que ficaram no meio quando o servidor parou.
  for (const p of store.list('payouts', { status: 'processing' }, 1000)) await sendPayout(p);

  // ---------- conta ----------
  const chargeOut = (c: Tables['charges']): Charge => {
    const status = c.status === 'pending' && c.expires <= now() ? 'expired' : c.status;
    return { id: c.id, at: c.at, amount: c.amount, expires: c.expires, status, code: status === 'pending' ? c.code : '' };
  };
  const me = ({ id: user }: User): Me => {
    const u = store.find('users', { id: user })!;
    return {
      login: u.login_mask,
      key: u.key_type ? { type: u.key_type as PixType, mask: u.key_mask! } : null,
      balance: balance(user),
      totals: Object.fromEntries(KINDS.map((kind) => [kind, store.sum('ledger', 'amount', { user, kind })])) as Me['totals'],
      ledger: store.list('ledger', { user }, 200).map(({ at, kind, amount, note }) => ({ at, kind: kind as Kind, amount, ...(note ? { note } : {}) })),
      charges: store.list('charges', { user }, 5).map(chargeOut),
      payouts: store.list('payouts', { user }, 5).map((p) => ({ at: p.at, amount: p.amount, status: p.status, mask: p.key_mask })),
      points: store.sum('matches', 'points', { user }),
      pointsToday: store.sum('matches', 'points', { user, day: dayOf(now()) }),
    };
  };
  async function open(user: User): Promise<Reply> {
    const token = randomHex(32);
    store.insert('sessions', { id: await sha256(token), user: user.id, expires: now() + SESSION });
    return { status: 200, body: { me: me(user) }, token };
  }
  async function who(token?: string): Promise<User | undefined> {
    if (!token) return;
    const s = store.find('sessions', { id: await sha256(token) });
    if (!s) return;
    if (s.expires <= now()) { store.remove('sessions', s.id); return; }
    return store.find('users', { id: s.user });
  }
  async function saveKey(user: User, type: unknown, key: unknown) {
    if (typeof type !== 'string' || !Object.hasOwn(PIX, type)) return no(400, 'Escolha o tipo de chave Pix.');
    const kind = type as PixType, text = typeof key === 'string' ? key.trim().slice(0, 80) : '';
    if (!PIX[kind].ok(text)) no(400, PIX[kind].help);
    const clean = cleanKey(kind, text);
    store.update('users', user.id, { key_type: kind, key_enc: await vault.seal(clean, user.id), key_mask: maskKey(kind, clean) });
  }

  type Body = Record<string, unknown>;
  const open_to_all: Record<string, (b: Body, ctx: Ctx) => Promise<Reply>> = {
    async me(_b, ctx) { const u = await who(ctx.token); return { status: 200, body: { me: u ? me(u) : null } }; },
    async register(b, ctx) {
      limit(`ip:${ctx.ip}`, 30);
      const login = cleanLogin(b.login) ?? no(400, 'Digite um e-mail ou um telefone com DDD.');
      if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 128) return no(400, 'A senha precisa ter pelo menos 8 caracteres.');
      if (!isAdult(b.birth, now())) no(403, 'Só maiores de 18 anos podem criar conta. Confira a data de nascimento.');
      const user = id(), index = await vault.index(login), sealed = await vault.seal(login, user), password = await hashPassword(b.password, passwordRounds);
      const taken = store.tx(() => {
        if (store.find('users', { login: index })) return true;
        // A data de nascimento não é guardada, só quando a maioridade foi declarada.
        store.insert('users', { id: user, login: index, login_enc: sealed, login_mask: maskLogin(login), password, adult_at: now(), created: now(), key_type: null, key_enc: null, key_mask: null });
        return false;
      });
      if (taken) no(409, 'Já existe uma conta com esse e-mail ou telefone. Entre com a sua senha.');
      return open(store.find('users', { id: user })!);
    },
    async login(b, ctx) {
      limit(`ip:${ctx.ip}`, 30);
      const login = cleanLogin(b.login), wrong = 'E-mail, telefone ou senha não conferem.';
      if (!login || typeof b.password !== 'string' || b.password.length > 128) return no(401, wrong);
      const index = await vault.index(login), key = `conta:${index}:${ctx.ip}`;
      limit(key, 5);
      const user = store.find('users', { login: index });
      if (!(await checkPassword(b.password, user?.password ?? nobody)) || !user) return no(401, wrong);
      tries.delete(key);
      return open(user);
    },
    async logout(_b, ctx) {
      if (ctx.token) store.remove('sessions', await sha256(ctx.token));
      return { status: 200, body: { me: null }, token: null };
    },
  };

  const signed_in: Record<string, (user: User, b: Body, ctx: Ctx) => Promise<object>> = {
    async 'pix-key'(user, b, ctx) {
      if (user.key_type) { // trocar o destino do dinheiro pede a senha de novo
        limit(`chave:${user.id}:${ctx.ip}`, 5);
        if (typeof b.password !== 'string' || b.password.length > 128 || !(await checkPassword(b.password, user.password))) no(403, 'Senha incorreta.');
        tries.delete(`chave:${user.id}:${ctx.ip}`);
      }
      await saveKey(user, b.type, b.key);
      return {};
    },
    async deposit(user, b) {
      const amount = money(b.amount);
      if (amount < DEPOSIT_MIN) no(400, `O depósito mínimo é de ${brl(DEPOSIT_MIN)}.`);
      if (amount > VALUE_MAX) no(400, `O valor máximo é de ${brl(VALUE_MAX)}.`);
      const live = store.list('charges', { user: user.id, status: 'pending' }, 20).filter((c) => c.expires > now());
      const same = live.find((c) => c.amount === amount && c.expires - now() > 5 * MIN);
      if (same) return { charge: chargeOut(same) };
      if (live.length >= 10) no(429, 'Você tem muitos códigos em aberto. Pague um deles ou espere vencer.');
      const charge: Tables['charges'] = { id: id(), user: user.id, at: now(), amount, code: '', expires: now() + CHARGE, status: 'pending' };
      charge.code = await provider.charge(charge);
      store.insert('charges', charge);
      return { charge: chargeOut(charge) };
    },
    async charge(user, b) {
      const c = store.find('charges', { id: String(b.id), user: user.id }) ?? no(404, 'Código não encontrado.');
      return { charge: chargeOut(c) };
    },
    /** Só existe com o provedor de teste. */
    async 'test-pay'(user, b) {
      const c = store.find('charges', { id: String(b.id), user: user.id }) ?? no(404, 'Código não encontrado.');
      if (chargeOut(c).status === 'expired') no(409, 'Este código venceu. Gere outro.');
      await test.pay(c.id, c.amount);
      return { charge: chargeOut(store.find('charges', { id: c.id })!) };
    },
    async withdraw(user, b) {
      const amount = money(b.amount), request = String(b.request ?? '');
      if (!/^[\w-]{8,64}$/.test(request)) no(400, 'Pedido inválido. Recarregue a página.');
      if (amount < WITHDRAW_MIN) no(400, `O saque mínimo é de ${brl(WITHDRAW_MIN)}.`);
      const made = store.tx(() => {
        if (store.find('payouts', { user: user.id, request })) return null; // o mesmo pedido enviado duas vezes
        const u = store.find('users', { id: user.id })!;
        if (!u.key_type || !u.key_enc) return no(409, 'Cadastre sua chave Pix antes de sacar.');
        const have = balance(user.id);
        if (amount > have) no(409, `Você tem ${brl(have)} disponíveis para sacar.`);
        const p: Tables['payouts'] = { id: id(), user: user.id, request, at: now(), amount, key_type: u.key_type, key_enc: u.key_enc, key_mask: u.key_mask!, status: 'processing' };
        store.insert('payouts', p);
        post(user.id, 'saque', -amount, p.id, p.key_mask);
        return p;
      });
      if (made) await sendPayout(made);
      return {};
    },
    async start(user, b): Promise<StartReply> {
      const g = GAMES.find((x) => x.id === b.game) ?? no(400, 'Jogo não encontrado.');
      const goal = Number.isInteger(b.goal) && g.goals[b.goal as number] ? (b.goal as number) : no(400, 'Escolha uma meta.');
      const entry = money(b.entry), paid = b.paid === true;
      if (entry < ENTRY_MIN) no(400, `A entrada mínima é de ${brl(ENTRY_MIN)}.`);
      if (entry > VALUE_MAX) no(400, `O valor máximo é de ${brl(VALUE_MAX)}.`);
      const level = levelFor(entry), seed = withLevel(randomHex(5).toUpperCase(), level);
      return store.tx(() => {
        if (paid && entry > balance(user.id)) no(409, `Seu saldo é de ${brl(balance(user.id))}.`);
        // Uma partida por vez: a que ficou aberta termina aqui.
        for (const m of store.list('matches', { user: user.id, status: 'open' })) store.update('matches', m.id, { status: 'abandoned' });
        const match = id();
        store.insert('matches', { id: match, user: user.id, at: now(), game: g.id, seed, goal, entry, paid: paid ? 1 : 0, status: 'open', score: 0, payout: 0, points: 0, day: dayOf(now()), log: null });
        if (paid) post(user.id, 'entrada', -entry, match, `${g.name}, nível ${level}`);
        return { match, seed };
      });
    },
    async finish(user, b): Promise<FinishReply> {
      const m = store.find('matches', { id: String(b.match), user: user.id }) ?? no(404, 'Partida não encontrada.');
      const g = GAMES.find((x) => x.id === m.game)!, goal = g.goals[m.goal];
      const out = (x: { score: number; payout: number; points: number }): FinishReply => ({ score: x.score, payout: x.payout, points: x.points });
      if (m.status === 'done') return out(m); // reenvio depois de uma queda de conexão
      if (m.status === 'abandoned') no(409, 'Esta partida foi encerrada porque outra começou nesta conta.');
      if (m.status === 'invalid') no(422, 'Não foi possível conferir esta partida.');
      const elapsed = now() - m.at, score = elapsed > MATCH ? null : scoreOf(g.id, m.seed, b.log ?? null, elapsed);
      const log = JSON.stringify(b.log ?? null);
      if (score === null) { store.update('matches', m.id, { status: 'invalid', log }); return no(422, 'Não foi possível conferir esta partida.'); }
      return store.tx(() => {
        const won = score >= goal.points, day = dayOf(now());
        const payout = m.paid ? settle(m.entry, goal, score) : 0;
        const points = won ? Math.max(0, Math.min(POINTS[m.goal], DAILY_POINTS - store.sum('matches', 'points', { user: user.id, day }))) : 0;
        store.update('matches', m.id, { status: 'done', score, payout, points, day, log });
        if (payout) post(user.id, 'premio', payout, m.id, g.name);
        return out({ score, payout, points });
      });
    },
  };

  async function call(name: string, body: unknown, ctx: Ctx): Promise<Reply> {
    try {
      const b = (body && typeof body === 'object' ? body : {}) as Body;
      if (Object.hasOwn(open_to_all, name)) return await open_to_all[name](b, ctx);
      if (!Object.hasOwn(signed_in, name)) return { status: 404, body: { error: 'Endereço não encontrado.' } };
      const user = (await who(ctx.token)) ?? no(401, 'Entre na sua conta para continuar.');
      const data = await signed_in[name](user, b, ctx);
      return { status: 200, body: { ...data, me: me(user) } };
    } catch (e) {
      if (e instanceof Refusal) return { status: e.status, body: { error: e.message } };
      throw e;
    }
  }
  return { call, webhook };
}
export type App = Awaited<ReturnType<typeof createApp>>;
