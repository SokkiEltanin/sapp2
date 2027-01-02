// Ten sam sklep w dwóch zapisach (2027-01-02): paragon mówi „Żabka”, bank „ZABKA Z1234”, a Biedronka przychodzi jako
// „JMP S.A. BIEDRONKA”. Porównywane jest pierwsze ZNACZĄCE słowo, bez polskich znaków, apostrofów i słów ogólnych;
// dalsze słowa (miasto, ulica) same nie wystarczą, bo łączyłyby dwa różne sklepy z tego samego miejsca.
const GENERIC = new Set(['sklep', 'sklepy', 'stacja', 'paliw', 'paliwa', 'drogeria', 'hipermarket', 'supermarket', 'market', 'apteka', 'restauracja',
  'bar', 'kawiarnia', 'piekarnia', 'spolka', 'firma', 'phu', 'fhu', 'ppuh', 'spzoo', 'zoo', 'www', 'the', 'centrum', 'galeria', 'dom']);
const ALIAS: Record<string, string> = { jmp: 'biedronka', jeronimo: 'biedronka', takeaway: 'pyszne' };

export const storeWords = (s?: string): string[] => (s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f'’`´]/g, '')
  .split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !GENERIC.has(w)).map((w) => ALIAS[w] ?? w);

export function sameStoreName(a?: string, b?: string): boolean {
  const x = storeWords(a), y = storeWords(b);
  return !!x.length && !!y.length && (y.includes(x[0]) || x.includes(y[0]));
}
