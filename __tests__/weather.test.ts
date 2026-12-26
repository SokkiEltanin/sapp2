import { parseWeather, weatherCodeInfo, aqiInfo, rainSummary, cloudSummary, weatherTip, aqiAdvice, type WeatherHour } from '@/utils/weather';
import fc from './fixtures/openmeteo-forecast.json';
import aq from './fixtures/openmeteo-air.json';

// Fixture = prawdziwa odpowiedź Open-Meteo (Rzeszów, 13.11.2026 07:30, deszcz).
describe('parseWeather', () => {
  const w = parseWeather(fc, aq, 'Rzeszów', 1);
  test('bieżące warunki', () => {
    expect(w.place).toBe('Rzeszów');
    expect(w.current.temp).toBe(5);
    expect(w.current.feels).toBeCloseTo(-0.1);
    expect(w.current.humidity).toBe(89);
    expect(w.current.code).toBe(61);
  });
  test('godzinowa zaczyna się od bieżącej godziny, 24 h', () => {
    expect(w.hourly[0].time).toBe('2026-11-13T07:00');
    expect(w.hourly).toHaveLength(24);
  });
  test('dzienna 7 dni + powietrze', () => {
    expect(w.daily).toHaveLength(7);
    expect(w.daily[0].date).toBe('2026-11-13');
    expect(w.air?.aqi).toBe(29);
    expect(w.air?.pm25).toBeCloseTo(9.5);
  });
  test('brak danych o powietrzu → air null, bez wyjątku', () => {
    expect(parseWeather(fc, null, 'X').air).toBeNull();
  });
});

describe('etykiety', () => {
  test('kody WMO', () => {
    expect(weatherCodeInfo(0, true)).toEqual({ label: 'Słonecznie', icon: 'Sun' });
    expect(weatherCodeInfo(0, false).icon).toBe('Moon');
    expect(weatherCodeInfo(61).label).toBe('Słaby deszcz');
    expect(weatherCodeInfo(95).icon).toBe('CloudLightning');
  });
  test('EAQI', () => {
    expect(aqiInfo(15).label).toBe('bardzo dobre');
    expect(aqiInfo(29).label).toBe('dobre');
    expect(aqiInfo(75).label).toBe('złe');
  });
});

describe('rainSummary', () => {
  const h = (hour: number, precip: number, pop = 0): WeatherHour => ({ time: `2026-11-13T${String(hour).padStart(2, '0')}:00`, temp: 5, pop, precip, code: 3 });
  test('pada teraz → do kiedy', () => {
    expect(rainSummary([h(7, 1), h(8, 0.5), h(9, 0), h(10, 0)])).toBe('pada do ok. 09:00');
  });
  test('sucho teraz, deszcz później', () => {
    expect(rainSummary([h(7, 0), h(8, 0), h(9, 0, 80)])).toBe('deszcz ok. 09:00');
  });
  test('sucho cały czas', () => {
    expect(rainSummary([h(7, 0), h(8, 0)])).toBe('bez deszczu przez 12 h');
  });
});

describe('cloudSummary', () => {
  const c = (hour: number, cloud?: number): WeatherHour => ({ time: `2026-11-13T${String(hour).padStart(2, '0')}:00`, temp: 5, pop: 0, precip: 0, code: 3, cloud });
  test('brak danych → pusto', () => expect(cloudSummary([c(7), c(8)])).toBe(''));
  test('bezchmurnie', () => expect(cloudSummary([c(7, 10), c(8, 20)])).toBe('bezchmurnie'));
  test('cały dzień', () => expect(cloudSummary([c(7, 90), c(8, 80)])).toBe('pochmurno cały dzień'));
  test('najdłuższy ciąg', () => expect(cloudSummary([c(7, 10), c(8, 80), c(9, 75), c(10, 90), c(11, 20), c(12, 80), c(13, 10)])).toBe('pochmurno 08:00–11:00'));
  test('pojedyncze godziny → zmienne', () => expect(cloudSummary([c(7, 10), c(8, 80), c(9, 20)])).toBe('zmienne zachmurzenie'));
});

