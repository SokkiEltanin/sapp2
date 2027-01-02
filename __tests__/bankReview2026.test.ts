import { ingestBankNotification } from '@/services/bankIngest';
import { commitBankTx, undoBankHistoryEntry } from '@/services/bankCommit';
import { runUndo } from '@/services/undo';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { bankDateISO, findExpenseForBankTx, parseBankNotification } from '@/utils/bankNotification';
import { applyTemplate, buildPattern, tokenize } from '@/utils/bankTemplates';
import { findReceiptTarget } from '@/utils/duplicateExpense';
import { isEmployerPaycheck } from '@/utils/etat';

// Przypadki z dużego przeglądu (2026-12-26): każdy z nich psuł kwoty albo gubił płatność.
const at = (s: string) => new Date(s).getTime();
const run = async (text: string, time: string, title = 'Pekao', pkg = 'pl.pekao24.peopay') => {
  await ingestBankNotification(title, text, `${pkg}:${at(time)}`, at(time));
  for (const p of [...useBankQueue.getState().pending]) { await commitBankTx(p, { learn: false }).then((r) => useBankQueue.getState().updateHistoryEntry(p.id, { expenseId: r.expenseId, matched: r.matched })); useBankQueue.getState().remove(p.id); }
};
const list = () => useExpensesStore.getState().expenses;
beforeEach(() => {
  useBankQueue.setState({ pending: [], history: [], missed: [], templates: [], enabled: true, autoAll: true, seenNotifications: [] });
  useExpensesStore.setState({ expenses: [] });
});

