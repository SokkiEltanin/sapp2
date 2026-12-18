import { easter, polishHolidays, holidayEvents } from '@/utils/holidays';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('holidays', () => {
  it('Wielkanoc', () => {
    expect(iso(easter(2024))).toBe('2024-03-31');
    expect(iso(easter(2025))).toBe('2025-04-20');
    expect(iso(easter(2026))).toBe('2026-04-05');
    expect(iso(easter(2027))).toBe('2027-03-28');
  });
  it('ruchome i Wigilia', () => {
    const h = polishHolidays(2026);
    const by = (n: string) => h.find((x) => x.name === n)!;
    expect(by('Boże Ciało').date).toBe('2026-06-04');
    expect(by('Zielone Świątki').date).toBe('2026-05-24');
    expect(by('Tłusty czwartek').date).toBe('2026-02-12');
    expect(by('Wigilia').kind).toBe('off');
    expect(h.filter((x) => x.kind === 'off')).toHaveLength(14);
  });
  it('tryby', () => {
    expect(holidayEvents('off', 2026, 2026)).toHaveLength(0);
    expect(holidayEvents('free', 2026, 2026).every((e) => e.id.startsWith('hol-off-'))).toBe(true);
    expect(holidayEvents('all', 2026, 2027).length).toBe(polishHolidays(2026).length * 2);
  });
});
