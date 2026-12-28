import { activePains, extendPain, endPain, painByDate, painLabel, painSpanDays, samePlace, isPainActive, cleanWellDays, closeUnconfirmed, painFirst, cleanPains } from '@/utils/wellbeing';
import type { Pain } from '@/types/wellbeing';

const T = '2026-12-01T08:00:00.000Z';
const pain = (o: Partial<Pain>): Pain => ({ id: 'p', area: 'head', part: null, kinds: [], days: {}, endedAt: null, createdAt: T, updatedAt: T, ...o });

describe('samopoczucie: bóle', () => {
  it('otwarte zgłoszenie: czeka na następny wpis (do 30 dni), „przeszło” kończy', () => {
    const p = pain({ days: { '2026-12-10': 3 } });
    expect(isPainActive(p, '2026-12-20')).toBe(true);
    expect(isPainActive(p, '2027-01-10')).toBe(false);
    expect(isPainActive(endPain(p, '2026-12-11'), '2026-12-11')).toBe(false);
    expect(activePains([p, pain({ id: 'q', days: { '2026-10-01': 2 } })], '2026-12-12').map((x) => x.id)).toEqual(['p']);
  });
  it('bez potwierdzenia przy następnym wpisie ból przeszedł (z datą ostatniego dnia)', () => {
    const a = pain({ id: 'a', days: { '2026-12-10': 3 } });
    const b = pain({ id: 'b', days: { '2026-12-10': 2, '2026-12-12': 2 } });
    const c = pain({ id: 'c', days: { '2026-12-12': 4 } });
    const out = closeUnconfirmed([a, b, c], '2026-12-12');
    expect(out[0].endedAt).toBe('2026-12-10');
    expect(out[1]).toBe(b);
    expect(out[2]).toBe(c);
  });
  it('od kiedy: początek przed pierwszym wpisem', () => {
    expect(painFirst(pain({ days: { '2026-12-10': 3 }, since: '2026-12-07' }))).toBe('2026-12-07');
    expect(painSpanDays(pain({ days: { '2026-12-10': 3 }, since: '2026-12-07' }))).toBe(4);
  });
  it('nadal boli: dzień z siłą jak ostatnio, zdejmuje koniec, liczy dni', () => {
    const p = endPain(pain({ days: { '2026-12-10': 4 } }), '2026-12-10');
    const q = extendPain(p, '2026-12-12');
    expect(q.days).toEqual({ '2026-12-10': 4, '2026-12-12': 4 });
    expect(q.endedAt).toBeNull();
    expect(painSpanDays(q)).toBe(3);
    expect(extendPain(q, '2026-12-13', 2).days['2026-12-13']).toBe(2);
  });
  it('siła dnia = najmocniejszy ból', () => {
    const m = painByDate([pain({ days: { a: 2, b: 1 } }), pain({ id: 'q', days: { a: 4 } })]);
    expect(m.get('a')).toBe(4);
    expect(m.get('b')).toBe(1);
  });
  it('podpisy miejsca', () => {
    expect(painLabel(pain({ part: 'ear', side: 'L' }))).toBe('lewe ucho');
    expect(painLabel(pain({ part: 'temple', side: 'P' }))).toBe('prawa skroń');
    expect(painLabel(pain({ area: 'legL', part: 'knee' }))).toBe('lewa noga — kolano');
    expect(painLabel(pain({}))).toBe('głowa — cały obszar');
    expect(painLabel(pain({ area: 'chest', part: 'ribs', side: 'L' }))).toBe('lewe żebra');
    expect(painLabel(pain({ part: 'teeth', teeth: [16] }))).toBe('ząb: prawa górna szóstka');
    expect(painLabel(pain({ part: 'cheek', side: 'L' }))).toBe('lewy policzek');
    expect(painLabel(pain({ part: 'teeth', teeth: [36, 16] }))).toBe('zęby: 16, 36');
    expect(painLabel(pain({ area: 'armL', part: 'fingers', detail: 'thumb' }))).toBe('lewa ręka — kciuk');
  });
  it('to samo miejsce = ten sam ból', () => {
    expect(samePlace({ area: 'head', part: 'ear', side: 'L' }, { area: 'head', part: 'ear', side: 'L' })).toBe(true);
    expect(samePlace({ area: 'head', part: 'ear', side: 'L' }, { area: 'head', part: 'ear', side: 'P' })).toBe(false);
    expect(samePlace({ area: 'head', part: 'teeth', teeth: [16, 17] }, { area: 'head', part: 'teeth', teeth: [17, 16] })).toBe(true);
    expect(samePlace({ area: 'head', part: 'teeth', teeth: [16] }, { area: 'head', part: 'teeth', teeth: [26] })).toBe(false);
    expect(samePlace({ area: 'armL', part: 'fingers', detail: 'thumb' }, { area: 'armL', part: 'fingers', detail: 'index' })).toBe(false);
  });
  it('porządek dni z chmury', () => {
    const d = cleanWellDays([{ id: 'x', date: '2026-12-01', sleepQ: 9, feel: 4, createdAt: T, updatedAt: T }, { date: 'zła' } as never]);
    expect(d).toHaveLength(1);
    expect(d[0].id).toBe('w_2026-12-01');
    expect(d[0].sleepQ).toBeUndefined();
    expect(d[0].feel).toBe(4);
  });
});

