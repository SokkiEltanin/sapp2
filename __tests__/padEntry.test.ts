import { parseNumberInput } from '@/utils/numberInput';
import { clipNumber, padPress, padValue, padText, resolveOdometer, odometerBounds, odometerProblem, type PadKey, odometerFromText, groupDigits } from '@/utils/padEntry';

const type = (keys: string, o = { decimals: 2, maxInt: 3 }, start = '') => [...keys].reduce((t, k) => padPress(t, (k === '<' ? 'back' : k) as PadKey, o), start);

describe('klawiatura w arkuszu', () => {
  it('przecinek, dwa miejsca, limity i kasowanie', () => {
    expect(type('17,09')).toBe('17,09');
    expect(type('17,095')).toBe('17,09');
    expect(type(',5')).toBe('0,5');
    expect(type('1,2')).toBe('1,2');
    expect(type('07')).toBe('7');
    expect(type('1234')).toBe('123');
    expect(type('12,3<<4')).toBe('124');
    expect(type('12,', { decimals: 0, maxInt: 7 })).toBe('12');
    expect(padValue('17,')).toBe(17); expect(padValue('')).toBeNull();
    expect(padText(99.8, 2)).toBe('99,80'); expect(padText(undefined, 2)).toBe('');
  });
  it('pole wybrane ponownie: cyfra zaczyna od nowa, ⌫ poprawia końcówkę', () => {
    const o = { decimals: 2, maxInt: 3, fresh: true };
    expect(padPress('17,09', '8', o)).toBe('8');
    expect(padPress('17,09', 'back', o)).toBe('17,0');
  });
});

describe('przebieg z końcówki', () => {
  const last = 278336;
  it('najbliższa liczba nie mniejsza od ostatniej', () => {
    expect(resolveOdometer('587', last)).toEqual({ km: 278587, prefix: '278' });
    expect(resolveOdometer('120', last)).toEqual({ km: 279120, prefix: '279' });
    expect(resolveOdometer('336', last).km).toBe(278336);
    expect(resolveOdometer('050', 278990).km).toBe(279050);
    expect(resolveOdometer('012', 999990).km).toBe(1000012);
  });
  it('cała liczba zostaje jak wpisana (także za mała); w trakcie pisania nic nie zmyśla', () => {
    expect(resolveOdometer('278587', last)).toEqual({ km: 278587, prefix: '' });
    expect(resolveOdometer('270000', last).km).toBe(270000);
    expect(resolveOdometer('2785', last).km).toBeNull();
    expect(resolveOdometer('27858', last).km).toBeNull();
    expect(resolveOdometer('9587', last)).toEqual({ km: 279587, prefix: '27' });
    expect(resolveOdometer('12500', null).km).toBe(12500);
    expect(resolveOdometer('', last).km).toBeNull();
  });
  const v: any = { odometerLog: [{ id: 'o', date: '2026-12-20', km: 278900 }], maintenance: [],
    fuelLog: [{ id: 'a', date: '2026-12-10', odometerKm: 278000 }, { id: 'b', date: '2026-12-14', odometerKm: 278336 }] };
  it('granice wg daty; mniejszy niż wcześniejszy odczyt = błąd', () => {
    expect(odometerBounds(v, '2026-12-25').lo?.km).toBe(278900);
    expect(odometerBounds(v, '2026-12-16')).toMatchObject({ lo: { km: 278336 }, hi: { km: 278900 } });
    expect(odometerProblem(v, '2026-12-25', 278587)?.kind).toBe('low');
    expect(odometerProblem(v, '2026-12-16', 278587)).toBeNull();
    expect(odometerProblem(v, '2026-12-16', 279500)?.kind).toBe('high');
    // tankowanie rano, licznik wpisany wieczorem tego samego dnia
    expect(odometerProblem(v, '2026-12-20', 278700)).toBeNull();
    expect(odometerProblem({ fuelLog: [], odometerLog: [] } as any, '2026-12-20', 5)).toBeNull();
  });
});

describe('przebieg z pola tekstowego i kwoty wklejone', () => {
  const v = { fuelLog: [], maintenance: [], odometerLog: [{ id: 'o', date: '2026-12-01', km: 278336 }] } as any;
  it('końcówka dopisuje resztę, cała liczba i starsza data bez zmian', () => {
    expect(odometerFromText(v, '2026-12-20', '587')).toBe(278587);
    expect(odometerFromText(v, '2026-12-20', '279 100')).toBe(279100);
    expect(odometerFromText(v, '2026-11-01', '587')).toBe(587);
    expect(odometerFromText(v, '2026-12-20', '')).toBe(0);
  });
  it('kwota ze spacją albo kropką tysięcy', () => {
    expect(parseNumberInput('1 234,50')).toBe(1234.5);
    expect(parseNumberInput('1.234,50')).toBe(1234.5);
    expect(parseNumberInput('12.50')).toBe(12.5);
    expect(parseNumberInput('12,')).toBe(12);
  });
  it('spacje co trzy cyfry tylko w części całkowitej', () => {
    expect(groupDigits('278587')).toBe('278 587');
    expect(groupDigits('4904,31')).toBe('4 904,31');
  });
});

describe('liczba ze schowka', () => {
  const zl = { decimals: 2, maxInt: 7 }, km = { decimals: 0, maxInt: 7 };
  const t = (s: string, o = zl) => clipNumber(s, o)?.text ?? null;
  it('zapisy kwot z banków i sklepów', () => {
    for (const s of ['2,136.09', '2 136,09', '2\u00a0136,09 zł', '2.136,09 PLN', 'PLN 2136.09', '-2 136,09 zł', '2136,09\n', "2'136.09"]) expect(t(s)).toBe('2136,09');
    expect(t('1 234 567,8')).toBe('1234567,8');
    expect(t('1.234')).toBe('1234');
    expect(t('12.5')).toBe('12,5');
    expect(t('0,99')).toBe('0,99');
    expect(clipNumber('12,99 €', zl)).toEqual({ text: '12,99', unit: '€' });
    expect(clipNumber('5 eur', zl)?.unit).toBe('EUR');
  });
  it('nie liczby: konto, telefon, data, godzina, zdanie, kod', () => {
    for (const s of ['12 1020 1026 0000 0422 7020 1111', '600 700 800', '27.12.2026', '2026-12-27', '18:30', 'Kwota 45,00', 'abc', '', '0', '0,00', '1,2,3', '1.23.456']) expect(t(s)).toBeNull();
  });
  it('kwota nie wchodzi do przebiegu ani za długa do małego pola', () => {
    expect(t('2136,09', km)).toBeNull();
    expect(t('278 587 km', km)).toBe('278587');
    expect(t('2136,00', km)).toBe('2136');
    expect(t('2136,09', { decimals: 2, maxInt: 3 })).toBeNull();
  });
});
