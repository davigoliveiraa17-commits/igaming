// Conversa com o servidor. Na demonstração, o "servidor" roda dentro do navegador.
import type { Me } from './types';

export const DEMO = import.meta.env.MODE === 'demo';
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
/** Conta aberta neste aparelho, sempre como o servidor informou por último. */
export const account: { me: Me | null } = { me: null };

async function request(name: string, body: object): Promise<{ status: number; body: unknown }> {
  if (DEMO) return (await import('./demo')).call(name, body);
  const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
  return { status: r.status, body: await r.json() };
}
export async function api<T = object>(name: string, body: object = {}): Promise<T> {
  let r: Awaited<ReturnType<typeof request>>;
  try { r = await request(name, body); } catch (e) { console.error(e); throw new ApiError(0, 'Sem conexão com o servidor. Confira a internet e tente de novo.'); }
  const data = r.body as { error?: string; me?: Me | null };
  if (r.status === 401 && account.me) account.me = null; // a sessão venceu
  if (r.status !== 200) throw new ApiError(r.status, data.error ?? 'Algo deu errado. Tente de novo.');
  if (data.me !== undefined) account.me = data.me;
  return data as T;
}
