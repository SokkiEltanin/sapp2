import BootIntro from '@/components/design/BootIntro';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { useCollectionUpkeep } from '@/hooks/useCollectionUpkeep';
import { usePayrollDeductions } from '@/hooks/usePayrollDeductions';
import { installWheelToHorizontal } from '@/services/webWheel';
import { useCalendarStore } from '@/store/calendarStore';
import { syncTasksWidget, syncWeatherWidget, syncNoteWidget, applyWidgetAppearance } from '@/services/widgetSync';
import { useNotesStore } from '@/store/notesStore';
import { ThemeProvider, DarkTheme } from '@react-navigation/native';

const NAV_THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bg.primary, card: colors.bg.primary } };

// Wejście z widgetu/powiadomienia prosto na ekran (np. /note) — pod spodem zawsze
// zakładki, więc "cofnij" wraca do appki zamiast ją zamykać / pokazywać pusty ekran.
export const unstable_settings = { initialRouteName: '(tabs)' };
import { pushWear as sendToWatch } from '@/services/surfaces';
import { useWorkStore } from '@/store/workStore';
import { useMoodStore } from '@/store/moodStore';
import { useWeatherStore } from '@/store/weatherStore';
import { useWidgetSettingsStore } from '@/store/widgetSettingsStore';
import { drainWidgetToggleQueue } from '@/services/widgetToggleDrain';
import { View, Text, TouchableOpacity, AppState, Dimensions, Platform, useWindowDimensions } from 'react-native';
import { WEB_MAX_W } from '@/ui/layout';
import { desktopLayout, deskPanelWidth } from '@/utils/desktopColumns';
import { DesktopPanelBackdrop } from '@/ui/DesktopPanelBackdrop';
import EventEditSheet from '@/components/calendar/EventEditSheet';
import FuelFromReceipt from '@/components/vehicles/FuelFromReceipt';
import PickerHost from '@/components/design/PickerHost';
import { useDesktopShortcuts } from '@/hooks/useDesktopShortcuts';
// Nasłuch instalacji PWA od startu (zdarzenie przychodzi zaraz po załadowaniu strony).
import '@/services/pwaInstall';
import { installWebStyles } from '@/ui/webStyles';

installWebStyles();
import { Stack, useNavigationContainerRef, useRouter, useSegments } from 'expo-router';
import { rootNav } from '@/services/nav';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { seeTouch } from '@/services/rest';
import type { User } from 'firebase/auth';
import {
  useFonts,
  Inter_200ExtraLight,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
  Inter_500Medium_Italic,
  Inter_800ExtraBold_Italic,
} from '@expo-google-fonts/inter';
import { colors } from '@/theme/colors';
import { checkFontScale } from '@/services/fontScale';
import { isLight, SKIN } from '@/theme/mode';
import SkinBackdrop from '@/components/design/SkinBackdrop';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useNotifeeAlertLaunch } from '@/hooks/useNotifeeAlertLaunch';
import { useBillReminderSync } from '@/hooks/useBillReminderSync';
import { useReplaceReminderSync } from '@/hooks/useReplaceReminderSync';
import { useWarrantyReminderSync } from '@/hooks/useWarrantyReminderSync';
import { useTaskReminderSync } from '@/hooks/useTaskReminderSync';
import { useMoodReminderSync } from '@/hooks/useMoodReminderSync';
import { useTaskNudgeSync } from '@/hooks/useTaskNudgeSync';
import { useScreenTimeSync } from '@/hooks/useScreenTimeSync';
import { useBackgroundSchedule } from '@/hooks/useBackgroundSchedule';
import { startBudgetAlerts } from '@/services/budgetAlerts';
// Kategorie z Ustawień (nazwy/kolory/ukryte/nowe) — import = zastosowanie przy starcie.
import '@/store/categoriesStore';
// Progi z Ustawień (paliwo, budżet, godzina przypomnień) — import = zastosowanie przy starcie.
import '@/store/thresholdsStore';
import { useAutoBackup } from '@/hooks/useAutoBackup';
import { useCloudSync } from '@/hooks/useCloudSync';
import { useBgActivityTracker } from '@/hooks/useBgActivityTracker';
import { useShareReceiptLaunch } from '@/hooks/useShareReceiptLaunch';
import { useImportedTagFix } from '@/hooks/useImportedTagFix';
import { useWatchBatteryCfg } from '@/hooks/useDeviceBatteries';
import { loadHapticsEnabled, loadHapticStrength } from '@/utils/haptics';
import { dropRetiredKeys } from '@/services/retiredKeys';
import { drainBankNotifications } from '@/services/bankNotificationDrain';
import { rebindBankListener } from '@/services/bankListener';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { startAppUpdateChecks } from '@/services/appUpdate';
import { installErrorLog, logError } from '@/services/errorLog';
import { installErrorReports } from '@/services/errorReports';
import { useSyncStatus } from '@/services/cloudSync';

