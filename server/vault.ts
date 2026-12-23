// Senhas, cifras e assinaturas com WebCrypto, que existe no Node e no navegador.
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((n) => n.toString(16).padStart(2, '0')).join('');
const unhex = (t: string) => new Uint8Array((t.match(/../g) ?? []).map((p) => parseInt(p, 16)));
export const randomHex = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));

const ROUNDS = 600_000;
const stretch = async (password: string, salt: string, rounds: number) => {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: rounds }, key, 256));
};
export async function hashPassword(password: string, rounds = ROUNDS) {
  const salt = randomHex(16);
  return `pbkdf2$${rounds}$${salt}$${await stretch(password, salt, rounds)}`;
}
export async function checkPassword(password: string, stored: string) {
  const [, rounds, salt, want] = stored.split('$'), got = await stretch(password, salt, Number(rounds));
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export type Vault = Awaited<ReturnType<typeof openVault>>;
/** Um segredo de 32 bytes, em hexadecimal, gera uma chave separada para cada uso. */
export async function openVault(secret: string) {
  if (!/^[\da-f]{64}$/i.test(secret)) throw new Error('O segredo precisa ter 64 caracteres hexadecimais.');
  const root = await crypto.subtle.importKey('raw', unhex(secret), 'HKDF', false, ['deriveKey']);
  const from = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc.encode(info) });
  const mac = (info: string) => crypto.subtle.deriveKey(from(info), root, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']);
  const aes = await crypto.subtle.deriveKey(from('dados'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const index = await mac('busca'), hook = await mac('aviso');
  return {
    /** Cifra um dado pessoal. `owner` amarra o texto cifrado à conta. */
    async seal(text: string, owner: string) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return `${hex(iv)}.${hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(owner) }, aes, enc.encode(text)))}`;
    },
    async open(sealed: string, owner: string) {
      const [iv, body] = sealed.split('.');
      return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(iv), additionalData: enc.encode(owner) }, aes, unhex(body)));
    },
    /** Código para achar a conta pelo e-mail ou telefone sem guardar o texto aberto. */
    index: async (text: string) => hex(await crypto.subtle.sign('HMAC', index, enc.encode(text))),
    async sign(body: string, at: number) { return `${at}.${hex(await crypto.subtle.sign('HMAC', hook, enc.encode(`${at}.${body}`)))}`; },
    /** Confere a assinatura e recusa avisos com mais de 5 minutos. */
    async verify(body: string, signature: string, now: number) {
      const m = /^(\d{1,15})\.([\da-f]{64})$/.exec(signature);
      if (!m || Math.abs(now - Number(m[1])) > 300_000) return false;
      return crypto.subtle.verify('HMAC', hook, unhex(m[2]), enc.encode(`${m[1]}.${body}`));
    },
  };
}
