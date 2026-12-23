// Demonstração sem servidor: as mesmas regras de server/, com os dados guardados só neste aparelho.
import { createApp } from '../server/app';
import { memoryStore } from '../server/store';
import { openVault, randomHex } from '../server/vault';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sem armazenamento: vale até fechar a página */ } };
const DATA = 'fliperama.demo.dados', SECRET = 'fliperama.demo.segredo', TOKEN = 'fliperama.demo.sessao';

const ready = (async () => {
  const secret = read(SECRET) ?? randomHex(32);
  write(SECRET, secret);
  return createApp({ store: memoryStore(read(DATA), (d) => write(DATA, d)), vault: await openVault(secret) });
})();
let token = read(TOKEN) ?? undefined;
export async function call(name: string, body: object) {
  const r = await (await ready).call(name, JSON.parse(JSON.stringify(body)), { token, ip: 'demo' });
  if (r.token !== undefined) { token = r.token ?? undefined; write(TOKEN, r.token); }
  return r;
}