// Dziennik błędów od pierwszej linii — łapie też to, co wywali się przy starcie.
installErrorLog();
installErrorReports();
import { UpdateBanner } from '@/components/UpdateBanner';
import HistorySheet from '@/components/HistorySheet';
import TourOverlay from '@/components/TourOverlay';
import { startHistory } from '@/services/history';
import { UndoToast } from '@/components/UndoToast';
import { haptic } from '@/utils/haptics';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useModulesStore } from '@/store/modulesStore';
import { useProfileStore } from '@/store/profileStore';
import { startCarCostSync } from '@/services/vehicleFuelLog';

// ŚWIADOMIE bez importu @react-native-google-signin/google-signin tutaj — to natywny
// moduł, Expo Go go nie ma, a import na poziomie modułu (nie wołanie funkcji) wywaliłby
// CAŁĄ appkę przy starcie w Expo Go, łącznie z samym podglądem pustych zakładek. Logowanie
// Google importowane jest DYNAMICZNIE, w środku app/login.tsx i app/settings.tsx (test
// Diagnostyki) — więc podgląd zakładek działa w Expo Go, a ekrany logowania/testu po
// prostu grzecznie informują że trzeba dev-clienta, zamiast crashować całą appkę.

export { ErrorBoundary } from '@/components/ScreenError'; // crash renderu: komunikat zamiast pustki

// Bramka logowania (2026-10-28, user: "wymagaj logowania Google od razu") — appka NIE
// ma anonimowej sesji/fallbacku jak sapp (src/services/firebase.ts tam): bez
// zalogowanego Firebase-usera `userCol`/`userDoc` (src/utils/userData.ts) nie mają gdzie
// pisać, więc żaden ekran poza `/login` nie może być dostępny bez usera. `segments[0]
// === 'login'` rozpoznaje czy user JEST na ekranie logowania (to trasa POZA grupą
// `(tabs)`, więc widoczna w segmentach) — jeden efekt pokrywa oba przekierowania:
// niezalogowany gdzieś poza /login → na /login; zalogowany wciąż na /login (np. wrócił
// gestem "wstecz" po sukcesie) → na /.
// Samochodowa siatka (Screen/Row/Tile w src/ui/layout.tsx) już liczy kolumny z
// reaktywnego `useWindowDimensions()`, co POWINNO wystarczyć — ale user zgłosił
// (2026-11-03, zrzut z Samsunga): po wejściu w split-screen layout się rozjechał
// (kafle ucięte poza ekranem) i NIE WRÓCIŁO do normy nawet po pełnym zamknięciu i
// ponownym otwarciu appki. To wygląda na znany bug Androida (głównie Samsung One
// UI) — system "zapamiętuje" geometrię okna z multi-window dla danego taska i
// aplikuje ją do KOLEJNEGO uruchomienia, więc nawet świeża instancja appki dostaje
// od Androida BŁĘDNE wymiary okna od samego startu (to nie jest "React nie
// zauważył zmiany", to "Android podaje złą liczbę") — żaden kod JS tego nie
// naprawi, bo wejściowe dane są złe, nie samo ich przetworzenie.
// To co appka MOŻE zrobić: nasłuchiwać `Dimensions`'owego eventu 'change' (NIE
// tylko polegać na samym `useWindowDimensions()` — udokumentowany na innych
// urządzeniach przypadek gdzie ten hook czasem nie łapie zmiany przy wejściu/
// wyjściu z multi-window) i wymusić PEŁNY remount drzewa ekranów za każdym razem
// gdy wymiary faktycznie się zmienią — więc jeśli/gdy Android w końcu sam sobie
// poprawi zapamiętaną geometrię (kolejne przełączenie multi-window, restart
// telefonu), appka złapie to NATYCHMIAST zamiast zostać zamrożona na starej,
// błędnej wartości do następnego pełnego restartu appki. `AppState`-owy trigger
// (każde wejście na pierwszy plan) ŚWIADOMIE pominięty — remontowałby cały stack
// nawigacji (gubiąc scroll/stan ekranów) przy KAŻDYM zwykłym przełączeniu appek,
// nie tylko przy realnej zmianie rozmiaru.
function useRemountOnDimensionChange(): number {
  const [key, setKey] = useState(0);
  const last = useRef(Dimensions.get('window'));
  useEffect(() => {
    // Przeglądarka: klawiatura telefonu i zmiana okna też są „zmianą wymiarów” — remont kasował wpisywany formularz (2026-12-26).
    if (Platform.OS === 'web') return;
    checkFontScale();
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      if (checkFontScale()) return;
      if (window.width !== last.current.width || window.height !== last.current.height) {
        last.current = window;
        setKey((k) => k + 1);
      }
    });
    return () => sub.remove();
  }, []);
  return key;
}

