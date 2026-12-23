import { expect, it } from 'vitest';
import { GAMES } from '../src/catalog';
import { ENTRIES, ENTRY_MIN, PIX, levelFor, parseBrl, settle } from '../src/wallet';

it('paga o prêmio só a partir da meta, em centavos inteiros', () => {
  for (const game of GAMES) for (const e of [ENTRY_MIN, 235, ...ENTRIES]) for (const g of game.goals) {
    expect(settle(e, g, g.points - 1)).toBe(0);
    expect(settle(e, g, g.points)).toBe(Math.floor((e * g.percent) / 100));
  }
  expect(() => settle(49, GAMES[0].goals[0], 9999)).toThrow();
});

it('lê o valor digitado e recusa o que não é valor', () => {
  const cases = { '2': 200, '2,5': 250, '20,00': 2000, '20.50': 2050, 'R$ 1.000,50': 100050, '1.000': 100000, '10,': 1000 };
  for (const [text, cents] of Object.entries(cases)) expect(parseBrl(text), text).toBe(cents);
  for (const text of ['', 'abc', '-5', '1,234', '1e3', '2,5,0']) expect(parseBrl(text), text).toBeNull();
});
it('confere só o formato da chave, e a chave de teste sempre serve', () => {
  for (const k of Object.values(PIX)) { expect(k.ok(k.test), k.name).toBe(true); expect(k.ok('abc')).toBe(false); }
});
it('o nível depende só do valor da entrada, em faixas fixas', () => {
  expect([50, 200, 201, 500, 501, 1000, 1001, 999_999].map(levelFor)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
});