describe('samopoczucie: własne rodzaje bólu', () => {
  it('etykieta z id: wbudowane z listy, własne z prefiksu c:', () => {
    const { kindLabel, customKindId } = require('@/types/wellbeing');
    expect(kindLabel('sharp')).toBe('kłujący');
    expect(kindLabel(customKindId('ćmiący'))).toBe('ćmiący');
    expect(kindLabel('nieznany')).toBeUndefined();
  });
  it('dodawanie: bez duplikatów, nazwa wbudowanego = wbudowany, usuwanie z listy', () => {
    const { useWellbeingStore } = require('@/store/wellbeingStore');
    const st = () => useWellbeingStore.getState();
    useWellbeingStore.setState({ customKinds: [] });
    expect(st().addKind('  ćmiący  ')).toBe('c:ćmiący');
    expect(st().addKind('Ćmiący')).toBe('c:ćmiący');
    expect(st().customKinds).toEqual(['ćmiący']);
    expect(st().addKind('Kłujący')).toBe('sharp');
    expect(st().addKind('   ')).toBeNull();
    st().removeKind('ćmiący');
    expect(st().customKinds).toEqual([]);
  });
  it('ból zamknięty przy wyjściu z formularza: „Cofnij” otwiera go znowu', () => {
    const { useWellbeingStore } = require('@/store/wellbeingStore');
    const { useUndoStore, runUndo, dismissUndo } = require('@/services/undo');
    const st = () => useWellbeingStore.getState();
    const T = '2026-12-10T08:00:00.000Z';
    const p = (id: string, area: string, day: string): Pain => ({ id, area, part: null, kinds: [], days: { [day]: 3 }, endedAt: null, createdAt: T, updatedAt: T } as Pain);
    dismissUndo();
    useWellbeingStore.setState({ pains: [p('a', 'head', '2026-12-10'), p('b', 'belly', '2026-12-12')] });
    st().closeUnconfirmed('2026-12-12');
    expect(st().pains.map((x: Pain) => x.endedAt)).toEqual(['2026-12-10', null]);
    expect(useUndoStore.getState().label).toMatch(/^Przeszło: gło/);
    runUndo();
    const back = st().pains.find((x: Pain) => x.id === 'a');
    expect(back.endedAt).toBeNull();
    expect(back.updatedAt > T).toBe(true); // synchronizacja też cofnie
    st().closeUnconfirmed('2026-12-13');
    expect(useUndoStore.getState().label).toBe('Przeszło: 2 miejsca');
    dismissUndo();
    st().closeUnconfirmed('2026-12-13'); // nic do zamknięcia = bez paska
    expect(useUndoStore.getState().label).toBeNull();
    useWellbeingStore.setState({ pains: [] });
  });
  it('czyszczenie z chmury: tylko niepuste napisy, bez powtórek', () => {
    const { cleanKinds } = require('@/store/wellbeingStore');
    expect(cleanKinds(['a', ' a ', 3, '', null, 'b'])).toEqual(['a', 'b']);
    expect(cleanKinds('x')).toEqual([]);
  });
  it('odczucie: swędzenie to nie ból (dni z bólem, osobny epizod, sprzątanie)', () => {
    const T = '2026-12-01T08:00:00.000Z';
    const itch: Pain = { id: 'i', area: 'head', part: 'sinus', sense: 'itch', kinds: [], days: { '2026-12-20': 3 }, endedAt: null, createdAt: T, updatedAt: T };
    const pain: Pain = { ...itch, id: 'p', sense: undefined, days: { '2026-12-21': 2 } };
    expect([...painByDate([itch, pain]).keys()]).toEqual(['2026-12-21']);
    expect(samePlace(itch, pain)).toBe(false);
    expect(samePlace(pain, { ...pain, sense: 'pain' })).toBe(true);
    expect(cleanPains([{ ...itch, sense: 'bzdura' as never }, { ...itch, id: 'j', sense: 'pain' }]).map((p) => p.sense)).toEqual([undefined, undefined]);
    expect(cleanPains([itch])[0].sense).toBe('itch');
  });
});

describe('cofanie zmian bólów', () => {
  const { revertPains, changedPainIds } = require('../src/utils/wellbeing');
  const a = { id: 'a', area: 'head', part: null, kinds: [], days: { '2026-12-20': 2 }, createdAt: 'x', updatedAt: 'x' };
  it('nowy wpis znika, zmieniony wraca', () => {
    const b = { id: 'b', area: 'legL', part: 'knee', kinds: [], days: { '2026-12-21': 3 }, createdAt: 'y', updatedAt: 'y' };
    const a2 = { ...a, days: { ...a.days, '2026-12-21': 4 } };
    const next = [a2, b];
    const ids = changedPainIds([a], next);
    expect(ids.sort()).toEqual(['a', 'b']);
    const back = revertPains(next, [a], ids, 'z');
    expect(back).toEqual([{ ...a, updatedAt: 'z' }]);
  });
  it('usunięty wraca', () => {
    const ids = changedPainIds([a], []);
    expect(revertPains([], [a], ids, 'z')).toEqual([{ ...a, updatedAt: 'z' }]);
  });
});
