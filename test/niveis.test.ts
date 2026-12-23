import { expect, it } from 'vitest';
import { RANKS, rankOf } from '../src/rank';
import { cleanKey, maskKey } from '../src/wallet';

it('nível muda exatamente no ponto marcado', () => {
  expect(RANKS.map((r) => rankOf(r.from).id)).toEqual(['bronze', 'prata', 'ouro', 'diamante']);
  expect(rankOf(199).id).toBe('bronze');
  expect(rankOf(400)).toMatchObject({ id: 'prata', progress: 0.5 });
  expect(rankOf(9999)).toMatchObject({ id: 'diamante', progress: 1 });
});
it('chave Pix é limpa e escondida', () => {
  expect(cleanKey('telefone', '(11) 98765-4321')).toBe('+5511987654321');
  expect(cleanKey('telefone', '+55 11 98765-4321')).toBe('+5511987654321');
  expect(cleanKey('cnpj', '12.abc.345/01de-35')).toBe('12ABC34501DE35');
  expect(maskKey('email', 'fulano@exemplo.com')).toBe('f••••@exemplo.com');
  expect(maskKey('cpf', '12345678901')).toBe('•••• 8901');
});
