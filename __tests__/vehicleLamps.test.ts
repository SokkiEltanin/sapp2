import { vehicleLamps } from '@/utils/vehicleDeadlines';

const now = new Date(2026, 11, 13);
const base = { fuelLog: [], odometerLog: [], partIntervals: {} as Record<string, { months?: number; km?: number }> };

test('rozrząd po okresie świeci na czerwono, świeży nie świeci; brak OC/przeglądu/oleju = szare', () => {
  const lamps = vehicleLamps({ ...base, maintenance: [
    { id: 'a', label: 'Rozrząd', date: '2020-01-10', intervalMonths: 60 },
    { id: 'b', label: 'Płyn hamulcowy', date: '2026-10-01', intervalMonths: 24 },
  ] } as any, now);
  expect(lamps[0]).toMatchObject({ label: 'Rozrząd', tone: 'late', target: { type: 'work' } });
  expect(lamps.find((l) => l.label === 'Płyn hamulcowy')).toBeUndefined();
  expect(lamps.filter((l) => l.tone === 'missing').map((l) => l.label).sort()).toEqual(['OC', 'Olej', 'Przegląd']);
});

test('część z przypomnieniem (filtr) świeci, gdy niedługo', () => {
  const lamps = vehicleLamps({ ...base, partIntervals: { 'Filtr kabinowy': { months: 12 } }, maintenance: [
    { id: 'o', label: 'Wymiana oleju', kind: 'olej', date: '2025-12-20', intervalMonths: 12, parts: ['Filtr oleju', 'Filtr kabinowy'] },
  ] } as any, now);
  const f = lamps.find((l) => l.label === 'Filtr kabinowy');
  expect(f).toMatchObject({ tone: 'soon', target: { type: 'part', name: 'Filtr kabinowy' } });
  expect(lamps.find((l) => l.label === 'Olej')).toMatchObject({ tone: 'soon' });
});
