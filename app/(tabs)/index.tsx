import { nLat, plural } from '@/utils/plural';
import { useEffect, useMemo, useState } from 'react';
import { pickDailyInsight, markSeen, dayNumber } from '@/utils/insightRotation';
import { useInsightSeenStore } from '@/store/insightSeenStore';
import LazyMount from '@/components/design/LazyMount';
import { Text, View, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { clearParams, openTab, openScreen } from '@/services/nav';
import { usePopupStore } from '@/store/popupStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { warrantyEvents } from '@/utils/warranty';
import { DashboardScreen, type DashData } from '@/ui/DashboardScreen';
import { T, S, R, C, F } from '@/ui/theme';
import WydatkiModal from '@/components/dashboard/WydatkiModal';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { colors } from '@/theme/colors';
import { useTagPrefsStore, seedHighlightTags, allKnownTags } from '@/store/tagPrefsStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useWeather } from '@/hooks/useWeather';
import { useWeatherStore } from '@/store/weatherStore';
import { weatherCodeInfo, rainSummary, staleLabel, aqiInfo, fmtTemp, weatherColor, weatherToneKey, precipIntensity, precipRate } from '@/utils/weather';
import WeatherSheet from '@/components/weather/WeatherSheet';
import BatterySheet from '@/components/battery/BatterySheet';
import ScreenTimeSheet from '@/components/screen/ScreenTimeSheet';
import InsightsSheet from '@/components/insights/InsightsSheet';
import { useInsights } from '@/hooks/useInsights';
import { useScreenTimeStore, useAppIconsStore } from '@/store/screenTimeStore';
import { screenTimeAvailable } from '@/services/screenTime';
import { useAppCategoryStore } from '@/store/appCategoryStore';
import { lastScreenDays, vsUsual, catOf, CAT_COLOR, ymd as screenYmd } from '@/utils/screenTime';
import { useMinuteClock } from '@/hooks/useMinuteClock';
import { useProfileStore } from '@/store/profileStore';
import { nextBirthday } from '@/utils/profile';
import { useGoogleCalendarSync } from '@/hooks/useGoogleCalendarSync';
import { todayISO } from '@/utils/date';
import { parseDeadline, deadlineHasTime } from '@/utils/taskDeadline';
import { foodByMonth } from '@/utils/foodStats';
import { useCountdownStore } from '@/store/countdownStore';
import { formatCountdown, eventEnd as countdownEventEnd, countdownPhase, agoParts } from '@/utils/countdown';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { upcomingPayments } from '@/utils/recurringBills';
import type { PendingFx } from '@/utils/fx';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { vehicleStats, mainCarId, summarizeVehicle } from '@/utils/vehicleMatch';
import { upcomingAllDay } from '@/utils/upcomingAllDay';
import { dashOf, vehicleDeadlines, deadlineText, MAINT_KIND_SHORT, careStats } from '@/utils/vehicleDeadlines';
import { activeVehicles, bodyOf, vehicleUsesFuel, vehicleHasOdometer, type Vehicle } from '@/types/vehicles';
import FuelSheet from '@/components/vehicles/FuelSheet';
import { useDeviceBatteries } from '@/hooks/useDeviceBatteries';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { openNote, openNewNote } from '@/services/notesNav';
import { openEventEditor, openNewEvent, isReadOnlyEvent } from '@/services/eventEditor';
import { CalendarDays } from 'lucide-react-native';
import EmptyState from '@/components/design/EmptyState';
import type { CalendarEvent } from '@/types/calendar';
import type { Expense } from '@/types/finances';
import { haptic } from '@/utils/haptics';
import EventDetailSheet from '@/components/calendar/EventDetailSheet';
import { Tag, splitTag } from '@/ui/layout';
import { useCalendarNeedsLink, linkGoogleCalendar } from '@/hooks/useCalendarLink';
import { DATE_LOCALE } from '@/i18n';

// Nawyki (woda/słodycze/trening, 2026-11-02) — kafle usunięte 2026-11-09 (user: "wywalimy streaki"),
// store i jego dane usunięte 2026-12-20 (utils/backupSnapshot.ts RETIRED_KEYS).
// Faza 3.12 (2026-11-02, user: "masz w sapp jak były połączenia z health czemu
// nie możesz tego zrobić na podstawie jak tam") — Sen DOSTAŁ realny Health
// Connect (port z sapp, `src/services/healthConnectService.ts`), ten sam
// store'owy wzorzec co nawyki: `useHealthSync()` odświeża cache w tle (cicho,
// bez promptu — zgoda przyznawana TYLKO z przycisku w Ustawieniach),
// `useHealthStore` czyta ostatni snapshot. Bez zegarka/braku zgody →
// `sleep: null`, kit renderuje zaprojektowany stan pusty.
// 2026-11-13: sen USUNIĘTY z Dashboardu (jest w Daily) — w jego miejscu pogoda
// (hooks/useWeather.ts, components/weather/WeatherSheet.tsx).
// - Kalendarz/jedzenie/transakcje/saldo/48h — bez zmian, te same store'y/hooki.

function eventStart(e: CalendarEvent): Date | null {
  if (!e.startTime) return null;
  const dayKey = (e.date || '').slice(0, 10);
  const [h, mi] = e.startTime.split(':').map(Number);
  const d = new Date(`${dayKey}T00:00:00`);
  d.setHours(h, mi, 0, 0);
  return d;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Od tygodnia w przód data zamiast dnia (2026-12-26: dwa różne poniedziałki wyglądały tak samo).
const dayMonth = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
// "Dziś 14:30" / "Jutro" / "Śr 09:15" — ten sam format co design/app-design.html's
// `whenTxt`/timeline (sekcja "DASHBOARD: 48h", `DN=['Dziś','Jutro','Wt']`), tylko
// uogólniony na realne daty zamiast mockowych indeksów dni.
function whenLabel(d: Date, now: Date): string {
  const dayDiff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86400000);
  const dayLabel = dayDiff < 0 ? 'Zaległe' : dayDiff === 0 ? 'Dziś' : dayDiff === 1 ? 'Jutro' : dayDiff >= 7 ? dayMonth(d) : d.toLocaleDateString(DATE_LOCALE, { weekday: 'short' });
  const time = d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' });
  return `${dayLabel} ${time}`;
}
// Jak whenLabel, bez godziny — stałe opłaty mają tylko DZIEŃ płatności, nie
// godzinę, "Dziś 00:00" wyglądałoby jak błąd.
function whenLabelDayOnly(d: Date, now: Date): string {
  const dayDiff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86400000);
  if (dayDiff < 0) return 'Zaległe'; // po terminie; sam dzień tygodnia wyglądał jak przyszły (2026-12-27)
  if (dayDiff === 0) return 'Dziś';
  if (dayDiff === 1) return 'Jutro';
  if (dayDiff >= 7) return dayMonth(d);
  return d.toLocaleDateString(DATE_LOCALE, { weekday: 'short' });
}