describe('weatherTip', () => {
  // Powietrze ma w panelu własną plakietkę z radą (2026-12-26) — porada pogodowa jej nie powtarza.
  test('złe powietrze nie dubluje plakietki', () => {
    const w = parseWeather(fc, { current: { european_aqi: 75, pm2_5: 50, pm10: 60 } }, 'X');
    expect(weatherTip(w) ?? '').not.toMatch(/powietrze/i);
    expect(aqiAdvice(75)).toBeTruthy();
  });
});

describe('powietrze — brak danych', () => {
  test('same zera od dostawcy = brak danych, nie 0', () => {
    expect(parseWeather(fc, { current: { european_aqi: 0, pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0 } }, 'X').air).toBeNull();
  });
  test('pogoda bez bieżącej temperatury = błąd (zostaje stara), nie 0°', () => {
    expect(() => parseWeather({ ...fc, current: { ...fc.current, temperature_2m: null } }, null, 'X')).toThrow();
  });
  test('prawdziwe dane zostają', () => {
    expect(parseWeather(fc, { current: { european_aqi: 12, pm2_5: 4, pm10: 7 } }, 'X').air?.aqi).toBe(12);
  });
});

import { weatherToneKey, weatherColor, tempColor, WEATHER_TONES } from '@/utils/weather';
describe('kolory pogody', () => {
  test('rodzaje', () => {
    expect(weatherToneKey(0, true)).toBe('sun');
    expect(weatherToneKey(0, false)).toBe('night');
    expect(weatherToneKey(61)).toBe('rain');
    expect(weatherToneKey(65)).toBe('heavy');
    expect(weatherToneKey(53)).toBe('drizzle');
    expect(weatherToneKey(73)).toBe('snow');
    expect(weatherToneKey(95)).toBe('storm');
    expect(weatherToneKey(66)).toBe('freezing');
    expect(weatherToneKey(3)).toBe('cloud');
    expect(weatherColor(71)).toBe(WEATHER_TONES.snow.color);
  });
  test('temperatura → kolor (zimno niebieski, ciepło pomarańcz)', () => {
    expect(tempColor(-20)).toBe('#60a5fa');
    expect(tempColor(30)).toBe('#f97316');
    expect(tempColor(5)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

import { dayRainText } from '../src/utils/weather';
describe('dayRainText — opady słowami', () => {
  const H = (f: (h: number) => { pop: number; precip: number }) => Array.from({ length: 24 }, (_, h) => f(h));
  it('okno po południu z szansą i mm', () => {
    const hours = H((h) => ({ pop: h >= 14 && h < 18 ? 70 : 10, precip: h === 15 ? 1.2 : 0 }));
    expect(dayRainText({ code: 61, pop: 70, precipSum: 4.2, hours }).text).toBe('Deszcz po południu (14–18) · 70% · 4,2 mm');
  });
  it('dwa okna, krótka przerwa łączy', () => {
    const hours = H((h) => ({ pop: [6, 7, 9, 19, 20, 21].includes(h) ? 60 : 0, precip: 0 }));
    expect(dayRainText({ code: 61, pop: 60, precipSum: 0, hours }).text).toBe('Deszcz rano (6–10) i wieczorem (19–22) · 60%');
  });
  it('cały dzień, śnieg, bez opadów, przelotny', () => {
    expect(dayRainText({ code: 73, pop: 90, precipSum: 10, hours: H(() => ({ pop: 80, precip: 0.5 })) }).text).toBe('Śnieg przez cały dzień · 90% · 10 mm');
    expect(dayRainText({ code: 0, pop: 5, precipSum: 0, hours: H(() => ({ pop: 5, precip: 0 })) })).toEqual({ text: 'Bez opadów', wet: false });
    expect(dayRainText({ code: 3, pop: 35, precipSum: 0, hours: H(() => ({ pop: 30, precip: 0 })) }).text).toBe('Możliwy przelotny deszcz · 35%');
  });
});
