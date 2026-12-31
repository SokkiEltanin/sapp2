import fs from 'fs';
import { searchSettings } from '@/utils/settingsSearch';
import { odometerJump, oddConsumption, odoForDate } from '@/utils/padEntry';
import { dueLabel } from '@/utils/replacements';
import { maintenancePresets } from '@/utils/vehicleMatch';
import { maintKindOf } from '@/utils/vehicleDeadlines';
import { vsPrevText } from '@/utils/wydatkiData';
import { productGroupLabel } from '@/utils/productMemory';
import { chipLines, shortChipTitle, eventDayTimes } from '@/utils/calChip';
import { matchesDue } from '@/utils/taskFilter';
import { grayRamp } from '@/utils/txGroup';
import { luminance } from '@/utils/notePage';
import { colors } from '@/theme/colors';
import type { CalendarEvent, Task } from '@/types/calendar';

const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test('kafelek kalendarza: długi zakres w dwóch liniach, krótki w jednej', () => {
  expect(chipLines('06:30-14:30', true)).toEqual(['06:30', '–14:30']);
  expect(chipLines('06:30-14:30', false)).toEqual(['06:30–']);
  expect(chipLines('8:00 - 16:00', true)).toEqual(['8–16']);
  expect(chipLines('Dentysta', true)).toEqual(['Dentysta']);
  expect(shortChipTitle('15:00 - 21:00')).toBe('15–21');
});

test('wydarzenie przez północ: każdy dzień ma swoje godziny', () => {
  const e = { date: '2026-12-29', endDate: '2026-12-31', startTime: '22:00', endTime: '06:00' } as CalendarEvent;
  expect(eventDayTimes(e, '2026-12-29')).toEqual({ from: '22:00' });
  expect(eventDayTimes(e, '2026-12-30')).toEqual({ allDay: true });
  expect(eventDayTimes(e, '2026-12-31')).toEqual({ to: '06:00' });
  expect(eventDayTimes({ ...e, endDate: undefined }, '2026-12-29')).toEqual({ from: '22:00', to: '06:00' });
});

test('„Zaległe” obejmuje dzisiejsze zadanie, którego godzina minęła', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-26T12:00:00'));
  const t = (deadline: string) => ({ deadline } as Task);
  expect(matchesDue(t('2026-12-26T08:00:00'), 'overdue', '2026-12-26')).toBe(true);
  expect(matchesDue(t('2026-12-26T18:00:00'), 'overdue', '2026-12-26')).toBe(false);
  expect(matchesDue(t('2026-12-26'), 'overdue', '2026-12-26')).toBe(false);
  jest.useRealTimers();
});

test('szare podpisy czytelne na każdym tle kart, ten sam kolor w obu paletach', () => {
  // `C.mut` w ui/theme.ts to kopia tokenu (plik importuje react-native, więc czytamy tekst).
  expect(fs.readFileSync('src/ui/theme.ts', 'utf8')).toContain(`mut: '${colors.text.muted}'`);
  for (const bg of [colors.bg.card, colors.ui.in, colors.ui.in2]) expect(contrast(colors.text.muted, bg)).toBeGreaterThanOrEqual(4.45);
});

test('pasek podziału: największa część odcina się od karty w obu motywach', () => {
  expect(contrast(grayRamp(3, true)[0], '#FFFFFF')).toBeGreaterThan(10);
  expect(contrast(grayRamp(3, false)[0], '#141414')).toBeGreaterThan(10);
  expect(grayRamp(1, false)).toEqual(['#E6E6E6']);
});

test('procent pod sumą wydatków tylko przy sensownej bazie', () => {
  expect(vsPrevText(0, '0,00 zł')).toBe('miesiąc temu nic');
  expect(vsPrevText(2022, '89,00 zł')).toBe('miesiąc temu 89,00 zł');
  expect(vsPrevText(-12, '500,00 zł')).toBe('-12% vs miesiąc temu (500,00 zł)');
  expect(vsPrevText(-100, '500,00 zł')).toBe('miesiąc temu 500,00 zł');
});

test('nazwa grupy produktów nie kończy się na przyimku', () => {
  expect(productGroupLabel(['Pierś z kurczaka'])).toBe('Pierś z kurczaka');
});

describe('auto: podejrzane liczby pytają zamiast przechodzić po cichu', () => {
  const v = { odometerLog: [{ id: 'o', date: '2026-12-01', km: 150000 }], fuelLog: [], maintenance: [] };
  test('skok licznika', () => {
    expect(odometerJump(v, '2026-12-20', 151200)).toBeNull();
    expect(odometerJump(v, '2026-12-20', 999999)).toBe(849999);
    expect(odometerJump({ odometerLog: [], fuelLog: [], maintenance: [] }, '2026-12-20', 152000)).toBeNull();
  });
  test('spalanie z literówki', () => {
    expect(oddConsumption(6.4)).toBe(false);
    expect(oddConsumption(88.1)).toBe(true);
    expect(oddConsumption(18, true)).toBe(false);
    expect(oddConsumption(null)).toBe(false);
  });
  test('data z przeszłości czyści dzisiejszy przebieg, własny zostaje', () => {
    expect(odoForDate('152480', 152480, '2026-06-01', '2026-12-26')).toBe('');
    expect(odoForDate('140000', 152480, '2026-06-01', '2026-12-26')).toBe('140000');
    expect(odoForDate('', 152480, '2026-12-26', '2026-12-26')).toBe('152480');
  });
});

test('termin dawno po czasie w miesiącach, OC w szablonach auta', () => {
  expect(dueLabel(-595)).toBe('20 mies. po terminie');
  expect(dueLabel(-30)).toBe('30 dni po terminie');
  expect(maintenancePresets('car').some((p) => maintKindOf(p) === 'oc')).toBe(true);
});

test('szukanie w Ustawieniach: nazwa sekcji, opcje, bez polskich znaków', () => {
  const secs = [
    { title: 'Finanse', items: [{ label: 'Kategorie', description: '' }, { label: 'Osoby', description: 'kto płacił' }] },
    { title: 'Wygląd i język', items: [{ label: 'Motyw', description: '', options: [{ label: 'ciemny' }, { label: 'jasny' }] }] },
  ];
  expect(searchSettings(secs, 'finanse')).toHaveLength(2);
  expect(searchSettings(secs, 'Ciemny').map((i) => i.label)).toEqual(['Motyw']);
  expect(searchSettings(secs, 'wyglad')).toHaveLength(1);
  expect(searchSettings(secs, 'placil').map((i) => i.label)).toEqual(['Osoby']);
  expect(searchSettings(secs, '  ')).toEqual([]);
});

test('czerwone napisy i ikony mają jaśniejszy kolor (`redTxt` / `warnInk`), tła zostają przy `red`', () => {
  for (const bg of [colors.bg.card, colors.ui.in, colors.ui.in2]) expect(contrast(colors.accent.redTxt, bg)).toBeGreaterThanOrEqual(4.5);
  expect(fs.readFileSync('src/ui/theme.ts', 'utf8')).toContain(`warnInk: '${colors.accent.redTxt}'`);
  const files = ['src', 'app'].flatMap((d) => (fs.readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
  const bad = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /(?<![A-Za-z])color(:|=\{) ?((colors|c)\.accent\.red|C\.warn)\b/.test(l)).map((l) => `${f}: ${l.trim().slice(0, 80)}`));
  expect(bad).toEqual([]);
});
