import { router } from 'expo-router';
import {
  Activity, Bell, Briefcase, CalendarDays, Car, CloudSun, CloudUpload, Compass, CreditCard, Hourglass, Landmark, LayoutGrid, PersonStanding, ReceiptText, RefreshCw, Repeat, Smile, StickyNote, Table2, Target,
  type LucideIcon, ChartColumn, ShieldCheck,
} from 'lucide-react-native';
import { openTab } from '@/services/nav';
import { useHistoryOpen } from '@/store/historyStore';
import type { ModuleKey } from '@/store/modulesStore';
import type { TourKey } from '@/utils/tours';
import { tabFromPath } from '@/utils/desktopColumns';

// Ekrany i czynności z nazwy (2026-12-29): jedna lista dla Przewodnika i Szukaj. `kw` = słowa, którymi ktoś o to
// zapyta („budżet”, „paliwo”), polskie i angielskie; dopasowanie w utils/placeSearch.ts.
export const settings = (section: string) => router.push({ pathname: '/settings', params: { section } } as any);
const now = () => `${Date.now()}_`;

export interface Screen { tab: TourKey; path: string; icon: LucideIcon; name: string; what: string; kw: string; module?: ModuleKey }
export const SCREENS: Screen[] = [
  { tab: 'index', path: '/', icon: LayoutGrid, name: 'Start', what: 'podgląd całego dnia', kw: 'dashboard pulpit wzorce bateria home' },
  { tab: 'daily', path: '/daily', icon: Activity, name: 'Daily', what: 'sen, humor, ciało, notatki', kw: 'kroki waga ciekawostka samopoczucie zdrowie sleep steps' },
  { tab: 'finances', path: '/finances', icon: CreditCard, name: 'Finanse', what: 'wydatki, saldo, praca, opłaty', kw: 'pieniądze konto transakcje produkty money' },
  { tab: 'tasks', path: '/tasks', icon: CalendarDays, name: 'Zadania', what: 'lista zadań i kalendarz', kw: 'wydarzenia przypomnienia terminy todo calendar' },
  { tab: 'work', path: '/work', icon: Briefcase, name: 'Praca', what: 'godziny, grafik, wypłaty', kw: 'pracodawca stawka zmiana zmiany pensja zarobki urlop salary job', module: 'work' },
  { tab: 'vehicles', path: '/vehicles', icon: Car, name: 'Pojazdy', what: 'tankowania, serwis, terminy', kw: 'auto samochód paliwo spalanie olej przegląd ubezpieczenie przebieg car fuel', module: 'vehicles' },
  { tab: 'subscriptions', path: '/subscriptions', icon: Repeat, name: 'Stałe opłaty', what: 'terminy i przypomnienia', kw: 'subskrypcje rachunki abonament czynsz bills' },
  { tab: 'replacements', path: '/replacements', icon: RefreshCw, name: 'Wymiany', what: 'filtry i inne rzeczy na zmianę', kw: 'szczoteczka wkład dom replacements' },
  { tab: 'notes', path: '/notes', icon: StickyNote, name: 'Notatki', what: 'teksty, listy i rysunki', kw: 'lista zakupów notes' },
  { tab: 'bank', path: '/bank-review', icon: Landmark, name: 'Bank', what: 'płatności do zatwierdzenia', kw: 'powiadomienia szablony historia przelewy payments' },
];

