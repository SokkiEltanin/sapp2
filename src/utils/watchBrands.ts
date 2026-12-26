// Zegarek / opaska (2026-12-12, pod sprzedaż — zamiast sztywnego „Galaxy Watch”). Dane zdrowia (kroki, sen, tętno)
// idą zawsze przez Health Connect — każda marka ma swoją appkę, która musi do niego wysyłać. Bateria zegarka i
// kafelki na zegarku (plugins/withWearSync.js) działają tylko na Wear OS.
export type WatchBrand = 'samsung' | 'pixel' | 'wearos' | 'garmin' | 'xiaomi' | 'huawei' | 'other';
export interface WatchBrandInfo { key: WatchBrand; short: string; label: string; app: string; wearOs: boolean; hc: boolean }

export const WATCH_BRANDS: WatchBrandInfo[] = [
  { key: 'samsung', short: 'Samsung', label: 'Galaxy Watch', app: 'Samsung Health', wearOs: true, hc: true },
  { key: 'pixel', short: 'Pixel', label: 'Pixel Watch', app: 'Fitbit', wearOs: true, hc: true },
  { key: 'wearos', short: 'Inny Wear OS', label: 'zegarek Wear OS', app: 'appka producenta', wearOs: true, hc: true },
  { key: 'garmin', short: 'Garmin', label: 'Garmin', app: 'Garmin Connect', wearOs: false, hc: true },
  { key: 'xiaomi', short: 'Xiaomi / Amazfit', label: 'Xiaomi / Amazfit', app: 'Mi Fitness lub Zepp', wearOs: false, hc: true },
  { key: 'huawei', short: 'Huawei', label: 'Huawei', app: 'Huawei Health', wearOs: false, hc: false },
  { key: 'other', short: 'Inny', label: 'zegarek / opaska', app: 'appka producenta', wearOs: false, hc: true },
];

export function watchBrand(key: string | null | undefined): WatchBrandInfo | null {
  return WATCH_BRANDS.find((b) => b.key === key) ?? null;
}

/** Jedno zdanie: co zrobić, żeby dane z tej marki dotarły do appki. */
export function watchHowTo(b: WatchBrandInfo | null): string {
  if (!b) return 'wybierz swój zegarek niżej — powiemy, co włączyć';
  if (!b.hc) return `${b.app} nie wysyła danych do Health Connect — kroki i sen wpiszesz ręcznie`;
  return `w ${b.app} włącz synchronizację z Health Connect${b.wearOs ? '' : ' · bateria zegarka tylko na Wear OS'}`;
}
