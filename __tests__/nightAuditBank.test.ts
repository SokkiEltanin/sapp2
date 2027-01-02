jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { parseBankNotification as parse, isNotDone, findIncomeForBankTx, findExpenseForBankTx, amountMatches, sameBankMoment } from '@/utils/bankNotification';
import { isMissedCandidate } from '@/utils/bankMissed';
import { mergeReceiptInto } from '@/utils/duplicateExpense';
import { parseReceiptText } from '@/utils/receiptParser';
import { applyReceiptDiscount } from '@/utils/receiptDiscount';
import { ingestBankNotification } from '@/services/bankIngest';
import { acceptPendingBankTx, undoBankHistoryEntry } from '@/services/bankCommit';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';

const AT = new Date(2026, 11, 8, 12, 30).getTime();
const p = (text: string, title = 'Bank') => parse(title, text, AT);
const e = (o: any) => ({ id: 'e', type: 'expense', amount: 0, date: '2026-12-08T12:00:00', tags: [], note: '', ...o }) as any;
const sum = (r: any) => Math.round(r.items.reduce((a: number, i: any) => a + i.price, 0) * 100) / 100;

describe('bank: trzecia tura audytu (2026-12-27)', () => {
  test('kierunek: wysłane i zwrócone', () => {
    const dir = (t: string) => p(t)?.direction;
    expect(dir('Przelew na kwotę 80,00 PLN na konto *1234 został wysłany')).toBe('out');
    expect(dir('Zlecenie stałe 900,00 PLN na rachunek WSPOLNOTA zostało wykonane')).toBe('out');
    expect(dir('Przelew na telefon BLIK 50,00 PLN od MAREK NOWAK')).toBe('in');
    expect(dir('Zwrócono 45,00 PLN za transakcję kartą w DECATHLON')).toBe('in');
    expect(dir('Przelew z konta JAN KOWALSKI: wpłynęło 70,00 PLN')).toBe('in');
    expect(dir('Płatność kartą 33,50 PLN w BAR ZWROT AKCJI')).toBe('out');
    expect(dir('Wpłynęło 1 234,56 PLN na konto *1234 od nadawcy FIRMA XYZ tytuł WYNAGRODZENIE')).toBe('in');
  });
  test('nieudane, oczekujące, reklamy', () => {
    for (const t of ['Transakcja BLIK 45,00 PLN nie została zrealizowana', 'Nie udało się zrealizować płatności 45,00 PLN w ALLEGRO', 'Płatność 45,00 PLN została anulowana',
      'Zablokowaliśmy podejrzaną transakcję 1 450,00 PLN', 'Oczekuje na akceptację: BLIK 99,00 PLN', 'Zbliża się płatność cykliczna 49,99 PLN', 'Zyskaj do 300,00 PLN za płatności kartą!',
      'Wydatki w tym tygodniu: zapłacono 340,00 zł']) expect([t, isNotDone(t)]).toEqual([t, true]);
    expect(isNotDone('Zwrot 90,00 PLN za anulowaną rezerwację')).toBe(false);
    expect(isNotDone('Zapłacono 45,00 PLN w LIDL')).toBe(false);
  });
  test('nazwa sklepu bez karty, daty i kwoty', () => {
    const st = (t: string, title?: string) => p(t, title)?.store;
    expect(st('Zakup w LIDL za 64,30 PLN kartą *1234')).toBe('LIDL');
    expect(st('Zapłacono 23,45 PLN\nDostępne saldo: 100,00 PLN', 'Uber')).toBe('Uber');
    expect(st('25,99 zł kartą Visa', 'BIEDRONKA 4412')).toBe('BIEDRONKA');
    expect(st('Zapłacono kwotę 31,00 PLN karta *1111 w DR. MAX APTEKA Warszawa POL. Bank Pekao S.A.')).toMatch(/^DR\. MAX APTEKA/);
    expect(st('Zwrot 45,00 PLN w H&M')).toBe('H&M');
    expect(st('Blokada środków 150,00 PLN w HOTEL MERCURE.')).toBe('HOTEL MERCURE');
  });
  test('przelew: cały odbiorca jest kluczem, kwota bez groszy trafia do niezłapanych, 8,20 € = EUR', () => {
    expect(p('Wykonano przelew 900,00 PLN, odbiorca: JAN KOWALSKI tytułem: czynsz')?.storeKey).toBe('jan kowalski');
    expect(isMissedCandidate('Bank', 'Płatność 200 zł w ROSSMANN')).toBe(true);
    expect(p('Płatność kartą 8,20 € w CAFE')).toMatchObject({ amount: 8.2, currency: 'EUR' });
    expect(p('Płatność kartą CHF 18.50 w COOP')).toMatchObject({ amount: 18.5, currency: 'CHF' });
  });
  test('waluta: 12 EUR to nie 12 zł', () => {
    expect(amountMatches({ amount: 12 }, 12, 'EUR')).toBe(false);
    expect(amountMatches({ amount: 0, originalAmount: 12, originalCurrency: 'EUR' }, 12, 'EUR')).toBe(true);
    expect(amountMatches({ amount: 0, originalAmount: 12, originalCurrency: 'EUR' }, 12, 'PLN')).toBe(false);
  });
  test('przychód: gotówka i inna osoba z wczoraj się nie łączą, wpisana wypłata tak', () => {
    const tx = { ...p('Wpłynęło 100,00 PLN od JAN KOWAL')!, dateISO: '2026-12-08T10:00:00' };
    const inc = (o: any) => e({ type: 'income', amount: 100, ...o });
    expect(findIncomeForBankTx(tx, [inc({ note: 'Babcia', paymentMethod: 'cash', date: '2026-12-08T09:00:00' })])).toBeNull();
    expect(findIncomeForBankTx(tx, [inc({ note: 'Babcia, urodziny', date: '2026-12-07T14:00:00' })])).toBeNull();
    expect(findIncomeForBankTx(tx, [inc({ note: 'Wypłata', date: '2026-12-07T14:00:00' })])).not.toBeNull();
  });
  test('ta sama płatność z drugiej appki przez północ = jeden wpis; dwie sekundy z tej samej appki = dwa', () => {
    const lidl = e({ amount: 60, storeName: 'LIDL', bankMatched: true, date: '2026-12-31T23:59:50', bankAt: '2026-12-31T23:59:50' });
    const tx = { amount: 60, currency: 'PLN', store: 'LIDL', storeKey: 'lidl', method: 'card', direction: 'out', raw: '', dateISO: '2027-01-01T00:00:20' } as any;
    expect(findExpenseForBankTx(tx, [lidl])).not.toBeNull();
    const mpk = { bankAt: '2026-12-08T07:10:05', bankSrc: 'pl.pekao24.peopay' };
    expect(sameBankMoment({ dateISO: '2026-12-08T07:10:48', pkg: 'pl.pekao24.peopay', exact: true }, mpk)).toBe(false);
    expect(sameBankMoment({ dateISO: '2026-12-08T07:10:48', pkg: 'com.revolut.revolut' }, mpk)).toBe(true);
  });
});

