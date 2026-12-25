// Stosiki monet w Saldzie (components/finances/MoneyScene.tsx) — czyste, testy: __tests__/coins.test.ts.
// Nominały (2026-12-17, user: „brązowe 50, srebrne 300, złote 1000, powyżej 5000 diamentowe, kryształkowe — 1350 to
// 1 złota, 1 srebrna, 1 brązowa”; 2026-12-25 przy 73 tys.: „żeby niebieskie też się stackowały w fioletową i żeby
// maksymalnie były 3 rzędy, bo wszystko na siebie nachodzi”). Saldo rozmienia się zachłannie od największej:
// fioletowa 25 000 zł, kryształowa 5 000, złota 1 000, srebrna 300, brązowa 50 → stosik ma najwyżej 5 monet.
export type Metal = 'amethyst' | 'diamond' | 'gold' | 'silver' | 'bronze';
export const METALS: Metal[] = ['amethyst', 'diamond', 'gold', 'silver', 'bronze'];   // od lewej do prawej
export const METAL_VALUE: Record<Metal, number> = { amethyst: 25000, diamond: 5000, gold: 1000, silver: 300, bronze: 50 };
/** Tyle stosików mieści się obok „+wpływy −wydatki”: zostają trzy największe nominały. */
export const MAX_STACKS = 3;
export const MAX_COINS = 5;

/** Ile monet którego metalu. 0 zł i minus = brak monet. */
export function coinsFor(balance: number): Record<Metal, number> {
  let b = balance > 0 ? Math.floor(balance) : 0;
  let stacks = 0;
  const out = { amethyst: 0, diamond: 0, gold: 0, silver: 0, bronze: 0 } as Record<Metal, number>;
  for (const m of METALS) {
    const n = Math.floor(b / METAL_VALUE[m]);
    b -= n * METAL_VALUE[m];
    if (!n || stacks >= MAX_STACKS) continue;
    out[m] = Math.min(MAX_COINS, n);
    stacks++;
  }
  return out;
}
