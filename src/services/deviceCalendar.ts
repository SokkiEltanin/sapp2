import { Platform, Linking } from 'react-native';
import type { CalendarEvent } from '@/types/calendar';
import { mapDeviceEvent } from '@/utils/deviceCalendarMap';

// Kalendarze telefonu (2026-12-19, user: „na Xiaomi z listopada nie łapie”): Android CalendarContract przez
// expo-calendar — kalendarz Xiaomi/lokalny, inne konta, drugie kalendarze Google. Tylko ODCZYT (uprawnienie
// READ_CALENDAR; WRITE_CALENDAR musi być w app.json, bo expo-calendar pyta o oba naraz — appka nic nie zapisuje). Wybór kalendarzy: store/deviceCalendarStore.ts, Ustawienia → Kalendarz.
// Moduł natywny ładowany leniwie: web i stary APK bez modułu → brak funkcji, bez wywrotki.

type CalMod = typeof import('expo-calendar');
let mod: CalMod | null | undefined;
function cal(): CalMod | null {
  if (mod !== undefined) return mod;
  if (Platform.OS !== 'android') return (mod = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-calendar') as CalMod;
  } catch {
    mod = null;
  }
  return mod;
}

export interface DeviceCalendar { id: string; title: string; color: string; account: string; google: boolean; hidden: boolean; owner: string }

export const deviceCalendarsSupported = (): boolean => !!cal();

/** Czy appka może czytać kalendarze telefonu; `ask` = pokaż systemowe pytanie, jeśli jeszcze nie ma zgody. */
export async function deviceCalendarPermission(ask: boolean): Promise<boolean> {
  const c = cal();
  if (!c) return false;
  try {
    const cur = await c.getCalendarPermissionsAsync();
    if (cur.granted || !ask) return cur.granted;
    // Zablokowane (2026-12-20, audyt UX): po odmowie Android drugi raz nie pokazuje okienka — przycisk nic nie
    // robił. Wtedy ustawienia appki (Uprawnienia → Kalendarz); arkusz sprawdza zgodę po powrocie do appki.
    if (cur.canAskAgain === false) { await Linking.openSettings().catch(() => {}); return false; }
    return (await c.requestCalendarPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Stan zgody do UI: 'blocked' = system już nie zapyta, tylko ustawienia appki. */
export async function deviceCalendarPermState(): Promise<'granted' | 'ask' | 'blocked'> {
  const c = cal();
  if (!c) return 'ask';
  try {
    const cur = await c.getCalendarPermissionsAsync();
    return cur.granted ? 'granted' : cur.canAskAgain === false ? 'blocked' : 'ask';
  } catch {
    return 'ask';
  }
}

export async function listDeviceCalendars(): Promise<DeviceCalendar[]> {
  const c = cal();
  if (!c || !(await deviceCalendarPermission(false))) return [];
  try {
    const list = await c.getCalendarsAsync(c.EntityTypes.EVENT);
    // Też ukryte w kalendarzu telefonu (2026-12-20, user: zmiany dziewczyny w kalendarzu „Rodzina” nie łapały się) —
    // ukryty kalendarz to nadal czyjeś wydarzenia; w liście z dopiskiem.
    return list
      .map((k) => ({
        id: String(k.id),
        title: k.title || k.name || 'Kalendarz',
        color: k.color || '#8A8A8A',
        account: k.source?.name || k.ownerAccount || '',
        google: k.source?.type === 'com.google',
        hidden: k.isVisible === false,
        owner: k.ownerAccount || '',
      }))
      .sort((a, b) => a.account.localeCompare(b.account) || a.title.localeCompare(b.title));
  } catch {
    return [];
  }
}

/** Ile wydarzeń ma każdy kalendarz w oknie −60…+60 dni — w liście widać, gdzie są np. zmiany. */
export async function countDeviceEvents(ids: string[], days = 60): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const c = cal();
  if (!c || !ids.length || !(await deviceCalendarPermission(false))) return out;
  try {
    const from = new Date(); from.setDate(from.getDate() - days); from.setHours(0, 0, 0, 0);
    const to = new Date(); to.setDate(to.getDate() + days);
    for (const e of await c.getEventsAsync(ids, from, to)) {
      const k = String(e.calendarId);
      out.set(k, (out.get(k) ?? 0) + 1);
    }
  } catch {}
  return out;
}

/** Wydarzenia z wybranych kalendarzy telefonu: ~13 miesięcy wstecz (stawka i porównanie miesięcy) + rok naprzód. */
// Błąd odczytu = null (zostają poprzednie), nie pusta lista.
export async function fetchDeviceEvents(ids: string[], daysBack = 400, daysForward = 365): Promise<CalendarEvent[] | null> {
  const c = cal();
  if (!c || !ids.length || !(await deviceCalendarPermission(false))) return [];
  try {
    const colors = new Map((await c.getCalendarsAsync(c.EntityTypes.EVENT)).map((k) => [String(k.id), k.color]));
    const known = ids.filter((id) => colors.has(id));
    if (!known.length) return [];
    const from = new Date(); from.setDate(from.getDate() - daysBack); from.setHours(0, 0, 0, 0);
    const to = new Date(); to.setDate(to.getDate() + daysForward);
    const raw = await c.getEventsAsync(known, from, to);
    const out: CalendarEvent[] = [];
    for (const e of raw) {
      const m = mapDeviceEvent(e, colors.get(String(e.calendarId)) ?? undefined);
      if (m) out.push(m);
    }
    return out;
  } catch {
    return null;
  }
}
