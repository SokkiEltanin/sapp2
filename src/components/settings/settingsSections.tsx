import { eveningTogether } from '@/utils/eveningPlan';
import { plural, nWydatkow } from '@/utils/plural';
import { folderLabel } from '@/services/localBackup';
import type { BackupSummary } from '@/utils/backupSnapshot';
import { runningUpdateLabel, runtimeShort } from '@/services/appUpdate';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  Info,
  Trash2,
  Stethoscope,
  Clock,
  Bell,
  BellOff,
  Copy,
  LogIn,
  LogOut,
  User as UserIcon,
  Database,
  CalendarDays,
  AlertTriangle,
  Rocket, Calculator, ClipboardPaste,
  Landmark,
  Zap,
  Vibrate,
  History,
  Watch,
  Download,
  CloudUpload,
  CloudDownload,
  LayoutGrid,
  Tags,
  PenLine,
  Eraser,
} from 'lucide-react-native';
import { CalendarX, Smartphone as SmartphoneIcon, RefreshCw, Users, Languages } from 'lucide-react-native';
import type { SyncInfo } from '@/utils/syncInfo';
import { WATCH_BRANDS, watchBrand, watchHowTo } from '@/utils/watchBrands';
import { MODULES, type ModuleKey } from '@/store/modulesStore';
import type { BgInterval } from '@/store/backgroundStore';
import type { AnimMode } from '@/store/animStore';
import { INTRO_PREFS, type IntroPref } from '@/utils/introArt';
import type { NumPadMode } from '@/store/numPadStore';
import { screenTimeAvailable } from '@/services/screenTime';
import { splitPref, THEME_PREF } from '@/theme/mode';
import { LANG_PREF } from '@/i18n/lang';
import { Briefcase, Compass, Lightbulb, PersonStanding, Waypoints, Fuel, Car, ReceiptText, Scale, ShieldCheck, Smile, SunMoon, Wallet } from 'lucide-react-native';
import { HAPTIC_STRENGTH_LABEL, type HapticStrength } from '@/utils/haptics';
import { type WidgetLook } from '@/store/widgetSettingsStore';
import { DATE_LOCALE } from '@/i18n';
import type { HolidayMode } from '@/utils/holidays';

const MODULE_ICON: Record<ModuleKey, Icon> = { vehicles: Car, work: Briefcase, watch: Watch, screenTime: SmartphoneIcon, mood: Smile, body: PersonStanding, facts: Lightbulb, insights: Waypoints };
const HOLIDAY_SHORT: Record<HolidayMode, string> = { off: 'ukryte', free: 'dni wolne', all: 'wszystkie' };

// Wydzielone z app/settings.tsx (2026-11-25, porządki w kodzie — bez zmian działania): typy
// wierszy, metadane buildu, lista sekcji (`buildSections`) i drobne formatowania.

// Build metadata wstrzyknięty przez CI (`.github/workflows/build.yml`, krok "Build
// release APK") jako EXPO_PUBLIC_* — Expo inline'uje te zmienne w bundlu JS na etapie
// budowania. W Expo Go / dev (gdzie tych zmiennych nikt nie ustawia) spadamy na "dev"
// — to NORMALNE, nie błąd. Dodane po tym jak user kilka razy z rzędu nie mógł
// stwierdzić czy zainstalowany APK faktycznie jest najnowszym buildem (2026-10-27).
const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const BG_SHORT: Record<BgInterval, string> = { 0: 'nigdy', 15: '15 min', 60: '1 h', 180: '3 h' };
const INTRO_LABEL: Record<IntroPref, string> = { theme: 'z motywem', bars: 'pasy', stars: 'gwiazdy', warp: 'lot', pixel: 'piksele', none: 'bez' };
const ANIM_SHORT: Record<AnimMode, string> = { on: 'tak', system: 'jak system', off: 'nie' };

export const BUILD_INFO = {
  version: Constants.expoConfig?.version ?? '?',
  buildNumber: process.env.EXPO_PUBLIC_BUILD_NUMBER ?? 'dev',
  buildDate: process.env.EXPO_PUBLIC_BUILD_DATE ?? 'dev',
  commit: process.env.EXPO_PUBLIC_BUILD_COMMIT ?? 'dev',
};

export type Icon = ComponentType<{ size?: number; color?: string }>;

// `tier: 'sub'` (2026-11-01, user: "nie rozróżniam nazwy kategorii od podkategorii")
// — wcina/zmniejsza wiersz, żeby było widać że zależy od rodzica nad nim (np.
// przełączniki widoczne TYLKO gdy "Powiadomienia z banku" jest włączone). `permission`
// oznacza wiersz prowadzący do ekranu zgody systemowej (nie zwykłe ustawienie appki) —
// odznaka "Zgoda" + ikona tarczy, żeby user widział od razu co to za rodzaj akcji.
export type SettingsItem =
  | { kind: 'action'; key: string; label: string; description: string; icon: Icon; tier?: 'sub'; permission?: boolean; granted?: boolean }
  | { kind: 'value'; key: string; label: string; description: string; icon: Icon; value: string; tier?: 'sub'; tappable?: boolean }
  | { kind: 'switch'; key: string; label: string; description: string; icon: Icon; value: boolean; tier?: 'sub'; time?: string }
  // Wybór jednej z kilku opcji pigułkami w wierszu (2026-12-06, user: "ustawienia niewygodne") —
  // zamiast "stuknij, żeby zmienić" przeskakującego po kolei. `value` = klucz wybranej; '' = żadna
  // (np. "Wypróbuj" wibracji — pigułki to akcje). Handler: `choices[key](optKey)` w app/settings.tsx.
  | { kind: 'choice'; key: string; label: string; description: string; icon: Icon; value: string; options: { key: string; label: string }[]; tier?: 'sub' };

// `icon`/`summary`/`group` (2026-11-11, user: "ustawienia ogarnij lepiej żeby były
// posegregowane i domyślnie zwinięte... albo jak inne od dołu wysuwane, bo teraz
// rozwija lista długa") — główny ekran pokazuje TYLKO kategorie (ikona + jedna
// linijka stanu), zawartość wysuwa się od dołu w `AppBottomSheet`, jak reszta appki.
// Grupy (2026-12-17, user: „gubię się… wchodzę w widok a tam język”) — główny ekran
// Ustawień pokazuje kategorie pod nagłówkami grup, w tej kolejności.
export type SettingsGroup = 'ty' | 'wyglad' | 'funkcje' | 'telefon' | 'dane' | 'app';
export const SETTINGS_GROUPS: { id: SettingsGroup; caption: string }[] = [
  { id: 'ty', caption: 'TY' },
  { id: 'wyglad', caption: 'WYGLĄD' },
  { id: 'funkcje', caption: 'FUNKCJE' },
  { id: 'telefon', caption: 'TELEFON I POŁĄCZENIA' },
  { id: 'dane', caption: 'DANE' },
  { id: 'app', caption: 'O APLIKACJI' },
];
export type SettingsSection = {
  id: string; title: string; icon: Icon; summary: string; group: SettingsGroup; items: SettingsItem[];
  /** Zamiast okna z pozycjami otwiera ekran (Przewodnik). */
  route?: string;
};