// Gotowość stanów potrzebnych bramce (odczyt z AsyncStorage jest asynchroniczny).
function useOnbHydrated(): boolean {
  const all = () => [useOnboardingStore, useExpensesStore, useProfileStore].every((st) => st.persist.hasHydrated());
  const [ok, setOk] = useState(all);
  useEffect(() => {
    if (ok) return;
    const offs = [useOnboardingStore, useExpensesStore, useProfileStore].map((st) => st.persist.onFinishHydration(() => { if (all()) setOk(true); }));
    if (all()) setOk(true);
    return () => offs.forEach((f) => f());
  }, [ok]);
  return ok;
}

function useAuthGate(user: User | null, initializing: boolean) {
  const segments = useSegments();
  const router = useRouter();
  const onbDone = useOnboardingStore((st) => st.done);
  const onbHydrated = useOnbHydrated();
  useEffect(() => {
    if (initializing) return;
    const onLoginScreen = segments[0] === 'login';
    const onOnboarding = segments[0] === 'onboarding';
    // Najpierw zakładki spod spodu: samo `replace` zostawiało je pod logowaniem i po powrocie były dwa komplety (2027-01-02).
    if (!user && !onLoginScreen) { if (router.canDismiss()) router.dismissAll(); router.replace('/login'); return; }
    if (!user) return;
    // Pierwsze uruchomienie (store/onboardingStore.ts): czekamy na odczyt stanów z dysku. Istniejąca
    // instalacja (są wydatki albo imię) = przewodnik uznany za zrobiony, bez pokazywania.
    if (!onbHydrated || !useExpensesStore.persist.hasHydrated() || !useProfileStore.persist.hasHydrated()) {
      if (onLoginScreen) router.replace('/');
      return;
    }
    if (!onbDone && (useExpensesStore.getState().expenses.length > 0 || useProfileStore.getState().name.trim())) {
      useOnboardingStore.getState().finish();
      useModulesStore.getState().setDev(true);
      if (onLoginScreen) router.replace('/');
      return;
    }
    if (!onbDone && !onOnboarding) router.replace('/onboarding');
    // Wyjście z przewodnika prowadzi sam przewodnik („Dodaj wydatek” → Finanse); tu przekierowanie zabierało na Dashboard.
    else if (onbDone && onLoginScreen) router.replace('/');
  }, [user, initializing, segments, router, onbDone, onbHydrated]);
}

