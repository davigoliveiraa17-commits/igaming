import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { sqliteStore } from './sqlite.ts';
import { openVault, randomHex } from './vault.ts';

/** Prepara banco e segredo. Fora de produção, cria um segredo local na pasta data/, que não vai para o GitHub. */
export async function boot(production: boolean) {
  // Trava proposital: Pix de verdade só depois do parecer jurídico e com um provedor escrito e testado.
  const provider = process.env.PIX_PROVEDOR ?? 'teste';
  if (provider !== 'teste') throw new Error(`Provedor de Pix "${provider}" não existe. Só há o de teste.`);
  const dir = process.env.PASTA_DADOS ?? 'data', file = join(dir, 'segredo-local');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  let secret = process.env.SEGREDO;
  if (!secret) {
    if (production) throw new Error('Defina a variável SEGREDO com 64 caracteres hexadecimais.');
    if (!existsSync(file)) writeFileSync(file, randomHex(32), { mode: 0o600 });
    secret = readFileSync(file, 'utf8').trim();
  }
  return createApp({ store: sqliteStore(join(dir, 'plataforma.db')), vault: await openVault(secret) });
}
