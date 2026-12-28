import { parseTaskWhen, taskWhenDeadline } from '@/utils/taskWhen';
import { futureDues } from '@/utils/taskRepeat';

const now = new Date('2026-12-28T15:00:00'); // poniedziałek
const p = (t: string) => { const w = parseTaskWhen(t, now); return w && { title: w.cleaned, deadline: taskWhenDeadline(w), repeat: w.repeat, label: w.label }; };
test('dni tygodnia', () => {
  expect(p('Śmieci co wtorek 19:00')).toEqual({ title: 'Śmieci', deadline: '2026-12-29T19:00:00', repeat: { unit: 'week', every: 1, days: [2] }, label: 'co wtorek · 19:00' });
  expect(p('Basen co poniedziałek')?.deadline).toBe('2026-12-28');
  expect(p('Basen co poniedziałek o 9')?.deadline).toBe('2027-01-04T09:00:00'); // dziś o 9 już minęło
  expect(p('Trening w poniedziałki i czwartki')).toMatchObject({ title: 'Trening', repeat: { days: [1, 4] } });
  expect(p('Trening co wtorek, czwartek i sobotę')).toMatchObject({ title: 'Trening', deadline: '2026-12-29', repeat: { days: [2, 4, 6] } });
  expect(p('Targ w soboty i niedziele')).toMatchObject({ repeat: { days: [6, 7] } });
  expect(p('Sprzątanie w każdą sobotę')).toMatchObject({ title: 'Sprzątanie', repeat: { days: [6] } });
  expect(p('Plastik co drugą środę')).toMatchObject({ title: 'Plastik', repeat: { unit: 'week', every: 2, days: [3] } });
});
test('dni, tygodnie, miesiące', () => {
  expect(p('Leki codziennie o 8')).toEqual({ title: 'Leki', deadline: '2026-12-29T08:00:00', repeat: { unit: 'day', every: 1 }, label: 'codziennie · 08:00' });
  expect(p('Podlać kwiaty co 3 dni')).toMatchObject({ title: 'Podlać kwiaty', deadline: '2026-12-28', repeat: { unit: 'day', every: 3 } });
  expect(p('Pranie co tydzień')).toMatchObject({ repeat: { unit: 'week', every: 1 }, deadline: '2026-12-28' });
  expect(p('Raport co 2 tygodnie')).toMatchObject({ repeat: { unit: 'week', every: 2 } });
  expect(p('Licznik co miesiąc')).toMatchObject({ repeat: { unit: 'month', every: 1 } });
  expect(p('Czynsz 10. każdego miesiąca')).toMatchObject({ title: 'Czynsz', deadline: '2027-01-10', repeat: { unit: 'month', every: 1, dom: 10 } });
  expect(p('Faktura 31. każdego miesiąca')?.deadline).toBe('2026-12-31');
});
test('zwykłe terminy bez powtarzania', () => {
  expect(p('Spotkanie we wtorek')).toMatchObject({ deadline: '2026-12-29', repeat: undefined });
  expect(p('Obiad w niedziele')).toMatchObject({ deadline: '2027-01-03', repeat: undefined });
  expect(p('Zapytać co dalej')).toBeNull();
  expect(p('codziennie')).toBeNull();
  expect(p('Sprawdzić co 0 dni')).toBeNull();
});
test('przyszłe powtórzenia', () => {
  const t = (deadline: string, repeat: any, status: any = 'pending') => ({ deadline, repeat, status });
  const wk = { unit: 'week', every: 1, days: [2] };
  expect(futureDues(t('2026-12-29', wk), '2026-12-28', '2027-01-20', '2026-12-28')).toEqual(['2027-01-05', '2027-01-12', '2027-01-19']);
  expect(futureDues(t('2026-12-15', wk), '2026-12-01', '2027-01-06', '2026-12-28')).toEqual(['2026-12-29', '2027-01-05']);
  expect(futureDues(t('2026-12-28', { unit: 'day', every: 3 }), '2027-01-01', '2027-01-04', '2026-12-28')).toEqual(['2027-01-03']);
  expect(futureDues(t('2026-12-31', { unit: 'month', every: 1, dom: 31 }), '2027-02-01', '2027-03-31', '2026-12-28')).toEqual(['2027-02-28', '2027-03-31']);
  expect(futureDues(t('2026-12-29', wk, 'done'), '2026-12-28', '2027-02-01', '2026-12-28')).toEqual([]);
});
