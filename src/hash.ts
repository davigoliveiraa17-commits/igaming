/** Transforma um texto em um número de 32 bits, igual em qualquer aparelho. */
export function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** O nível faz parte do código da partida ("ABCD1234.3"), então quem refaz a partida usa o mesmo. */
export const LEVELS = 4;
export const withLevel = (code: string, level: number) => `${code}.${level}`;
export const levelOf = (seed: string) => { const m = /\.([1-4])$/.exec(seed); return m ? Number(m[1]) : 1; };