test('bez daty w treści: liczy się, kiedy powiadomienie przyszło, nie kiedy otwarto appkę', async () => {
  await run('Wpłynęło 3210,50 PLN na konto od FIRMA ABC', '2026-11-30T18:05:00');
  expect(list()[0].date).toBe('2026-11-30T18:05:00');
});
test('sama data: zakup sprzed kilku dni tak, termin w przyszłości nie', () => {
  const came = at('2026-11-30T18:05:00');
  expect(bankDateISO('zakup 28-11-2026', came)).toBe('2026-11-28T12:00:00');
  expect(bankDateISO('termin 15-12-2026', came)).toBe('2026-11-30T18:05:00');
});
test('dwa bilety po 4,80 tego samego dnia = dwa wydatki, ta sama chwila = jeden', async () => {
  const t = (h: string) => `Zapłacono kwotę 4,80 PLN kartą *1111 dnia 08-09-2026 godz. ${h}:00 w MPK WARSZAWA. Bank Pekao S.A.`;
  await run(t('07:10'), '2026-09-08T07:10:05'); await run(t('16:30'), '2026-09-08T16:30:05');
  expect(list()).toHaveLength(2);
  await run(t('16:30'), '2026-09-08T16:30:40', 'Portfel', 'inna.apka');
  expect(list()).toHaveLength(2);
});
test('dwa przelewy po 37 zł od różnych osób = dwa przychody', async () => {
  await run('Wpłynęło 37,00 PLN na konto od ANNA NOWAK', '2026-09-08T10:00:00');
  await run('Wpłynęło 37,00 PLN na konto od JAN KOWAL', '2026-09-08T10:02:00');
  expect(list().filter((e) => e.type === 'income')).toHaveLength(2);
});
test('gotówka i wpis innego sklepu nie pochłaniają płatności kartą', () => {
  const tx = parseBankNotification('', 'Zapłacono kwotę 20,00 PLN kartą *1111 dnia 08-09-2026 godz. 12:00:00 w LIDL WARSZAWA. Bank Pekao S.A.')!;
  const e = (o: object) => ({ id: 'a', type: 'expense', amount: 20, date: '2026-09-08T11:30:00', ...o });
  expect(findExpenseForBankTx(tx, [e({ note: 'Fryzjer', paymentMethod: 'cash' })])).toBeNull();
  expect(findExpenseForBankTx(tx, [e({ storeName: 'Fryzjer', date: '2026-09-08T10:00:00' })])).toBeNull();
  expect(findExpenseForBankTx(tx, [e({ storeName: 'Lidl', date: '2026-09-08' })])?.id).toBe('a');
  expect(findExpenseForBankTx(tx, [e({ note: 'zakupy' })])?.id).toBe('a');
});
test('paragon z wykluczoną pozycją trafia do płatności z banku', () => {
  const bank = [{ id: 'b', type: 'expense', amount: 60, date: '2026-09-08T12:00:30', storeName: 'LIDL', bankMatched: true }] as any;
  expect(findReceiptTarget({ amount: 55, date: '2026-09-08', storeName: 'Lidl' }, bank)).toBeNull();
  expect(findReceiptTarget({ amount: 55, date: '2026-09-08', storeName: 'Lidl', paid: [60, 0] }, bank)?.id).toBe('b');
});
test('odrzucone, prośby o autoryzację i rozmowy to nie pieniądze', async () => {
  for (const x of ['Transakcja odrzucona: 50,00 PLN kartą *1234 w LIDL', 'Autoryzuj płatność BLIK na kwotę 50,00 PLN', 'Potwierdź płatność 50,00 PLN kartą'])
    expect(parseBankNotification('', x)).toBeNull();
  await run('zrobiłam ci przelew 50,00 zł na konto', '2026-09-08T10:00:00', 'Ania', 'com.whatsapp');
  expect(list()).toHaveLength(0);
  expect(parseBankNotification('', 'Przelew wychodzący 100,00 PLN na konto JAN')?.direction).toBe('out');
  expect(parseBankNotification('', 'Zapłacono kwotę 12,00 PLN kartą w LIDL. To nie Ty? Potwierdź w aplikacji')?.amount).toBe(12);
});
test('numer przed kwotą nie dokleja się do niej', () => {
  const amt = (x: string) => parseBankNotification('', x)?.amount;
  expect(amt('Zakup ŻABKA 7 5,99 zł')).toBe(5.99);
  expect(amt('Zakup kartą *1234 25,99 zł LIDL')).toBe(25.99);
  expect(amt('Zakup kartą 1 234,56 PLN')).toBe(1234.56);
  expect(amt('Zakup kartą 1.234,56 PLN')).toBe(1234.56);
});
test('wzór usera czyta kwotę z tysiącami, także stary zapisany', () => {
  const b = buildPattern(tokenize('Obciążenie konta 25,99'), [2, 2], null);
  if (!b.ok) throw new Error(b.error);
  const t = { pattern: b.pattern, order: b.order, direction: 'out' as const, method: 'card' as const };
  expect(applyTemplate(t, '', 'Obciążenie konta 1.234,56')?.amount).toBe(1234.56);
  expect(applyTemplate({ ...t, pattern: t.pattern.replace('(?!\\d|[.,]\\d)', '') }, '', 'Obciążenie konta 1.234,56')?.amount).toBe(1234.56);
});
test('„Przelew” bez nadawcy nie staje się wypłatą', () => {
  const emp = { paySenders: ['przelew', 'firma abc'], workPrefix: '' } as any;
  const inc = (note: string) => ({ id: 'i', type: 'income', amount: 80, date: '2026-09-08', note, tags: [] }) as any;
  expect(isEmployerPaycheck(inc('Przelew'), emp)).toBe(false);
  expect(isEmployerPaycheck(inc('FIRMA ABC'), emp)).toBe(true);
});
test('„Cofnij” w historii da się cofnąć razem z paragonem', async () => {
  await run('Zapłacono kwotę 60,00 PLN kartą *1111 dnia 08-09-2026 godz. 12:00:00 w LIDL. Bank Pekao S.A.', '2026-09-08T12:00:05');
  useExpensesStore.getState().updateExpense(list()[0].id, { receiptItems: [{ name: 'Chleb', price: 60 }] as any });
  await undoBankHistoryEntry(useBankQueue.getState().history[0]);
  expect(list()).toHaveLength(0);
  runUndo();
  expect(list()[0].receiptItems).toHaveLength(1);
  expect(useBankQueue.getState().history[0].undone).toBe(false);
});