// Sekcje Ustawień (2026-10-28, user: "ustawienia jak w sap musimy podzielić żeby mieć
// INFO, DIAGNOSTYKĘ, FINANSE itp") — podział na `SettingsSection`y, każda renderowana
// jako WŁASNA karta ZAWSZE widoczna na głównym ekranie (2026-11-02: usunięty
// dwupoziomowy "kategoria → pełna lista po tapie" wzorzec z sapp, patrz komentarz przy
// renderze niżej — mockup `design/app-design.html`'s `#set` nie ma koncepcji
// drugiego poziomu, sekcje-kafle są wszystkie naraz na ekranie).
//
// Funkcja, nie stała — sekcja "Konto" potrzebuje realnego e-maila zalogowanego usera
// (`useAuthUser()`), więc cała lista musi przeliczać się w komponencie, nie raz na
// moduł (patrz `useMemo(() => buildSections(...))` niżej).
//
// `color`/`accent` per-sekcja i per-item USUNIĘTE (2026-10-30, user zaznaczył to
// explicite: "ustawienia tez [maja byc w nowym stylu]... ogarnij to teraz" —
// monochromatyczny redesign, patrz colors.ts). Odznaki ikon teraz neutralne
// (`c.bg.elevated` + `c.text.secondary`), tak samo dla wszystkich kategorii/pozycji —
// kolor nie niesie już znaczenia kategorii, tylko funkcjonalne akcenty (tagi zadań)
// zostają kolorowe.
export function buildSections(
  email: string | null,
  bank: { enabled: boolean; atmOwn?: boolean; autoAll: boolean; pending: number; missed: number; templates: number; caught?: number; access?: 'granted' | 'denied' | 'unknown' },
  hapticsEnabled: boolean,
  hapticStrength: HapticStrength,
  health: { connected: boolean; lastSyncedAt: string | null; brand: string | null },
  backup: { auto: boolean; lastAt: string | null; busy: boolean; error: string | null; fileDir: string | null; fileLastAt: string | null },
  widget: { tasks: WidgetLook; weather: WidgetLook; note: WidgetLook },
  sync: SyncInfo,
  update: string,
  errors: string,
  rulesCount: number,
  appStatus: string,
  thresholds: string,
  pwa: string | null,
  profile: string,
  pen: { fingerScroll: boolean; buttonEraser: boolean; stylusSeen: boolean },
  moodRem: { enabled: boolean; hour: number; minute: number; sleepOn: boolean; sleepHour: number; sleepMinute: number; together: boolean },
  taskNudge: { enabled: boolean; hour: number; minute: number },
  screenAccess: boolean | null,
  bg: { interval: BgInterval; lastRun: number },
  anim: AnimMode,
  animRest: boolean,
  autoSummaries: boolean,
  numPad: NumPadMode,
  numPadClip: boolean,
  mods: Record<ModuleKey, boolean>,
  dev: boolean,
  reports: boolean,
  calLinked: boolean | null,
  holidays: HolidayMode,
  exactAlarm: boolean | null,
  notifAllowed: boolean | null,
  deviceCals: number,
  billsTogether = true,
  declined = false,
  fuelPopup = true,
  receiptMemory = true,
  itemCats = true,
  productPrices = true,
  paydayOn = true,
  workLeave = null as boolean | null, // null = nie ma żadnej pracy
  history = true,
  navLabels = true,
  tours = false,
  warranties = true,
  yearAgo = true,
  intro: IntroPref = 'theme',
): SettingsSection[] {
  const on = (k: ModuleKey) => mods[k] !== false;
  const all: SettingsSection[] = [
  // Zakładki (2026-11-17, user: "popraw ustawienia, zrób lepsze zakładki — czemu w
  // diagnostyce jest aktualizacja aplikacji; dodaj profil: imię, data urodzenia"):
  // Profil i konto → Połączenia → Finanse → Dane → Powiadomienia → Widgety → Wygląd i
  // działanie → Aplikacja (wersja, aktualizacje) | zaawansowane: Diagnostyka (testy, logi).
  {
    id: 'konto', title: 'Profil i konto', icon: UserIcon, group: 'ty',
    summary: profile || email || 'niezalogowany',
    items: [
      { kind: 'action', key: 'profile-edit', label: 'Profil', description: profile || 'imię, data urodzenia, wzrost', icon: UserIcon },
      { kind: 'value', key: 'account-email', label: 'Zalogowano jako', description: email ?? 'brak konta', icon: UserIcon, value: '' },
      { kind: 'action', key: 'account-logout', label: 'Wyloguj', description: 'dane zostają w telefonie; inne konto po zalogowaniu zaczyna od czystej appki', icon: LogOut },
      // RODO (2026-12-13, pkt 9): dane z chmury + konto Firebase + telefon (DeleteAccountSheet, services/accountDelete.ts).
      { kind: 'action', key: 'account-delete', label: 'Usuń konto i dane', description: 'wszystko z chmury i z telefonu, na zawsze', icon: Trash2 },
    ],
  },
  // Przewodnik (2026-12-29, app/guide.tsx): stuknięcie otwiera ekran, `items` tylko dla szukania w Ustawieniach.
  {
    id: 'przewodnik', title: 'Przewodnik', icon: Compass, group: 'ty', route: '/guide', summary: 'pierwsze kroki i co gdzie jest',
    items: [{ kind: 'action', key: 'guide', label: 'Przewodnik', description: 'pierwsze kroki i co gdzie jest', icon: Compass }],
  },
  {
    id: 'wyglad', title: 'Wygląd i język', icon: SunMoon, group: 'wyglad',
    summary: 'motyw, język, animacje, klawiatura',
    items: [
      { kind: 'choice' as const, key: 'anim-mode', label: 'Animacje kafli', icon: Rocket, value: anim,
        options: (['on', 'system', 'off'] as const).map((k) => ({ key: k, label: ANIM_SHORT[k] })),
        description: 'pogoda i pieniądze w Saldzie' },
      ...(anim !== 'off' && Platform.OS !== 'web' ? [{ kind: 'switch' as const, tier: 'sub' as const, key: 'anim-rest', label: 'Animacje odpoczywają', description: 'stają po 30 s bez dotyku, dotyk je wznawia; oszczędza baterię', icon: Rocket, value: animRest }] : []),
      // Animacja startu (2027-01-02) — components/design/BootIntro.tsx; stuknięcie od razu ją pokazuje (IntroPreview).
      { kind: 'choice' as const, key: 'anim-intro', label: 'Animacja startu', icon: Rocket, value: intro,
        options: INTRO_PREFS.map((k) => ({ key: k, label: INTRO_LABEL[k] })),
        description: 'stuknij, żeby zobaczyć' },
      // Klawiatura do kwot, przebiegu, wagi (2026-12-25) — components/design/NumPad.tsx; web ma zawsze naszą.
      ...(Platform.OS !== 'web' ? [{ kind: 'choice' as const, key: 'numpad-mode', label: 'Klawiatura do liczb', icon: Calculator, value: numPad,
        options: [{ key: 'sapp', label: 'w oknie' }, { key: 'system', label: 'z telefonu' }],
        description: 'kwoty, przebieg, waga, limity' },
      { kind: 'switch' as const, tier: 'sub' as const, key: 'numpad-clip', label: 'Kwota ze schowka', icon: ClipboardPaste, value: numPadClip,
        description: 'skopiowana liczba nad klawiszami, stuknij, żeby wkleić' }] : []),
      // Jasny motyw (2026-12-13, pkt 14) — kolory liczone przy starcie, więc zmiana = restart appki (theme/mode.ts).
      { kind: 'choice' as const, key: 'theme', label: 'Motyw', icon: SunMoon, value: splitPref(THEME_PREF).theme,
        options: [{ key: 'dark', label: 'ciemny' }, { key: 'light', label: 'jasny' }, { key: 'galaxy', label: 'galaktyka' }, { key: 'candy', label: 'królik' }, { key: 'kitty', label: 'kotek' }, { key: 'clouds', label: 'chmurka' }, { key: 'system', label: 'jak system' }],
        description: 'zmiana uruchamia appkę ponownie' },
      // Wariant motywu cute (2027-01-02, user: „żeby każdy miał ciemny i jasny tryb”); galaktyka jest tylko ciemna.
      ...(splitPref(THEME_PREF).tone ? [{ kind: 'choice' as const, tier: 'sub' as const, key: 'theme-tone', label: 'Wariant motywu', icon: SunMoon, value: splitPref(THEME_PREF).tone!,
        options: [{ key: 'light', label: 'jasny' }, { key: 'dark', label: 'ciemny' }, { key: 'system', label: 'jak system' }],
        description: 'jasny albo ciemny' }] : []),
      // Język (2026-12-16, wersja angielska — src/i18n): jak motyw, zmiana = restart appki.
      { kind: 'choice' as const, key: 'lang', label: 'Język / Language', icon: Languages, value: LANG_PREF,
        options: [{ key: 'pl', label: 'Polski' }, { key: 'en', label: 'English' }, { key: 'system', label: 'jak system' }],
        description: 'zmiana uruchamia appkę ponownie' },
    ],
  },
  // Ekrany i moduły (2026-12-12, user: „ustawienia dashboardu w dwóch miejscach się gryzą”): wszystko, co
  // zmienia wygląd ekranów, w jednym miejscu — moduły, układ Dashboardu, tagi, animacje.
  {
    id: 'ekrany', title: 'Ekrany i moduły', icon: LayoutGrid, group: 'wyglad',
    summary: `${MODULES.filter((m) => on(m.key)).length} z ${MODULES.length} modułów · układ ekranów`,
    items: [
      ...MODULES.map((m) => ({ kind: 'switch' as const, key: `mod-${m.key}`, label: m.label, description: m.hint, icon: MODULE_ICON[m.key], value: on(m.key) })),
      { kind: 'action', key: 'dash-layout', label: 'Układ ekranów', description: 'Start, Daily i Finanse: kolejność i ukrywanie', icon: LayoutGrid },
      { kind: 'switch', key: 'auto-summaries', label: 'Okno z podsumowaniem', description: 'otwiera się samo: karta miesiąca 1. dnia, rok 31 grudnia; zawsze w Daily → Miesiąc → karty', icon: CalendarDays, value: autoSummaries },
      { kind: 'switch', key: 'year-ago', label: 'Rok temu', description: 'w Daily obok ciekawostki: co było tego dnia rok wcześniej', icon: CalendarDays, value: yearAgo },
      { kind: 'switch', key: 'history', label: 'Dzwoneczek', description: 'powiadomienia i cofanie zmian z ostatnich 24 godzin', icon: Bell, value: history },
      { kind: 'switch', key: 'nav-labels', label: 'Podpisy na dolnym pasku', description: 'nazwy ekranów pod ikonami', icon: LayoutGrid, value: navLabels },
      { kind: 'switch', key: 'tours', label: 'Podpowiedzi na ekranach', description: 'przy najbliższym wejściu na każdy ekran pokażą, co gdzie jest', icon: Compass, value: tours },
    ],
  },
  // Kalendarz (2026-12-18, user: „dodać święta … w ustawieniach kalendarza zrobić im widoczność”): święta
  // (utils/holidays.ts) + wyróżnione tagi (przeniesione z „Ekrany i moduły”).
  {
    id: 'kalendarz', title: 'Kalendarz', icon: CalendarDays, group: 'funkcje',
    summary: `święta: ${HOLIDAY_SHORT[holidays]}${deviceCals ? ` · z telefonu: ${deviceCals}` : ''}`,
    items: [
      // Kalendarze telefonu (2026-12-19, user: „na Xiaomi z listopada nie łapie”) — Xiaomi/lokalny/inne konto,
      // tylko odczyt (services/deviceCalendar.ts, components/settings/DeviceCalendarsSheet.tsx).
      ...(Platform.OS === 'android' ? [{ kind: 'action' as const, key: 'device-calendars', label: 'Kalendarze z telefonu',
        description: deviceCals ? `wybrane: ${deviceCals} — wydarzenia także w appce i w Pracy` : 'np. kalendarz Xiaomi, lokalny albo drugie konto — tylko odczyt',
        icon: SmartphoneIcon }] : []),
      { kind: 'choice' as const, key: 'holidays', label: 'Święta w kalendarzu', icon: CalendarDays, value: holidays,
        options: (['off', 'free', 'all'] as const).map((k) => ({ key: k, label: HOLIDAY_SHORT[k] })),
        description: holidays === 'all' ? 'dni wolne na czerwono + okazje (Walentynki, Dzień Matki…)' : holidays === 'free' ? 'tylko dni wolne od pracy, na czerwono' : 'święta nie są pokazywane' },
      { kind: 'switch', key: 'declined-events', label: 'Odrzucone zaproszenia', description: 'pokazuj też wydarzenia Google, na które odpowiedziano „Nie”', icon: CalendarX, value: declined },
      ...(workLeave == null ? [] : [{ kind: 'switch' as const, key: 'work-leave', label: 'Urlop w Pracy', description: 'rozpoznaje urlop w kalendarzu po znaku pracy', icon: Briefcase, value: workLeave }]),
      { kind: 'action', key: 'highlight-tags', label: 'Wyróżnione tagi', description: 'które tagi wydarzeń mają kolorowy chip', icon: Tags },
    ],
  },
  // Faza 3.12 (2026-11-02, user: "masz w sapp jak były połączenia z health czemu
  // nie możesz tego zrobić na podstawie jak tam") — Health Connect, port z sapp
  // (patrz src/services/healthConnectService.ts). Jeden wiersz, `permission: true`
  // (jak bank-notif-access) bo to prowadzi do systemowego dialogu zgody, nie
  // zwykłego ustawienia appki które appka sama kontroluje.
  {
    id: 'polaczenia', title: 'Połączenia', icon: Watch, group: 'telefon',
    summary: health.connected ? `${watchBrand(health.brand)?.label ?? 'zegarek'} połączony` : 'zegarek niepołączony',
    items: [
      // Kalendarz Google (2026-12-13) — osobna zgoda od logowania (hooks/useCalendarLink.ts). Web: przychodzi z telefonu.
      ...(Platform.OS !== 'web' ? [{ kind: 'action' as const, key: 'gcal-link', label: 'Kalendarz Google',
        description: calLinked ? 'połączony — stuknij, by odłączyć' : 'niepołączony — stuknij, by połączyć (wydarzenia w appce i w kalendarzu)',
        icon: CalendarDays }] : []),
      ...(on('watch') ? [
      // Marka zegarka (2026-12-12): od niej zależy, którą appkę połączyć z Health Connect (utils/watchBrands.ts).
      {
        kind: 'choice' as const, key: 'watch-brand', label: 'Twój zegarek', icon: Watch, value: health.brand ?? '',
        options: WATCH_BRANDS.map((b) => ({ key: b.key, label: b.short })),
        description: watchHowTo(watchBrand(health.brand)),
      },
      {
        kind: 'action' as const, key: 'health-connect', label: health.connected ? 'Zegarek połączony' : `Połącz ${watchBrand(health.brand)?.label ?? 'zegarek'}`, permission: true, granted: health.connected,
        description: health.connected
          ? (health.lastSyncedAt ? `ostatnia synchronizacja ${new Date(health.lastSyncedAt).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}` : 'połączono')
          : 'stuknij, aby połączyć (sen, kroki, tętno, waga, woda)',
        icon: Watch,
      },
      ...(dev ? [{ kind: 'action' as const, tier: 'sub' as const, key: 'health-diag', label: 'Test: wszystko z zegarka', description: 'co łapiemy z Health Connect — z kopiowaniem raportu', icon: Stethoscope }] : []),
      ] : []),
      // Czas z telefonem (2026-11-22): kafel na Dashboardzie potrzebuje systemowego dostępu.
      ...(Platform.OS === 'android' && on('screenTime') ? [{
        kind: 'action' as const, key: 'usage-access', label: 'Dostęp do danych o użyciu', permission: true, granted: !!screenAccess,
        description: !screenTimeAvailable() ? 'wymaga nowego APK — czas w appkach i odblokowania na Starcie'
          : screenAccess ? 'włączony — czas z telefonem liczy się na Starcie' : 'ekran systemowy — włącz Sapp, żeby liczyć czas w appkach i odblokowania',
        icon: SmartphoneIcon,
      }] : []),
    ],
  },
  // Sekcja "Finanse" miała dotąd tylko statyczne "W budowie" — stałe od Fazy 2.1,
  // zanim appka miała cokolwiek finansowego do wystawienia. Faza 2.5 (2026-11-01,
  // "najbardziej ryzykowny, natywny kawałek" z ARCHITECTURE.md §FINANSE) daje jej
  // pierwszą realną zawartość: włącznik auto-przechwytu płatności z banku (natywny
  // NotificationListenerService, patrz plugins/withBankNotificationListener.js) +
  // link do kolejki przeglądu (app/bank-review.tsx). Faza 2.7 (2026-11-01, user:
  // "historia żebym mógł cofnąć albo stworzyć szablon") dodaje "Historia i szablony"
  // (app/bank-history.tsx) — cofnij/"Stwórz szablon" opisane tam i w bank-review.tsx.
  {
    id: 'finanse', title: 'Finanse', icon: Landmark, group: 'funkcje',
    summary: !bank.enabled ? 'kategorie, osoby · bank wyłączony'
      : bank.access === 'denied' ? 'bank: brak dostępu do powiadomień — nic się nie łapie'
      : bank.pending > 0 ? `${bank.pending} ${plural(bank.pending, 'płatność', 'płatności', 'płatności')} z banku do zatwierdzenia` : 'powiadomienia z banku włączone',
    items: [
      // Kategorie (2026-11-14): nazwy, kolory, nowe, usuwanie z przeniesieniem użyć.
      { kind: 'action', key: 'categories', label: 'Kategorie wydatków', description: 'jedzenie, stałe i zmienne: nazwy, kolory, nowe, usuwanie', icon: Tags },
      { kind: 'action', tier: 'sub', key: 'category-rules', label: 'Reguły kategorii', description: rulesCount ? `${rulesCount} ${plural(rulesCount, 'reguła', 'reguły', 'reguł')} · sklep albo pozycja zawiera… → kategoria` : 'np. „apteka” → Zdrowie i leki, „kabel” → Elektronika', icon: Tags },
      {
        kind: 'action', key: 'people', label: 'Osoby (kto płacił)', description: 'dodaj, zmień nazwę, usuń; wspólny budżet albo cudze pieniądze', icon: Users,
      },
      { kind: 'switch', key: 'receipt-memory', label: 'Pamięć paragonów', description: 'Twoje poprawki działają też na następny paragon z tego sklepu', icon: ReceiptText, value: receiptMemory },
      { kind: 'switch', key: 'item-cats', label: 'Kategorie z nazw', description: 'ubrania, dom, chemia z paragonu same dostają kategorię', icon: Tags, value: itemCats },
      { kind: 'switch', key: 'payday', label: 'Do wypłaty', description: 'na kaflu salda: ile dziennie możesz wydać', icon: Wallet, value: paydayOn },
      { kind: 'switch', key: 'product-prices', label: 'Ceny produktów', description: 'zakładka w Produktach: co podrożało za 100 g', icon: Scale, value: productPrices },
      { kind: 'switch', key: 'warranties', label: 'Gwarancje i zwroty', description: 'zakładka w Produktach i przypomnienia przed końcem', icon: ShieldCheck, value: warranties },
      ...(on('vehicles') ? [{ kind: 'switch' as const, key: 'fuel-from-receipt', label: 'Tankowanie z paragonu', description: 'po zapisie paragonu ze stacji otwiera formularz z litrami', icon: Fuel, value: fuelPopup }] : []),
      {
        kind: 'switch', key: 'bank-enabled', label: 'Powiadomienia z banku',
        description: 'płatności kartą i przelewy z aplikacji banku same trafiają do wydatków',
        icon: Landmark, value: bank.enabled,
      },
      // `tier: 'sub'` (2026-11-01, user: "nie rozróżniam nazwy kategorii od
      // podkategorii") — te 4 wiersze istnieją/mają sens TYLKO gdy wyłącznik wyżej
      // jest włączony, więc wizualnie są wcięte/zmniejszone pod nim, nie na równi.
      ...(bank.enabled ? [
        { kind: 'action' as const, tier: 'sub' as const, permission: true, granted: bank.access === 'granted', key: 'bank-notif-access', label: 'Dostęp do powiadomień', description: bank.access === 'granted' ? 'przyznany — nasłuch działa' : bank.access === 'denied' ? 'BRAK — nic z banku się nie złapie. Stuknij i włącz Sapp (przełącznik szary? Aplikacje → Sapp → ⋮ → Zezwól na ustawienia z ograniczeniami)' : 'ekran systemowy — przyznaj Sapp RAZ, inaczej nasłuch nic nie złapie', icon: Bell },
        { kind: 'switch' as const, tier: 'sub' as const, key: 'bank-auto-all', label: 'Dodawaj automatycznie', description: 'każda płatność kartą księguje się bez przeglądu', icon: Zap, value: bank.autoAll },
        { kind: 'switch' as const, tier: 'sub' as const, key: 'bank-atm-own', label: 'Bankomat to nie wydatek', description: 'wypłata gotówki zmienia tylko saldo; wydatkiem są zakupy wpisane za gotówkę', icon: Landmark, value: bank.atmOwn !== false },
        ...(dev ? [{ kind: 'action' as const, tier: 'sub' as const, key: 'bank-test', label: 'Sprawdź teraz (diagnostyka)', description: 'czy nasłuch w ogóle coś odbiera — log na dole ekranu', icon: Stethoscope }] : []),
        { kind: 'action' as const, tier: 'sub' as const, key: 'bank-review', label: 'Płatności do zatwierdzenia', description: bank.pending > 0 ? `${bank.pending} czeka — stuknij, żeby przejrzeć` : 'pusto — nic nie czeka na zatwierdzenie', icon: Landmark },
        { kind: 'action' as const, tier: 'sub' as const, key: 'bank-templates', label: 'Szablony płatności', description: 'sklepy księgowane same z tagami — nowy ze złapanych powiadomień albo ręcznie', icon: Zap },
        { kind: 'action' as const, tier: 'sub' as const, key: 'bank-missed', label: 'Wzory powiadomień', description: bank.missed > 0 ? `${bank.missed} niezłapanych — naucz appkę albo wyślij autorowi` : bank.caught && bank.templates ? `${bank.caught} złapanych formatów · ${bank.templates} Twoich wzorów` : bank.caught ? `${bank.caught} złapanych formatów — stuknij, by sprawdzić` : bank.templates > 0 ? `wszystko rozpoznane · ${bank.templates} Twoich wzorów` : 'pusto — nic jeszcze nie przyszło', icon: Bell },
        { kind: 'action' as const, tier: 'sub' as const, key: 'bank-history', label: 'Historia', description: 'co już złapaliśmy — cofnij błędną pozycję albo zapisz sklep jako szablon', icon: History },
      ] : []),
      // 2026-11-09, user: "musimy dodac zeby eksport zrobic z sapp danych do
      // sapp2 - glownie zalezy mi na finansach i paragonach wstecz oraz humor"
      // — sapp JUŻ ma gotowy eksport (Ustawienia → Dane → "Kopia zapasowa" →
      // eksportuje cały JSON snapshot), ta pozycja to WYŁĄCZNIE strona
      // IMPORTU w sapp2 (app/import-sapp.tsx), patrz src/services/
      // dataImportFromSapp.ts po pełny opis mapowania pól.
      ...(dev ? [{ kind: 'action' as const, key: 'import-sapp', label: 'Importuj dane z sapp', description: 'wydatki/paragony, humor i stałe opłaty z eksportu sapp', icon: Download }] : []),
    ],
  },
  // Faza 3.13 (2026-11-02, user: "podziel ustawienia na kategorie porozmieszczaj to
  // żeby było czytelniej" + "popraw nasze alerty podziel je na kategorie") —
  // Alerty/Ogólne/Diagnostyka przeniesione NA KONIEC (po Finansach), żeby góra ekranu
  // (Konto/Połączenia/Finanse) niosła rzeczy których user faktycznie używa co dzień,
  // a testy/diagnostyka/build-info (rzadko potrzebne) nie zajmowały pierwszego ekranu.
  {
    id: 'alerty', title: 'Powiadomienia', icon: Bell, group: 'funkcje',
    summary: notifAllowed === false ? 'zablokowane w telefonie, nic nie przyjdzie' : on('mood') ? 'humor, zadania, opłaty, godziny i progi' : 'zadania, opłaty, godziny i progi',
    items: [
      // Od 2026-11-17 jeden wpis → osobny ekran testów (app/notify-test.tsx): 5 testów
      // w kolorach, po JEDNYM powiadomieniu (stare odpalały się podwójnie), zgody na górze.
      // Dokładne przypomnienia (2026-12-19, audyt kompatybilności): bez zgody „Alarmy i przypomnienia” (Android 14+
      // nie daje jej nowym instalacjom) przypomnienia idą trybem zapasowym i mogą się spóźniać (services/alarmTrigger.ts).
      // Bez zgody systemu włączone przełączniki niżej milczały (2026-12-27).
      ...(notifAllowed === false ? [{ kind: 'action' as const, key: 'notif-allow', label: 'Powiadomienia zablokowane', permission: true,
        description: 'żadne przypomnienie nie przyjdzie; stuknij, żeby zezwolić', icon: AlertTriangle }] : []),
      ...(exactAlarm === false ? [{ kind: 'action' as const, key: 'exact-alarm', label: 'Dokładne przypomnienia', permission: true,
        description: 'wyłączone — przypomnienia mogą przychodzić z opóźnieniem; stuknij i włącz „Alarmy i przypomnienia”', icon: AlertTriangle }] : []),
      { kind: 'action', key: 'thresholds', label: 'Progi i przypomnienia', description: thresholds, icon: Clock },
      // Poranne pytanie o sen (2026-12-24) — domyślnie wyłączone (user: „nie za dużo powiadomień, jako opcja”).
      ...(on('mood') ? [{ kind: 'switch' as const, key: 'sleep-reminder', label: 'Sen rano', description: 'pytanie „Jak się spało?”, gdy jeszcze nie oceniono', icon: Bell, value: moodRem.sleepOn, time: moodRem.sleepOn ? hhmm(moodRem.sleepHour, moodRem.sleepMinute) : undefined }] : []),
      // Wieczorne przypomnienie o humorze (2026-11-18) — tylko w dni bez wpisu, z przyciskami
      // Słabo / OK / Dobrze zapisującymi humor bez otwierania appki.
      // Godzina jako pigułka w wierszu przełącznika (2026-12-06), nie osobny wiersz.
      ...(on('mood') ? [{ kind: 'switch' as const, key: 'mood-reminder', label: 'Humor', description: 'wieczorem, gdy dziś nic nie wpisano', icon: Bell, value: moodRem.enabled, time: moodRem.enabled ? hhmm(moodRem.hour, moodRem.minute) : undefined }] : []),
      // Wieczorna zachęta do zadań (2026-11-29): "Seria N dni — zrób jedno zadanie", tylko gdy dziś nic nie odhaczone.
      { kind: 'switch', key: 'task-nudge', label: 'Zachęta do zadań', description: eveningTogether(moodRem, taskNudge, on('mood')) ? `razem z humorem o ${hhmm(moodRem.hour, moodRem.minute)}, gdy dziś nic nie odhaczone` : 'gdy dziś nic nie odhaczone', icon: Bell, value: taskNudge.enabled,
        time: taskNudge.enabled && !eveningTogether(moodRem, taskNudge, on('mood')) ? hhmm(taskNudge.hour, taskNudge.minute) : undefined },
      // Humor i zadania w jednym (2026-12-25) — tylko gdy oba włączone; wyłączone = osobno, każde o swojej godzinie.
      ...(on('mood') && moodRem.enabled && taskNudge.enabled ? [{ kind: 'switch' as const, key: 'evening-together', label: 'Humor i zadania razem', description: 'jedno powiadomienie wieczorem zamiast dwóch', icon: Bell, value: moodRem.together }] : []),
      { kind: 'switch', key: 'bills-together', label: 'Opłaty razem', description: 'kilka opłat tego samego dnia w jednym powiadomieniu', icon: Bell, value: billsTogether },
      // Budżet, bateria zegarka, OC i stan appki nie mają własnych przełączników — wycisza je Android, każde osobno.
      ...(Platform.OS === 'android' ? [{ kind: 'action' as const, key: 'notif-channels', label: 'Wycisz wybrane', description: 'w ustawieniach Androida: budżety, opłaty, wymiany, zegarek, stan appki osobno', icon: BellOff }] : []),
      ...(dev ? [{ kind: 'action' as const, key: 'notify-test', label: 'Testy powiadomień', description: 'zwykłe, TAK/NIE, pełny ekran, wybudzenie + zgody systemowe', icon: Bell }] : []),
    ],
  },
  // Widget pulpitu "Zadania" (2026-11-13, user: "ma ustawienia przezroczystości?").
  {
    id: 'widget', title: 'Widgety na pulpit', icon: LayoutGrid, group: 'wyglad',
    summary: `Zadania, Pogoda, Notatka · tło ${lookLabel(widget.tasks)}`,
    // Osobno (2026-11-14, user: "rozdzielić ustawienia widgetów").
    items: [
      { kind: 'action', key: 'widget-tasks', label: 'Widget Zadania', description: `tło ${lookLabel(widget.tasks)} · tekst ${scaleLabel(widget.tasks.textScale)}`, icon: LayoutGrid },
      { kind: 'action', key: 'widget-weather', label: 'Widget Pogoda', description: `tło ${lookLabel(widget.weather)} · tekst ${scaleLabel(widget.weather.textScale)}`, icon: LayoutGrid },
      { kind: 'action', key: 'widget-note', label: 'Widget Notatka', description: `przypięta notatka · tło ${lookLabel(widget.note)} · tekst ${scaleLabel(widget.note.textScale)}`, icon: LayoutGrid },
    ],
  },
  // Telefon: wibracje i praca w tle (bateria) — jak appka zachowuje się na tym urządzeniu.
  {
    id: 'telefon', title: 'Wibracje i bateria', icon: Vibrate, group: 'telefon',
    summary: `wibracje ${hapticsEnabled ? HAPTIC_STRENGTH_LABEL[hapticStrength] : 'wyłączone'}${Platform.OS === 'android' ? ` · tło ${BG_SHORT[bg.interval]}` : ''}`,
    items: [
      { kind: 'switch', key: 'haptics-enabled', label: 'Wibracje', description: 'przyciski, przełączniki, kółka, zapis', icon: Vibrate, value: hapticsEnabled },
      ...(hapticsEnabled ? [
        { kind: 'choice' as const, tier: 'sub' as const, key: 'haptics-strength', label: 'Siła przycisków', description: '', icon: Vibrate, value: hapticStrength,
          options: (['light', 'medium', 'strong'] as const).map((k) => ({ key: k, label: HAPTIC_STRENGTH_LABEL[k] })) },
        // Wzorce systemowe One UI (utils/haptics.ts) — tu można je poczuć; działają przy włączonych
        // "Wibracjach przy dotyku" w ustawieniach telefonu.
        { kind: 'choice' as const, tier: 'sub' as const, key: 'haptics-try', label: 'Wypróbuj', description: 'wybór, przełącznik, zegar = wzorce telefonu; nic nie czuć → w telefonie włącz „Wibracje przy dotyku”', icon: Vibrate, value: '',
          options: [{ key: 'tap', label: 'klik' }, { key: 'select', label: 'wybór' }, { key: 'toggle', label: 'przełącznik' }, { key: 'tick', label: 'zegar' }, { key: 'success', label: 'zapis' }, { key: 'error', label: 'błąd' }] },
      ] : []),
      // Odświeżanie w tle (2026-11-22, user: "w ustawieniach: co 15 min, co 1 h, co 3 h, nigdy").
      ...(Platform.OS === 'android' ? [{
        kind: 'choice' as const, key: 'bg-refresh', label: 'Odświeżanie w tle', icon: RefreshCw, value: String(bg.interval),
        options: ([0, 15, 60, 180] as const).map((k) => ({ key: String(k), label: BG_SHORT[k] })),
        description: `zegarek, czas z telefonem, przypomnienia${bg.lastRun ? ` · ostatnio ${new Date(bg.lastRun).toLocaleString(DATE_LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`,
      }] : []),
      ...(Platform.OS === 'android' ? [{ kind: 'action' as const, tier: 'sub' as const, key: 'bg-activity', label: 'Praca w tle (bateria)', description: 'co appka robi, gdy jest schowana — do porównania ze zużyciem baterii', icon: Stethoscope }] : []),
    ],
  },
  // Notatki i S-Pen (2026-11-18) — store/penStore.ts, lokalnie na tym urządzeniu.
  {
    // Tylko gdy appka wykryła rysik (2026-12-12, pod sprzedaż) — bez rysika sekcji nie ma.
    id: 'notatki', title: 'Notatki i rysik', icon: PenLine, group: 'funkcje',
    summary: `${pen.fingerScroll ? 'palec przewija' : 'palec rysuje'} · przycisk ${pen.buttonEraser ? '= gumka' : 'wyłączony'}`,
    items: [
      ...(pen.stylusSeen ? [
      { kind: 'switch' as const, key: 'pen-finger-scroll', label: 'Palcem przewijam, rysikiem rysuję', description: 'palec przesuwa stronę, rysuje tylko rysik', icon: PenLine, value: pen.fingerScroll },
      { kind: 'switch' as const, key: 'pen-button-eraser', label: 'Przycisk rysika = gumka', description: 'trzymaj przycisk na rysiku i przeciągnij po kresce (np. S-Pen)', icon: Eraser, value: pen.buttonEraser },
      ] : []),
    ],
  },
  // Kopia zapasowa w chmurze (2026-11-11) — WSZYSTKIE dane sapp2 żyły dotąd
  // tylko w pamięci telefonu (patrz src/services/cloudBackup.ts).
  {
    id: 'dane', title: 'Kopia zapasowa', icon: CloudUpload, group: 'dane',
    summary: backup.error ? `kopia: błąd — ${backup.error}` : backup.lastAt ? `kopia w chmurze: ${fmtBackupDate(backup.lastAt)}` : 'brak kopii w chmurze',
    items: [
      {
        kind: 'switch', key: 'backup-auto', label: 'Kopia w chmurze',
        description: `${backup.lastAt ? `ostatnia: ${fmtBackupDate(backup.lastAt)}` : 'jeszcze nie było kopii'}${backup.auto ? ' · automatycznie co 6h' : ' · automat wyłączony'}`,
        icon: CloudUpload, value: backup.auto,
      },
      { kind: 'action', tier: 'sub', key: 'backup-now', label: 'Zrób kopię teraz', description: backup.busy ? 'trwa…' : backup.error ? `nie udało się: ${backup.error}` : 'wszystkie dane appki na Twoje konto (Firestore)', icon: CloudUpload },
      // Co jest w kopii (2026-11-29): każda część danych — ile teraz, ile w ostatniej kopii (BackupContentsSheet).
      { kind: 'action', tier: 'sub', key: 'backup-contents', label: 'Co jest w kopii', description: 'każde dane osobno: ile teraz w telefonie, ile w ostatniej kopii', icon: CloudUpload },
      { kind: 'action', tier: 'sub', key: 'backup-restore', label: 'Przywróć z kopii', description: 'np. po zmianie telefonu — najpierw pokaże, co jest w kopii', icon: CloudDownload },
      // Kopia do pliku (2026-11-14) — bez konta i internetu; co tydzień sama do folderu.
      {
        kind: 'action', key: 'file-export', label: 'Kopia do pliku',
        description: Platform.OS === 'web' ? 'pobierz wszystkie dane jako plik JSON'
          : backup.fileDir ? `${folderLabel(backup.fileDir)} · co tydzień sama, 4 ostatnie${backup.fileLastAt ? ` · ostatnia ${fmtBackupDate(backup.fileLastAt)}` : ''}`
          : 'wybierz folder (np. Download) — potem co tydzień automatycznie',
        icon: Download,
      },
      ...(backup.fileDir && Platform.OS !== 'web' ? [{ kind: 'action' as const, tier: 'sub' as const, key: 'file-folder', label: 'Zmień folder kopii', description: 'zapisz kopię teraz w innym folderze', icon: Download }] : []),
      { kind: 'action', tier: 'sub', key: 'file-import', label: 'Wczytaj kopię z pliku', description: 'plik sapp2-kopia-….json — najpierw pokaże, co w nim jest', icon: CloudDownload },
    ],
  },
  // Synchronizacja na żywo telefon ↔ komputer (2026-11-13, services/cloudSync.ts); osobna sekcja ze szczegółami
  // od 2026-12-16 (user: „w ustawieniach synchro”) — co i kiedy poszło, co czeka, „Synchronizuj teraz”.
  {
    id: 'synchro', title: 'Synchronizacja', icon: RefreshCw, group: 'dane',
    summary: sync.summary,
    items: [
      { kind: 'value', key: 'sync-status', label: 'Stan', description: sync.stateDesc, icon: RefreshCw, value: sync.state },
      { kind: 'value', key: 'sync-pending', label: 'Do wysłania', description: sync.pendingDesc, icon: CloudUpload, value: sync.pending },
      { kind: 'value', key: 'sync-push', label: 'Ostatnio wysłane', description: 'zmiana z tego urządzenia zapisana w chmurze', icon: CloudUpload, value: sync.push },
      { kind: 'value', key: 'sync-pull', label: 'Ostatnio odebrane', description: 'zmiana z innego urządzenia pobrana tutaj', icon: CloudDownload, value: sync.pull },
      { kind: 'action', key: 'sync-now', label: 'Synchronizuj teraz', description: sync.now, icon: RefreshCw },
      { kind: 'value', key: 'sync-what', label: 'Co się synchronizuje', description: 'zadania, kalendarz, humor, wydatki, opłaty, budżety, wymiany, pojazdy, praca, notatki, reguły kategorii, wzory banku, sen i kroki, odliczanie, moduły i układ ekranów, święta, drobne ustawienia', icon: RefreshCw, value: '' },
    ],
  },
  {
    id: 'aplikacja', title: 'Aplikacja', icon: Rocket, group: 'app',
    summary: `wersja ${BUILD_INFO.version} · ${update}`,
    items: [
      { kind: 'action', key: 'update-check', label: 'Sprawdź aktualizacje', description: update, icon: Download },
      { kind: 'value', key: 'info-version', label: 'Wersja', description: `build ${BUILD_INFO.buildNumber} · ${BUILD_INFO.buildDate}`, icon: Info, value: BUILD_INFO.version, tappable: true },
      ...(dev ? [{ kind: 'value' as const, key: 'info-ota', label: 'Paczka JS', description: `runtime ${runtimeShort()} — OTA musi mieć ten sam`, icon: Info, value: runningUpdateLabel() }] : []),
      { kind: 'action', key: 'app-health', label: 'Stan appki', description: appStatus, icon: Stethoscope },
      // public/privacy.html → GitHub Pages (2026-12-13, wymagane przez Google do publikacji logowania).
      { kind: 'action', key: 'privacy', label: 'Polityka prywatności', description: 'jakie dane, gdzie i jak je usunąć', icon: Info },
      { kind: 'action', key: 'terms', label: 'Regulamin', description: 'zasady korzystania z appki', icon: Info },
      // Tylko na komputerze (services/pwaInstall.ts).
      ...(pwa ? [{ kind: 'action' as const, key: 'pwa-install', label: 'Zainstaluj na komputerze', description: pwa, icon: Download }] : []),
    ],
  },
  // "Diagnostyka" + stara "Info" złączone w jedną sekcję (2026-11-02) — build-info
  // (wersja/build/data/commit, `value` itemy) to też diagnostyka ("czy to najnowszy
  // build"), osobna sekcja dla czterech statycznych wierszy była przerostem.
  {
    id: 'diagnostyka', title: 'Diagnostyka', icon: Stethoscope, group: 'app',
    summary: dev ? `${errors} · testy połączeń` : errors,
    items: [
      { kind: 'action', key: 'error-log', label: 'Dziennik błędów', description: errors, icon: AlertTriangle },
      // Raporty do autora (services/errorReports.ts) — bez Twoich danych: miejsce, komunikat, wersja.
      { kind: 'switch', key: 'error-reports', label: 'Wysyłaj raporty błędów', description: 'tylko treść błędu i wersja appki — bez Twoich danych', icon: AlertTriangle, value: reports },
      ...(dev ? [
      // Raporty od wszystkich (2026-12-16) — czyta tylko konto z admins/{uid} (RemoteReportsSheet).
      { kind: 'action' as const, key: 'error-reports-all', label: 'Raporty od wszystkich', description: 'błędy z telefonów znajomych, pogrupowane — do skopiowania', icon: AlertTriangle },
      { kind: 'value' as const, key: 'info-commit', label: 'Commit', description: 'z którego zbudowano ten APK', icon: Copy, value: BUILD_INFO.commit },
      // Testy logowania Google z Androida — na komputerze nie mają sensu (inne logowanie).
      ...(Platform.OS === 'web' ? [] : [{ kind: 'action' as const, tier: 'sub' as const, key: 'google', label: 'Zaloguj przez Google (test)', description: 'sprawdź czy Google Sign-In działa', icon: LogIn }]),
      { kind: 'action' as const, tier: 'sub' as const, key: 'firestore', label: 'Firestore (test)', description: 'zapis/odczyt testowego dokumentu', icon: Database },
      { kind: 'action' as const, tier: 'sub' as const, key: 'calendar', label: Platform.OS === 'web' ? 'Kalendarz z telefonu' : 'Kalendarz Google (test)', description: Platform.OS === 'web' ? 'ile wydarzeń przyszło z telefonu' : 'odczyt nadchodzących wydarzeń', icon: CalendarDays },
      ...(Platform.OS === 'web' ? [] : [{ kind: 'action' as const, tier: 'sub' as const, key: 'calendar-sync', label: 'Sync kalendarza (test)', description: 'round-trip dodaj/zmień/usuń, Firestore + Google', icon: CalendarDays }]),
      { kind: 'switch' as const, key: 'dev-mode', label: 'Tryb deweloperski', description: 'testy i import ze starej appki w Ustawieniach', icon: Stethoscope, value: true },
      ] : []),
    ],
  },
  ];
  // Komputer: widgetów pulpitu, wibracji i pracy w tle tam nie ma (2026-12-28).
  return Platform.OS === 'web' ? all.filter((x) => x.id !== 'widget' && x.id !== 'telefon') : all;
}

// Ekran Ustawień — kategorie + wyszukiwarka w naszym systemie wizualnym (Inter,
// kolorowe odznaki ikon, karty jak na Dashboardzie). Logika testów Diagnostyki
// (Firebase/Google Sign-in/Calendar/alert) — WYŁĄCZNIE do sprawdzenia czy są dobrze
// poustawione po stronie Google Cloud/Firebase Console. `@react-native-google-signin`
// importowany DYNAMICZNIE w środku handlerów (natywny moduł, którego nie ma w Expo
// Go — statyczny import na starcie appki wywaliłby cały ekran, może i appkę, zanim
// user zdążyłby cokolwiek kliknąć). Błąd stąd ("Native module... cannot be null" /
// podobny) = normalne, oczekiwane w Expo Go, wyjaśnione userowi wprost w UI.
export function fmtBackupDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}`;
}

// Komunikaty z Firebase/requireUid są po angielsku — user widzi je wprost w wierszu.
export function backupErrorText(e: any): string {
  const msg = String(e?.message ?? e);
  if (msg.includes('Not authenticated')) return 'brak zalogowania — wyloguj i zaloguj się ponownie';
  if (msg.toLowerCase().includes('permission')) return 'brak uprawnień do zapisu w Firestore (reguły bazy)';
  return msg;
}

export const lookLabel = (l: WidgetLook) => (l.bgOpacity === 0 ? 'przezroczyste' : `${l.bgOpacity}%`);
export const scaleLabel = (t: string) => (t === 'small' ? 'mały' : t === 'large' ? 'duży' : 'średni');

export function describeSummary(meta: { summary: BackupSummary }): string {
  const x = meta.summary;
  return `${nWydatkow(x.expenses)}, ${x.mood} ${plural(x.mood, 'wpis humoru', 'wpisy humoru', 'wpisów humoru')}, ${x.tasks} ${plural(x.tasks, 'zadanie', 'zadania', 'zadań')}, ${x.subscriptions} ${plural(x.subscriptions, 'stała opłata', 'stałe opłaty', 'stałych opłat')}, ${x.vehicles} ${plural(x.vehicles, 'pojazd', 'pojazdy', 'pojazdów')}`;
}

