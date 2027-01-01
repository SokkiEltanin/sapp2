import { makeTranslator, trPieces } from '../src/i18n/translate';

const t = makeTranslator({
  'Zadania': 'Tasks',
  'Dodaj': 'Add',
  '{0} zadań': '{0} tasks',
  'czeka {0}': '{0} waiting',
  'kopia w chmurze: {0}': 'cloud backup: {0}',
  '{0} z {1}': '{1} of {0}',
  'brak': 'none',
  'wibracje {0}{1}': 'vibration {0}{1}',
  'średnia': 'medium',
}, { 'grudnia': 'Dec', 'dziś': 'today', 'Grudzień': 'December' }).tr;

test('dokładne teksty i białe znaki', () => {
  expect(t('Zadania')).toBe('Tasks');
  expect(t('  Dodaj ')).toBe('  Add ');
  expect(t('Biedronka')).toBe('Biedronka');
  expect(t('42,50')).toBe('42,50');
});

test('wzory, kolejność i rekurencja', () => {
  expect(t('5 zadań')).toBe('5 tasks');
  expect(t('czeka 5 zadań')).toBe('5 tasks waiting');
  expect(t('kopia w chmurze: brak')).toBe('cloud backup: none');
  expect(t('3 z 7')).toBe('7 of 3');
  expect(t('wibracje średnia · tło 3 h')).toBe('vibration medium · tło 3 h');
});

test('słowa: miesiące i dziś w złożonych napisach', () => {
  expect(t('16 grudnia')).toBe('16 Dec');
  expect(t('Grudzień · 780 km')).toBe('December · 780 km');
  expect(t('kopia w chmurze: dziś 14:02')).toBe('cloud backup: today 14:02');
  expect(t('niedziś')).toBe('niedziś');
});

test('złożone napisy, spacje na brzegu klucza i tekst usera (2026-12-27)', () => {
  const { EN, EN_WORDS } = jest.requireActual('../src/i18n/en');
  const e = makeTranslator(EN, EN_WORDS);
  expect(e.tr('5W-30 · filtr OC 593/4 · + filtr oleju, filtr powietrza')).toBe('5W-30 · filter OC 593/4 · + oil filter, air filter');
  expect(e.tr('do zatwierdzenia · dziś 11:23')).not.toMatch(/until|zatw/);
  expect(e.tr('Długi dzień, ale udało się wyjść')).toBe('Długi dzień, ale udało się wyjść');
  expect(e.tr('Seria 5 dni — zrób jedno zadanie')).toBe('5-day streak — do one task');
});

test('sklejane etykiety czytnika (2026-12-30)', () => {
  const { EN, EN_WORDS } = jest.requireActual('../src/i18n/en');
  const { tr } = makeTranslator(EN, EN_WORDS);
  const l = (s: string) => trPieces(tr, s);
  expect(l('Kwota: puste')).toBe('Amount: empty');
  expect(l('Kwota: 87,40')).toBe('Amount: 87,40');
  expect(l('Computer 100%, ładuje się')).toBe('Computer 100%, charging');
  expect(l('Jak się spało? Tak sobie')).toMatch(/^How .*\? So-so$/);
  expect(l('Rozrywka: 0%, zostało 500,00 zł')).toMatch(/: 0%, 500,00 zł left$/);
  expect(l('Dodaj')).toBe(tr('Dodaj'));
});

it('gotowe angielskie zdanie zostaje bez zmian (2026-12-30)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { EN, EN_WORDS } = require('../src/i18n/en');
  const { tr } = makeTranslator(EN, EN_WORDS);
  expect(tr('Buy 2 eggs, so we do not run out of it')).toBe('Buy 2 eggs, so we do not run out of it');
  expect(tr('Tydzień w górach, a pogoda dopisała nam przez wszystkie dni')).toBe('Tydzień w górach, a pogoda dopisała nam przez wszystkie dni');
  expect(tr('So 12 gru')).toMatch(/^sat 12 Dec$/i);
});

test('pusty warunkowy ogon wzoru (2027-01-01)', () => {
  const t = makeTranslator({ 'Wypłaty ÷ godziny.{0}': 'Paychecks ÷ hours.{0}', 'w {0} włącz zgodę{1}': 'in {0} allow it{1}', 'Kopia: {0}': 'Backup: {0}' }, {}).tr;
  expect(t('Wypłaty ÷ godziny.')).toBe('Paychecks ÷ hours.');
  expect(t('w Fitbit włącz zgodę')).toBe('in Fitbit allow it');
  expect(t('Kopia: 5')).toBe('Backup: 5');
});
