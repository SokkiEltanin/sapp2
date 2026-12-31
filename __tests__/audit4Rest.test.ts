import { parseReceiptText, printedTotal, categorizeFoodSubcat, foreignCurrency } from '@/utils/receiptParser';
import { canonicalProductName, normalizeProductName } from '@/utils/productMemory';
import { isGoodEntry, goodMemory } from '@/utils/goodThings';
import { bodyWords, globalSearch } from '@/utils/globalSearch';
import { parseBankNotification } from '@/utils/bankNotification';
import { planTaskReminders } from '@/utils/taskReminders';
import { detectRecurringBills, rollOverdueSubscription } from '@/utils/recurringBills';
import { vehicleStats } from '@/utils/vehicleMatch';
import { workMonthProgress } from '@/utils/workMonth';
import { yearCardYears } from '@/utils/yearCard';
import { onTextEdit } from '@/utils/richText';
import { useVehiclesStore } from '@/store/vehiclesStore';

// Audyt 2026-12-31 (paragony, bank, przypomnienia, opłaty, auto, praca, szukanie): dane wymyślone.
const sum = (t: string) => Math.round(parseReceiptText(t).items.reduce((a, i) => a + i.price, 0) * 100) / 100;
const rec = (...l: string[]) => ['SKLEP U ELI', 'PARAGON FISKALNY', ...l, '2026-12-20'].join('\n');
const exp = (x: any): any => ({ id: x.id ?? `${x.date}${x.amount}`, type: 'expense', amount: 100, note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '', ...x });

describe('paragon', () => {
  test('podsuma i rabat na cały paragon', () => {
    expect(sum(rec('KAWA 250G 1 x24,99 24,99A', 'CUKIER 1KG 2 x3,99 7,98C', 'PODSUMA 32,97', 'RABAT 10% -3,30', 'SUMA PLN 29,67'))).toBe(29.67);
    expect(sum(rec('KAWA 250G 1 x24,99 24,99A', 'BUŁKA 1 x1,00 1,00C', 'RABAT -3,30', 'SUMA PLN 22,69'))).toBe(22.69);
  });
  test('obca waluta: jedna kwota i ostrzeżenie', () => {
    const t = rec('BROT 3,20', 'MILCH 2,35', 'SUMME EUR 5,55', 'BEZAHLT KARTE EUR 5,55');
    expect([sum(t), foreignCurrency(t), foreignCurrency(rec('KAWA 5,00', 'SUMA PLN 5,00', 'KURS EUR 4,25'))]).toEqual([5.55, 'EUR', null]);
  });
  test('gotówka z kartą lojalnościową', () => {
    expect(parseReceiptText(rec('KAWA 11,96', 'SUMA PLN 11,96', 'Gotówka 20,00', 'Reszta 8,04', 'Karta Moja Biedronka: 99123')).paymentMethod).toBe('cash');
    expect(parseReceiptText(rec('KAWA 11,96', 'SUMA PLN 11,96', 'KARTA 11,96')).paymentMethod).toBe('card');
  });
  test('zapis sumy i data zwrotu', () => {
    expect(['SUMA PLN: 52,00', 'Razem: 52,00', 'Do zapłaty (PLN) 52,00', 'SUMA PLN 1 249,00'].map((l) => printedTotal(rec(l)))).toEqual([52, 52, 52, 1249]);
    expect(parseReceiptText('SKLEP\nKAWA 5,00\nSUMA PLN 5,00\nZWROT DO 2099-01-20\n20-12-2025').date).toBe('2025-12-20');
  });
  test('kategorie', () => {
    const c = (n: string) => categorizeFoodSubcat(n) ?? '-';
    expect(['Olej napędowy B7', 'Olej silnikowy 5W30', 'Masło do ciała', 'Portfel', 'Toster', 'Woda destylowana'].map(c)).toEqual(Array(6).fill('-'));
    expect(['Winogrona', 'Mięso mielone', 'Kajzerka', 'Cytryny', 'Pieczarki', 'Wino czerwone', 'Olej rzepakowy'].map(c))
      .toEqual(['owoce', 'mięso', 'pieczywo', 'owoce', 'warzywa', 'napoje', 'oleje i tłuszcze']);
  });
  test('podobne nazwy zostają osobno, literówka się składa', () => {
    const al = (x: string) => ({ [normalizeProductName(x)]: x });
    expect(canonicalProductName('Papryka zielona', al('Papryka czerwona'))).toBe('Papryka zielona');
    expect(canonicalProductName('Woda niegazowana', al('Woda gazowana'))).toBe('Woda niegazowana');
    expect(canonicalProductName('Mleko 3,2%', al('Mleko 2%'))).toBe('Mleko 3,2%');
    expect(canonicalProductName('Serek wiejsk', al('Serek wiejski'))).toBe('Serek wiejski');
    expect(canonicalProductName('Paluszki rybne', {})).toBe('Paluszki rybne');
  });
});