describe('kolejka i pamięć sklepu', () => {
  beforeEach(() => { useExpensesStore.setState({ expenses: [] }); useBankQueue.setState({ pending: [], history: [], seenNotifications: [], enabled: true, autoAll: false }); });
  let n = 0;
  const push = (t: string, at = AT) => ingestBankNotification('Bank Pekao', t, `pl.pekao24.peopay:${++n}`, at);
  test('dwa bilety po 4,80 w minutę to dwie płatności', async () => {
    const t = (s: string) => `Zapłacono kwotę 4,80 PLN karta *1111 dnia 08-12-2026 godz. ${s} w MPK WARSZAWA POL. Bank Pekao S.A.`;
    await push(t('07:10:05')); await push(t('07:10:48')); await push(t('07:10:48'));
    expect(useBankQueue.getState().pending).toHaveLength(2);
    for (const q of [...useBankQueue.getState().pending]) await acceptPendingBankTx(q);
    expect(useExpensesStore.getState().expenses).toHaveLength(2);
  });
  test('wybrana grupa zostaje, gdy sklep przejdzie na automat', async () => {
    for (let i = 0; i < 6; i++) {
      await push(`Zapłacono kwotę ${100 + i},00 PLN karta *1111 dnia 0${i + 1}-12-2026 godz. 10:00:00 w ZIELONY KOSZYK POL. Bank Pekao S.A.`);
      const q = useBankQueue.getState().pending[0];
      await acceptPendingBankTx({ ...q, fvOverride: 'food' });
    }
    await push('Zapłacono kwotę 120,00 PLN karta *1111 dnia 08-12-2026 godz. 10:00:00 w ZIELONY KOSZYK POL. Bank Pekao S.A.');
    expect(useBankQueue.getState().pending[0]).toMatchObject({ auto: true, fvOverride: 'food' });
  });
  test('cofnięcie powtórki nie odpina pierwszej płatności; paragon ze zgubioną pozycją bierze kwotę z banku', async () => {
    useExpensesStore.setState({ expenses: [e({ id: 'r', amount: 80, storeName: 'Lidl', date: '2026-12-08', receiptTotal: 92.4, receiptItems: [{ name: 'a', price: 80, quantity: 1, unitPrice: 80 }] })] });
    const t = 'Zapłacono kwotę 92,40 PLN karta *1111 dnia 08-12-2026 godz. 10:00:00 w LIDL POL. Bank Pekao S.A.';
    await push(t); await acceptPendingBankTx(useBankQueue.getState().pending[0]);
    expect(useExpensesStore.getState().expenses).toMatchObject([{ id: 'r', amount: 92.4, bankMatched: true }]);
    await push(t); await acceptPendingBankTx(useBankQueue.getState().pending[0]);
    await undoBankHistoryEntry(useBankQueue.getState().history[0]);
    expect(useExpensesStore.getState().expenses[0].bankMatched).toBe(true);
    await undoBankHistoryEntry(useBankQueue.getState().history[1]);
    expect(useExpensesStore.getState().expenses[0]).toMatchObject({ bankMatched: false, amount: 80 });
  });
});

