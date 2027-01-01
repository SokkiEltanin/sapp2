import fs from 'fs';
import path from 'path';
import type { Expense } from '@/types/finances';

// Audyt po czarnym ekranie w Produktach (2027-01-01): wydatek z banku ma w `date` też godzinę („2026-12-20T06:37:30”), a dane testowe miały
// same dni. Tu KAŻDA funkcja z src/utils, która bierze wydatki (parametr `expenses` / `expense` / `e: Expense`), dostaje te same wydatki raz
// z samym dniem, raz z godziną, i musi dać to samo. Nowe funkcje wpadają same; nowy rodzaj parametru dopisz do ARGS.
const NOW = new Date(2026, 11, 30, 13, 10);
const it = (name: string, price: number, x = {}) => ({ name, price, quantity: 1, unitPrice: price, ...x });
const mk = (id: string, date: string, amount: number, x: Partial<Expense> = {}): Expense => ({ id, type: 'expense', amount, date, note: '', tags: [], source: 'bank', createdAt: `${date}T12:00:00.000Z`, updatedAt: `${date}T12:00:00.000Z`, ...x });
const base: Expense[] = [];
for (let m = 0; m < 14; m++) {
  const d = (day: number) => { const x = new Date(2025, 11 + m, day, 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; };
  if (d(1) > '2026-12-30') break;
  base.push(
    mk(`f${m}`, d(1), 80 + m, { storeName: 'Biedronka', receiptItems: [it('Masło Extra 200g', 6.5 + m * 0.2, { foodSubcat: 'nabiał' }), it('Banany', 4, { quantity: 0.84, foodSubcat: 'owoce' }), it('Mleko 1l', 3.9, { foodSubcat: 'nabiał' }), it('Płyn do naczyń 500ml', 9, { nonFoodCategory: 'chemia' })] }),
    mk(`p${m}`, d(5), 150 + m * 3, { storeName: 'Tauron', note: 'prąd' }), mk(`n${m}`, d(6), 59.99, { storeName: 'Netflix' }), mk(`r${m}`, d(10), 1800, { storeName: 'Najem', note: 'czynsz' }),
    mk(`o${m}`, d(12), 210, { storeName: 'Orlen', expenseCategory: 'paliwo' } as never), mk(`s${m}`, d(28), 30, { storeName: 'Żabka', receiptItems: [it('Baton', 4, { foodSubcat: 'słodycze' }), it('Hot dog', 12, { foodSubcat: 'fast food' })] }),
    mk(`c${m}`, d(20), 240, { storeName: 'Sklep', expenseCategory: 'ubrania' } as never), mk(`w${m}`, d(28), 5200, { type: 'income', storeName: 'Firma', note: 'wynagrodzenie' }), mk(`t${m}`, d(15), 300, { fvOverride: 'transfer' }),
  );
}
const timed = base.map((e) => ({ ...e, date: `${e.date}T12:00:00` }));
// Nietypowe, ale prawdziwe: obca waluta bez kwoty, paragon bez pozycji, pozycja za 0 i w ilości 0, brak sklepu, przyszła data, podarowane.
const odd: Expense[] = [
  mk('x1', '2026-12-30T23:59:59', 0, { originalAmount: 12.5, originalCurrency: 'EUR', storeName: 'Cafe' }), mk('x2', '2026-12-29', 20, { receiptItems: [] }),
  mk('x3', '2026-12-28T00:00:01', 10, { receiptItems: [it('', 0), it('Zero', 0, { quantity: 0 }), it('Kaucja', 0.5, { kind: 'deposit' }), it('Minus', -3)] }),
  mk('x4', '2027-02-03', 40, { storeName: undefined }), mk('x5', '2026-02-28T08:00:00', 15, { payer: 'gift' }), mk('x6', '2026-12-30', 99, { storeName: '   ', note: '   ', tags: [''] }),
];

const sub = { id: 's1', name: 'Netflix', amount: 59.99, currency: 'PLN', active: true, billingCycle: 'monthly', nextBillingDate: '2027-01-06', reminderDaysBefore: 1, tags: [], startDate: '2025-01-06' };
const car = { id: 'v1', name: 'Auto', tag: 'auto', kind: 'car', fuelLog: [], maintenance: [], odometerLog: [{ id: 'o', date: '2026-01-01', odometerKm: 1000 }], odoSwaps: [], deadlines: [], partIntervals: [] };
const ARGS: Record<string, () => unknown> = {
  now: () => NOW, today: () => '2026-12-30', todayISO: () => '2026-12-30', month: () => '2026-12', monthKey: () => '2026-12', key: () => '2026-12', ym: () => '2026-12', year: () => 2026, from: () => '2026-01-01', to: () => '2026-12-31',
  due: () => '2027-01-06', subId: () => 's1', vehicleId: () => 'v1', spent: () => 100, aliases: () => ({}), mem: () => ({}), weights: () => ({}), subscriptions: () => [sub], subs: () => [sub], sub: () => sub, s: () => sub, vehicles: () => [car], vehicle: () => car, v: () => car, budgets: () => [{ id: 'b', scope: 'all', limit: 2000 }], budget: () => ({ id: 'b', scope: 'all', limit: 2000 }),
  dismissed: () => [], employers: () => [], events: () => [], tasks: () => [], items: () => [], offset: () => 0, cat: () => 'ubrania', tag: () => 'ubrania', subcat: () => 'nabiał', bucket: () => 'variable', groupKey: () => 'maslo', query: () => 'bied', q: () => 'bied',
  candidate: () => ({ amount: 240, date: '2026-12-20', storeName: 'Sklep' }), p: () => ({ amount: 240, direction: 'out', dateISO: '2026-12-20T12:00:00', merchant: 'Sklep' }), days: () => 30, n: () => 5, mode: () => 'month',
};
const emp = { id: 'm', name: 'Firma', monthlySalary: 0, hoursPerMonth: 168, hourlyRate: 30, paySenders: ['firma'], excludedPayMonths: [], workPrefix: 'ABC', active: true };
const rep = { id: 'r', name: 'Filtr', every: 2, unit: 'm', lastDate: '2026-10-01', history: [], remindDaysBefore: 0, keywords: ['płyn'] };
const rule = { id: 'k', field: 'store', match: 'sklep', kind: 'var', tag: 'dom' };
/** Najpierw typ, bo `today` bywa napisem i datą. */
const TYPES: [RegExp, () => unknown][] = [
  [/^Date\b/, () => NOW], [/^ParsedBankTx/, () => ({ amount: 240, currency: 'PLN', direction: 'out', dateISO: '2026-12-20T12:00:00', store: 'Sklep', storeKey: 'sklep', method: 'card', raw: '' })], [/^BudgetScope/, () => 'all'],
  [/^Budget\[\]/, () => [{ id: 'b', scope: 'all', limit: 2000 }]], [/^Budget\b/, () => ({ id: 'b', scope: 'all', limit: 2000 })], [/^CatKind/, () => 'var'], [/^CategoryRule\[\]/, () => [rule]], [/^CategoryRule\b/, () => rule], [/^(PayEmp|Employer|Pick<Employer.*>)$/, () => emp], [/^Employer\[\]/, () => [emp]],
  [/^HealthLog/, () => ({})], [/^\w+\[\]/, () => []], [/ReplaceItem/, () => rep], [/^PayMatch$/, () => ({ name: 'Netflix', amount: 59.99 })], [/^TxFilter/, () => ({ query: 'sklep', kind: 'all', from: '2026-01-20', to: '2026-12-20' })], [/^(Readonly)?Map</, () => new Map()], [/=>/, () => () => 'ubrania'], [/^\{ id\?: string; type:/, () => ({ id: 'zz', type: 'income', date: '2026-12-20' })],
  [/^\{ amount: number; date: string/, () => ({ amount: 210, date: '2026-12-12', linked: new Set() })], [/^number/, () => 5],
];
const LIST = /^(expenses|exps|all|list|txs|rows|history)$/, ONE = /^(e|exp|expense|x)$/;
const DIR = path.join(__dirname, '../src/utils');

/** Parametry funkcji z kodu źródłowego: nazwa → czy to wydatek, lista wydatków, czy coś innego. */
function signatures(src: string): { name: string; params: { name: string; type: string; optional: boolean }[] }[] {
  const out: ReturnType<typeof signatures> = [];
  const re = /export (?:function (\w+)(?:<[^>]*>)?|const (\w+) = (?:async )?)\(/g;
  for (let m; (m = re.exec(src));) {
    let i = re.lastIndex, depth = 1; const from = i;
    while (depth && i < src.length) { if ('([{'.includes(src[i])) depth++; else if (')]}'.includes(src[i])) depth--; i++; }
    const parts: string[] = []; let d = 0, cur = '';
    for (const ch of src.slice(from, i - 1)) { if ('([{<'.includes(ch)) d++; else if (')]}>'.includes(ch)) d--; if (ch === ',' && d === 0) { parts.push(cur); cur = ''; } else cur += ch; }
    if (cur.trim()) parts.push(cur);
    out.push({ name: m[1] ?? m[2], params: parts.map((p) => { const t = p.replace(/\/\/.*$/gm, '').trim(); const k = /^(\w+)(\?)?\s*:?\s*([\s\S]*)$/.exec(t); return { name: k?.[1] ?? '?', type: k?.[3] ?? '', optional: !!k?.[2] || /=/.test((k?.[3] ?? '').replace(/=>/g, '')) }; }) });
  }
  return out;
}
const plain = (v: unknown): string => JSON.stringify(v, (_, x) => (x instanceof Map ? [...x] : x instanceof Set ? [...x] : typeof x === 'number' && !Number.isFinite(x) ? `!${x}` : x))?.replace(/T12:00:00(\.000Z)?/g, '') ?? 'undefined';

const cases: { id: string; fn: (...a: unknown[]) => unknown; args: (list: Expense[], one: Expense) => unknown[]; one: boolean }[] = [];
const unknownParams = new Set<string>();
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.ts'))) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  if (!/Expense\b/.test(src)) continue;
  for (const sig of signatures(src)) {
    const kinds = sig.params.map((p) => (/^(readonly )?(Pick<)?Expense\b[^|]*\[\]/.test(p.type) || (LIST.test(p.name) && /Expense.*\[\]/.test(p.type)) ? 'list' : ONE.test(p.name) && /^(Pick<)?Expense\b/.test(p.type) && !/\[\]/.test(p.type) ? 'one' : 'other'));
    if (!kinds.some((k) => k !== 'other')) continue;
    let ok = true;
    const made = sig.params.map((p, i) => { if (kinds[i] !== 'other') return kinds[i]; const t = TYPES.find(([r]) => r.test(p.type)); if (t) return t[1]; if (ARGS[p.name]) return ARGS[p.name]; if (!p.optional) { ok = false; unknownParams.add(`${f}:${sig.name}(${p.name}: ${p.type.slice(0, 40)})`); } return undefined; });
    if (!ok) continue;
    cases.push({ id: `${f} ${sig.name}`, one: kinds.includes('one'), fn: (...a) => (require(path.join(DIR, f)) as Record<string, (...x: unknown[]) => unknown>)[sig.name](...a),
      args: (list, one) => made.map((m) => (m === 'list' ? list.map((e) => ({ ...e })) : m === 'one' ? { ...one } : typeof m === 'function' ? m() : undefined)) });
  }
}
beforeAll(() => { jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] }); });
afterAll(() => { jest.useRealTimers(); });
const run = (c: (typeof cases)[number], list: Expense[], one: Expense): string => { try { return plain(c.fn(...c.args(list, one))); } catch (e) { return `THROW ${(e as Error).message}`; } };

