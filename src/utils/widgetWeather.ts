import { readableOnDark } from './readableColor';
import { weatherCodeInfo, rainSummary, fmtTemp, weatherColor, type WeatherData } from './weather';
import { tr } from '@/i18n';

// Snapshot pod natywny widget "Pogoda" (2026-11-13, plugins/withWeatherWidget.js).
// Czyste (zero RN). TEN SAM format zapisuje Kotlin przy samodzielnym odświeżeniu
// (WeatherWidgetProvider.fromForecast) — zmiana pola = zmiana w obu miejscach.
export interface WeatherWidgetHour { t: string; icon: string; temp: string; pop: string; color: string }
export interface WeatherWidgetSnapshot {
  place: string; lat: number; lon: number; fetchedAt: number;
  temp: string; feels: string; label: string; icon: string; color: string; hi: string; lo: string;
  line: string; rain: boolean; hours: WeatherWidgetHour[];
}

// Nazwa ikony lucide ("CloudSun") → drawable widgetu ("wx_cloud_sun").
export const widgetIconName = (lucide: string) => `wx_${lucide.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()}`;

export function buildWeatherWidgetSnapshot(w: WeatherData, lat: number, lon: number, slots = 5): WeatherWidgetSnapshot {
  const isDayAt = (t: string) => {
    const d = w.daily.find((x) => x.date === t.slice(0, 10));
    return d ? t >= d.sunrise && t < d.sunset : true;
  };
  const info = weatherCodeInfo(w.current.code, w.current.isDay);
  const today = w.daily[0];
  const line = rainSummary(w.hourly);
  // Co 3 h od teraz (+3, +6, …) — jak w Kotlinie.
  const hours: WeatherWidgetHour[] = [];
  for (let k = 1; hours.length < slots; k++) {
    const h = w.hourly[3 * k];
    if (!h) break;
    hours.push({
      t: h.time.slice(11, 16),
      icon: widgetIconName(weatherCodeInfo(h.code, isDayAt(h.time)).icon),
      color: readableOnDark(weatherColor(h.code, isDayAt(h.time))),
      temp: fmtTemp(h.temp),
      pop: h.pop >= 20 ? `${h.pop}%` : '',
    });
  }
  return {
    place: w.place, lat, lon, fetchedAt: w.fetchedAt,
    // duża liczba na widgecie = odczuwalna (2026-11-29, jak kafel Dashboardu); `temp` = termometr, mniejszy obok
    temp: fmtTemp(w.current.temp), feels: fmtTemp(w.current.feels), label: tr(info.label), icon: widgetIconName(info.icon), color: readableOnDark(weatherColor(w.current.code, w.current.isDay)),
    hi: today ? fmtTemp(today.max) : '', lo: today ? fmtTemp(today.min) : '',
    line: tr(line), rain: !!line && !line.startsWith('bez'), hours,
  };
}