export interface Want { icon: LucideIcon; label: string; kw: string; go: () => void; module?: ModuleKey; bell?: boolean }
export const WANTS: Want[] = [
  { icon: ReceiptText, label: 'Dodać wydatek albo paragon', kw: 'dodaj skan zdjęcie przychód zakupy add expense receipt', go: () => openTab('/finances', { add: '1' }) },
  { icon: Target, label: 'Ustawić limit wydatków', kw: 'budżet budżety limity oszczędzanie budget', go: () => openTab('/finances', { budget: '1' }) },
  { icon: ChartColumn, label: 'Porównać prąd z zeszłym rokiem', kw: 'prąd gaz woda rachunek opłaty rok do roku wykres electricity bill year chart', go: () => router.push('/subscriptions?year=1' as any) },
  { icon: ShieldCheck, label: 'Pilnować gwarancji albo zwrotu', kw: 'gwarancja zwrot reklamacja paragon produkty warranty return', go: () => openTab('/finances', { warranty: 'list' }) },
  { icon: Repeat, label: 'Zapisać stałą opłatę', kw: 'subskrypcja rachunek abonament bill', go: () => router.push('/subscriptions') },
  { icon: Briefcase, label: 'Zobaczyć, ile zarobię', kw: 'wypłata pensja stawka zarobki pay salary', go: () => router.push('/work'), module: 'work' },
  { icon: Car, label: 'Zapisać tankowanie albo serwis', kw: 'zatankuj paliwo olej naprawa fuel service', go: () => router.push('/vehicles'), module: 'vehicles' },
  { icon: Smile, label: 'Zapisać humor', kw: 'nastrój samopoczucie dziennik mood', go: () => openTab('/daily', { mood: now() }), module: 'mood' },
  { icon: PersonStanding, label: 'Zaznaczyć, że coś boli', kw: 'ból ciało objawy pain body', go: () => openTab('/daily', { wellbeing: now() }), module: 'body' },
  { icon: Hourglass, label: 'Odliczać do wydarzenia', kw: 'odliczanie ile dni zostało wakacje countdown', go: () => openTab('/', { countdown: '1' }) },
  { icon: StickyNote, label: 'Napisać notatkę', kw: 'lista rysunek note', go: () => router.push('/notes' as any) },
  { icon: Bell, label: 'Cofnąć pomyłkę', kw: 'cofnij przywróć usunięte dzwonek powiadomienia undo', go: () => useHistoryOpen.setState({ open: true }), bell: true },
  { icon: LayoutGrid, label: 'Zmienić układ albo ukryć, czego nie używam', kw: 'kafle kafelki ekrany moduły layout hide', go: () => settings('ekrany') },
  { icon: CloudUpload, label: 'Zrobić kopię albo zmienić telefon', kw: 'kopia zapasowa backup przenieść dane', go: () => settings('dane') },
];

// Miejsca bez własnego ekranu w Przewodniku.
const MORE: { icon: LucideIcon; name: string; what: string; kw: string; go: () => void }[] = [
  { icon: Compass, name: 'Przewodnik', what: 'pierwsze kroki i co gdzie jest', kw: 'pomoc instrukcja jak help guide', go: () => router.push('/guide' as any) },
  { icon: CloudSun, name: 'Pogoda', what: 'prognoza i jakość powietrza', kw: 'deszcz temperatura smog radar weather', go: () => openTab('/', { weather: '1' }) },
  { icon: Table2, name: 'Tabela wydatków', what: 'kategorie i miesiące', kw: 'wydatki kategorie excel arkusz zestawienie table', go: () => router.push('/expense-table' as any) },
];

export interface Place { id: string; icon: LucideIcon; name: string; what?: string; kw: string; go: () => void; module?: ModuleKey; bell?: boolean; tab?: boolean }
/** Wszystko, dokąd da się przejść: ekrany (`tab` = zakładka z dolnego paska) i czynności z Przewodnika. */
export const PLACES: Place[] = [
  ...SCREENS.map((x) => ({ id: x.path, icon: x.icon, name: x.name, what: x.what, kw: x.kw, module: x.module, tab: !!tabFromPath(x.path),
    go: () => (tabFromPath(x.path) ? openTab(x.path as '/') : router.push(x.path as any)) })),
  ...MORE.map((x) => ({ id: x.name, ...x })),
  ...WANTS.map((x) => ({ id: x.label, name: x.label, icon: x.icon, kw: x.kw, module: x.module, bell: x.bell, go: x.go })),
];
/** Skróty „Przejdź do” na pustym ekranie Szukaj: ekrany spoza dolnego paska. */
export const SHORTCUTS = PLACES.filter((x) => !!x.what && !x.tab);
