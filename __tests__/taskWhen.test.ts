import { parseTaskWhen, taskWhenDeadline } from '@/utils/taskWhen';

// niedziela 20.12.2026, 12:00
const NOW = new Date(2026, 11, 20, 12, 0);
const p = (t: string) => {
  const r = parseTaskWhen(t, NOW);
  return r && { title: r.cleaned, deadline: taskWhenDeadline(r), label: r.label };
};

describe('termin z tytułu zadania', () => {
  it('dzień + godzina w obu kolejnościach', () => {
    expect(p('Kupić mleko jutro 18:00')).toEqual({ title: 'Kupić mleko', deadline: '2026-12-21T18:00:00', label: 'jutro · 18:00' });
    expect(p('Zadzwonić do mamy o 18 jutro')).toEqual({ title: 'Zadzwonić do mamy', deadline: '2026-12-21T18:00:00', label: 'jutro · 18:00' });
    expect(p('Trening dziś o 19:30')?.deadline).toBe('2026-12-20T19:30:00');
    expect(p('Zebranie we wtorek 9:00')).toEqual({ title: 'Zebranie', deadline: '2026-12-22T09:00:00', label: 'wt 22.12 · 09:00' });
  });
  it('sam dzień, dzień tygodnia, data', () => {
    expect(p('Spotkanie w piątek')).toEqual({ title: 'Spotkanie', deadline: '2026-12-25', label: 'pt 25.12' });
    expect(p('Pranie w niedzielę')?.deadline).toBe('2026-12-27');          // dziś niedziela → za tydzień
    expect(p('Kupić prezent 24.12')?.deadline).toBe('2026-12-24');
    expect(p('Bilety na 18.12')).toEqual({ title: 'Bilety', deadline: '2027-12-18', label: '18.12.2027' });
    expect(p('Oddać książkę pojutrze')?.deadline).toBe('2026-12-22');
    expect(p('Przegląd za tydzień')?.deadline).toBe('2026-12-27');
  });
  it('sama godzina: dziś albo jutro, gdy minęła', () => {
    expect(p('Lekarz 15:30')?.deadline).toBe('2026-12-20T15:30:00');
    expect(p('Pociąg o 7.45')?.deadline).toBe('2026-12-21T07:45:00');
  });
  it('bez pomyłek: liczby, kwoty, zła data, sam termin', () => {
    expect(p('Przeczytać rozdział 12')).toBeNull();
    expect(p('Oddać Kasi 3.50')).toBeNull();
    expect(p('Kupić 2 kg')).toBeNull();
    expect(p('Mecz 31.02')).toBeNull();
    expect(p('jutro')).toBeNull();
    expect(p('Spotkanie w pracy')).toBeNull();
  });
});
