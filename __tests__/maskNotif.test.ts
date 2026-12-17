import { maskNotif } from '@/utils/bankMissed';

describe('maskNotif — treść powiadomienia bez wrażliwych danych', () => {
  it('zostawia kwotę, datę, godzinę i sprzedawcę; maskuje kartę', () => {
    const t = maskNotif('Płatność kartą', 'Karta *1234: 35,99 PLN w LIDL HETMANSKA 17.12.2026 19:57');
    expect(t).toContain('35,99 PLN');
    expect(t).toContain('LIDL HETMANSKA');
    expect(t).toContain('17.12.2026');
    expect(t).toContain('19:57');
    expect(t).not.toContain('1234');
  });
  it('maskuje kod BLIK, numer konta i e-mail', () => {
    const t = maskNotif('BLIK', 'Twój kod BLIK: 482913. Przelew 1 000,00 zł z konta 12 3456 7890 1234 5678 9012 3456 od jan@kowalski.pl');
    expect(t).not.toContain('482913');
    expect(t).toContain('1 000,00 zł');
    expect(t).not.toContain('3456 7890');
    expect(t).toContain('•••@•••');
  });
  it('samotny kod SMS bez słowa „kod” też znika', () => {
    expect(maskNotif('Bank', 'Potwierdź operację 739214')).not.toContain('739214');
  });
});