test('dobre rzeczy: smutne wpisy nie wracają', () => {
  expect(['nic mnie nie boli', 'płacz ze szczęścia', 'spacer', 'zmarznięty, ale szczęśliwy'].every(isGoodEntry)).toBe(true);
  expect(['bolą mnie plecy', 'śmierć psa', 'pokłóciłem się', 'nic', '-', ''].some(isGoodEntry)).toBe(false);
  expect(goodMemory([{ id: 'g', date: '2026-12-01', text: 'pogrzeb', createdAt: '', updatedAt: '' }], '2026-12-20')).toBeNull();
});

test('szukanie: kwoty tak, jak pokazuje je appka, dokładna pierwsza', () => {
  const many = Array.from({ length: 40 }, (_, i) => exp({ id: `p${i}`, date: '2026-12-10', amount: 9, receiptItems: [{ name: 'Kawa 250g', price: 9, quantity: 1 }] }));
  const d: any = { expenses: [...many, exp({ id: 'x', date: '2026-01-02', amount: 250 }), exp({ id: 'y', date: '2026-01-02', amount: 1249 })], notes: [], tasks: [], subscriptions: [], replacements: [], vehicles: [] };
  expect(globalSearch(d, '250').expense[0].id).toBe('x');
  for (const q of ['1 249', '1\u00a0249,00', '-1249', '1249 pln']) expect(globalSearch(d, q).expense.map((e) => e.id)).toEqual(['y']);
  expect([bodyWords('co mnie boli'), bodyWords('ząb'), bodyWords('oczy')]).toEqual([['bol'], ['zeb'], ['oko']]);
});

test('bank: prośby, reklamy i zapowiedzi to nie wydatki; zwrócona płatność i sklep po „w sklepie”', () => {
  for (const [a, b] of [['Revolut', 'Anna Nowak poprosiła Cię o 50,00 zł'], ['mBank', 'Weź pożyczkę 1 000,00 zł. Pieniądze na konto nawet w 5 minut'],
    ['Limit', 'Zmieniono limit płatności kartą na 5 000,00 PLN'], ['PKO', 'Przelew na kwotę 200,00 PLN zostanie wykonany 04.01.2027']]) expect(parseBankNotification(a, b)).toBeNull();
  expect(parseBankNotification('Żabka', 'Zapłacono 12,30 zł w sklepie Żabka')).toMatchObject({ storeKey: expect.not.stringMatching(/sklepie/) });
});

test('przypomnienia: nieodhaczone powtarzalne odzywa się następnego dnia, z tym samym wyprzedzeniem', () => {
  const t: any = { id: 't', title: 'Leki', status: 'pending', tags: [], priority: 'medium', deadline: '2026-12-28T20:00', repeat: { every: 1, unit: 'day' }, createdAt: '', updatedAt: '' };
  const now = new Date(2026, 11, 31, 9);
  const [p] = planTaskReminders([t], now);
  expect(p && [new Date(p.fireAt).getDate(), new Date(p.fireAt).getHours(), p.again]).toEqual([31, 20, true]);
  const [q] = planTaskReminders([{ ...t, reminderDate: '2026-12-28', reminderTime: '19:00' }], now);
  expect(new Date(q.fireAt).getHours()).toBe(19);
});

