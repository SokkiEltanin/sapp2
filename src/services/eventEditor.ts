import { create } from 'zustand';
import type { CalendarEvent } from '@/types/calendar';

// Formularz wydarzenia (2026-11-15, user: "dodajmy możliwość EDYCJI EVENTÓW KALENDARZA
// GOOGLE... formularz super jak na samsungu") — jeden, globalny (app/_layout.tsx),
// otwierany z dowolnego miejsca: szczegóły dnia w Zadaniach, "Najbliższe eventy".
type Req = { event: CalendarEvent } | { newOn: string } | null;
export const useEventEditor = create<{ req: Req }>(() => ({ req: null }));

// Tylko do odczytu — nie otwieramy formularza: święta (`hol-…`, utils/holidays.ts) i wydarzenia z kalendarzy
// telefonu (`dev-…`, services/deviceCalendar.ts — edytuje się je w kalendarzu telefonu).
export const isReadOnlyEvent = (e: { id: string }) => e.id.startsWith('hol-') || e.id.startsWith('dev-');
export const openEventEditor = (event: CalendarEvent) => { if (!isReadOnlyEvent(event)) useEventEditor.setState({ req: { event } }); };
export const openNewEvent = (date: string) => useEventEditor.setState({ req: { newOn: date } });
export const closeEventEditor = () => useEventEditor.setState({ req: null });
