import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** No `npm run dev`, a API roda junto com as páginas. */
const api = (): Plugin => ({
  name: 'api', apply: 'serve',
  async configureServer(server) {
    if (process.env.VITEST) return;
    const [{ boot }, { apiHandler }] = await Promise.all([import('./server/boot.ts'), import('./server/http.ts')]);
    const handle = apiHandler(await boot(false), false);
    server.middlewares.use(async (req, res, next) => { if (!(await handle(req, res))) next(); });
  },
});

// `demo` gera um único index.html que roda sem servidor, com tudo dentro do navegador.
export default defineConfig(({ mode }) => (mode === 'demo'
  ? { base: './', plugins: [viteSingleFile()], build: { minify: false, outDir: 'dist-demo' } }
  : { plugins: [api()] }));