test('opłaty: miesiąc po miesiącu nie znika, ręczna nie liczy się drugi raz', () => {
  expect(rollOverdueSubscription({ nextBillingDate: '2026-11-28', billingCycle: 'monthly', missedCycles: 0 }, '2026-12-31')).toMatchObject({ nextBillingDate: '2026-12-28', missedCycles: 1 });
  const ex = ['2026-10-05', '2026-11-05', '2026-12-05'].map((date) => exp({ date, amount: 150, storeName: 'PGE' }));
  const sub: any = { id: 's', name: 'Prąd', active: true, amount: 150, tags: [], nextBillingDate: '2027-01-05', billingCycle: 'monthly' };
  expect(detectRecurringBills(ex, [], [], new Date(2026, 11, 20))).toHaveLength(1);
  expect(detectRecurringBills(ex, [{ ...sub, name: 'PGE' }], [], new Date(2026, 11, 20))).toHaveLength(0);
});

test('auto: po zmianie głównego i sprzedaży stare pamięta, że było główne; gaz + benzyna liczone razem', () => {
  const st = useVehiclesStore.getState();
  const a = st.addVehicle({ name: 'A', kind: 'car', tag: 'a', isMainCar: true } as any), b = st.addVehicle({ name: 'B', kind: 'car', tag: 'b' } as any);
  st.setMainCar(b.id);
  expect(useVehiclesStore.getState().vehicles.find((v) => v.id === a.id)).toMatchObject({ isMainCar: false, wasMain: true });
  const f = (id: string, km: number, fuelType: string, liters: number, price: number, x: any = {}) => ({ id, date: `2026-12-${id}`, odometerKm: km, fuelType, liters, pricePerLiter: price, amount: liters * price, fullTank: true, ...x });
  const v: any = { ...a, fuelLog: [f('01', 1000, 'LPG', 30, 3), f('08', 1300, 'LPG', 30, 3), f('10', 1400, 'Pb95', 10, 6, { fullTank: false }), f('15', 1600, 'LPG', 30, 3)] };
  const s = vehicleStats(v, [], undefined, new Date(2026, 11, 20));
  expect(Math.round(s.fuelPer100km ?? 0)).toBe(40);
});

test('praca, godziny ręcznie: niewypłacony grudzień to dalej grudzień', () => {
  const emp: any = { id: 'e', name: 'Firma', workPrefix: '[F]', hoursPerMonth: 100, workMode: 'manual', paySenders: ['firma'], createdAt: '', updatedAt: '' };
  const pay = (date: string) => exp({ id: date, date, type: 'income', amount: 3000, storeName: 'Firma', tags: ['work_salary'] });
  const m = (xs: any[], now: Date) => workMonthProgress(emp, [], xs, now).nextPay?.month;
  const paid = [pay('2026-10-10'), pay('2026-11-10'), pay('2026-12-10')];
  expect([m(paid, new Date(2027, 0, 5)), m([...paid, pay('2027-01-04')], new Date(2027, 0, 5))]).toEqual(['2026-12', '2027-01']);
});

test('notatka: pogrubiona spacja przed spacją', () => {
  const r = onTextEdit('mam auto', 'mam  auto', [], { b: true }, 3);
  expect(r).toEqual([{ n: 3 }, { n: 1, b: true }, { n: 5 }]);
});

test('karty roku: sam humor bez wydatków też ma swój rok', () => {
  expect(yearCardYears([], new Date(2026, 11, 31), ['2026-06-01'])).toEqual([2026]);
  expect(yearCardYears([], new Date(2026, 11, 31))).toEqual([]);
});
