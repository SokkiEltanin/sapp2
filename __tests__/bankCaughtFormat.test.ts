import { caughtFormatOf, pushCaught, amountRange, storeRange, tokenize, applyTemplate, buildPattern } from '@/utils/bankTemplates';

describe('złapane formaty powiadomień', () => {
  const a = 'Płatność kartą Zakup 12,50 PLN w ZABKA Z1234 WARSZAWA';
  const b = 'Płatność kartą Zakup 1 234,56 PLN w BIEDRONKA 77 KRAKOW';
  const txA = { amount: 12.5, currency: 'PLN', store: 'ZABKA', direction: 'out' as const, method: 'card' as const };
  const txB = { amount: 1234.56, currency: 'PLN', store: 'BIEDRONKA', direction: 'out' as const, method: 'card' as const };

  it('znajduje kwotę i sklep w słowach przykładu', () => {
    const t = tokenize(b);
    expect(amountRange(t, 1234.56)).toEqual([3, 4]);
    expect(storeRange(t, 'BIEDRONKA', [3, 4])).toEqual([7, 7]);
    expect(storeRange(t, 'LIDL', null)).toBeNull();
  });

  it('ten sam format w różnych sklepach = jeden wpis z licznikiem', () => {
    const fa = caughtFormatOf(a, 'pl.pkobp.iko', txA)!;
    const fb = caughtFormatOf(b, 'pl.pkobp.iko', txB)!;
    expect(fa).not.toBeNull();
    expect(fa.id).toBe(fb.id);
    let list = pushCaught([], fa, '2026-12-01T00:00:00Z');
    list = pushCaught(list, fb, '2026-12-02T00:00:00Z');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ count: 2, example: b, firstAt: '2026-12-01T00:00:00Z', lastAt: '2026-12-02T00:00:00Z' });
  });

  it('zaznaczenia z formatu dają wzór, który czyta ten przykład', () => {
    const f = caughtFormatOf(b, null, txB)!;
    const built = buildPattern(tokenize(f.example), f.amount, f.store);
    if (!built.ok) throw new Error('wzór');
    const tx = applyTemplate({ pattern: built.pattern, order: built.order, direction: f.direction, method: f.method }, f.example, '');
    expect(tx).toMatchObject({ amount: 1234.56, store: 'BIEDRONKA' });
  });

  it('bez kwoty w treści — brak formatu', () => {
    expect(caughtFormatOf('Płatność kartą w ZABKA', null, txA)).toBeNull();
  });
});
