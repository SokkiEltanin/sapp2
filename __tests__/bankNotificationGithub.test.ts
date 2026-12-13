import { parseBankNotification as p } from '../src/utils/bankNotification';

// Formaty z publicznego repo rogatty/mobile-apps-notifications-to-ynab (MIT) — mBank, Citi Handlowy, Revolut (PL).
describe('bank: formaty z GitHuba', () => {
  it('mBank: płatność kartą', () => {
    const t = p('Nowa operacja kartą', '11,11 PLN w JMP S.A. BIEDRONKA 4744 POZNAN (POZNA')!;
    expect(t).toMatchObject({ amount: 11.11, direction: 'out', method: 'card' });
    expect(t.store).toMatch(/^JMP S\.A BIEDRONKA/);
  });
  it('mBank: przelew z konta', () => {
    const t = p('Przelew z konta', '111,11 PLN do PAYPRO SPÓŁKA AKCYJNA UL.KANCLERSKA 15 60-327 POZNAŃ POLSKA')!;
    expect(t).toMatchObject({ amount: 111.11, direction: 'out', method: 'transfer', store: 'PAYPRO SPÓŁKA AKCYJNA' });
  });
  it('mBank: BLIK i wpływ', () => {
    expect(p('Płatność BLIK', '11,11 PLN')).toMatchObject({ amount: 11.11, method: 'blik', direction: 'out' });
    expect(p('Nowy przelew', '1 111,11 PLN wpłynęło od PAYPRO SPÓŁKA AKCYJNA')).toMatchObject({ amount: 1111.11, direction: 'in', store: 'PAYPRO SPÓŁKA AKCYJNA' });
  });
  it('Citi: kwoty z separatorem tysięcy', () => {
    expect(p('Zasilenie konta', 'Zasilenie konta: 1111 Data:08-02-2021 Kwota zasilenia:1,111.11PLN  Citi Handlowy')).toMatchObject({ amount: 1111.11, direction: 'in' });
    expect(p('Obciążenie Konta Citibank', 'Obciążenie rachunku o numerze: 1111 Data: 17-09-2021 Kwota obciążenia: 1,111.11PLN  Citi Handlowy')).toMatchObject({ amount: 1111.11, direction: 'out' });
    expect(p('Obciążenie Konta Osobistego Citibank', 'Odnotowaliśmy transakcję na rachunku o numerze:1111 Data:06-02-2021 Kwota:111.11PLN  Citi Handlowy')).toMatchObject({ amount: 111.11 });
  });
  it('Revolut: sprzedawca po „w:”', () => {
    expect(p('Backblaze', ' 💼 Zapłacono 1,11 USD (11,11 zł) w: Backblaze')).toMatchObject({ amount: 1.11, currency: 'USD', store: 'Backblaze' });
    expect(p('Żabka', 'Zapłacono 12,49 zł w: Żabka')).toMatchObject({ amount: 12.49, store: 'Żabka' });
  });
});
