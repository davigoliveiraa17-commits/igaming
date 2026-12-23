import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import type { App } from './app.ts';

const LIMIT = 600_000; // uma partida inteira cabe com folga
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const HEADERS = {
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
};

async function read(req: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const p of req as AsyncIterable<Buffer>) { size += p.length; if (size > LIMIT) return null; parts.push(p); }
  return Buffer.concat(parts).toString('utf8');
}

/** Atende /api e /webhooks. Devolve false quando o endereço não é da plataforma. */
export function apiHandler(app: App, secure: boolean) {
  const cookie = secure ? '__Host-sessao' : 'sessao';
  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(body));
  };
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const hook = path === '/webhooks/pix';
    if (!hook && !path.startsWith('/api/')) return false;
    try {
      if (req.method !== 'POST') { send(res, 405, { error: 'Use POST.' }); return true; }
      if (!hook) { // outro site não consegue agir em nome da pessoa
        const origin = req.headers.origin;
        const same = !origin || (URL.canParse(origin) && new URL(origin).host === req.headers.host);
        if (!same || !req.headers['content-type']?.startsWith('application/json')) { send(res, 403, { error: 'Pedido recusado.' }); return true; }
      }
      const raw = await read(req);
      if (raw === null) { res.setHeader('connection', 'close'); send(res, 413, { error: 'Pedido grande demais.' }); return true; }
      if (hook) {
        const r = await app.webhook(raw, req.headers);
        send(res, r.status, r.body);
        return true;
      }
      let body: unknown;
      try { body = JSON.parse(raw || '{}'); } catch { send(res, 400, { error: 'Pedido inválido.' }); return true; }
      const token = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
      const r = await app.call(path.slice(5), body, { token, ip: req.socket.remoteAddress ?? '' });
      if (r.token !== undefined) {
        res.setHeader('set-cookie', `${cookie}=${r.token ?? ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${r.token ? 604800 : 0}${secure ? '; Secure' : ''}`);
      }
      send(res, r.status, r.body);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Algo deu errado aqui. Tente de novo.' });
    }
    return true;
  };
}

export async function serveFile(root: string, req: IncomingMessage, res: ServerResponse) {
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { path = '/404'; }
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  try {
    if (!file.startsWith(normalize(root) + sep)) throw new Error('fora da pasta');
    const data = await readFile(file);
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404, HEADERS); res.end('Não encontrado'); }
}
