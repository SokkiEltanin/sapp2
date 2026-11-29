import { countdownParts, formatCountdown } from '@/utils/countdown';

describe('countdown — countdownParts/formatCountdown', () => {
  const now = new Date(2026, 0, 1, 12, 0, 0);

  test('kilka dni naprzód → "X dni Yh"', () => {
    const target = new Date(2026, 0, 4, 15, 0, 0); // 3 dni 3h
    const p = countdownParts(target, now);
    expect(p.days).toBe(3);
    expect(p.hours).toBe(3);
    expect(p.past).toBe(false);
    expect(formatCountdown(p)).toBe('3 dni 3h');
  });

  test('dokładnie 1 dzień → liczba pojedyncza "dzień"', () => {
    const target = new Date(2026, 0, 2, 12, 0, 0);
    const p = countdownParts(target, now);
    expect(formatCountdown(p)).toBe('1 dzień 0h');
  });

  test('mniej niż dzień, kilka godzin → "Xh Ym"', () => {
    const target = new Date(2026, 0, 1, 15, 30, 0); // 3h30m
    const p = countdownParts(target, now);
    expect(p.days).toBe(0);
    expect(p.hours).toBe(3);
    expect(formatCountdown(p)).toBe('3h 30m');
  });

  test('mniej niż godzina → tylko minuty', () => {
    const target = new Date(2026, 0, 1, 12, 20, 0);
    const p = countdownParts(target, now);
    expect(p.hours).toBe(0);
    expect(formatCountdown(p)).toBe('20 min');
  });

  test('wydarzenie już minęło → past:true, "już się zaczęło"', () => {
    const target = new Date(2026, 0, 1, 10, 0, 0);
    const p = countdownParts(target, now);
    expect(p.past).toBe(true);
    expect(formatCountdown(p)).toBe('już się zaczęło');
  });

  test('wydarzenie trwa TERAZ (totalMs=0) → traktowane jako już trwające', () => {
    const p = countdownParts(now, now);
    expect(p.past).toBe(true);
  });
});

import { eventEnd, countdownPhase, agoParts } from '@/utils/countdown';

describe('odliczanie: koniec wydarzenia i "ile temu"', () => {
  const ev = { date: '2026-11-28', startTime: '10:00', endTime: '21:00' };
  const start = new Date(2026, 10, 28, 10, 0);
  const end = eventEnd(ev, start);

  test('koniec z endTime; przed / w trakcie / po', () => {
    expect(end.getTime()).toBe(new Date(2026, 10, 28, 21, 0).getTime());
    expect(countdownPhase(start, end, new Date(2026, 10, 27, 12, 0)).phase).toBe('before');
    const during = countdownPhase(start, end, new Date(2026, 10, 28, 18, 30));
    expect(during.phase).toBe('during');
    expect(during.parts.hours).toBe(2);
    const after = countdownPhase(start, end, new Date(2026, 10, 30, 9, 0)); // pn rano, skończyło się sob 21:00
    expect(after.phase).toBe('after');
    expect(agoParts(end, new Date(2026, 10, 30, 9, 0))).toEqual({ big: '2', unit: 'dni temu' });
    expect(agoParts(end, new Date(2026, 10, 29, 9, 0))).toEqual({ big: '1', unit: 'dzień temu' });
  });

  test('zmiana przez północ i wydarzenie całodniowe / wielodniowe', () => {
    const night = eventEnd({ date: '2026-11-28', startTime: '22:00', endTime: '06:00' }, new Date(2026, 10, 28, 22, 0));
    expect(night.getTime()).toBe(new Date(2026, 10, 29, 6, 0).getTime());
    const allDay = eventEnd({ date: '2026-12-24' }, new Date(2026, 11, 24));
    expect(allDay.getTime()).toBe(new Date(2026, 11, 25).getTime());
    const trip = eventEnd({ date: '2026-08-16', endDate: '2026-08-24' }, new Date(2026, 7, 16));
    expect(trip.getTime()).toBe(new Date(2026, 7, 25).getTime());
    // całodniowe skończone o północy: następnego dnia rano to "1 dzień temu", nie "godz. temu"
    expect(agoParts(allDay, new Date(2026, 11, 25, 8, 0))).toEqual({ big: '1', unit: 'dzień temu' });
  });

  test('"ile temu": godziny i minuty', () => {
    expect(agoParts(end, new Date(2026, 10, 28, 23, 30))).toEqual({ big: '2', unit: 'godz. temu' });
    expect(agoParts(end, new Date(2026, 10, 28, 21, 10))).toEqual({ big: '10', unit: 'min temu' });
  });
});
