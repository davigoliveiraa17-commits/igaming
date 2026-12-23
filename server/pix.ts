// Ligação com o provedor de Pix. Só existe o provedor de TESTE: nada é cobrado nem enviado.
import type { Vault } from './vault.ts';
import { randomHex } from './vault.ts';

export type PixEvent = { id: string; type: 'charge.paid' | 'payout.paid' | 'payout.failed'; ref: string; amount: number };
export interface PixProvider {
  /** Cria a cobrança e devolve o código copia e cola, que também vira o QR Code. */
  charge(c: { id: string; amount: number }): Promise<string>;
  /** Pede o envio. Chamar de novo com o mesmo id não envia duas vezes. */
  payout(p: { id: string; amount: number; keyType: string; key: string }): Promise<void>;
  /** Confere que o aviso veio mesmo do provedor e traduz para PixEvent. Null se a assinatura não valer. */
  receive(body: string, headers: Headers): Promise<PixEvent | null>;
}
export type Headers = Record<string, string | string[] | undefined>;

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const ch of text) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
/** Tem o formato do Pix, mas a chave só com zeros não pode existir: nenhum banco consegue pagar. */
export function testCode(id: string, amount: number): string {
  const body = field('00', '01') + field('26', field('00', 'br.gov.bcb.pix') + field('01', '00000000-0000-0000-0000-000000000000'))
    + field('52', '0000') + field('53', '986') + field('54', (amount / 100).toFixed(2)) + field('58', 'BR')
    + field('59', 'TESTE SEM VALOR') + field('60', 'TESTE') + field('62', field('05', id.slice(0, 25))) + '6304';
  return body + crc16(body);
}

/** Imita o provedor: os avisos chegam assinados, pela mesma porta que um provedor de verdade usaria. */
export function testProvider(vault: Vault, deliver: (body: string, headers: Headers) => Promise<unknown>, wait = 1500) {
  const send = async (event: Omit<PixEvent, 'id'>) => {
    const body = JSON.stringify({ id: randomHex(12), ...event });
    await deliver(body, { 'x-signature': await vault.sign(body, Date.now()) });
  };
  return {
    charge: async ({ id, amount }) => testCode(id, amount),
    payout: async ({ id, amount }) => {
      setTimeout(() => { send({ type: 'payout.paid', ref: id, amount }).catch((e) => console.error('aviso de saque', e)); }, wait);
    },
    receive: async (body, headers) => ((await vault.verify(body, String(headers['x-signature'] ?? ''), Date.now())) ? JSON.parse(body) as PixEvent : null),
    /** Botão "Simular pagamento". */
    pay: (id: string, amount: number) => send({ type: 'charge.paid', ref: id, amount }),
  } satisfies PixProvider & Record<string, unknown>;
}
