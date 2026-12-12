import { parseBankNotification } from '@/utils/bankNotification';

// Inne banki (2026-12-12, pod sprzedaż) — typowe formaty powiadomień; prawdziwe teksty dopisywać, gdy się pojawią.
describe('parseBankNotification — inne banki', () => {
  test('mBank: zakup kartą z saldem po przecinku', () => {
    const r = parseBankNotification('mBank', 'Zakup kartą: -25,99 PLN, BIEDRONKA 123 WARSZAWA. Dostępne: 1 234,56 PLN')!;
    expect([r.amount, r.direction, r.method]).toEqual([25.99, 'out', 'card']);
    expect(r.store).toBe('BIEDRONKA 123 WARSZAWA');
  });
  test('mBank: wpływ od nadawcy z tytułem', () => {
    const r = parseBankNotification('mBank', 'Wpływ: +1 500,00 PLN od JAN KOWALSKI, tytuł: Czynsz')!;
    expect([r.amount, r.direction]).toEqual([1500, 'in']);
    expect(r.store).toContain('JAN KOWALSKI');
  });
  test('ING: płatność kartą „w” + saldo nie wchodzi do sklepu', () => {
    const r = parseBankNotification('ING Bank Śląski', 'Płatność kartą 18,40 PLN w ZABKA Z1234 KRAKOW. Saldo: 900,00 PLN')!;
    expect([r.amount, r.direction]).toEqual([18.4, 'out']);
    expect(r.store).toBe('ZABKA Z1234 KRAKOW');
  });
  test('PKO IKO: sklep zaraz po kwocie', () => {
    const r = parseBankNotification('IKO', 'Płatność kartą 7,99 PLN ROSSMANN 120 POZNAN')!;
    expect(r.amount).toBe(7.99);
    expect(r.store).toBe('ROSSMANN 120 POZNAN');
  });
  test('Santander: autoryzacja na kwotę', () => {
    const r = parseBankNotification('Santander', 'Autoryzacja karty *1234 na kwotę 59,00 PLN w ORLEN STACJA 55')!;
    expect([r.amount, r.direction]).toEqual([59, 'out']);
    expect(r.store).toBe('ORLEN STACJA 55');
  });
  test('Revolut: sprzedawca w tytule, kwota z symbolem €', () => {
    const r = parseBankNotification('Starbucks', 'Paid €4.50')!;
    expect([r.amount, r.currency, r.direction]).toEqual([4.5, 'EUR', 'out']);
    expect(r.store).toBe('Starbucks');
  });
  test('Revolut po polsku: otrzymano od', () => {
    const r = parseBankNotification('Revolut', 'Otrzymano 100,00 zł od Anna Nowak')!;
    expect([r.amount, r.currency, r.direction]).toEqual([100, 'PLN', 'in']);
  });
  test('BLIK w sklepie internetowym', () => {
    const r = parseBankNotification('Alior Bank', 'Płatność BLIK 120,00 PLN w Allegro.pl')!;
    expect([r.amount, r.method]).toEqual([120, 'blik']);
    expect(r.store).toBe('Allegro.pl');
  });
  test('data w formacie z kropkami', () => {
    const r = parseBankNotification('Millennium', 'Transakcja kartą 12,00 PLN dnia 05.12.2026 14:22 w LIDL')!;
    expect(r.dateISO).toBe('2026-12-05T14:22:00');
  });
  test('samo saldo bez transakcji → nic', () => {
    expect(parseBankNotification('mBank', 'Saldo: 1 234,56 PLN')).toBeNull();
  });
});