// Ekrany, które na komputerze zostają pełnoekranowe (reszta = panel z prawej).
const FULL_SCREEN_ROUTES = new Set(['(tabs)', 'login', 'onboarding', 'alert-test', '+not-found', 'index']);
const DESK_PANEL_STYLE = {
  backgroundColor: colors.bg.primary, width: WEB_MAX_W, maxWidth: '100%' as const, height: '100%' as const,
  marginLeft: 'auto' as const, borderLeftWidth: 1, borderLeftColor: colors.border.default,
  boxShadow: '-24px 0 48px rgba(0,0,0,0.6)',
};

// Natywny splash zostaje, aż BootIntro go zdejmie (gdy appka gotowa) — patrz components/design/BootIntro.tsx.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Okrągła czcionka motywów cute pod tymi samymi nazwami co Inter, więc style ekranów się nie zmieniają (Nunito, SIL OFL).
const ROUND = {
  Inter_200ExtraLight: require('../assets/fonts/Nunito_200ExtraLight.ttf'), Inter_400Regular: require('../assets/fonts/Nunito_400Regular.ttf'),
  Inter_500Medium: require('../assets/fonts/Nunito_500Medium.ttf'), Inter_600SemiBold: require('../assets/fonts/Nunito_600SemiBold.ttf'),
  Inter_700Bold: require('../assets/fonts/Nunito_700Bold.ttf'), Inter_800ExtraBold: require('../assets/fonts/Nunito_800ExtraBold.ttf'),
  Inter_900Black: require('../assets/fonts/Nunito_900Black.ttf'),
  Inter_500Medium_Italic: require('../assets/fonts/Nunito_500Medium.ttf'), Inter_800ExtraBold_Italic: require('../assets/fonts/Nunito_800ExtraBold.ttf'),
};

