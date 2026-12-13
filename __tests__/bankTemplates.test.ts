import { bankBody, tokenize, buildPattern, applyTemplate, parseWithTemplates, guessAmount, generalize, type BankTemplate } from '../src/utils/bankTemplates';

const teach = (title: string, text: string, amount: [number, number], store: [number, number] | null, extra: Partial<BankTemplate> = {}): BankTemplate => {
  const tokens = tokenize(bankBody(title, text));
  const r = buildPattern(tokens, amount, store);
  if (!r.ok) throw new Error(r.error);
  return { id: 't', pkg: null, pattern: r.pattern, order: r.order, direction: 'out', method: 'card', example: '', amount, store, createdAt: '', updatedAt: '', ...extra };
};

describe('bankTemplates', () => {
  it('uczy się z jednego przykładu i czyta inne kwoty/sklepy', () => {
    // tokeny: Nowa(0) operacja(1) kartą(2) 11,11(3) PLN(4) w(5) BIEDRONKA(6) 4744(7) POZNAN(8)
    const t = teach('Nowa operacja kartą', '11,11 PLN w BIEDRONKA 4744 POZNAN', [3, 3], [6, 6]);
    expect(applyTemplate(t, 'Nowa operacja kartą', '1 234,56 PLN w LIDL SP Z O.O. 12 KRAKOW')).toMatchObject({ amount: 1234.56, store: 'LIDL SP Z O.O', currency: 'PLN', method: 'card' });
    expect(applyTemplate(t, 'Nowa operacja kartą', '5,00 EUR w ZARA')).toMatchObject({ amount: 5, store: 'ZARA', currency: 'EUR' });
    expect(applyTemplate(t, 'Przelew z konta', '5,00 PLN do X')).toBeNull();
  });
  it('sklep przed kwotą (Revolut: sklep w tytule)', () => {
    const t = teach('Biedronka', 'Zapłacono 12,49 zł', [2, 2], [0, 0]);
    expect(applyTemplate(t, 'Żabka Polska', 'Zapłacono 7,99 zł')).toMatchObject({ amount: 7.99, store: 'Żabka Polska' });
  });
  it('kwota sklejona z tekstem i cyfry dowolne', () => {
    const t = teach('Obciążenie', 'Data:06-02-2021 Kwota:111.11PLN', [2, 2], null, { direction: 'out' });
    expect(applyTemplate(t, 'Obciążenie', 'Data:17-09-2026 Kwota:1,111.11PLN')).toMatchObject({ amount: 1111.11, currency: 'PLN' });
  });
  it('zamaskowane cyfry z przykładu pasują do prawdziwych', () => {
    expect(new RegExp(generalize('••••••1234')).test('12 3456 7890 1234')).toBe(true);
  });
  it('wpływ: domyślny sklep i błędy zaznaczenia', () => {
    const t = teach('Wpływ', 'na konto 50,00 PLN', [3, 3], null, { direction: 'in', method: 'transfer' });
    expect(applyTemplate(t, 'Wpływ', 'na konto 2 000,00 PLN')).toMatchObject({ amount: 2000, store: 'Przelew', direction: 'in' });
    expect(buildPattern(['a', 'b'], null, null)).toMatchObject({ ok: false });
    expect(buildPattern(['12', 'zł'], [0, 0], null)).toMatchObject({ ok: false });
    expect(buildPattern(['12,00', 'zł'], [0, 0], [0, 1])).toMatchObject({ ok: false });
  });
  it('wzory banku przed ogólnymi; podpowiedź kwoty', () => {
    const a = teach('X', 'kwota 1,00 zł', [2, 2], null, { id: 'a', pkg: 'pl.bank', direction: 'in' });
    const b = teach('X', 'kwota 1,00 zł', [2, 2], null, { id: 'b', pkg: null, direction: 'out' });
    expect(parseWithTemplates([b, a], 'X', 'kwota 3,00 zł', 'pl.bank')?.direction).toBe('in');
    expect(parseWithTemplates([b, a], 'X', 'kwota 3,00 zł', 'inny')?.direction).toBe('out');
    expect(guessAmount(tokenize('Saldo: 100,00 PLN zapłacono 1 234,56 zł'))).toEqual([4, 5]);
  });
});
