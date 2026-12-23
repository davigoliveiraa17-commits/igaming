import { expect, it } from 'vitest';
import { add, balanceOf, matchResult, valid, type Entry } from '../src/ledger';

const start: Entry[] = [{ at: 0, kind: 'inicial', amount: 200 }];
it('saldo é a soma do extrato e nunca fica negativo', () => {
  const a = add(start, 'entrada', -100, 1)!, b = add(a, 'premio', 120, 2)!, c = add(b, 'entrada', -200, 3)!;
  expect(balanceOf(c)).toBe(20);
  expect(matchResult(c)).toBe(-180);
  expect(add(c, 'entrada', -50, 4)).toBeNull();
});
it('recusa sinal trocado, depósito abaixo de R$ 2 e centavo quebrado', () => {
  expect(add(start, 'saque', 100, 1)).toBeNull();
  expect(add(start, 'deposito', -100, 1)).toBeNull();
  expect(add(start, 'deposito', 199, 1)).toBeNull();
  expect(add(start, 'deposito', 200.5, 1)).toBeNull();
  expect(balanceOf(add(start, 'deposito', 5000, 1)!)).toBe(5200);
});
it('extrato longo mantém o saldo e continua válido', () => {
  let list = start;
  for (let i = 1; i < 800; i++) list = add(list, i % 2 ? 'entrada' : 'premio', i % 2 ? -100 : 100, i)!;
  expect(list.length).toBeLessThanOrEqual(300);
  expect(balanceOf(list)).toBe(100);
  expect(valid(list)).toBe(true);
  expect(valid([{ at: 1, kind: 'x', amount: 1 }])).toBe(false);
});
it('saque só a partir de R$ 10 e até o saldo', () => {
  const rich = add(start, 'deposito', 1000, 1)!;
  expect(add(rich, 'saque', -999, 2)).toBeNull();
  expect(add(rich, 'saque', -1201, 2)).toBeNull();
  expect(balanceOf(add(rich, 'saque', -1000, 2)!)).toBe(200);
});