export default function RootLayout() {
  // Ekrany czekają na czcionki (2027-01-02, emulator): narysowane wcześniej zostawały z polem zmierzonym
  // zastępczą czcionką i ucinało końcówki („Star”, „Dale”). Splash i tak wtedy stoi. W przeglądarce
  // tekst układa się sam, a 2,5 s to bezpiecznik, gdyby pliki czcionek się nie wczytały.
  const [fontsIn, fontsErr] = useFonts(SKIN && SKIN !== 'galaxy' ? ROUND : {
    Inter_200ExtraLight,
    Inter_400Regular,
    Inter_500Medium,
    // 600/800 (Faza 3.1, design/app-design.html) — nowy komponent-system (Tile/Row/
    // Tag/Segmented) używa ich jako osobnych wag od 500/700/900, nie zamiennie.
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
    // Kursywa w notatkach (2026-11-22) — components/notes/richStyle.ts.
    Inter_500Medium_Italic,
    Inter_800ExtraBold_Italic,
  });

  const { user, initializing: authPending } = useAuthUser();
  const [fontsLate, setFontsLate] = useState(false);
  useEffect(() => {
    if (fontsIn || fontsErr) return;
    const t = setTimeout(() => setFontsLate(true), 2500);
    return () => clearTimeout(t);
  }, [fontsIn, fontsErr]);
  const initializing = authPending || (Platform.OS !== 'web' && !fontsIn && !fontsErr && !fontsLate);
  const [introOn, setIntroOn] = useState(true);
  const navRef = useNavigationContainerRef();
  rootNav.ref = navRef as unknown as typeof rootNav.ref;
  useAuthGate(user, initializing);
  const dimensionKey = useRemountOnDimensionChange();
  const { width: winW } = useWindowDimensions();
  const desk = Platform.OS === 'web' && desktopLayout(winW) != null;
  useDesktopShortcuts(Platform.OS === 'web');
  // Deep-link z pełnoekranowego alertu notifee na dedykowany ekran alarmu (patrz
  // app/alert-test.tsx) — patrz komentarz w src/hooks/useNotifeeAlertLaunch.ts.
  useNotifeeAlertLaunch();
  // Realne przypomnienia o Stałych opłatach (2026-11-11) — patrz
  // src/services/billReminders.ts.
  useBillReminderSync();
  useReplaceReminderSync();
  useWarrantyReminderSync();
  useTaskReminderSync();
  useMoodReminderSync();
  useTaskNudgeSync();
  useScreenTimeSync();
  useBackgroundSchedule();
  useCollectionUpkeep();
  usePayrollDeductions();
  useEffect(() => (Platform.OS === 'web' ? installWheelToHorizontal() : undefined), []);
  // Tagi ze starej appki (czekolada → Słodycze, chemia → Zmienne…) — 2026-11-16.
  useImportedTagFix();
  // Próg "podładuj zegarek" dla natywnej usługi (hooks/useDeviceBatteries.ts).
  useWatchBatteryCfg();
  // Ostrzeżenia budżetowe 80% / 100% po każdej zmianie wydatków (services/budgetAlerts.ts).
  useEffect(() => startBudgetAlerts(), []);
  // Automatyczna kopia zapasowa w chmurze (2026-11-11) — patrz
  // src/services/cloudBackup.ts.
  useAutoBackup(!!user);
  // Synchronizacja zadań/kalendarza/humoru między urządzeniami (2026-11-13).
  useCloudSync(user?.uid);
  useBgActivityTracker();

  // Udostępnij paragon przez Android Share Sheet (2026-11-09, user: "a zrobisz jak w
  // sapp udostępnianie paragonu po share?") — patrz komentarz w
  // src/hooks/useShareReceiptLaunch.ts.
  useShareReceiptLaunch();

  // Faza 2.5 (2026-11-01) — własne imię+nazwisko do wykrywania przelewów do siebie
  // (bankNotification.ts's `selfTransfer`), wczytane raz przy starcie.

  // Faza 2.6 (2026-11-01) — globalny przełącznik wibracji (utils/haptics.ts), wczytany
  // raz przy starcie tak samo jak własne imię wyżej.
  useEffect(() => { loadHapticsEnabled().catch(() => {}); loadHapticStrength().catch(() => {}); dropRetiredKeys(); }, []);

  // Dzwoneczek: zapis zmian do cofnięcia (2026-12-29).
  useEffect(() => startHistory(), []);
  // Poprawiona kwota w Finansach → ta sama w tankowaniu / serwisie auta (2026-12-26).
  useEffect(() => startCarCostSync(), []);

  // Aktualizacje: OTA (sam JS) + nowy APK z GitHub Releases — src/services/appUpdate.ts.
  useEffect(() => startAppUpdateChecks(), []);
  // Błędy synchronizacji do dziennika (tylko zmiana treści błędu, nie każde ponowienie).
  useEffect(() => useSyncStatus.subscribe((st, prev) => {
    if (st.state === 'error' && st.error && st.error !== prev.error) logError('synchronizacja', st.error);
  }), []);

  // Osusza powiadomienia z banku przechwycone przez natywny nasłuch
  // (plugins/withBankNotificationListener.js) podczas gdy appka była zamknięta/w tle —
  // przy zimnym starcie + za każdym wejściem na pierwszy plan. Zakolejkowane pozycje są
  // potem auto-zatwierdzane (zaufani sprzedawcy) albo czekają na ręczny przegląd
  // (app/bank-review.tsx). Drenaż, POTEM auto-commit — ale tylko gdy `expenses` już są
  // załadowane (dopasowywanie do istniejących wydatków inaczej nie ma czego porównać;
  // najbliższe wejście na Finanse i tak odpali to ponownie przez fokus ekranu).
  useEffect(() => {
    // Nasłuch ubity przez MIUI/OEM w tle → przy wejściu prosimy system o ponowne podpięcie (moduł BankListener).
    const drainThenAuto = () => { if (useBankQueue.getState().enabled) rebindBankListener(); return drainBankNotifications()
      .then(() => { if (useExpensesStore.getState().expenses.length > 0) return import('@/services/bankAutoProcess').then((m) => m.processAutoBankQueue()); })
      .catch((e) => logError('powiadomienia z banku', e)); };
    const t = setTimeout(drainThenAuto, 1500);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') drainThenAuto(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, []);

  // Widget pulpitu "Zadania" (2026-11-13): świeży snapshot przy każdej zmianie
  // listy zadań + odbiór odhaczeń z widgetu przy starcie i powrocie z tła.
  // Na web/starym APK oba to ciche no-opy (services/widgetSync.ts).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const flush = () => syncTasksWidget(useCalendarStore.getState().tasks).catch((e) => logError('widget zadań', e));
    const unsub = useCalendarStore.subscribe((st, prev) => {
      if (st.tasks === prev.tasks) return;
      if (t) clearTimeout(t);
      t = setTimeout(flush, 400);
    });
    const start = setTimeout(() => {
      drainWidgetToggleQueue().finally(flush);
      // Odtwórz wygląd (np. po przywróceniu kopii na nowym telefonie).
      const w = useWidgetSettingsStore.getState();
      applyWidgetAppearance('tasks', w.tasks);
      applyWidgetAppearance('weather', w.weather);
      applyWidgetAppearance('note', w.note);
      syncNoteWidget(useNotesStore.getState().notes.find((n) => n.pinned)).catch((e) => logError('widget notatki', e));
    }, 1200);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') drainWidgetToggleQueue().finally(flush); }); // flush: po północy „dziś” to już inny dzień
    // Widget "Pogoda": nowy odczyt w appce → snapshot dla pulpitu.
    const pushWeather = () => {
      const { data, location } = useWeatherStore.getState();
      if (data && location) syncWeatherWidget(data, location.lat, location.lon).catch((e) => logError('widget pogody', e));
    };
    const unsubWx = useWeatherStore.subscribe((st, prev) => { if (st.data !== prev.data) pushWeather(); });
    const wxStart = setTimeout(pushWeather, 1500);
    // Widget "Notatka": zmiana notatek → przypięta do widgetu (z opóźnieniem, pisanie).
    let nt: ReturnType<typeof setTimeout> | null = null;
    const unsubNote = useNotesStore.subscribe((st, prev) => {
      if (st.notes === prev.notes) return;
      if (nt) clearTimeout(nt);
      nt = setTimeout(() => { syncNoteWidget(useNotesStore.getState().notes.find((n) => n.pinned)).catch((e) => logError('widget notatki', e)); }, 800);
    });
    // Zegarek (Wear OS): zadania + wydatki → snapshot (services/wearSync.ts), co najwyżej co 2 s.
    let wt: ReturnType<typeof setTimeout> | null = null;
    // Zegarek: zadania + wydarzenia dziś/jutro (bez wydatków, 2026-11-16).
    // + zmiany pracy (licznik zarobków) i humor dziś (2026-11-21).
    const pushWear = () => { if (wt) clearTimeout(wt); wt = setTimeout(() => {
      sendToWatch().catch((e) => logError('zegarek', e));
    }, 2000); };
    const unsubWearT = useCalendarStore.subscribe((st, prev) => { if (st.tasks !== prev.tasks || st.events !== prev.events || st.gcalEvents !== prev.gcalEvents) pushWear(); });
    const unsubWearW = useWorkStore.subscribe((st, prev) => { if (st.employers !== prev.employers) pushWear(); });
    const unsubWearM = useMoodStore.subscribe((st, prev) => { if (st.entries !== prev.entries) pushWear(); });
    const unsubWearX = useExpensesStore.subscribe((st, prev) => { if (st.expenses !== prev.expenses) pushWear(); });
    const unsubWearE = () => { unsubWearW(); unsubWearM(); unsubWearX(); };
    const wearStart = setTimeout(pushWear, 3000);
    // Po powrocie do appki (np. następnego dnia) — świeże "dziś" na zegarku.
    const subWear = AppState.addEventListener('change', (st) => { if (st === 'active') pushWear(); });
    return () => { subWear.remove(); unsubWearT(); unsubWearE(); clearTimeout(wearStart); if (wt) clearTimeout(wt); unsub(); unsubWx(); unsubNote(); sub.remove(); clearTimeout(start); clearTimeout(wxStart); if (t) clearTimeout(t); if (nt) clearTimeout(nt); };
  }, []);

  // W przeciwieństwie do fontów, TEGO jednego czekania appka nie może "ignorować" —
  // pierwszy render musi wiedzieć czy pokazać ekrany, czy /login, inaczej zalogowany
  // user zobaczyłby błysk ekranu logowania (albo odwrotnie: niezalogowany błysk
  // dashboardu) na czas zanim pierwszy `onAuthStateChanged` zdąży odpowiedzieć —
  // zwykle poniżej jednej klatki (odczyt z AsyncStorage), więc krótki spinner tu nie
  // jest realnym kosztem.
  // `GestureHandlerRootView` (Faza 3.1, design/app-design.html) — zamontowany RAZ na
  // szczycie drzewa (nie per ekran), bo `react-native-gesture-handler` (MoodPad's
  // `Gesture.Pan()`, `Toggle`/`Segmented`'s `Pressable` z tej biblioteki) tego wymaga.
  // `BottomSheetModalProvider` USUNIĘTY (Faza 3.15, 2026-11-04) razem z
  // `@gorhom/bottom-sheet` — `AppBottomSheet` jest teraz własnym `Modal`-em, nie
  // potrzebuje już tego providera (patrz src/components/design/AppBottomSheet.tsx).
  // Start (2026-12-15): zamiast osobnego ekranu z małym logo i kółkiem — natywny splash trzyma się do gotowości,
  // a BootIntro (to samo logo, ta sama pozycja) rozkłada pasy „S” i odsłania appkę. `key` trzyma tę samą
  // instancję nakładki przy przejściu z gałęzi „ładowanie” do właściwego drzewa (animacja się nie resetuje).
  const intro = introOn ? <BootIntro key="boot-intro" ready={!initializing} onDone={() => setIntroOn(false)} /> : null;
  if (initializing) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: '#000000' }} />
          {intro}
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }} onStartShouldSetResponderCapture={seeTouch}>
      <SafeAreaProvider>
        <StatusBar style={isLight ? 'dark' : 'light'} />
        {/* Wersja na komputer (PWA, 2026-11-13): appka projektowana pod telefon —
            na szerokim oknie wyśrodkowana kolumna zamiast rozciągniętych kafli. */}
        <View style={Platform.OS === 'web' ? { flex: 1, backgroundColor: colors.bg.primary } : { flex: 1 }}>
          <View style={Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: desk ? undefined : WEB_MAX_W, alignSelf: 'center' } : { flex: 1 }}>
            {/* Ciemny motyw nawigacji (2026-11-14, user: "przy cofaniu szary ekran") — bez
                niego react-navigation maluje puste/przejściowe ekrany jasnoszarym tłem. */}
            <ThemeProvider value={NAV_THEME}>
              <Stack
                key={dimensionKey}
                screenLayout={({ children }) => <SkinBackdrop>{children}</SkinBackdrop>}
                screenOptions={({ route }) => {
                  // Komputer w układzie kolumn (2026-11-14): zakładki na całą szerokość,
                  // pozostałe ekrany (ustawienia, notatki…) jako panel z prawej — kolumny
                  // zostają widoczne pod spodem (transparentModal nie chowa poprzedniego ekranu).
                  const panel = desk && !FULL_SCREEN_ROUTES.has(route.name);
                  return {
                    headerShown: false,
                    ...(panel ? { presentation: 'transparentModal' as const, animation: 'slide_from_right' as const } : null),
                    // Notatka na komputerze szerzej (2026-11-16) — wygodne pisanie/rysowanie.
                    contentStyle: panel ? { ...DESK_PANEL_STYLE, width: deskPanelWidth(route.name, winW, WEB_MAX_W) } : { backgroundColor: colors.bg.primary },
                  };
                }}
              />
            </ThemeProvider>
            {desk ? <DesktopPanelBackdrop /> : null}
          </View>
        </View>
        <UpdateBanner />
        {/* Formularz wydarzenia kalendarza — jeden dla całej appki (services/eventEditor.ts). */}
        <EventEditSheet />
        {/* Tankowanie po zapisaniu paragonu ze stacji (services/fuelEditor.ts). */}
        <FuelFromReceipt />
        {/* Picker daty/godziny — jeden dla całej appki (services/picker.ts). */}
        <PickerHost />
        {/* Dzwoneczek: ostatnie 24 h (services/history.ts). */}
        <HistorySheet />
        {/* Podpowiedzi „co gdzie jest” przy pierwszym wejściu na zakładkę (utils/tours.ts). */}
        {user ? <TourOverlay /> : null}
        <UndoToast />
        {intro}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
