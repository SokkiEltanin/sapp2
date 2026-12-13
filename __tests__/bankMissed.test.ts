import { isMissedCandidate, maskDigits, pushMissed, missedReport, MISSED_MAX } from '../src/utils/bankMissed';

describe('bankMissed', () => {
  it('bierze powiadomienia z kwotą, pomija kody', () => {
    expect(isMissedCandidate('Mój Bank', 'Transakcja 12,50 PLN w SKLEP')).toBe(true);
    expect(isMissedCandidate('Bank', 'Wpływ: PLN 1 200,00')).toBe(true);
    expect(isMissedCandidate('Bank', 'Twój kod BLIK: 123456, kwota 50,00 zł')).toBe(false);
    expect(isMissedCandidate('Bank', 'Zalogowano do bankowości')).toBe(false);
  });
  it('maskuje długie ciągi cyfr, kwoty zostawia', () => {
    expect(maskDigits('Przelew z 12 3456 7890 1234 kwota 1 800,00 zł')).toBe('Przelew z ••••••1234 kwota 1 800,00 zł');
    expect(maskDigits('karta 4111111111111111')).toBe('karta ••••••1111');
    expect(maskDigits('kwota 245,10 zł')).toBe('kwota 245,10 zł');
    expect(maskDigits('wpływ 1 234 567,00 PLN')).toBe('wpływ 1 234 567,00 PLN');
  });
  it('dedup, najnowsze pierwsze, limit', () => {
    let l = pushMissed([], 'A', 'x 1,00 zł', 'pl.bank');
    l = pushMissed(l, 'A', 'x 1,00 zł', 'pl.bank');
    expect(l).toHaveLength(1);
    for (let i = 0; i < 30; i++) l = pushMissed(l, 'B', `y ${i},00 zł`, null);
    expect(l).toHaveLength(MISSED_MAX);
    expect(l[0].text).toBe('y 29,00 zł');
    expect(missedReport(l.slice(0, 1))).toContain('[?] B');
  });
});
