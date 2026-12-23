import { expect, it } from 'vitest';
import { GAMES } from '../src/catalog';
import { ENTRIES, settle } from '../src/wallet';

it('paga o prêmio só a partir da meta, em centavos inteiros', () => {
  for (const game of GAMES) for (const e of ENTRIES) for (const g of game.goals) {
    expect(settle(e, g, g.points - 1)).toBe(0);
    expect(settle(e, g, g.points)).toBe((e * g.percent) / 100);
  }
  expect(() => settle(999, GAMES[0].goals[0], 9999)).toThrow();
});
