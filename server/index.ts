// Servidor da plataforma: páginas prontas (dist/) e API. Uso: npm run build && npm start
import { createServer } from 'node:http';
import { boot } from './boot.ts';
import { apiHandler, serveFile } from './http.ts';

const production = process.env.NODE_ENV === 'production', port = Number(process.env.PORT ?? 3000);
const api = apiHandler(await boot(production), production);
const root = new URL('../dist', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
createServer(async (req, res) => { if (!(await api(req, res))) await serveFile(decodeURIComponent(root), req, res); })
  .listen(port, () => console.log(`Plataforma em http://localhost:${port} (Pix de teste: nada é cobrado nem enviado)`));