export default function Dashboard() {
  const [wydatkiOpen, setWydatkiOpen] = useState(false);
  const [wydatkiTab, setWydatkiTab] = useState<'food' | 'fixed' | 'variable'>('food');
  // Szczegóły wydarzenia (2026-11-30): kafel Najbliższe i kafel Odliczanie → EventDetailSheet.
  const [detailId, setDetailId] = useState<string | null>(null);
  // Tap na konkretną transakcję w "Ostatnie transakcje" (2026-11-04, user: "klikam
  // w wydatek dany to pokazuje mi konkretnie ten wydatek") — wcześniej `onOpen('tx',
  // id)` IGNOROWAŁ `id` i zawsze otwierał ogólny WydatkiModal (zakładka "Zmienne"),
  // ten sam popup niezależnie KTÓRĄ pozycję się tapnęło. Teraz: ten sam wzorzec co
  // finances.tsx (TransactionsModal→tap→edycja) — `AddExpenseModal` w trybie edycji
  // konkretnego `Expense`.
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const calendarTasks = useCalendarStore((st) => st.tasks);
  const calendarEvents = useCalendarStore((st) => st.events);
  const gcalEvents = useCalendarStore((st) => st.gcalEvents);
  const setSelectedDate = useCalendarStore((st) => st.setSelectedDate);
  const expenses = useExpensesStore((st) => st.expenses);
  const subscriptions = useSubscriptionsStore((st) => st.subscriptions);
  const dismissedBills = useSubscriptionsStore((st) => st.dismissedBills);
  // 2026-11-08, user: "jak wchodzę do apki to kalendarz sie nie ładuje na
  // dashbordzie a powinien... tylko rozsądnie bez lagów" — wcześniej TYLKO
  // `tasks.tsx` odświeżał `gcalEvents`, więc Dashboard pokazywał cokolwiek
  // zostało w store z ostatniej sesji dopóki user nie odwiedził Zadań.
  // Współdzielony hook z throttle'em (5 min, jak `useHealthSync`) — "bez
  // lagów" znaczy że szybkie przełączanie Dashboard↔Zadania NIE odpala
  // drugiego fetcha zaraz po pierwszym.
  useGoogleCalendarSync();
  // `now` co minutę i po powrocie do appki (hooks/useMinuteClock.ts) — "Teraz" i
  // "Najbliższe eventy" chowają zakończone wydarzenia na bieżąco. Cięższe liczenia
  // (jedzenie, wymiany, rachunki) dalej raz na dzień (`dayNow`).
  const now = useMinuteClock();
  const birthDate = useProfileStore((st) => st.birthDate);
  const today = todayISO();
  const dayNow = useMemo(() => new Date(), [today]); // eslint-disable-line react-hooks/exhaustive-deps

  // Baterie telefonu i zegarka (2026-11-16) — kafel w miejscu Ciekawostki (ta jest w Daily).
  const batteries = useDeviceBatteries();
  const watchLow = useThresholdsStore((st) => st.t.watchBatteryPct);

  // 6 zamiast 4 miesięcy (2026-11-09, user: "jak jest średnia jedzenia z innych
  // miesięcy to możesz tam zrobic zeby bylo ich trochę więcej bo wydluzylismy
  // kafelek a tyle zostało samo miesięcy") — kafel dostał pełną szerokość (span 4)
  // przy usuwaniu "Jedzenie PLN/dzień" (patrz DashboardScreen.tsx), ale liczba
  // słupków została ta sama co przy wąskim kaflu (span 3), więc zostawiała pustą
  // przestrzeń. `MONTH_SHORT` (foodStats.ts) ma 12 unikalnych etykiet w obrębie
  // roku — 6 nie koliduje (brak przejścia przez Styczeń wstecz), 12 by kolidowało.
  const foodMonths = useMemo(() => foodByMonth(expenses, 6, dayNow), [expenses, dayNow]);

  const allEvents = useMemo(() => [...calendarEvents, ...gcalEvents], [calendarEvents, gcalEvents]);
  // wyróżnione tagi: jednorazowe przeniesienie UR/PUR dla istniejącej instalacji (store/tagPrefsStore.ts)
  useEffect(() => { if (!useTagPrefsStore.getState().seeded) seedHighlightTags(allKnownTags(calendarTasks, allEvents)); }, [calendarTasks, allEvents]);

  const calNeedsLink = useCalendarNeedsLink();
  const upcomingEvent = useMemo(() => {
    const list = allEvents
      .map((e) => {
        const start = eventStart(e);
        if (!start) return null;
        const end = e.endTime ? countdownEventEnd(e, start) : start;
        return { e, start, end };
      })
      .filter((x): x is { e: CalendarEvent; start: Date; end: Date } => !!x && x.end.getTime() > now.getTime())
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    // Trwa kilka naraz (delegacja 20–31.12 i dzisiejsza zmiana) → to, które zaczęło się ostatnie.
    const running = list.filter((x) => x.start.getTime() <= now.getTime());
    return running[running.length - 1] ?? list[0] ?? null;
  }, [allEvents, now]);

  // "Odliczanie" (2026-11-09, user: "ten kafelek po prawej finansów ostatnich na
  // dashboardzie, ten PLN per dzień" — czyli DOKŁADNIE to miejsce, Rząd 4 prawa
  // strona, dawniej "Bezpieczne wydatki") — zastępuje je realną funkcją: user
  // RĘCZNIE wybiera JEDEN event kalendarza (`countdownStore.ts`, świadomy wybór,
  // nie "najbliższy" jak kafelek "Teraz"), kafel liczy do niego w dół, coraz
  // drobniejsza jednostka w miarę zbliżania (`utils/countdown.ts`). Tick co 60s
  // (NIE co sekundę — appka świadomie unika żywych tickerów, patrz
  // src/types/work.ts). `countdownEventStart` (NIE `eventStart` wyżej) — tamten
  // zwraca `null` dla eventów całodniowych (celowo, zasila "Teraz"/timeline, które
  // dbają o realny czas zegarowy); odliczanie ma sens też dla "Wakacje" bez
  // konkretnej godziny, więc pada tu na północ dnia.
  const [countdownPickerOpen, setCountdownPickerOpen] = useState(false);
  const selectedCountdownId = useCountdownStore((st) => st.selectedEventId);
  const setSelectedCountdownId = useCountdownStore((st) => st.setSelectedEventId);
  const countdownEventStart = (e: CalendarEvent): Date => {
    const d = new Date(`${(e.date || '').slice(0, 10)}T00:00:00`);
    if (e.startTime) {
      const [h, mi] = e.startTime.split(':').map(Number);
      d.setHours(h || 0, mi || 0, 0, 0);
    }
    return d;
  };
  const upcomingCountdownEvents = useMemo(() => {
    const nowMs = now.getTime();
    return allEvents
      .map((e) => ({ e, start: countdownEventStart(e) }))
      .filter((x) => x.start.getTime() > nowMs)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, 1000);
  }, [allEvents, now]);
  // Powtarzalne (zmiany w pracy, siłownia) zajmowały całą listę (2026-12-26): z każdego tytułu najbliższe,
  // reszta po stuknięciu „jeszcze N”.
  const [cdOpenTitles, setCdOpenTitles] = useState<string[]>([]);
  const cdRepeats = useMemo(() => {
    const m = new Map<string, number>();
    for (const { e } of upcomingCountdownEvents) { const k = (e.title ?? '').trim().toLowerCase(); m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  }, [upcomingCountdownEvents]);
  // Limit po zwinięciu powtórek (2027-01-02): przed nim wakacje za 3 miesiące ginęły za zmianami i siłownią.
  const [cdLimit, setCdLimit] = useState(40);
  const cdAll = useMemo(() => {
    const seenT = new Set<string>();
    return upcomingCountdownEvents.filter(({ e }) => {
      const k = (e.title ?? '').trim().toLowerCase();
      if ((cdRepeats.get(k) ?? 0) < 3 || cdOpenTitles.includes(k) || e.id === selectedCountdownId) return true;
      if (seenT.has(k)) return false;
      seenT.add(k); return true;
    });
  }, [upcomingCountdownEvents, cdRepeats, cdOpenTitles, selectedCountdownId]);
  const countdownChoices = useMemo(() => cdAll.slice(0, cdLimit), [cdAll, cdLimit]);
  const selectedCountdownEvent = useMemo(
    () => allEvents.find((e) => e.id === selectedCountdownId) ?? null,
    [allEvents, selectedCountdownId],
  );
  const countdown = useMemo(() => {
    void now; // przelicz co minutę
    if (!selectedCountdownEvent) return null;
    // Kafel pionowy (2026-11-22, user: "wysoki, a wszystko zbite na środku"): części osobno,
    // tag z "[JD] …" jako pigułka, kiedy (dzień tygodnia + data + godzina).
    const ev = selectedCountdownEvent;
    const start = countdownEventStart(ev);
    const tm = /^\s*\[([^\]]+)\]\s*/.exec(ev.title ?? '');
    const wd = start.toLocaleDateString(DATE_LOCALE, { weekday: 'short' }).replace('.', '');
    const when = `${wd} ${start.getDate()}.${String(start.getMonth() + 1).padStart(2, '0')}${ev.startTime ? ` · ${ev.startTime.slice(0, 5)}` : ''}`;
    // Po starcie (2026-11-29, user: "skończyło się w sobotę, a dalej pokazuje 'teraz'"): w trakcie =
    // "teraz" + ile do końca, po końcu = "X dni temu" — zostaje, aż user wybierze nowe albo wyłączy.
    const end = countdownEventEnd(ev, start);
    const { phase, parts } = countdownPhase(start, end, now);
    const ago = phase === 'after' ? agoParts(end, now) : null;
    return {
      text: phase === 'before' ? formatCountdown(parts) : phase === 'during' ? 'teraz' : `${ago!.big} ${ago!.unit}`.trim(),
      parts, phase, ago, when,
      eventTitle: (tm ? ev.title.slice(tm[0].length) : ev.title).trim() || ev.title,
      tag: tm ? tm[1].trim() : null, color: ev.color ?? null,
    };
  }, [selectedCountdownEvent, now]);

  // "Najbliższe eventy" — wcześniej "Najbliższe 48h" z twardym limitem 48h (user:
  // "zamieniamy na najbliższe eventy po prostu i tyle bez ograniczenia bo jak nic
  // nie będzie to będzie pusto") — BEZ limitu czasowego, wszystkie przyszłe
  // wydarzenia/terminy. `FitList` i tak pokaże tylko tyle ile się zmieści w
  // kaflu, pusty stan ("Nic zaplanowanego") jest uczciwy, nie coś do unikania.
  // `kind:'bill'` DOŁĄCZONY 2026-11-09 (user: "w kafelku w stałych opłatach
  // zaznaczyć kiedy co musimy opłacić") — ten wariant JUŻ istniał w
  // DashboardScreen.tsx/`DashData.upcoming` (zaprojektowany, nic go dotąd nie
  // zasilało), teraz REALNIE zasilany z `subscriptionsStore`. W PRZECIWIEŃSTWIE
  // do eventów/terminów — stałe opłaty DOSTAJĄ okno czasowe (14 dni): w innym
  // wypadku subskrypcja płatna raz w roku zaśmiecałaby listę miesiącami z
  // wyprzedzeniem, czego lista eventów (z natury bliskich w czasie) nie robi.
  const BILL_WINDOW_DAYS = 14;
  type TimelineEntry = { key: string; at: Date; title: string; color: string; kind: 'event' | 'deadline' | 'bill'; minutes?: number; amount?: number; fx?: PendingFx; dayOnly?: boolean; running?: boolean; steps?: string };
  // Rachunki liczone raz na dzień (wykrywanie z historii wydatków jest cięższe).
  const billEntries = useMemo<TimelineEntry[]>(() => upcomingPayments(expenses, subscriptions, dayNow, dismissedBills)
    .filter((p) => p.daysUntil <= BILL_WINDOW_DAYS)
    .map((p) => ({ key: `b_${p.id}`, at: new Date(`${p.dueDate}T00:00:00`), title: p.name, color: colors.accent.redTxt, kind: 'bill' as const, amount: p.amount, fx: p.fx })),
  [expenses, subscriptions, dayNow, dismissedBills]);
  const warranties = useWarrantyStore((st) => st.items);
  const warrantiesOn = usePopupStore((st) => st.warranties);
  const upcomingTimeline = useMemo<TimelineEntry[]>(() => {
    const out: TimelineEntry[] = [];
    const today = screenYmd(now);
    for (const e of allEvents) {
      const all = upcomingAllDay(e, today);
      if (all) { out.push({ key: `e_${e.id}`, at: new Date(`${all.day}T00:00:00`), title: e.title, color: e.color || '', kind: 'event', dayOnly: true, running: all.running }); continue; }
      const start = eventStart(e);
      if (!start || start < now) continue;
      out.push({ key: `e_${e.id}`, at: start, title: e.title, color: e.color || '', kind: 'event', minutes: Math.round((start.getTime() - now.getTime()) / 60000) });
    }
    const overdue: TimelineEntry[] = [];   // zaległe też widać (2026-12-27), najwyżej 3 najnowsze
    for (const t of calendarTasks) {
      if (t.status !== 'pending' || !t.deadline) continue;
      // Termin bez godziny (2026-11-13 fix): ważny CAŁY dzień — był liczony od
      // północy, więc dzisiejszy znikał z listy, a reszta pokazywała "śr. 00:00".
      const timed = deadlineHasTime(t.deadline);
      const at = parseDeadline(t.deadline);
      const late = timed ? at < now : at.getTime() + 86400000 <= now.getTime();
      const st = t.subtasks ?? [];
      (late ? overdue : out).push({ key: `t_${t.id}`, at, title: t.title, color: colors.accent.redTxt, kind: 'deadline', dayOnly: !timed, steps: st.length ? `${st.filter((x) => x.done).length}/${st.length}` : undefined });
    }
    out.push(...overdue.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 3));
    // `upcomingPayments` (nie samo `upcomingSubscriptions`) — 2026-11-09, user:
    // "ta ostatnia platnosc najbliższą ma być automatyczna po stałych i
    // subskrypcjach łapać" — dolicza też PRZEWIDYWANE terminy rachunków stałych
    // (czynsz/prąd/internet...) rozpoznanych z historii wydatków, nie tylko
    // ręcznie dodane Subskrypcje.
    // Urodziny z profilu (2026-11-17) — w oknie 14 dni, jak rachunki.
    const bd = nextBirthday(birthDate, now);
    if (bd && bd.days <= 14) out.push({ key: 'birthday', at: new Date(`${bd.date}T00:00:00`), title: `Twoje urodziny — ${nLat(bd.turns)}`, color: '#F472B6', kind: 'event', dayOnly: true });
    out.push(...billEntries);
    // Zwrot od 14 dni, koniec gwarancji od 30 dni (2027-01-01, utils/warranty.ts).
    if (warrantiesOn) out.push(...warrantyEvents(warranties, today).map((w) => ({ key: `w_${w.id}`, at: new Date(`${w.date}T00:00:00`), title: w.title, color: '', kind: 'event' as const, dayOnly: true })));
    return out.sort((a, b) => a.at.getTime() - b.at.getTime());
  }, [allEvents, calendarTasks, now, billEntries, birthDate, warranties, warrantiesOn]);

  // Pogoda zamiast snu (2026-11-13) — sen jest w Daily.
  const { data: wx } = useWeather();
  const wxLocation = useWeatherStore((st) => st.location);
  const wxDenied = useWeatherStore((st) => st.gpsDenied);
  const wxError = useWeatherStore((st) => st.error);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [batteryOpen, setBatteryOpen] = useState(false); // szczegóły baterii (2026-11-17)
  const [screenOpen, setScreenOpen] = useState(false); // czas z telefonem (2026-11-22)
  // Kliknięcie widgetu "Pogoda" na pulpicie → app/weather.tsx → tu z ?weather=1.
  const { weather: weatherParam, countdown: countdownParam } = useLocalSearchParams<{ weather?: string; countdown?: string }>();
  useEffect(() => { if (countdownParam) { setCountdownPickerOpen(true); clearParams('countdown'); } }, [countdownParam]);
  useEffect(() => {
    if (weatherParam !== '1') return;
    setWeatherOpen(true);
    clearParams('weather');
  }, [weatherParam]);
  const weather = useMemo(() => {
    if (!wx) return null;
    const info = weatherCodeInfo(wx.current.code, wx.current.isDay);
    return {
      temp: fmtTemp(wx.current.temp), feels: fmtTemp(wx.current.feels), label: info.label, icon: info.icon, tone: weatherColor(wx.current.code, wx.current.isDay),
      scene: weatherToneKey(wx.current.code, wx.current.isDay), wind: Math.max(wx.current.wind, wx.current.gusts * 0.6),
      intensity: precipIntensity(weatherToneKey(wx.current.code, wx.current.isDay), precipRate(wx)),
      place: wx.place, rain: wx.stale ? staleLabel(wx) : rainSummary(wx.hourly),
      aqi: wx.air ? { value: wx.air.aqi, color: aqiInfo(wx.air.aqi).color } : undefined,
    };
  }, [wx]);
  const weatherHint = wxError ?? (wxDenied && !wxLocation ? 'Stuknij i wpisz miasto' : 'Pobieram pogodę…');

  // "Najbliższa wymiana" (2026-11-13): serwis pojazdów + wymiany domowe (filtry,
  // końcówki szczoteczki…) — wygrywa bliższy termin.
  // Auto zamiast przypiętej notatki (2026-11-29; notatka jest teraz na kaflu Ciekawostki w Daily):
  // główny samochód (albo pierwszy), przebieg i spalanie z utils/vehicleMatch.ts vehicleStats.
  const allVehicles = useVehiclesStore((st) => st.vehicles);
  const vehicles = useMemo(() => activeVehicles(allVehicles), [allVehicles]); // sprzedany znika z kafla
  const car = useMemo(() => {
    const cars = vehicles.filter((v) => v.kind === 'car');
    const mainId = mainCarId(vehicles);
    // Bez auta (2026-12-13): pierwszy jednoślad z modelem 3D (motocykl, skuter, rower…).
    const v = cars.find((x) => x.id === mainId) ?? cars[0] ?? vehicles.find((x) => bodyOf(x));
    if (!v) return null;
    const s = vehicleStats(v, expenses, mainId);
    // Kontrolki (2026-11-29): terminy OC / przegląd / olej ≤30 dni albo po terminie, czerwone najpierw.
    const dl = vehicleDeadlines(v).filter((x) => x.tone === 'soon' || x.tone === 'late')
      .sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'late' ? -1 : 1));
    const lamps = dl.map((x) => ({ kind: x.kind, tone: x.tone as 'soon' | 'late' }));
    const lampsText = dl.map((x) => `${MAINT_KIND_SHORT[x.kind]} ${deadlineText(x)}`).join(', ');
    // Rower i hulajnoga (2026-12-13): rogi bez spalania — łańcuch/części albo przebieg + wydatki.
    const int = (n: number) => Math.round(n).toLocaleString('pl-PL');
    let alt: { v: string; u: string; l: string }[] | undefined;
    if (!vehicleUsesFuel(v)) {
      const month = summarizeVehicle(v, expenses, mainId).thisMonth;
      const c = careStats(v, dayNow, (id) => expenses.find((e) => e.id === id)?.payer);
      alt = vehicleHasOdometer(v)
        ? [{ v: s.odometer != null ? int(dashOf(v)!) : '—', u: 'km', l: 'przebieg' }, { v: int(month), u: 'zł', l: 'ten miesiąc' },
          { v: s.kmThisMonth != null ? `+${int(s.kmThisMonth)}` : '—', u: 'km', l: 'w tym miesiącu' }, { v: int(c.yearCost), u: 'zł', l: 'części w tym roku' }]
        : [{ v: c.chainDays != null ? int(c.chainDays) : '—', u: 'dni', l: 'od łańcucha' }, { v: int(month), u: 'zł', l: 'ten miesiąc' },
          { v: int(c.yearCost), u: 'zł', l: 'części w tym roku' }, { v: String(c.count), u: plural(c.count, 'wpis', 'wpisy', 'wpisów'), l: 'serwis w tym roku' }];
    }
    return { id: v.id, name: v.name, paint: v.paint, gloss: v.gloss, alt, look: { rims: v.rims, rimColor: v.rimColor, lights: v.lights, blinker: v.blinker, body: bodyOf(v) ?? undefined, urgent: dl.some((x) => x.tone === 'late') }, hasFuel: vehicleUsesFuel(v), odometer: dashOf(v), cons: s.consumption, consMonth: s.consumptionThisMonth, kmMonth: s.kmThisMonth, lamps, lampsText };
  }, [vehicles, expenses, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tankowanie wprost z kafla auta (2026-11-29, user: "przycisk tankowania na kaflu do formularza").
  const [fuelVehicle, setFuelVehicle] = useState<Vehicle | null>(null);
  // Lewy górny kafel = wzorce zachowań (2026-11-22, user: "zamiast WYMIAN na Dashboardzie dać te
  // zależności"). Wymiany zostają w Finansach (przycisk) i w wyszukiwarce.
  const { insights, coverage: insCoverage } = useInsights();
  const [insOpen, setInsOpen] = useState(false);
  // Wzorzec dnia (2026-11-24): codziennie inny (silniejsze częściej), nowy — pierwszy i z
  // plakietką „nowy” (utils/insightRotation.ts, store/insightSeenStore.ts).
  const seen = useInsightSeenStore((st) => st.firstSeen);
  const seenSeeded = useInsightSeenStore((st) => st.seeded);
  useEffect(() => {
    const next = markSeen(insights.map((x) => x.id), seen, today, seenSeeded);
    if (next) useInsightSeenStore.getState().set(next);
  }, [insights, seen, seenSeeded, today]);
  const insightTile = useMemo<DashData['insight']>(() => {
    const days = Math.max(...Object.values(insCoverage));
    const pick = pickDailyInsight(insights.map((x) => x.id), dayNumber(new Date(`${today}T12:00:00`)), seen, today);
    const top = pick.index >= 0 ? insights[pick.index] : undefined;
    return top
      ? { text: top.short, tone: top.tone, strength: top.strength, count: insights.length, isNew: pick.isNew }
      : { text: null, tone: 'neutral', strength: null, count: 0, days: Number.isFinite(days) ? days : 0, empty: !Object.keys(seen).length };
  }, [insights, insCoverage, seen, today]);

  // Czas z telefonem (2026-11-22): store odświeża services/screenTime.ts (co 5 min / po powrocie).
  const screenDays = useScreenTimeStore((st) => st.days);
  const screenAccess = useScreenTimeStore((st) => st.access);
  const screenT = useScreenTimeStore((st) => st.t);
  const appIcons = useAppIconsStore((st) => st.icons);
  const appCats = useAppCategoryStore((st) => st.cats);
  const screen = useMemo<DashData['screen']>(() => {
    const today = screenDays[screenYmd(now)];
    const week = lastScreenDays(screenDays, now, 7).map((w) => ({ label: w.date, value: w.d?.total ?? 0 }));
    const state: DashData['screen']['state'] = Platform.OS === 'android' && !screenTimeAvailable() ? 'noModule'
      : Platform.OS === 'android' && screenAccess === false ? 'noAccess'
      : today ? 'ok' : 'empty';
    return {
      state, never: !Object.keys(screenDays).length,
      total: today?.total ?? 0, unlocks: today?.unlocks ?? 0, first: today?.first ?? null,
      vsPct: vsUsual(screenDays, now)?.pct ?? null,
      week,
      top: (today?.apps ?? []).filter((a) => a.m > 0).slice(0, 3).map((a) => ({ p: a.p, l: a.l, m: a.m, icon: appIcons[a.p], color: CAT_COLOR[catOf(a, { cats: appCats })] })),
      remoteAt: Platform.OS === 'web' && screenT ? screenT : null,
    };
  }, [screenDays, screenAccess, screenT, appIcons, appCats, now]);

  // Najbliższe 30 i tylko przy zmianie (2026-12-26): rok wydarzeń rysował się w całości co minutę.
  const upcomingRows = useMemo<DashData['upcoming']>(() => upcomingTimeline.slice(0, 30).map((x) => ({
    id: x.key,
    when: x.running ? 'Trwa' : x.kind === 'bill' || x.dayOnly ? whenLabelDayOnly(x.at, now) : whenLabel(x.at, now),
    title: x.title,
    kind: x.kind,
    color: x.color,
    minutes: x.minutes,
    amount: x.amount,
    fx: x.fx,
    steps: x.steps,
    // Pilne (2026-12-12): zadanie na dziś / po terminie albo start za <60 min — jedyne czerwone w liście.
    urgent: (x.kind === 'deadline' && new Date(x.at).getTime() <= new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime())
      || (x.minutes != null && x.minutes < 60),
  })), [upcomingTimeline, now]);

  const data: DashData = {
    calLink: calNeedsLink,
    next: upcomingEvent ? { title: upcomingEvent.e.title, start: upcomingEvent.start, end: upcomingEvent.end } : null,
    batteries: { ...batteries, lowPct: watchLow },
    weather,
    weatherHint,
    foodMonths: foodMonths.map((m) => ({ label: m.label, value: m.value })),
    screen,
    insight: insightTile,
    car,
    countdown,
    upcoming: upcomingRows,
    upcomingTotal: upcomingTimeline.length,
    onOpen: (what, id) => {
      if (what === 'battery') { batteries.refresh(); setBatteryOpen(true); }
      else if (what === 'screen') setScreenOpen(true);
      else if (what === 'add-task') router.push({ pathname: '/tasks', params: { add: '1' } } as any);
      else if (what === 'insights') setInsOpen(true);
      else if (what === 'guide') openScreen('/guide');
      else if (what === 'foodMonth') { setWydatkiTab('food'); setWydatkiOpen(true); }
      else if (what === 'note' && id) openNote(id);
      else if (what === 'noteNew') openNewNote(true);
      else if (what === 'notes') openScreen('/notes');
      else if (what === 'car') openScreen('/vehicles');
      else if (what === 'fuel') { const v = useVehiclesStore.getState().vehicles.find((x) => x.id === car?.id); if (v) setFuelVehicle(v); }
      else if (what === 'countdown') { if (selectedCountdownEvent) setDetailId(selectedCountdownEvent.id); else setCountdownPickerOpen(true); }
      else if (what === 'calLink') linkGoogleCalendar();
      else if (what === 'next') { if (upcomingEvent) setDetailId(upcomingEvent.e.id); else router.push('/tasks'); }
      else if (what === 'replacements') openScreen('/replacements');
      else if (what === 'bill') openScreen('/subscriptions');
      else if (what === 'weather') setWeatherOpen(true);
      // Wydarzenie z "Najbliższe eventy" → formularz (edycja, 2026-11-15).
      else if (what === 'event' && id) {
        const ev = allEvents.find((e) => `e_${e.id}` === id);
        if (ev && isReadOnlyEvent(ev)) setDetailId(ev.id);   // kalendarz telefonu = tylko podgląd
        else if (ev) openEventEditor(ev);
        else if (id.startsWith('w_')) openTab('/finances', { warranty: id.slice(2) });
        else router.push('/tasks');
      }
      // Termin zadania z "Najbliższe eventy" → szczegóły zadania w Zadaniach.
      else if (what === 'deadline' && id) {
        // Od 2026-11-16 od razu szczegóły zadania (kroki), nie sama lista.
        const t = calendarTasks.find((x) => `t_${x.id}` === id);
        if (t) router.push({ pathname: '/tasks', params: { task: t.id } } as any);
        else router.push('/tasks');
      }
      // 'streak' — przeniesione do Daily (`app/(tabs)/daily.tsx`'s rząd "Nawyki"),
      // patrz komentarz w DashboardScreen.tsx przy usunięciu kafli streak.
    },
  };

  return (
    <>
      <DashboardScreen {...data} />
      <LazyMount visible={batteryOpen}>
        <BatterySheet visible={batteryOpen} onClose={() => setBatteryOpen(false)}
          phone={Platform.OS === 'web' ? batteries.remotePhone : batteries.phone}
          watch={batteries.watch}
          laptop={Platform.OS === 'web' ? batteries.phone : null} />
      </LazyMount>
      <LazyMount visible={insOpen}>
        <InsightsSheet visible={insOpen} onClose={() => setInsOpen(false)}
          onOpenScreen={() => { setInsOpen(false); setTimeout(() => setScreenOpen(true), 280); }} />
      </LazyMount>
      <LazyMount visible={screenOpen}>
        <ScreenTimeSheet visible={screenOpen} onClose={() => setScreenOpen(false)} />
      </LazyMount>
      <LazyMount visible={weatherOpen}>
        <WeatherSheet visible={weatherOpen} onClose={() => setWeatherOpen(false)} />
      </LazyMount>
      <LazyMount visible={!!editingExpense}>
        <AddExpenseModal
          visible={!!editingExpense}
          onClose={() => setEditingExpense(null)}
          editingExpense={editingExpense}
        />
      </LazyMount>
      <LazyMount visible={wydatkiOpen}>
        <WydatkiModal
          visible={wydatkiOpen}
          onClose={() => setWydatkiOpen(false)}
          initialTab={wydatkiTab}
          expenses={expenses}
          today={dayNow}
          onEditExpense={setEditingExpense}
        />
      </LazyMount>
      <EventDetailSheet
        visible={!!detailId}
        event={allEvents.find((e) => e.id === detailId) ?? null}
        allEvents={allEvents}
        now={now}
        isCountdown={(id) => id === selectedCountdownId}
        onClose={() => setDetailId(null)}
        onSetCountdown={(e) => setSelectedCountdownId(e.id)}
        onChangeCountdown={() => setCountdownPickerOpen(true)}
        onEdit={(e) => openEventEditor(e)}
        onOpenCalendar={(e) => { setSelectedDate(e.date.slice(0, 10)); router.push('/tasks'); }}
      />

      <FuelSheet vehicle={fuelVehicle} onClose={() => setFuelVehicle(null)} />
      <AppBottomSheet visible={countdownPickerOpen} onClose={() => setCountdownPickerOpen(false)} header={<Text style={ns.cdTitle}>Odliczanie do…</Text>} footer={
        selectedCountdownEvent ? (
          <TouchableOpacity
            style={ns.countdownClearBtn}
            onPress={() => { haptic.tap(); setSelectedCountdownId(null); setCountdownPickerOpen(false); }}
            activeOpacity={0.8}
          >
            <Text style={ns.countdownClearLabel}>Wyłącz odliczanie</Text>
          </TouchableOpacity>
        ) : undefined}>
        {upcomingCountdownEvents.length === 0 ? (
          <EmptyState compact icon={CalendarDays} title="Brak nadchodzących wydarzeń" text="Dodaj wydarzenie, a kafel pokaże, ile do niego zostało."
            action={{ label: 'Dodaj wydarzenie', onPress: () => { setCountdownPickerOpen(false); setTimeout(() => openNewEvent(todayISO()), 250); } }} />
        ) : countdownDays(countdownChoices).map((g) => (
          // Pogrupowane po dniach (2026-11-30, user: "zrób odstęp pomiędzy dniami, żeby było jasne kiedy co"):
          // nagłówek dnia + jedna zwarta karta z godziną po lewej.
          <View key={g.key} style={ns.cdDay}>
            <Text style={ns.cdDayHead}>{g.label}<Text style={ns.cdDayRel}>{g.rel ? `  ·  ${g.rel}` : ''}</Text></Text>
            <View style={ns.cdCard}>
              {g.items.map(({ e }, i) => (
                <TouchableOpacity
                  key={e.id}
                  style={[ns.cdRow, i > 0 && ns.cdRowLine, e.id === selectedCountdownId && ns.cdRowOn]}
                  onPress={() => { haptic.success(); setSelectedCountdownId(e.id); setCountdownPickerOpen(false); }}
                  activeOpacity={0.7}
                >
                  <Text style={[ns.cdTime, !e.startTime && ns.cdAllDay]}>{e.startTime ?? 'cały\ndzień'}</Text>
                  {splitTag(e.title ?? '').tag ? <Tag label={splitTag(e.title ?? '').tag!} /> : null}
                  <Text style={[T.row, { flex: 1 }]} numberOfLines={2}>{splitTag(e.title ?? '').title || e.title}</Text>
                  {(cdRepeats.get((e.title ?? '').trim().toLowerCase()) ?? 0) >= 3 && !cdOpenTitles.includes((e.title ?? '').trim().toLowerCase()) ? (
                    <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); setCdOpenTitles((p) => [...p, (e.title ?? '').trim().toLowerCase()]); }} style={ns.cdMore}>
                      <Text style={ns.cdMoreTxt}>jeszcze {cdRepeats.get((e.title ?? '').trim().toLowerCase())! - 1}</Text>
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
        {cdAll.length > cdLimit && (
          <TouchableOpacity onPress={() => { haptic.tap(); setCdLimit((n) => n + 60); }} style={[ns.cdMore, { alignSelf: 'center', marginTop: 12, paddingVertical: 10, paddingHorizontal: 14 }]}>
            <Text style={ns.cdMoreTxt}>Pokaż więcej</Text>
          </TouchableOpacity>
        )}
      </AppBottomSheet>
    </>
  );
}

// Odliczanie: wydarzenia pogrupowane po dniach (kolejność jak przyszła — od najbliższego).
function countdownDays<T extends { start: Date }>(list: T[]): { key: string; label: string; rel: string; items: T[] }[] {
  const out: { key: string; label: string; rel: string; items: T[] }[] = [];
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  for (const it of list) {
    const d = it.start;
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    let g = out.find((x) => x.key === key);
    if (!g) {
      const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today) / 86400000);
      const rel = diff === 0 ? 'dziś' : diff === 1 ? 'jutro' : diff === 2 ? 'pojutrze' : diff > 0 ? `za ${diff} dni` : '';
      g = { key, label: d.toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }), rel, items: [] };
      out.push(g);
    }
    g.items.push(it);
  }
  return out;
}

const ns = StyleSheet.create({
  card: { gap: S.gap },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: S.gap, flexWrap: 'wrap' },
  title: { flex: 1 },
  btn: { marginTop: S.gap, height: 48, borderRadius: R.btn, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' },
  btnLabel: { fontFamily: F.xb, fontSize: 13, color: C.inv },
  cdTitle: { fontFamily: 'Inter_900Black', fontSize: 18, color: C.hi, paddingBottom: 4 },
  countdownClearBtn: { height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: R.inner, backgroundColor: C.in },
  countdownClearLabel: { fontFamily: F.xb, fontSize: 14, color: C.txt },
  cdDay: { marginTop: S.gap * 2 },
  cdDayHead: { fontFamily: F.xb, fontSize: 12, color: C.txt, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  cdDayRel: { fontFamily: F.b, color: C.mut, textTransform: 'none', letterSpacing: 0 },
  cdCard: { borderRadius: R.inner, backgroundColor: C.in, overflow: 'hidden' },
  cdRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: S.pad, paddingVertical: 8 },
  cdRowLine: { borderTopWidth: 1, borderTopColor: C.line },
  cdRowOn: { backgroundColor: C.in2 },
  cdMore: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: C.in2 },
  cdMoreTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  cdTime: { width: 44, fontFamily: F.xb, fontSize: 13, color: C.hi, fontVariant: ['tabular-nums'] },
  cdAllDay: { fontFamily: F.b, fontSize: 11, lineHeight: 13, color: C.mut },
});

export { ErrorBoundary } from '@/components/ScreenError';