describe('paragon', () => {
  const it2 = (name: string, price: number, o: any = {}) => ({ name, price, unitPrice: price, quantity: 1, ...o });
  test('paragon nie zmienia kwoty z banku, odejmuje tylko odznaczone', () => {
    const bank = (amount: number) => e({ amount, bankMatched: true });
    const m = (b: number, items: any[]) => mergeReceiptInto(bank(b), { amount: 1, receiptItems: items }).amount;
    expect(m(13.97, [it2('Mleko', 6.98), it2('Masło', 8.99)])).toBe(13.97);
    expect(m(92.4, [it2('A', 80), it2('Total', 92.4, { suspect: true, excluded: true })])).toBe(92.4);
    expect(m(92.4, [it2('A', 75), it2('B', 5, { excluded: true })])).toBe(87.4);
  });
  test('rabaty i tysiące', () => {
    const b = parseReceiptText('Biedronka\nMleko C 2,000 x 3,49 6,98\nMasło C 1,000 x 8,99 8,99\nRabat -2,00\nSUMA PLN 13,97');
    expect([sum(b), b.total, b.items[1].discount]).toEqual([13.97, 13.97, 2]);
    const l = parseReceiptText('Lidl\nSer  10,00 A\nLidl Plus kupon -3,00\nChleb  5,00 A\nRabat 10% -2,00\nSUMA PLN 10,00');
    expect(sum(l)).toBe(10);
    const tv = parseReceiptText('Media Expert\nTelewizor 1 249,00 A\nSUMA PLN 1 249,00');
    expect([sum(tv), tv.total]).toEqual([1249, 1249]);
    const woda = parseReceiptText('Sklep\nKabel 1 100,00 A\nMonitor  900,00 A\nSUMA PLN 1 000,00');
    expect([sum(woda), woda.total]).toEqual([1000, 1000]);
  });
  test('gotówka z resztą i bon + karta: suma paragonu, nie wpłata', () => {
    expect(parseReceiptText('Sklep\nChleb  7,40 A\nSUMA PLN 7,40\nPłatność gotówka 10,00\nReszta 2,60').total).toBe(7.4);
    expect(parseReceiptText('Sklep\nBuraki  60,00 A\nSUMA PLN 60,00\nPłatność bon 20,00\nPłatność karta 40,00').total).toBe(60);
  });
  test('rabat na cały paragon nigdy nie schodzi poniżej zera', () => {
    const out = applyReceiptDiscount([it2('a', 3.33), it2('b', 3.33), it2('c', 3.33), it2('d', 0.01)] as any, 9.99);
    expect(out.every((x) => x.price >= 0)).toBe(true);
    expect(Math.round(out.reduce((a, x) => a + x.price, 0) * 100)).toBe(1);
  });
});

