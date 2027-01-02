import { storeFit, findExpenseForBankTx, type ParsedBankTx, type MatchExpense } from '@/utils/bankNotification';
import { storesLookSame } from '@/utils/duplicateExpense';
import { commitBankTx, acceptPendingBankTx, undoBankHistoryEntry } from '@/services/bankCommit';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useWorkStore } from '@/store/workStore';
import { runUndo } from '@/services/undo';
import { withPendingBank } from '@/utils/payday';
import { upcomingPayments } from '@/utils/recurringBills';
import { filterTransactions } from '@/utils/txFilter';

const tx = (o: Partial<ParsedBankTx> & Record<string, unknown> = {}) => ({ id: 'p', amount: 60, currency: 'PLN', dateISO: '2026-09-08T12:00:05', store: 'LIDL', storeKey: 'lidl', method: 'card', direction: 'out', raw: '', tags: [], suggestedTags: [], ...o }) as any;
const ex = (o: Record<string, unknown> = {}) => ({ id: 'e', type: 'expense', amount: 60, date: '2026-09-08', note: '', storeName: 'Lidl', tags: [], source: 'manual', createdAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:00:00.000Z', ...o }) as any;
beforeEach(() => { useExpensesStore.setState({ expenses: [] }); useBankQueue.setState({ pending: [], history: [] }); useWorkStore.setState({ employers: [] }); });

describe('ten sam sklep inaczej zapisany', () => {
  test.each([['Żabka', 'ZABKA Z1234 K.1', 'zabka'], ['Biedronka', 'JMP S.A. BIEDRONKA 4744 POZNAN', 'jmp'], ["McDonald's", 'MCDONALDS 123', 'mcdonalds'],
    ['Orlen', 'STACJA PALIW ORLEN', 'stacja'], ['Hebe', 'DROGERIA HEBE', 'drogeria'], ['Pyszne.pl', 'TAKEAWAY.COM', 'takeaway.com']])('%s = %s', (paragon, bank, key) => {
    expect(storeFit({ store: bank, storeKey: key, method: 'card' } as never, ex({ storeName: paragon }))).toBe('same');
    expect(storesLookSame(bank, paragon)).toBe(true);
    expect(findExpenseForBankTx(tx({ store: bank, storeKey: key }), [ex({ storeName: paragon })] as MatchExpense[])?.id).toBe('e');
  });
  test('różne sklepy z jednego miasta i słowa ogólne zostają różne', () => {
    expect(storesLookSame('LIDL POZNAN', 'Biedronka Poznań')).toBe(false);
    expect(storesLookSame('SKLEP CARREFOUR', 'Market Dino')).toBe(false);
    expect(storeFit(tx({ store: 'STACJA PALIW ORLEN', storeKey: 'stacja' }), ex({ storeName: 'Shell' }))).toBe('other');
  });
});

describe('łączenie z istniejącym wpisem', () => {
  test('wypłata: tagi i nadawca trafiają do Pracy, cofnięcie je zdejmuje', async () => {
    useWorkStore.setState({ employers: [{ id: 'w', name: 'ABC', workPrefix: '[ABC]', monthlySalary: 0, hoursPerMonth: 0, createdAt: 0 }] as any });
    useExpensesStore.setState({ expenses: [ex({ type: 'income', amount: 4200, storeName: undefined, note: 'pensja', tags: ['dom'] })] });
    const r = await commitBankTx(tx({ direction: 'in', amount: 4200, store: 'MARENDA HANDEL', storeKey: 'marenda handel', isPaycheck: true, paycheckEmployerId: 'w' }), { learn: false });
    expect(useExpensesStore.getState().expenses[0].tags).toEqual(['dom', 'wypłata', '[ABC]']);
    expect(useWorkStore.getState().employers[0].paySenders).toHaveLength(1);
    await undoBankHistoryEntry({ id: 'h', matched: true, expenseId: r.expenseId, undo: r.undo } as any);
    expect(useExpensesStore.getState().expenses[0].tags).toEqual(['dom']);
    expect(useWorkStore.getState().employers[0].paySenders).toEqual([]);
  });
  test('tag dopisany na karcie dochodzi, podpowiedziany nie', async () => {
    useExpensesStore.setState({ expenses: [ex({ tags: ['dom'] })] });
    await commitBankTx(tx({ tags: ['wakacje', 'jedzenie'], suggestedTags: ['jedzenie'] }), { learn: false });
    expect(useExpensesStore.getState().expenses[0].tags).toEqual(['dom', 'wakacje']);
  });
});

test('„Cofnij” po zatwierdzeniu usuwa wydatek także po wyczyszczeniu historii', async () => {
  const { id: _, ...rest } = tx();
  useBankQueue.getState().enqueue(rest);
  useBankQueue.getState().clearHistory();
  await acceptPendingBankTx(useBankQueue.getState().pending[0], { undo: true });
  expect(useExpensesStore.getState().expenses).toHaveLength(1);
  runUndo();
  await Promise.resolve();
  expect(useExpensesStore.getState().expenses).toHaveLength(0);
  expect(useBankQueue.getState().pending).toHaveLength(1);
});

describe('„do wypłaty” a płatności czekające z banku', () => {
  const now = new Date(2026, 8, 8, 13);
  const rent = ['2026-06-08', '2026-07-08', '2026-08-08'].map((date, i) => ex({ id: `r${i}`, amount: 1800, date, storeName: 'Czynsz', tags: ['czynsz'] }));
  test('zapłacony rachunek nie stoi drugi raz na liście', () => {
    const up = upcomingPayments(rent, [], now);
    expect(up[0]?.dueDate).toBe('2026-09-08');
    const r = withPendingBank([tx({ amount: 1800, store: 'Czynsz', storeKey: 'czynsz', tags: ['czynsz'] })], rent, up, [], now);
    expect(r.bankOut).toBe(1800);
    expect(r.bills.some((b) => b.dueDate < '2026-10-01')).toBe(false);
  });
  test('pasująca do wpisu nic nie odejmuje, bankomat odejmuje', () => {
    expect(withPendingBank([tx()], [ex()], [], [], now).bankOut).toBe(0);
    expect(withPendingBank([tx({ amount: 500, fvOverride: 'transfer', store: 'Bankomat', storeKey: 'x' })], [], [], [], now).bankOut).toBe(500);
  });
});

test('Transakcje szukają też w opisie', () => {
  expect(filterTransactions([ex({ description: 'prezent dla Ani' })], { kind: 'all', query: 'ani' })).toHaveLength(1);
});
