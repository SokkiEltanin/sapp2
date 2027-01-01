import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { CalendarEvent } from '@/types/calendar';
import { useCalendarStore } from '@/store/calendarStore';
import { gcalMirror } from '@/utils/gcalMirror';
import { useWorkStore } from '@/store/workStore';
import { isLeaveEvent, isWorkEvent } from '@/utils/workEvents';

// Ostatnio pobrany kalendarz (2026-12-26). `gcalEvents` nie są w zapisie store'a, więc odświeżanie w tle (nowy proces)
// i start bez sieci miały pusty kalendarz — zegarek dostawał dzień bez zmiany w pracy. Klucz `cache-*`: poza kopią.
const KEY = 'cache-gcal';

export async function saveGcalCache(events: CalendarEvent[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const emps = useWorkStore.getState().employers; // starsze zmiany pracy jak w kopii dla komputera (cloudSync `gcal`)
  const mirror = gcalMirror(events, new Date(), emps.length ? (e) => emps.some((x) => isWorkEvent(e, x) || isLeaveEvent(e, x)) : undefined);
  await AsyncStorage.setItem(KEY, JSON.stringify(mirror)).catch(() => {});
}

/** Wczytaj zapamiętany kalendarz, gdy w pamięci nie ma jeszcze żadnego. */
export async function loadGcalCache(): Promise<void> {
  if (Platform.OS === 'web' || useCalendarStore.getState().gcalEvents.length) return;
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    if (Array.isArray(v) && v.length && !useCalendarStore.getState().gcalEvents.length) useCalendarStore.getState().setGcalEvents(v);
  } catch { /* uszkodzony zapis — zaraz przyjdzie nowy */ }
}
