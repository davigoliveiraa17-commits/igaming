import { expect, it } from 'vitest';
import { add, balanceOf, matchResult, valid, type Entry } from '../src/ledger';

const start: Entry[] = [{ at: 0, kind: 'inicial', amount: 200 }];
it('saldo é a soma do extrato e nunca fica negativo', () => {
  const a = add(start, 'entrada', -100, 1)!, b = add(a, 'premio', 120, 2)!, c = add(b, 'saque', -220, 3)!;
  expect(balanceOf(c)).toBe(0);
  expect(matchResult(c)).toBe(20);
  expect(add(c, 'entrada', -50, 4)).toBeNull();
});
it('recusa sinal trocado, depósito acima de R$ 2 e centavo quebrado', () => {
  expect(add(start, 'saque', 100, 1)).toBeNull();
  expect(add(start, 'deposito', -100, 1)).toBeNull();
  expect(add(start, 'deposito', 201, 1)).toBeNull();
  expect(add(start, 'deposito', 0.5, 1)).toBeNull();
});
it('extrato longo mantém o saldo e continua válido', () => {
  let list = start;
  for (let i = 1; i < 800; i++) list = add(list, i % 2 ? 'entrada' : 'premio', i % 2 ? -100 : 100, i)!;
  expect(list.length).toBeLessThanOrEqual(300);
  expect(balanceOf(list)).toBe(100);
  expect(valid(list)).toBe(true);
  expect(valid([{ at: 1, kind: 'x', amount: 1 }])).toBe(false);
});