test('funkcji jest dużo, a lista pominiętych nie rośnie po cichu', () => {
  if (process.env.SHOW) console.log(cases.length, [...unknownParams].join('\n'));
  expect(cases.length).toBeGreaterThan(60);
});

test('godzina w dacie wydatku niczego nie zmienia', () => {
  const bad: string[] = [];
  for (const c of cases) for (const i of c.one ? [0, 1, 4, 7, 8] : [0]) {
    const a = run(c, base, base[i]);
    if (a.startsWith('THROW')) { bad.push(`${c.id}: ${a}`); continue; } // zły ARGS albo prawdziwy błąd
    const b = run(c, timed, timed[i]);
    if (a !== b) { let k = 0; while (a[k] === b[k]) k++; bad.push(`${c.id}: „${a.slice(Math.max(0, k - 40), k + 60)}” ≠ „${b.slice(Math.max(0, k - 40), k + 60)}”`); }
  }
  expect(bad).toEqual([]);
});

test('nietypowe wydatki nie wywracają liczenia', () => {
  const bad: string[] = [];
  for (const c of cases) for (const one of c.one ? odd : [odd[0]]) for (const list of [[...base, ...odd], odd, []]) {
    const r = run(c, list, one);
    if (/^THROW|!NaN|NaN/.test(r)) bad.push(`${c.id}: ${/^THROW/.test(r) ? r.slice(0, 90) : r.slice(Math.max(0, r.indexOf('NaN') - 50), r.indexOf('NaN') + 10)}`);
  }
  expect([...new Set(bad)]).toEqual([]);
});
