import { normalizeOrder, moveSection, visibleSections, migrateLayoutV1, DEFAULT_ORDER, DEFAULT_HIDDEN, cleanPart, dailyBlocks, defaultPart, hasLately, shownIn } from '@/utils/dashboardLayout';
import { useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { withBody } from '@/store/modulesStore';

describe('układ Dashboardu', () => {
  it('naprawia kolejność: duplikaty, nieznane, brakujące na końcu', () => {
    expect(normalizeOrder(['note', 'note', 'xyz', 'top'])).toEqual(['note', 'top', 'factWeather', 'screen', 'upcoming', 'food']);
    expect(normalizeOrder(null)).toEqual(DEFAULT_ORDER);
  });
  it('przesuwanie w górę/dół z granicami', () => {
    expect(moveSection(DEFAULT_ORDER, 'screen', -1)).toEqual(['top', 'screen', 'factWeather', 'note', 'upcoming', 'food']);
    expect(moveSection(DEFAULT_ORDER, 'top', -1)).toBe(DEFAULT_ORDER);
    expect(moveSection(DEFAULT_ORDER, 'food', 1)).toBe(DEFAULT_ORDER);
  });
  it('widoczne bez ukrytych; jedzenie domyślnie ukryte', () => {
    expect(visibleSections(DEFAULT_ORDER, ['screen', 'factWeather'])).toEqual(['top', 'note', 'upcoming', 'food']);
    expect(visibleSections(DEFAULT_ORDER, DEFAULT_HIDDEN)).toEqual(['top', 'factWeather', 'screen', 'note', 'upcoming']);
  });
  it('stary układ: czas z telefonem na miejsce jedzenia, jedzenie ukryte, reszta jak u usera', () => {
    expect(migrateLayoutV1({ order: ['note', 'food', 'top', 'factWeather', 'upcoming'], hidden: ['upcoming'] }))
      .toEqual({ order: ['note', 'screen', 'food', 'top', 'factWeather', 'upcoming'], hidden: ['upcoming', 'food'] });
    expect(migrateLayoutV1({})).toEqual({ order: DEFAULT_ORDER, hidden: ['food'] });
  });
});

// ── Daily, Finanse i puste kafle (2026-12-31) ──
describe('układ Daily i Finansów', () => {
  const all = { sleep: true, steps: true, spend: true };
  const kinds = (b: ReturnType<typeof dailyBlocks>) => b.map((x) => x.kind);

  test('domyślnie jak dotąd: sen, ciekawostka, Miesiąc obok Ciała', () => {
    const b = dailyBlocks(shownIn('daily', undefined), {}, all);
    expect(kinds(b)).toEqual(['sleep', 'fact', 'combo']);
    expect(b[2]).toMatchObject({ tiles: ['steps', 'mood', 'body'], monthFirst: true });
  });

  test('nowa osoba bez zegarka i wydatków: bez pustych kafli', () => {
    expect(dailyBlocks(shownIn('daily', undefined), {}, { sleep: false, steps: false, spend: false })).toEqual([{ kind: 'fact' }, { kind: 'day', tiles: ['mood', 'body'] }]);
    expect(dailyBlocks(shownIn('daily', undefined), { watch: false, mood: false, body: false }, all)).toEqual([{ kind: 'fact' }, { kind: 'month' }]);
  });

  test('Miesiąc i dzień rozdzielone albo bez Ciała stoją w osobnych rzędach', () => {
    expect(kinds(dailyBlocks(['month', 'fact', 'day'], {}, all))).toEqual(['month', 'fact', 'day']);
    expect(kinds(dailyBlocks(['month', 'day'], { body: false }, all))).toEqual(['month', 'day']);
    expect(dailyBlocks(['day', 'month'], {}, all)).toEqual([{ kind: 'combo', tiles: ['steps', 'mood', 'body'], monthFirst: false }]);
  });

  test('śmieci z zapisu: nieznane wypadają, brakujące dochodzą, stałych nie da się ukryć', () => {
    expect(cleanPart('fin', { order: ['recent', 'x', 'recent'], hidden: ['balance', 'spend', 'x'] })).toEqual({ order: ['recent', 'balance', 'spend', 'work'], hidden: ['spend'] });
    expect(cleanPart('daily', null)).toEqual(defaultPart('daily'));
    expect(shownIn('fin', { order: [], hidden: ['spend'] })).toEqual(['balance', 'work', 'recent']);
  });

  test('zegarek: liczy się ostatnie 30 dni', () => {
    const h = { '2027-01-01': { steps: 5000 }, '2027-03-01': { steps: 0 } };
    expect(hasLately(h, '2027-01-20', (d) => d.steps > 0)).toBe(true);
    expect(hasLately(h, '2027-03-10', (d) => d.steps > 0)).toBe(false);
  });

  test('store: przesuwanie i ukrywanie działa osobno dla ekranów', () => {
    const st = useDashboardLayoutStore.getState;
    st().move('day', -1, 'daily'); st().toggle('sleep', 'daily'); st().toggle('balance', 'fin'); st().toggle('spend', 'fin'); st().toggle('screen', 'start');
    expect(st().daily).toEqual({ order: ['sleep', 'fact', 'day', 'month'], hidden: ['sleep'] });
    expect(st().fin.hidden).toEqual(['spend']);
    expect(st().hidden).toEqual(['food', 'screen']);
    st().reset('daily'); st().reset('fin'); st().reset('start');
    expect(st().daily).toEqual(defaultPart('daily'));
    expect(st().hidden).toEqual(DEFAULT_HIDDEN);
  });

  test('Ciało wydzielone z Humoru: kto wyłączył Humor, nie dostaje go z powrotem', () => {
    expect(withBody({ mood: false }).body).toBe(false);
    expect(withBody({ mood: false, body: true }).body).toBe(true);
    expect(withBody({ mood: true }).body).toBeUndefined();
  });
});
