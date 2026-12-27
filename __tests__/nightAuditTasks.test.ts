import { parseTaskWhen, taskWhenDeadline } from '@/utils/taskWhen';
import { eventCoversDay } from '@/types/calendar';
import { countdownParts } from '@/utils/countdown';
import { filterTasks, EMPTY_TASK_FILTER } from '@/utils/taskFilter';
import { wearEvents, wearNext } from '@/utils/wearSnapshot';

// Nocny audyt zadań i kalendarza (2026-12-27).
const now = new Date(2026, 11, 27, 12, 0); // niedziela
const w = (t: string, at = now) => { const x = parseTaskWhen(t, at); return x ? [x.cleaned, taskWhenDeadline(x)] : null; };

test('termin z tytułu: dzień bez „w”, bez ogonków, za N dni, data słowem, goła godzina po dniu', () => {
  expect(w('Lekarz piątek 18:00')).toEqual(['Lekarz', '2027-01-01T18:00:00']);
  expect(w('Lekarz w piatek 18:00')).toEqual(['Lekarz', '2027-01-01T18:00:00']);
  expect(w('Wizyta za 2 tygodnie 18:00')).toEqual(['Wizyta', '2027-01-10T18:00:00']);
  expect(w('Wizyta za 3 dni o 18')).toEqual(['Wizyta', '2026-12-30T18:00:00']);
  expect(w('Kolacja 1 stycznia 19:00')).toEqual(['Kolacja', '2027-01-01T19:00:00']);
  expect(w('Fryzjer jutro 18')).toEqual(['Fryzjer', '2026-12-28T18:00:00']);
  expect(w('Fryzjer o 18 jutro')).toEqual(['Fryzjer', '2026-12-28T18:00:00']);
  expect(w('Mleko jutro')).toEqual(['Mleko', '2026-12-28']);
});

test('niezrozumiały dzień nie robi się „dziś”', () => {
  for (const t of ['Lekarz w przyszły piątek 10:00', 'Raport 31.02 18:00', 'Wizyta za miesiąc 18:00', 'Rozdział 12', 'Urodziny 29.02 10:00']) expect(w(t)).toBeNull();
  expect(w('Spotkanie w pracy 18:00')).toEqual(['Spotkanie w pracy', '2026-12-27T18:00:00']);
});

const ev = (o: object) => ({ id: 'x', title: 'Nocka', allDay: false, priority: 'normal', createdAt: '', ...o }) as never;
test('koniec o 0:00 nie zajmuje następnego dnia; zegarek nie dubluje nocki', () => {
  const kino = ev({ date: '2026-12-28', endDate: '2026-12-29', startTime: '22:00', endTime: '00:00' });
  expect([eventCoversDay(kino, '2026-12-28'), eventCoversDay(kino, '2026-12-29')]).toEqual([true, false]);
  const nocka = ev({ date: '2026-12-27', endDate: '2026-12-28', startTime: '22:00', endTime: '06:00' });
  expect(wearEvents([nocka], now).map((e) => `${e.day} ${e.time}`)).toEqual(['dziś od 22:00', 'jutro do 06:00']);
  expect(wearNext([ev({ date: '2026-12-26', endDate: '2026-12-28', startTime: '08:00', endTime: '16:00' })], now)).toHaveLength(1);
});

test('odliczanie przez zmianę czasu i kolejność zadań po godzinie', () => {
  const p = countdownParts(new Date(2027, 2, 28, 10), new Date(2027, 2, 27, 10));
  expect([p.days, p.hours, p.minutes]).toEqual([1, 0, 0]);
  const back = countdownParts(new Date(2026, 9, 25, 10), new Date(2026, 9, 24, 10));
  expect([back.days, back.hours]).toEqual([1, 0]);
  const t = (id: string, deadline: string) => ({ id, title: id, deadline, status: 'pending', tags: [], priority: 'normal', createdAt: '', updatedAt: '' }) as never;
  expect(filterTasks([t('b', '2026-12-28T20:00:00'), t('a', '2026-12-28T08:00:00'), t('c', '2026-12-28')], EMPTY_TASK_FILTER, '2026-12-27').map((x) => x.id)).toEqual(['c', 'a', 'b']);
});
