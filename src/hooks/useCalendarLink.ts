import { useEffect } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { calendarConnected, connectGoogleCalendar, disconnectGoogleCalendar } from '@/services/googleAuth';
import { refreshGoogleCalendarNow } from './useGoogleCalendarSync';
import { logError } from '@/services/errorLog';

// Stan połączenia z Kalendarzem Google (2026-12-13) — jeden dla onboardingu, kafla Dashboardu i Ustawień.
// null = jeszcze nie sprawdzone. Web: kalendarz przychodzi z telefonu, więc zawsze „nie dotyczy” (false, bez CTA).
export const useCalendarLink = create<{ connected: boolean | null; busy: boolean }>(() => ({ connected: null, busy: false }));

export async function refreshCalendarLink(): Promise<void> {
  useCalendarLink.setState({ connected: await calendarConnected().catch(() => false) });
}

export async function linkGoogleCalendar(): Promise<boolean> {
  if (Platform.OS === 'web' || useCalendarLink.getState().busy) return false;
  useCalendarLink.setState({ busy: true });
  try {
    const ok = await connectGoogleCalendar();
    useCalendarLink.setState({ connected: ok });
    if (ok) refreshGoogleCalendarNow();
    return ok;
  } catch (e) {
    const msg = String((e as any)?.message ?? e);
    if (!/cancel/i.test(msg)) logError('kalendarz: połączenie', e);
    return false;
  } finally {
    useCalendarLink.setState({ busy: false });
  }
}

export async function unlinkGoogleCalendar(): Promise<void> {
  await disconnectGoogleCalendar();
  useCalendarLink.setState({ connected: false });
  refreshGoogleCalendarNow(); // bez tokenu pobranie da [] → wydarzenia Google znikną z appki
}

/** Czy pokazać „Połącz kalendarz” (tylko telefon, gdy sprawdzone i niepołączone). */
export function useCalendarNeedsLink(): boolean {
  const c = useCalendarLink((s) => s.connected);
  useEffect(() => { if (c === null) refreshCalendarLink(); }, [c]);
  return Platform.OS !== 'web' && c === false;
}
