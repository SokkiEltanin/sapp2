import { makeTranslator } from '../src/i18n/translate';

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
  expect(t('wibracje średnia · tło 3 h')).toBe('vibration średnia · tło 3 h');
});

test('słowa: miesiące i dziś w złożonych napisach', () => {
  expect(t('16 grudnia')).toBe('16 Dec');
  expect(t('Grudzień · 780 km')).toBe('December · 780 km');
  expect(t('kopia w chmurze: dziś 14:02')).toBe('cloud backup: today 14:02');
  expect(t('niedziś')).toBe('niedziś');
});