describe('czwarta tura: bank i paragon', () => {
  const p = (body: string, title = 'Bank') => parse(title, body, Date.parse('2026-12-12T18:00:00'));
  test.each([
    ['Płatność kartą 12,30 PLN w ŻABKA. Odbierz punkty w mOkazjach', 'out'],
    ['Zapłacono 1 500,00 PLN w IKEA. Rozłóż na raty i zyskaj spokój', 'out'],
    ['Zapłacono 45,00 zł w Lidl. Zyskujesz +0,45 zł cashback', 'out'],
    ['Wykonano przelew 150,00 PLN do ANNA NOWAK. Pieniądze wpłynęły na konto odbiorcy', 'out'],
    ['Wypłata wynagrodzenia 5 000,00 PLN na Twoje konto została zrealizowana', 'in'],
    ['Wpłata gotówki 500,00 PLN na konto została zrealizowana', 'in'],
    ['Transakcja kartą w DECATHLON na kwotę 59,90 PLN - zwrot', 'in'],
    ['Nowe w IKO: wpłynęło 300,00 PLN od JAN KOWALSKI', 'in'],
  ])('%s → %s', (body, dir) => { expect(p(body)?.direction).toBe(dir); });
  test('reklama dalej nie jest płatnością', () => { expect(p('Zyskaj do 300,00 zł za płatności kartą')).toBeNull(); });
  test('nazwa sklepu bez „Data:” i bez banku', () => {
    expect(p('Płatność kartą 40,00 PLN w 4F. Data: 12.12.2026 18:03')?.store).toBe('4F');
    expect(p('Obciążenie rachunku *1234 kwotą 10,18 PLN dnia 03-12-2026. Bank Pekao S.A.')?.store).toBe('');
  });
  test('Revolut w tytule to nie przelew własny', () => {
    expect(p('Wysłano 60,00 zł do Jan Kowalski', 'Revolut')?.selfTransfer).toBeFalsy();
  });
  const it2 = (price: number, x = {}) => ({ name: 'x', quantity: 1, unitPrice: price, price, ...x }) as any;
  test('odznaczona pozycja, której bank nie obejmował, nie zaniża płatności', () => {
    const { bankPaidWith, bankPaidOf } = require('@/utils/bankNotification');
    expect(bankPaidWith(92.4, [it2(92.4), it2(5, { excluded: true })])).toBe(92.4);
    expect(bankPaidWith(92.4, [it2(80), it2(12.4, { excluded: true })])).toBe(80);
    expect(bankPaidOf({ amount: 80, bankPaid: 92.4, receiptItems: [it2(80), it2(12.4, { excluded: true })] })).toBe(92.4);
    expect(bankPaidOf({ amount: 92.4, bankPaid: 92.4, receiptItems: [it2(92.4), it2(5, { excluded: true })] })).toBe(92.4);
    // kwota poprawiona gdzie indziej unieważnia zapamiętaną
    expect(bankPaidOf({ amount: 70, bankPaid: 92.4, receiptItems: [it2(92.4)] })).toBe(70);
  });
  test('szablon sprzed zmiany klucza przelewu dalej działa, ale tylko dla tej osoby', () => {
    const { merchantFor } = require('@/utils/merchantMemory');
    const mem = { jan: { tags: ['czynsz'], auto: true, name: 'JAN KOWALSKI', nameFrom: 'JAN KOWALSKI' } };
    expect(merchantFor('jan kowalski', mem)?.auto).toBe(true);
    expect(merchantFor('jan nowak', mem)).toBeUndefined();
    expect(merchantFor('przelew wychodzący', mem)).toBeUndefined();
  });
  test('ręczna „Rata ZUS” i przelew do ZUS ODDZIAŁ to jedno', () => {
    const tx = p('Wykonano przelew 1100,00 PLN do ZUS ODDZIAŁ RZESZÓW')!;
    const e = { id: 'z', type: 'expense', amount: 1100, date: '2026-12-12T09:00:00', storeName: 'Rata ZUS' };
    expect(findExpenseForBankTx(tx, [e])?.id).toBe('z');
  });
  test('wiersz zbiorczy rabatów i „Reszta 0,00” nie psują sumy', () => {
    const r = parseReceiptText('Lidl sp. z o.o.\nPARAGON FISKALNY\nMleko 1 * 3,99 3,99 C\nKawa 1 * 8,99 8,99 A\nRABAT -2,00\nRabaty razem -2,00\nSUMA PLN 10,98\nPłatność kartą 10,98\nReszta 0,00');
    expect(r.total).toBe(10.98);
    expect(Math.round(r.items.reduce((a: number, x: any) => a + x.price, 0) * 100) / 100).toBe(10.98);
  });
});
