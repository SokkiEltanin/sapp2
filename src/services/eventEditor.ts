import { create } from 'zustand';
import type { CalendarEvent } from '@/types/calendar';

// Formularz wydarzenia (2026-11-15, user: "dodajmy możliwość EDYCJI EVENTÓW KALENDARZA
// GOOGLE... formularz super jak na samsungu") — jeden, globalny (app/_layout.tsx),
// otwierany z dowolnego miejsca: szczegóły dnia w Zadaniach, "Najbliższe eventy".
// `task` (2026-12-26): formularz otwarty z przełącznika Zadanie | Wydarzenie w „+” — tytuł i godzina z zadania,
// `back` wraca do zadania (dzień tylko, gdy zmieniony).
export type EventFromTask = { title: string; time?: string; back: (title: string, day?: string) => void };
type Req = { event: CalendarEvent } | { newOn: string; task?: EventFromTask; draft?: { title: string } } | null;
export const useEventEditor = create<{ req: Req }>(() => ({ req: null }));

// Tylko do odczytu — nie otwieramy formularza: święta (`hol-…`, utils/holidays.ts) i wydarzenia z kalendarzy
// telefonu (`dev-…`, services/deviceCalendar.ts — edytuje się je w kalendarzu telefonu).
export const isReadOnlyEvent = (e: { id: string }) => e.id.startsWith('hol-') || e.id.startsWith('dev-');
export const openEventEditor = (event: CalendarEvent) => { if (!isReadOnlyEvent(event)) useEventEditor.setState({ req: { event } }); };
export const openNewEvent = (date: string, task?: EventFromTask) => useEventEditor.setState({ req: { newOn: date, task } });
/** Nowe wydarzenie całodniowe z gotowym tytułem (urlop z Pracy, 2027-01-01). */
export const openNewAllDay = (date: string, title: string) => useEventEditor.setState({ req: { newOn: date, draft: { title } } });
export const closeEventEditor = () => useEventEditor.setState({ req: null });
