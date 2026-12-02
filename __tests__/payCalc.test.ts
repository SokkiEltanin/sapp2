import { netFromGross, grossFromNet, payStatus, employerNet, upcomingPayChanges, turns26 } from '../src/utils/payCalc';

const at = (s: string) => new Date(`${s}T12:00:00`);

describe('status: student i ulga do 26 lat', () => {
  it('student do daty końca studiów, ale najdłużej do 26. urodzin', () => {
    expect(turns26('2001-03-10')).toBe('2027-03-10');
    expect(payStatus(at('2026-12-01'), '2001-03-10', '2027-09-30')).toEqual({ under26: true, student: true });
    expect(payStatus(at('2027-03-11'), '2001-03-10', '2027-09-30')).toEqual({ under26: false, student: false });
    expect(payStatus(at('2026-12-01'), '1995-01-01', '2027-09-30')).toEqual({ under26: false, student: false });
    expect(payStatus(at('2026-12-01'), null, '2027-09-30')).toEqual({ under26: false, student: true });
  });
});

describe('netto z brutto (przybliżenie 2026)', () => {
  it('zlecenie, student < 26: netto = brutto', () => {
    expect(netFromGross(3000, 'zlecenie', { under26: true, student: true }).net).toBe(3000);
  });
  it('umowa o pracę 6000 brutto, po 26 lat — ok. 4410 netto', () => {
    const r = netFromGross(6000, 'uop', { under26: false, student: false });
    expect(r.zus).toBeCloseTo(822.6, 1);
    expect(r.health).toBeCloseTo(465.97, 1);
    expect(r.pit).toBe(291);
    expect(r.net).toBeGreaterThan(4400);
    expect(r.net).toBeLessThan(4430);
  });
  it('umowa o pracę do 26 lat: bez PIT', () => {
    const r = netFromGross(6000, 'uop', { under26: true, student: false });
    expect(r.pit).toBe(0);
    expect(r.net).toBeCloseTo(6000 - 822.6 - 465.97, 0);
  });
  it('brutto z netto odwraca obliczenie', () => {
    const st = { under26: false, student: false };
    const g = grossFromNet(4411.37, 'uop', st);
    expect(Math.abs(netFromGross(g, 'uop', st).net - 4411.37)).toBeLessThan(0.02);
  });
});

describe('pracodawca: netto i nadchodzące zmiany', () => {
  const e = { monthlySalary: 3000, salaryBasis: 'brutto' as const, contract: 'zlecenie' as const, studentUntil: '2027-06-30' };
  it('pensja netto domyślnie bez przeliczeń', () => {
    expect(employerNet({ monthlySalary: 4200 }, at('2026-12-01'), null)).toBe(4200);
  });
  it('student na zleceniu: teraz brutto = netto, po studiach mniej', () => {
    expect(employerNet(e, at('2026-12-01'), '2002-01-01')).toBe(3000);
    const ch = upcomingPayChanges(e, at('2026-12-01'), '2002-01-01');
    expect(ch[0].why).toBe('koniec studiów');
    expect(ch[0].netBefore).toBe(3000);
    expect(ch[0].netAfter).toBeLessThan(2700);
    expect(ch[1].why).toBe('26. urodziny');
    expect(ch[1].netAfter).toBeLessThan(ch[1].netBefore);
  });
});
