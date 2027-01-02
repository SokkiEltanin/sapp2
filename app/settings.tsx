import { goBack, clearParams, openScreen } from '@/services/nav';
import { storageUsage } from '@/services/safeStorage';
import { usePwaInstall, pwaInstallLabel, promptPwaInstall } from '@/services/pwaInstall';
import { useCalendarStore } from '@/store/calendarStore';
import DashboardLayoutSheet from '@/components/settings/DashboardLayoutSheet';
import AppHealthSheet from '@/components/settings/AppHealthSheet';
import DeleteAccountSheet from '@/components/settings/DeleteAccountSheet';
import { useBankListenerAccess, openBankListenerSettings } from '@/services/bankListener';
import BankMissedSheet from '@/components/settings/BankMissedSheet';
import BgActivitySheet from '@/components/settings/BgActivitySheet';
import PeopleSheet from '@/components/settings/PeopleSheet';
import { useModulesStore, MODULES, moduleOn, useModule } from '@/store/modulesStore';
import HighlightTagsSheet from '@/components/settings/HighlightTagsSheet';
import DeviceCalendarsSheet from '@/components/settings/DeviceCalendarsSheet';
import { useDeviceCalendarStore } from '@/store/deviceCalendarStore';
import LazyMount from '@/components/design/LazyMount';
import ThresholdsSheet from '@/components/settings/ThresholdsSheet';
import ProfileSheet from '@/components/profile/ProfileSheet';
import { useProfileStore } from '@/store/profileStore';
import { ageOn } from '@/utils/profile';
import { appHealth, healthSummary } from '@/utils/appHealth';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { plural, nLat } from '@/utils/plural';
import CategoryRulesSheet from '@/components/settings/CategoryRulesSheet';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { exportBackupFile, pickBackupFile, getLocalBackupInfo, type PickedBackup } from '@/services/localBackup';
import { applyEntries } from '@/services/cloudBackup';
import { logError } from '@/services/errorLog';
import { useErrorLog } from '@/services/errorLog';
import { entryTime } from '@/utils/errorLog';
import ErrorLogSheet from '@/components/settings/ErrorLogSheet';
import RemoteReportsSheet from '@/components/settings/RemoteReportsSheet';
import { useAppUpdateStore, checkForAppUpdate, applyOtaUpdate, runningUpdateLabel } from '@/services/appUpdate';
import { splitPref, THEME_PREF, withTheme, writeThemePref, type BaseTheme, type ThemePref } from '@/theme/mode';
import { LANG_PREF, writeLangPref, type LangPref } from '@/i18n/lang';
import { REPORT_OFF_KEY, setErrorReports } from '@/services/errorReports';

import { useTagPrefsStore } from '@/store/tagPrefsStore';
import { exactAlarmsAllowed } from '@/services/alarmTrigger';
import type { HolidayMode } from '@/utils/holidays';
import { refreshGoogleCalendarNow } from '@/hooks/useGoogleCalendarSync';
import { useCalendarLink, refreshCalendarLink, linkGoogleCalendar, unlinkGoogleCalendar } from '@/hooks/useCalendarLink';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  BackHandler,
  Platform,
  Linking,
  AppState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useOnboardingStore } from '@/store/onboardingStore';
import { groupItems } from '@/utils/settingsGroups';
import { TOUR_TABS } from '@/utils/tours';
import { ChevronRight, Search, X, Copy } from 'lucide-react-native';
import { useScreenTimeStore } from '@/store/screenTimeStore';
import { useBackgroundStore, type BgInterval } from '@/store/backgroundStore';
import { clearHistory } from '@/services/history';
import { usePopupStore } from '@/store/popupStore';
import { useWorkStore } from '@/store/workStore';
import { useAnimStore, type AnimMode } from '@/store/animStore';
import type { IntroPref } from '@/utils/introArt';
import IntroPreview from '@/components/design/IntroPreview';
import { useNumPadStore, type NumPadMode } from '@/store/numPadStore';
import { screenTimeAvailable, openScreenAccess } from '@/services/screenTime';
import * as Clipboard from 'expo-clipboard';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { db, withTimeout } from '@/firebase';
import { searchSettings } from '@/utils/settingsSearch';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useAuthUser } from '@/hooks/useAuthUser';
import { GOOGLE_WEB_CLIENT_ID, signOutGoogle } from '@/services/googleAuth';
import { calendarService } from '@/services/calendarService';
import { googleCalendarService } from '@/services/googleCalendarService';
import { todayISO } from '@/utils/date';
import { useBankQueue } from '@/store/bankQueueStore';
import { useHealthStore } from '@/store/healthStore';
import { isHealthConnectAvailable, ensureHealthConnect, openHealthConnectSettings, readHealthDay } from '@/services/healthConnectService';
import {
  isHapticsEnabled,
  setHapticsEnabled,
  haptic,
  getHapticStrength,
  setHapticStrength,
  type HapticStrength,
} from '@/utils/haptics';
import { usePenStore } from '@/store/penStore';
import { useBillReminderStore } from '@/store/billReminderStore';
import { useMoodReminderStore } from '@/store/moodReminderStore';
import { useTaskNudgeStore } from '@/store/taskNudgeStore';
import { openPicker } from '@/services/picker';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import WidgetAppearanceSheet from '@/components/settings/WidgetAppearanceSheet';
import CategoriesSheet from '@/components/settings/CategoriesSheet';
import { useWidgetSettingsStore, type WidgetId } from '@/store/widgetSettingsStore';
import { syncNow, useSyncStatus } from '@/services/cloudSync';
import { syncInfo } from '@/utils/syncInfo';
import BackupContentsSheet from '@/components/settings/BackupContentsSheet';
import SettingsRow from '@/components/settings/SettingsRow';
import {
  uploadBackup,
  fetchBackupMeta,
  fetchKeptMeta,
  restoreBackup,
  getLastBackupAt,
  isAutoBackupEnabled,
  setAutoBackupEnabled,
  type BackupMeta,
} from '@/services/cloudBackup';

import { BUILD_INFO, buildSections, fmtBackupDate, backupErrorText, describeSummary, type SettingsItem, SETTINGS_GROUPS } from '@/components/settings/settingsSections';
import { DATE_LOCALE, isEn } from '@/i18n';
import { netFetch } from '@/utils/netFetch';

const PRIVACY_URL = 'https://sokkieltanin.github.io/sapp2/privacy.html';
const TERMS_URL = 'https://sokkieltanin.github.io/sapp2/terms.html';

/** Włączony przełącznik powiadomienia bez zgody systemu nic nie dawał — pytamy od razu (2026-12-27). */
const KEPT = Platform.OS === 'web' ? ' Poprzednie dane są w pobranym pliku kopii.' : ' Poprzednie dane zapisane w pliku sapp2-przed-przywroceniem.json.';
const setTheme = (p: ThemePref) => {
  haptic.select();
  writeThemePref(p);
  if (Platform.OS === 'web') window.location.reload(); else applyOtaUpdate();
};
const askNotif = (on: boolean) => { if (on && Platform.OS === 'android') Promise.all([import('@notifee/react-native'), import('@/services/notifPermission')]).then(([m, p]) => p.askNotifPermission(m.default)).then(() => import('@/services/dueReminders')).then((m) => m.replanAll()).catch(() => {}); };

export default function SettingsScreen() {
  const s = makeS();
  const { user } = useAuthUser();
  const [log, setLog] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);

  const append = (line: string) => setLog((prev) => [line, ...prev].slice(0, 12));
  // Komunikaty należą do sekcji, w której powstały (2026-12-12, user: „czemu w danych osobowych są logi”) —
  // zmiana/zamknięcie sekcji czyści.
  useEffect(() => { setLog([]); }, [openSectionId]);

  // User: "dodaj tam kopiowanie logów, będzie szybciej" — zamiast screenshotów przy
  // każdej rundzie diagnostyki. Kopiuje dokładnie to co widać (najnowsze na górze,
  // ten sam porządek co `log`), żeby wklejona treść 1:1 odpowiadała ekranowi.
  const copyLog = async () => {
    await Clipboard.setStringAsync(log.join('\n'));
    append('Log skopiowany do schowka.');
  };

  // Ekran Ustawień żyje WYŁĄCZNIE pod bramką logowania (app/_layout.tsx) — `user` tu
  // jest więc zawsze ustawiony, ale `?? null` i tak jest bezpieczne dla typów i dla
  // ułamka sekundy między wylogowaniem a przekierowaniem bramki na /login.
  const bankEnabled = useBankQueue((st) => st.enabled);
  const bankAutoAll = useBankQueue((st) => st.autoAll);
  const bankAtmOwn = useBankQueue((st) => st.atmOwn);
  const billsTogether = useBillReminderStore((st) => st.together);
  const bankPending = useBankQueue((st) => st.pending.length);
  const setBankEnabled = useBankQueue((st) => st.setEnabled);
  const setBankAutoAll = useBankQueue((st) => st.setAutoAll);
  // `isHapticsEnabled()` to zwykły, synchroniczny getter (utils/haptics.ts) — nie jest
  // reaktywny sam w sobie, więc lokalny stan tutaj (ten sam wzorzec co `offset` w
  // finances.tsx dla `getBalanceOffset()`), żeby opis w `buildSections` odświeżał się
  // po tapie.
  const [hapticsEnabled, setHapticsEnabledState] = useState(isHapticsEnabled());
  const [hapticStrength, setHapticStrengthState] = useState<HapticStrength>(getHapticStrength());
  const healthConnected = useHealthStore((st) => st.connected);
  const healthLastSyncedAt = useHealthStore((st) => st.lastSyncedAt);
  const setHealthConnected = useHealthStore((st) => st.setConnected);
  const healthBrand = useHealthStore((st) => st.brand);
  const setHealthToday = useHealthStore((st) => st.setToday);
  const [backupAuto, setBackupAuto] = useState(true);
  const [backupLastAt, setBackupLastAt] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [restoreMeta, setRestoreMeta] = useState<BackupMeta | null>(null);
  const [keptMeta, setKeptMeta] = useState<BackupMeta | null>(null); // kopia z poprzedniego telefonu (services/cloudBackup.ts)
  const [contentsOpen, setContentsOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [fileInfo, setFileInfo] = useState<{ dir: string | null; lastAt: string | null }>({ dir: null, lastAt: null });
  const [filePick, setFilePick] = useState<PickedBackup | null>(null);
  useEffect(() => {
    getLocalBackupInfo().then(setFileInfo).catch(() => {});
    isAutoBackupEnabled().then(setBackupAuto).catch(() => {});
    getLastBackupAt().then(setBackupLastAt).catch(() => {});
  }, []);
  const syncState = useSyncStatus((st) => st.state);
  const syncLastAt = useSyncStatus((st) => st.lastAt);
  const syncError = useSyncStatus((st) => st.error);
  const syncPushAt = useSyncStatus((st) => st.pushAt);
  const syncPullAt = useSyncStatus((st) => st.pullAt);
  const syncPending = useSyncStatus((st) => st.pending);
  const syncBusy = useSyncStatus((st) => st.busy);
  const syncSkipped = useSyncStatus((st) => st.skipped);
  // „5 min temu” ma się zmieniać przy otwartych Ustawieniach — odśwież co 30 s.
  const [syncTick, setSyncTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setSyncTick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  const syncLabel = useMemo(
    () => syncInfo({ state: syncState, error: syncError, pushAt: syncPushAt, pullAt: syncPullAt, pending: syncPending, busy: syncBusy, skipped: syncSkipped }, Date.now(), Platform.OS === 'web'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [syncState, syncError, syncPushAt, syncPullAt, syncPending, syncBusy, syncSkipped, syncTick],
  );
  const widgetTasks = useWidgetSettingsStore((st) => st.tasks);
  const widgetWeather = useWidgetSettingsStore((st) => st.weather);
  const widgetNote = useWidgetSettingsStore((st) => st.note);
  const [widgetOpen, setWidgetOpen] = useState<WidgetId | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const rulesCount = useCategoryRulesStore((st) => st.rules.length);
  const upd = useAppUpdateStore();
  const errEntries = useErrorLog((x) => x.entries);
  const [healthOpen, setHealthOpen] = useState(false);
  const [bgActOpen, setBgActOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [hlTagsOpen, setHlTagsOpen] = useState(false);
  const [devCalOpen, setDevCalOpen] = useState(false);
  // Powiadomienie strażnika → /settings?health=1 = od razu Stan appki (2026-11-25).
  // /settings?section=<id> (2026-12-13) = od razu dana sekcja — puste stany kierują np. do Połączeń.
  // /settings?q=<fraza> (2026-12-20): z globalnego szukania („Szukaj … w Ustawieniach”) — od razu wyniki.
  const { health: healthParam, section: sectionParam, q: qParam, missed: missedParam } = useLocalSearchParams<{ missed?: string; health?: string; section?: string; q?: string }>();
  // Fraza z globalnego szukania: „wstecz” wraca od razu do wyników tam (nie tylko czyści pole), dopóki jej nie zmienisz.
  const qFromSearch = useRef(false);
  useEffect(() => { if (qParam) { qFromSearch.current = true; setQuery(qParam); clearParams('q'); } }, [qParam]);
  useEffect(() => { if (healthParam === '1') { setHealthOpen(true); clearParams('health'); } }, [healthParam]);
  useEffect(() => { if (sectionParam) { setOpenSectionId(sectionParam); clearParams('section'); } }, [sectionParam]);
  // Ustawienia otwarte od razu na jednym oknie („Włącz w Ustawieniach”, powiadomienie): zamknięcie wraca tam, skąd się przyszło.
  const entry = useRef(!!sectionParam || healthParam === '1');
  const closeEntry = (close: () => void) => {
    close();
    if (entry.current && router.canGoBack()) { entry.current = false; setTimeout(goBack, 260); }
  };
  const [storage, setStorage] = useState<{ total: number; biggest: { key: string; size: number }[] } | undefined>(undefined);
  useEffect(() => { if (healthOpen) storageUsage().then(setStorage).catch(() => {}); }, [healthOpen]);
  const bankHistory = useBankQueue((st) => st.history);
  const bgIntervalH = useBackgroundStore((st) => st.interval);
  const bgLastRunH = useBackgroundStore((st) => st.lastRun);
  const [thresholdsOpen, setThresholdsOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const th = useThresholdsStore((st) => st.t);
  const pwaState = usePwaInstall();
  const pwaLabel = pwaInstallLabel(pwaState);
  const watchMod = useModule('watch');
  const thresholdsText = `paliwo od ${th.fuelMin} zł · budżet ${th.budgetWarnPct}% · przypomnienia ${th.reminderHour}:00${watchMod ? ` · zegarek ${th.watchBatteryPct}%` : ''}`;
  const healthRows = useMemo(() => appHealth({
    sync: { state: syncState, lastAt: syncLastAt, error: syncError },
    cloudBackup: { auto: backupAuto, lastAt: backupLastAt },
    fileBackup: fileInfo,
    errorTimes: errEntries.map((e) => e.t),
    update: { otaReady: upd.otaReady, apkBuild: upd.apk?.build ?? null, lastError: upd.lastError },
    bankPending,
    web: Platform.OS === 'web',
    bank: { enabled: bankEnabled, times: bankHistory.map((h) => h.at) },
    background: { interval: bgIntervalH, lastRun: bgLastRunH },
    storage,
  }), [syncState, syncLastAt, syncError, backupAuto, backupLastAt, fileInfo, errEntries, upd.otaReady, upd.apk, upd.lastError, bankPending, bankEnabled, bankHistory, bgIntervalH, bgLastRunH, storage]);
  const healthText = healthSummary(healthRows);
  const [errorsOpen, setErrorsOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const errorsLabel = errEntries.length === 0 ? 'pusto — nic się nie wywaliło'
    : `${errEntries.length} ${plural(errEntries.length, 'wpis', 'wpisy', 'wpisów')} · ostatni ${entryTime(errEntries[0].t)} — do skopiowania`;
  const updateLabel = upd.checking ? 'sprawdzam…'
    : upd.otaReady ? 'aktualizacja pobrana — stuknij, żeby uruchomić ponownie'
    : upd.apk ? `nowy APK #${upd.apk.build} — stuknij, żeby pobrać`
    : upd.lastError ? `błąd: ${upd.lastError.slice(0, 60)}`
    : upd.lastCheck ? `aktualna · sprawdzono ${new Date(upd.lastCheck).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}`
    : 'stuknij, żeby sprawdzić';
  const updateCheck = () => {
    if (upd.otaReady) { applyOtaUpdate(); return; }
    if (upd.apk) { Linking.openURL(upd.apk.url).catch(() => {}); return; }
    checkForAppUpdate(true);
  };
  const prof = useProfileStore();
  const profAge = ageOn(prof.birthDate);
  const profileLabel = [prof.name, profAge != null ? nLat(profAge) : null, prof.heightCm ? `${prof.heightCm} cm` : null, prof.sex ? (prof.sex === 'm' ? 'M' : isEn ? 'F' : 'K') : null].filter(Boolean).join(' · ') || 'imię, data urodzenia, wzrost, waga, płeć';
  const [profileOpen, setProfileOpen] = useState(false);
  const penFinger = usePenStore((st) => st.fingerScroll);
  const penButton = usePenStore((st) => st.buttonEraser);
  const penSeen = usePenStore((st) => st.stylusSeen);
  const pen = useMemo(() => ({ fingerScroll: penFinger, buttonEraser: penButton, stylusSeen: penSeen }), [penFinger, penButton, penSeen]);
  const mrEnabled = useMoodReminderStore((st) => st.enabled);
  const mrHour = useMoodReminderStore((st) => st.hour);
  const mrMinute = useMoodReminderStore((st) => st.minute);
  const slOn = useMoodReminderStore((st) => st.sleepOn);
  const slHour = useMoodReminderStore((st) => st.sleepHour);
  const slMinute = useMoodReminderStore((st) => st.sleepMinute);
  const evTogether = useMoodReminderStore((st) => st.together);
  const moodRem = useMemo(() => ({ together: evTogether, enabled: mrEnabled, hour: mrHour, minute: mrMinute, sleepOn: slOn, sleepHour: slHour, sleepMinute: slMinute }), [evTogether, mrEnabled, mrHour, mrMinute, slOn, slHour, slMinute]);
  const tnEnabled = useTaskNudgeStore((st) => st.enabled);
  const tnHour = useTaskNudgeStore((st) => st.hour);
  const tnMinute = useTaskNudgeStore((st) => st.minute);
  const taskNudge = useMemo(() => ({ enabled: tnEnabled, hour: tnHour, minute: tnMinute }), [tnEnabled, tnHour, tnMinute]);
  const screenAccess = useScreenTimeStore((st) => st.access);
  const bgInterval = useBackgroundStore((st) => st.interval);
  const bgLastRun = useBackgroundStore((st) => st.lastRun);
  const animMode = useAnimStore((st) => st.mode);
  const animRest = useAnimStore((st) => st.rest);
  const introPref = useAnimStore((st) => st.intro);
  const [introShow, setIntroShow] = useState<IntroPref | null>(null);
  const autoSummaries = usePopupStore((st) => st.summaries);
  const fuelPopup = usePopupStore((st) => st.fuel);
  const receiptMemory = usePopupStore((st) => st.receipts);
  const itemCats = usePopupStore((st) => st.itemCats);
  // Urlop z kalendarza (utils/workLeave.ts): jeden wyłącznik dla wszystkich prac.
  const workLeave = useWorkStore((st) => (st.employers.length ? st.employers.some((e) => !e.leaveOff) : null));
  const paydayOn = usePopupStore((st) => st.payday);
  const productPrices = usePopupStore((st) => st.prices);
  const warrantiesOn = usePopupStore((st) => st.warranties);
  const yearAgoOn = usePopupStore((st) => st.yearAgo);
  const bellOn = usePopupStore((st) => st.history);
  const navLabels = usePopupStore((st) => st.navLabels);
  const toursOn = useOnboardingStore((st) => st.tours.length > 0);
  const numPad = useNumPadStore((st) => st.mode);
  const numPadClip = useNumPadStore((st) => st.clip);
  const mods = useModulesStore((st) => st.on);
  const devMode = useModulesStore((st) => st.dev);
  const devTaps = useRef({ n: 0, at: 0 });
  const [reportsOn, setReportsOn] = useState(true);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutErr, setLogoutErr] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [missedOpen, setMissedOpen] = useState(false);
  useEffect(() => { if (missedParam) { setMissedOpen(true); clearParams('missed'); } }, [missedParam]); // dzwoneczek: nierozpoznana płatność
  const bankMissed = useBankQueue((st) => (st.missed ?? []).length);
  const bankTemplates = useBankQueue((st) => (st.templates ?? []).length);
  const bankCaught = useBankQueue((st) => (st.caught ?? []).length);
  const bankAccess = useBankListenerAccess(bankEnabled);
  const calLinked = useCalendarLink((st) => st.connected);
  const holidayMode = useTagPrefsStore((st) => st.holidays);
  const declinedOn = useTagPrefsStore((st) => st.declined);
  const deviceCals = useDeviceCalendarStore((st) => st.ids.length);
  // Zgoda na dokładne przypomnienia — sprawdzana przy wejściu i po powrocie z ustawień systemu.
  const [exactAlarm, setExactAlarm] = useState<boolean | null>(null);
  const [notifAllowed, setNotifAllowed] = useState<boolean | null>(null);
  const granted = useRef<boolean | null>(null);
  useEffect(() => {
    const check = () => { exactAlarmsAllowed().then(setExactAlarm).catch(() => {});
      import('@/services/notifyTests').then((m) => m.notifyStatus()).then((x) => {
        // Zgoda włączona w ustawieniach systemu: przypomnienia planowane bez niej liczymy od nowa.
        if (granted.current === false && x.permission) import('@/services/dueReminders').then((m) => m.replanAll()).catch(() => {});
        granted.current = x.permission; setNotifAllowed(x.permission);
      }).catch(() => {}); };
    check();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
    return () => sub.remove();
  }, []);
  useEffect(() => { refreshCalendarLink(); }, []);
  useEffect(() => { AsyncStorage.getItem(REPORT_OFF_KEY).then((v) => setReportsOn(v !== '1')).catch(() => {}); }, []);
  const sections = useMemo(
    () => buildSections(
      user?.email ?? null,
      { enabled: bankEnabled, atmOwn: bankAtmOwn, autoAll: bankAutoAll, pending: bankPending, missed: bankMissed, templates: bankTemplates, caught: bankCaught, access: bankAccess },
      hapticsEnabled,
      hapticStrength,
      { connected: healthConnected, lastSyncedAt: healthLastSyncedAt, brand: healthBrand },
      { auto: backupAuto, lastAt: backupLastAt, busy: backupBusy, error: backupError, fileDir: fileInfo.dir, fileLastAt: fileInfo.lastAt },
      { tasks: widgetTasks, weather: widgetWeather, note: widgetNote },
      syncLabel,
      updateLabel,
      errorsLabel,
      rulesCount,
      healthText,
      thresholdsText,
      pwaLabel,
      profileLabel,
      pen,
      moodRem,
      taskNudge,
      screenAccess,
      { interval: bgInterval, lastRun: bgLastRun },
      animMode,
      animRest,
      autoSummaries,
      numPad,
      numPadClip,
      mods,
      devMode,
      reportsOn,
      calLinked,
      holidayMode,
      exactAlarm,
      notifAllowed,
      deviceCals,
      billsTogether,
      declinedOn,
      fuelPopup,
      receiptMemory,
      itemCats,
      productPrices,
      paydayOn,
      workLeave,
      bellOn,
      navLabels,
      toursOn,
      warrantiesOn,
      yearAgoOn,
      introPref,
    ).filter((sec) => sec.items.length > 0), // pusta sekcja po wyłączeniu modułów znika
    [toursOn, yearAgoOn, introPref, warrantiesOn, navLabels, bellOn, itemCats, productPrices, paydayOn, workLeave, receiptMemory, fuelPopup, declinedOn, billsTogether, bankAtmOwn, deviceCals, exactAlarm, notifAllowed, holidayMode, calLinked, reportsOn, healthBrand, mods, devMode, animMode, animRest, autoSummaries, numPad, numPadClip, bgInterval, bgLastRun, screenAccess, moodRem, taskNudge, pen, profileLabel, pwaLabel, healthText, thresholdsText, rulesCount, updateLabel, errorsLabel, user?.email, bankEnabled, bankAutoAll, bankPending, bankMissed, bankTemplates, bankCaught, bankAccess, hapticsEnabled, hapticStrength, healthConnected, healthLastSyncedAt, backupAuto, backupLastAt, backupBusy, backupError, fileInfo, widgetTasks, widgetWeather, widgetNote, syncLabel],
  );

  const backupNow = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupError(null);
    append('Kopia w chmurze: wysyłam…');
    try {
      const meta = await uploadBackup();
      setBackupLastAt(meta.createdAt);
      append(`Kopia gotowa: ${describeSummary(meta)} (${Math.round(meta.chars / 1024)} KB).`);
    } catch (e: any) {
      setBackupError(backupErrorText(e));
      append(`Błąd kopii: ${String(e?.message ?? e)}`);
    } finally {
      setBackupBusy(false);
    }
  };
  const openRestore = async () => {
    append('Sprawdzam kopię w chmurze…');
    try {
      const meta = await fetchBackupMeta();
      if (!meta) { append('Brak kopii w chmurze — najpierw "Zrób kopię teraz" na telefonie z danymi.'); return; }
      setRestoreError(null);
      setRestoreMeta(meta);
      fetchKeptMeta().then((k) => setKeptMeta(k && k.backupId !== meta.backupId ? k : null)).catch(() => setKeptMeta(null));
    } catch (e: any) {
      append(`Błąd: ${String(e?.message ?? e)}`);
    }
  };
  const fileExport = async (chooseFolder: boolean) => {
    try {
      const r = await exportBackupFile(chooseFolder);
      if (!r) return;
      haptic.success();
      append(`Kopia zapisana: ${r.where}/${r.name} — ${describeSummary(r)}.`);
      getLocalBackupInfo().then(setFileInfo).catch(() => {});
    } catch (e: any) {
      logError('kopia do pliku', e);
      append(`Nie udało się zapisać kopii: ${String(e?.message ?? e)}`);
    }
  };
  const fileImport = async () => {
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      setRestoreError(null);
      setFilePick(picked);
    } catch (e: any) {
      append(`Nie udało się wczytać pliku: ${String(e?.message ?? e)}`);
    }
  };
  const confirmRestore = async () => {
    if (filePick) {
      setRestoring(true);
      try {
        if (Platform.OS === 'web') await exportBackupFile(); // komputer nie ma gdzie odłożyć pliku, więc pobiera kopię
        await applyEntries(filePick.entries);
        append(`Wczytano kopię ${filePick.name}: ${describeSummary(filePick)}.${KEPT}`);
        setFilePick(null);
      } catch (e: any) {
        setRestoreError(String(e?.message ?? e));
      } finally {
        setRestoring(false);
      }
      return;
    }
    setRestoring(true);
    try {
      if (Platform.OS === 'web') await exportBackupFile();
      const meta = await restoreBackup(restoreMeta && restoreMeta === keptMeta ? keptMeta : undefined);
      append(`Przywrócono kopię z ${fmtBackupDate(meta.createdAt)}: ${describeSummary(meta)}.${KEPT}`);
      setRestoreMeta(null);
    } catch (e: any) {
      setRestoreError(backupErrorText(e));
      append(`Błąd przywracania: ${String(e?.message ?? e)}`);
    } finally {
      setRestoring(false);
    }
  };
  const toggleBackupAuto = () => {
    const next = !backupAuto;
    setBackupAuto(next);
    setAutoBackupEnabled(next).catch(() => {});
  };

  const handleLogout = async () => {
    // Pytanie i ewentualny błąd w jednym arkuszu (2026-12-26) — log był wtedy już schowany.
    setLogoutErr(null);
    try {
      await signOutGoogle();
      backTo.current = null;
      setLogoutOpen(false);
    } catch (e: any) {
      setLogoutErr(String(e?.message ?? e));
    }
  };

  const testGoogleSignIn = async () => {
    append('Logowanie Google…');
    try {
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        offlineAccess: true,
        scopes: ['https://www.googleapis.com/auth/calendar.events'],
      });
      await GoogleSignin.hasPlayServices();
      const result = await GoogleSignin.signIn();
      append(`Zalogowano: ${result.data?.user?.email ?? 'brak e-maila w odpowiedzi'}`);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes('Native module') || msg.includes('cannot be null') || msg.includes('TurboModule')) {
        append('Ten natywny moduł nie działa w Expo Go — potrzebny dev-client build.');
      } else {
        append(`Błąd logowania: ${msg}`);
      }
    }
  };

  const testFirestore = async () => {
    append('Firestore…');
    try {
      const ref = doc(db, '_test', 'ping');
      await withTimeout(setDoc(ref, { at: new Date().toISOString() }));
      const snap = await withTimeout(getDoc(ref));
      append(`Firestore ok, zapisano/odczytano: ${snap.data()?.at}`);
    } catch (e: any) {
      append(`Błąd Firestore: ${String(e?.message ?? e)}`);
    }
  };

  const testCalendar = async () => {
    append('Kalendarz Google…');
    // Komputer (2026-11-15): tu nie ma logowania Google z Androida — wydarzenia
    // przychodzą z telefonu przez synchronizację (utils/gcalMirror.ts).
    if (Platform.OS === 'web') {
      const n = useCalendarStore.getState().gcalEvents.length;
      append(n > 0
        ? `Kalendarz z telefonu: ${n} wydarzeń (od 45 dni wstecz do 180 dni w przód). Zmiany robisz na telefonie.`
        : 'Brak wydarzeń z telefonu — zainstaluj na telefonie APK #225 lub nowszy, otwórz Sapp na telefonie (pobierze kalendarz), potem odśwież tę stronę.');
      return;
    }
    try {
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
      const tokens = await GoogleSignin.getTokens();
      const resp = await netFetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=5',
        { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
      );
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error?.message ?? `HTTP ${resp.status}`);
      append(`Kalendarz ok, ${json.items?.length ?? 0} nadchodzących wydarzeń`);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes('Native module') || msg.includes('cannot be null') || msg.includes('TurboModule')) {
        append('Ten natywny moduł nie działa w Expo Go — potrzebny dev-client build.');
      } else {
        append(`Błąd kalendarza (zaloguj się najpierw): ${msg}`);
      }
    }
  };

  // Weryfikacja warstwy danych portu kalendarza (Faza 1a, 2026-10-28) — PRZED
  // jakimkolwiek UI (user: "z głową, nie burdel pod przyszłość"). Round-trip
  // dodaj→odczytaj→zmień→usuń, osobno dla Firestore (calendarService) i dla
  // prawdziwego Google Calendar (googleCalendarService) — oba kończą się usunięciem
  // testowego eventu, więc nie zaśmiecają ani bazy, ani realnego kalendarza usera.
  const testCalendarSync = async () => {
    append('Sync kalendarza: Firestore…');
    try {
      const created = await calendarService.addEvent({
        title: '[TEST] sapp2 sync', date: todayISO(), allDay: true, priority: 'normal',
      });
      const all = await calendarService.getAllEvents();
      await calendarService.updateEvent(created.id, { title: '[TEST] sapp2 sync (zmieniono)' });
      await calendarService.deleteEvent(created.id);
      append(`Firestore ok — dodano/odczytano (${all.length} eventów)/zmieniono/usunięto.`);
    } catch (e: any) {
      append(`Błąd Firestore: ${String(e?.message ?? e)}`);
    }

    append('Sync kalendarza: Google Calendar…');
    try {
      const gcalId = await googleCalendarService.createEvent({ title: '[TEST] sapp2 sync', date: todayISO(), allDay: true });
      if (!gcalId) throw new Error('Brak tokenu Google — najpierw "Zaloguj przez Google" wyżej.');
      const appId = `gcal-${gcalId}`;
      const updated = await googleCalendarService.updateEvent(appId, { title: '[TEST] sapp2 sync (zmieniono)' });
      const fetched = await googleCalendarService.fetchEvents(1, 1);
      const deleted = await googleCalendarService.deleteEvent(appId);
      append(`Google ok — dodano/zmieniono (${updated})/fetchEvents znalazł ${fetched.length}/usunięto (${deleted}).`);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes('Native module') || msg.includes('cannot be null') || msg.includes('TurboModule')) {
        append('Ten natywny moduł nie działa w Expo Go — potrzebny dev-client build.');
      } else {
        append(`Błąd Google Calendar: ${msg}`);
      }
    }
  };

  // Faza 2.5 (2026-11-01) — przełączniki (enabled/autoAll) jako zwykłe 'action' itemy,
  // nie prawdziwy switch — settings.tsx nie ma typu/renderera dla kontrolki switch
  // (tylko 'action'/'value'), a dodawanie go dla jednego miejsca byłoby przerostem
  // formy nad treścią. Tap po prostu odwraca stan, opis w `buildSections` wyżej od razu
  // pokazuje nowy.
  const toggleHaptics = () => {
    // `Toggle` (src/components/design/Toggle.tsx) sam już buczy na KAŻDE naciśnięcie,
    // przed zmianą stanu — więc "wyłącz wibracje" i tak zdąży zabuczeć (działa na
    // starym `enabled`), bez osobnego wywołania tutaj (było dublowanie buczenia).
    const next = !hapticsEnabled;
    setHapticsEnabled(next).catch(() => {});
    setHapticsEnabledState(next);
  };
  const toggleBankEnabled = () => { setBankEnabled(!bankEnabled); append(bankEnabled ? 'Powiadomienia z banku: wyłączone.' : 'Powiadomienia z banku: włączone — przyznaj dostęp do powiadomień niżej.'); };
  const toggleBankAutoAll = () => { setBankAutoAll(!bankAutoAll); append(bankAutoAll ? 'Auto-dodawanie: wyłączone.' : 'Auto-dodawanie: włączone — płatności kartą księgują się bez przeglądu.'); };
  const openNotificationAccess = () => {
    openBankListenerSettings().then((ok) => {
      if (!ok) append('Nie udało się otworzyć ustawień — znajdź "Dostęp do powiadomień" ręcznie w Ustawieniach → Aplikacje.');
    });
  };
  const testBankCapture = async () => {
    append('Sprawdzam przechwyt powiadomień z banku…');
    try {
      const { peekBankCapture, drainBankNotifications } = await import('@/services/bankNotificationDrain');
      const peek = await peekBankCapture();
      const queued = await drainBankNotifications();
      if (!peek.fileExists || peek.count === 0) {
        if (peek.seen.length === 0) {
          append('Nasłuch NIC nie odbiera (nawet z innych apek) — sprawdź "Dostęp do powiadomień" i baterię Sapp.');
        } else {
          append(`Nasłuch działa, ale nic nie wyglądało na płatność bankową. Widziane apki: ${peek.seen.join(', ')}`);
        }
      } else {
        append(`Przechwycono ${peek.count} powiadomień. ${queued > 0 ? `Dodano ${queued} do zatwierdzenia.` : 'Żadne nie wyglądało na nową płatność.'}`);
        peek.samples.forEach((s) => append(`• ${s}`));
      }
    } catch (e: any) {
      append(`Błąd diagnostyki: ${String(e?.message ?? e)}`);
    }
  };

  // Faza 3.12 — "Połącz" woła `ensureHealthConnect()` (prosi o zgodę jeśli trzeba,
  // cicho potwierdza jeśli już przyznana) i od razu dociąga dzisiejszy snapshot, żeby
  // Dashboard/Daily miały dane bez czekania na pierwszy auto-sync (`useHealthSync.ts`).
  const connectHealthConnect = async () => {
    append('Health Connect: łączenie…');
    if (!(await isHealthConnectAvailable())) {
      append('Niedostępne w tej wersji — potrzebny nowy build APK (ten moduł nie działa w Expo Go).');
      return;
    }
    const res = await ensureHealthConnect();
    if (!res.ok) {
      if (res.reason === 'denied') {
        append('Odmówiono dostępu — włącz go ręcznie w Health Connect, potem spróbuj ponownie.');
        await openHealthConnectSettings();
        return;
      }
      const msg = res.reason === 'unavailable' ? 'Health Connect niedostępny na tym telefonie'
        : res.reason === 'update' ? 'Zaktualizuj Health Connect ze sklepu Play'
        : res.reason === 'init' ? 'Nie udało się zainicjować Health Connect'
        : 'Nie udało się połączyć z Health Connect';
      append(`Błąd: ${msg}`);
      return;
    }
    setHealthConnected(true);
    append('Połączono — synchronizuję dzisiejsze dane…');
    try {
      setHealthToday(await readHealthDay(new Date()));
      append('Zsynchronizowano.');
    } catch (e: any) {
      append(`Połączono, ale synchronizacja się nie udała: ${String(e?.message ?? e)}`);
    }
  };

  // Panel kategorii to osobne okno (`Modal`) — akcja przechodząca na INNY ekran
  // zamyka go i przechodzi DOPIERO po zakończeniu animacji zamykania
  // (`AppBottomSheet`'s `onClosed`). Przejście od razu (pierwsza wersja,
  // 2026-11-11) zostawiało puste, ciemne okno na wierzchu nowego ekranu.
  const pendingNav = useRef<(() => void) | null>(null);
  // Po zamknięciu arkusza otwartego z sekcji wracamy do tej sekcji, nie na główną listę (2026-12-26, przegląd UX).
  const backTo = useRef<string | null>(null);
  const subOpen = !!widgetOpen || categoriesOpen || rulesOpen || healthOpen || bgActOpen || peopleOpen || hlTagsOpen || devCalOpen
    || thresholdsOpen || layoutOpen || errorsOpen || remoteOpen || profileOpen || logoutOpen;
  const wasSub = useRef(false);
  useEffect(() => {
    const closed = wasSub.current && !subOpen;
    wasSub.current = subOpen;
    if (!closed || !backTo.current) return;
    const id = backTo.current;
    backTo.current = null;
    const t = setTimeout(() => setOpenSectionId(id), 280);
    return () => clearTimeout(t);
  }, [subOpen]);
  const leave = (go: () => void) => () => {
    entry.current = false;
    if (!openSectionId) { backTo.current = null; go(); return; }
    pendingNav.current = go;
    backTo.current = openSectionId;
    setOpenSectionId(null);
  };
  // Powrót z ekranu otwartego z sekcji (Historia banku, Szablony…) też wraca do tej sekcji (2027-01-02).
  useFocusEffect(useCallback(() => {
    const id = backTo.current;
    if (!id) return;
    backTo.current = null;
    const t = setTimeout(() => setOpenSectionId(id), 80);
    return () => clearTimeout(t);
  }, []));
  const runPendingNav = () => {
    const go = pendingNav.current;
    pendingNav.current = null;
    go?.();
  };
  const handlers: Record<string, () => void> = {
    // 7 szybkich stuknięć w „Wersja” = tryb deweloperski (testy, import ze starej appki).
    'info-version': () => {
      const t = devTaps.current; const now = Date.now();
      t.n = now - t.at < 1500 ? t.n + 1 : 1; t.at = now;
      if (t.n >= 7 && !useModulesStore.getState().dev) { useModulesStore.getState().setDev(true); append('Tryb deweloperski włączony — testy w Diagnostyce i Powiadomieniach.'); }
    },
    'error-reports': () => { const next = !reportsOn; setReportsOn(next); setErrorReports(next).catch(() => {}); },
    'dev-mode': () => useModulesStore.getState().setDev(false),
    'account-logout': leave(() => { setLogoutErr(null); setLogoutOpen(true); }),
    'account-delete': () => setDeleteOpen(true),
    privacy: () => { Linking.openURL(PRIVACY_URL).catch(() => {}); },
    terms: () => { Linking.openURL(TERMS_URL).catch(() => {}); },
    'gcal-link': async () => {
      if (calLinked) { await unlinkGoogleCalendar(); append('Kalendarz Google odłączony — wydarzenia z Google znikną przy następnym odświeżeniu.'); return; }
      append('Łączę z Kalendarzem Google…');
      append((await linkGoogleCalendar()) ? 'Połączono — wydarzenia pobierają się.' : 'Nie połączono (brak zgody albo przerwane).');
    },
    'health-connect': connectHealthConnect,
    google: testGoogleSignIn,
    firestore: testFirestore,
    calendar: testCalendar,
    'calendar-sync': testCalendarSync,
    'notify-test': leave(() => openScreen('/notify-test')),
    'bank-enabled': toggleBankEnabled,
    'bank-notif-access': openNotificationAccess,
    'usage-access': () => { if (screenTimeAvailable()) openScreenAccess(); },
    'bank-auto-all': toggleBankAutoAll,
    'bank-atm-own': () => { const v = !useBankQueue.getState().atmOwn; haptic.toggle(v); useBankQueue.getState().setAtmOwn(v); },
    'bank-test': testBankCapture,
    'bank-missed': () => setMissedOpen(true),
    'bank-review': leave(() => openScreen('/bank-review')),
    'bank-history': leave(() => openScreen('/bank-history')),
    'bank-templates': leave(() => openScreen('/bank-templates')),
    'import-sapp': leave(() => openScreen('/import-sapp')),
    'haptics-enabled': toggleHaptics,
    'fuel-from-receipt': () => { haptic.toggle(!fuelPopup); usePopupStore.getState().setFuel(!fuelPopup); },
    'guide': leave(() => openScreen('/guide')),
    'nav-labels': () => { haptic.toggle(!navLabels); usePopupStore.getState().setNavLabels(!navLabels); },
    'tours': () => { haptic.toggle(!toursOn); useOnboardingStore.getState().setTours(toursOn ? [] : [...TOUR_TABS]); },
    'history': () => { haptic.toggle(!bellOn); if (bellOn) clearHistory(); usePopupStore.getState().setHistory(!bellOn); },
    'work-leave': () => { haptic.toggle(!workLeave); const w = useWorkStore.getState(); w.employers.forEach((e) => w.updateEmployer(e.id, { leaveOff: workLeave ? true : undefined })); },
    payday: () => { haptic.toggle(!paydayOn); usePopupStore.getState().setPayday(!paydayOn); },
    'year-ago': () => { haptic.toggle(!yearAgoOn); usePopupStore.getState().setYearAgo(!yearAgoOn); },
    warranties: () => { haptic.toggle(!warrantiesOn); usePopupStore.getState().setWarranties(!warrantiesOn); },
    'product-prices': () => { haptic.toggle(!productPrices); usePopupStore.getState().setPrices(!productPrices); },
    'item-cats': () => { haptic.toggle(!itemCats); usePopupStore.getState().setItemCats(!itemCats); },
    'receipt-memory': () => { haptic.toggle(!receiptMemory); usePopupStore.getState().setReceipts(!receiptMemory); },
    'auto-summaries': () => { haptic.select(); usePopupStore.getState().setSummaries(!autoSummaries); },
    'numpad-clip': () => { haptic.select(); useNumPadStore.getState().setClip(!numPadClip); },
    'anim-rest': () => { haptic.select(); useAnimStore.getState().setRest(!animRest); },
    // Moduły (2026-12-12): przełączniki `mod-<klucz>`
    ...Object.fromEntries(MODULES.map((m) => [`mod-${m.key}`, () => { const v = !moduleOn(m.key); haptic.toggle(v); useModulesStore.getState().set(m.key, v); }])),
    'notif-allow': () => { haptic.tap(); import('@/services/notifyTests').then((m) => m.fixStatus('permission')).catch(() => {}); },
    'notif-channels': () => { haptic.tap(); import('@notifee/react-native').then((m) => m.default.openNotificationSettings()).catch(() => {}); },
    'mood-reminder': () => { haptic.toggle(!useMoodReminderStore.getState().enabled); useMoodReminderStore.getState().set({ enabled: !useMoodReminderStore.getState().enabled }); askNotif(useMoodReminderStore.getState().enabled); },
    'mood-reminder-time': () => {
      const st = useMoodReminderStore.getState();
      openPicker({
        value: new Date(2026, 0, 1, st.hour, st.minute), mode: 'time', title: 'Przypomnienie o humorze',
        onChange: (ev, d) => { if (ev.type === 'set' && d) useMoodReminderStore.getState().set({ hour: d.getHours(), minute: d.getMinutes() }); },
      });
    },
    'declined-events': () => { const v = !useTagPrefsStore.getState().declined; haptic.toggle(v); useTagPrefsStore.setState({ declined: v }); refreshGoogleCalendarNow().catch(() => {}); },
    'bills-together': () => { const v = !useBillReminderStore.getState().together; haptic.toggle(v); useBillReminderStore.getState().setTogether(v); },
    'evening-together': () => { const v = !useMoodReminderStore.getState().together; haptic.toggle(v); useMoodReminderStore.getState().set({ together: v }); },
    'sleep-reminder': () => { const v = !useMoodReminderStore.getState().sleepOn; haptic.toggle(v); useMoodReminderStore.getState().set({ sleepOn: v }); askNotif(v); },
    'sleep-reminder-time': () => {
      const st = useMoodReminderStore.getState();
      openPicker({
        value: new Date(2026, 0, 1, st.sleepHour, st.sleepMinute), mode: 'time', title: 'Pytanie o sen',
        onChange: (ev, d) => { if (ev.type === 'set' && d) useMoodReminderStore.getState().set({ sleepHour: d.getHours(), sleepMinute: d.getMinutes() }); },
      });
    },
    'task-nudge': () => { haptic.toggle(!useTaskNudgeStore.getState().enabled); useTaskNudgeStore.getState().set({ enabled: !useTaskNudgeStore.getState().enabled }); askNotif(useTaskNudgeStore.getState().enabled); },
    'task-nudge-time': () => {
      const st = useTaskNudgeStore.getState();
      openPicker({
        value: new Date(2026, 0, 1, st.hour, st.minute), mode: 'time', title: 'Zachęta do zadań',
        onChange: (ev, d) => { if (ev.type === 'set' && d) useTaskNudgeStore.getState().set({ hour: d.getHours(), minute: d.getMinutes() }); },
      });
    },
    'pen-finger-scroll': () => { usePenStore.getState().set({ fingerScroll: !usePenStore.getState().fingerScroll }); },
    'pen-button-eraser': () => { usePenStore.getState().set({ buttonEraser: !usePenStore.getState().buttonEraser }); },
    'backup-auto': toggleBackupAuto,
    'backup-now': backupNow,
    'sync-now': () => {
      if (!user?.uid) { append('Synchronizacja: najpierw zaloguj się.'); return; }
      haptic.tap();
      syncNow(user.uid).catch((e) => append(`Synchronizacja: ${String(e?.message ?? e)}`));
    },
    'backup-contents': () => setContentsOpen(true),
    'backup-restore': openRestore,
    'file-export': () => fileExport(false),
    'file-folder': () => fileExport(true),
    'file-import': fileImport,
    'widget-tasks': leave(() => setWidgetOpen('tasks')),
    'widget-weather': leave(() => setWidgetOpen('weather')),
    'widget-note': leave(() => setWidgetOpen('note')),
    categories: leave(() => setCategoriesOpen(true)),
    'category-rules': leave(() => setRulesOpen(true)),
    'update-check': updateCheck,
    'app-health': leave(() => setHealthOpen(true)),
    'bg-activity': leave(() => setBgActOpen(true)),
    people: leave(() => setPeopleOpen(true)),
    'highlight-tags': leave(() => setHlTagsOpen(true)),
    'device-calendars': leave(() => setDevCalOpen(true)),
    'exact-alarm': () => { haptic.tap(); import('@/services/notifyTests').then((m) => m.fixStatus('exactAlarm')).catch(() => {}); },
    thresholds: leave(() => setThresholdsOpen(true)),
    'dash-layout': leave(() => setLayoutOpen(true)),
    'profile-edit': leave(() => setProfileOpen(true)),
    'pwa-install': () => { if (pwaState.canInstall) promptPwaInstall().catch(() => {}); },
    'error-log': leave(() => setErrorsOpen(true)),
    'error-reports-all': leave(() => setRemoteOpen(true)),
    'health-diag': leave(() => openScreen('/health-debug')),
  };

  const q = query.trim().toLowerCase();
  // Szukanie jest GLOBALNE (przeszukuje wszystkie sekcje naraz, nie tylko aktywną) —
  // wpisanie czegokolwiek w pasek pokazuje płaską listę trafień ze WSZYSTKICH sekcji
  // (ten sam wzorzec co w sapp: `filterSections`), żeby user nie musiał wiedzieć w
  // której kategorii coś jest.
  const searchResults = useMemo(() => {
    return q ? searchSettings(sections, q) : null;
  }, [q, sections]);

  const handleBack = () => {
    if (query && !qFromSearch.current) { setQuery(''); return; }
    goBack();
  };

  // Sprzętowy/gestowy przycisk "wstecz" na Androidzie POMIJA `handleBack` (ten reaguje
  // tylko na tap w `ChevronLeft` w nagłówku) — bez przechwycenia, expo-router po prostu
  // zdejmuje `/settings` ze stosu i wychodzi do Dashboardu, nawet gdy user wciąż szuka
  // (2026-10-28, user na urządzeniu: "chcę cofnąć to mnie cofa od razu do DASHBOARDU
  // zamiast do głównych ustawień"). Ten sam dokładnie bug i fix co w sapp
  // (app/settings.tsx, `closeSection`/`BackHandler`). Gałąź "wróć z rozwiniętej
  // kategorii" ODPADŁA (2026-11-02, patrz niżej) — sekcje są teraz WSZYSTKIE naraz
  // widoczne, nie ma już stanu "w środku kategorii" do zamykania.
  // Tylko gdy Ustawienia są na wierzchu (2027-01-02): leżąc pod Historią banku, łapały pierwsze „wstecz” i czyściły frazę.
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || !query || qFromSearch.current) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setQuery('');
      return true;
    });
    return () => sub.remove();
  }, [query]));

  const headerTitle = query ? 'Szukaj' : 'Ustawienia';
  const openSection = sections.find((sec) => sec.id === openSectionId) ?? null;
  // Zwykły użytkownik: tylko ostatni komunikat jako krótka informacja. Tryb deweloperski: pełny log + kopiowanie.
  const renderLog = () => {
    if (log.length === 0) return null;
    if (!devMode) return <View style={s.statusBox}><Text style={s.statusTxt}>{log[0]}</Text></View>;
    return (
      <View style={s.logBox}>
        <TouchableOpacity style={s.logCopyBtn} onPress={() => { haptic.tap(); copyLog(); }} activeOpacity={0.7}>
          <Copy size={13} color={colors.text.muted} />
          <Text style={s.logCopyLabel}>Kopiuj log</Text>
        </TouchableOpacity>
        {log.map((line, i) => <Text key={i} style={s.logLine}>{line}</Text>)}
      </View>
    );
  };

  // Wybór pigułką (2026-12-06, SettingsRow 'choice') — zamiast przeskakiwania "stuknij, żeby zmienić".
  const choices: Record<string, (opt: string) => void> = {
    'watch-brand': (k) => { haptic.tap(); useHealthStore.getState().setBrand(k); },
    'haptics-strength': (k) => {
      const v = k as HapticStrength;
      setHapticStrength(v).catch(() => {});
      setHapticStrengthState(v);
      haptic.tap(); // od razu czuć nową siłę
    },
    'haptics-try': (k) => {
      if (k === 'tap') haptic.tap();
      else if (k === 'select') haptic.select();
      else if (k === 'toggle') haptic.toggle(true);
      else if (k === 'success') haptic.success();
      else if (k === 'error') haptic.error();
      else if (k === 'tick') [0, 90, 180, 270, 360].forEach((ms) => setTimeout(() => haptic.tick(), ms));
    },
    theme: (k) => {
      if (k !== splitPref(THEME_PREF).theme) setTheme(withTheme(THEME_PREF, k as BaseTheme));
    },
    'theme-tone': (k) => {
      const { theme, tone } = splitPref(THEME_PREF);
      if (k !== tone) setTheme(`${theme}-${k}` as ThemePref);
    },
    lang: (k) => {
      if (k === LANG_PREF) return;
      haptic.select();
      writeLangPref(k as LangPref);
      if (Platform.OS === 'web') window.location.reload(); else applyOtaUpdate();
    },
    holidays: (k) => { haptic.select(); useTagPrefsStore.getState().setHolidays(k as HolidayMode); },
    'numpad-mode': (k) => { haptic.select(); useNumPadStore.getState().setMode(k as NumPadMode); },
    'anim-mode': (k) => { haptic.select(); useAnimStore.getState().setMode(k as AnimMode); },
    'anim-intro': (k) => { haptic.select(); useAnimStore.getState().setIntro(k as IntroPref); setIntroShow(k as IntroPref); },
    'bg-refresh': (k) => { haptic.select(); useBackgroundStore.getState().setInterval(Number(k) as BgInterval); },
  };

  // Wiersz (akcja / wartość / przełącznik z godziną / pigułki wyboru) → components/settings/SettingsRow.tsx.
  const renderItem = (item: SettingsItem, isLast: boolean) => (
    <SettingsRow key={item.key} item={item} isLast={isLast} onPress={(k) => handlers[k]?.()} onChoose={(k, o) => choices[k]?.(o)} />
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title={headerTitle} onBack={() => { haptic.tap(); handleBack(); }} />

      <View style={s.searchBar}>
        <Search size={16} color={colors.text.muted} />
        <TextInput
          value={query}
          onChangeText={(t) => { qFromSearch.current = false; setQuery(t); }}
          placeholder="Szukaj w ustawieniach…"
          placeholderTextColor={colors.text.muted}
          style={s.searchInput}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => { haptic.tap(); qFromSearch.current = false; setQuery(''); }} hitSlop={8} accessibilityLabel="Wyczyść szukanie">
            <X size={15} color={colors.text.muted} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {searchResults ? (
          searchResults.length === 0 ? (
            <Text style={s.noResults}>Brak wyników dla „{query}”.</Text>
          ) : (
            <View style={s.sectionCard}>
              {searchResults.map((item, i) => renderItem(item, i === searchResults.length - 1))}
            </View>
          )
        ) : (
          // Kategorie ZWINIĘTE (2026-11-11, user: "posegregowane i domyślnie
          // zwinięte... albo jak inne od dołu wysuwane, bo teraz rozwija lista
          // długa") — zastępuje "wszystkie sekcje naraz" z 2026-11-02 (wtedy pod
          // makietę; urosło do ~30 wierszy). Jedna linijka stanu na kategorię
          // (np. "kopia w chmurze: dziś 14:32"), żeby nie trzeba było wchodzić,
          // żeby wiedzieć czy coś wymaga uwagi. Rzadko używane (Alerty/
          // Diagnostyka) osobno, pod "Zaawansowane".
          SETTINGS_GROUPS.filter((g) => sections.some((sec) => sec.group === g.id)).map(({ id: group, caption }) => (
            <View key={group} style={s.sectionBlock}>
              <Text style={s.sectionCap}>{caption}</Text>
              <View style={s.sectionCard}>
                {sections.filter((sec) => sec.group === group).map((sec, i, arr) => {
                  const SecIcon = sec.icon;
                  return (
                    <TouchableOpacity
                      key={sec.id}
                      style={[s.item, i < arr.length - 1 && s.itemDivider]}
                      onPress={() => { haptic.tap(); if (sec.route) openScreen(sec.route); else setOpenSectionId(sec.id); }}
                      activeOpacity={0.7}
                    >
                      <View style={s.itemIcon}><SecIcon size={16} color={colors.text.secondary} /></View>
                      <View style={s.itemTextCol}>
                        <Text style={s.itemLabel} numberOfLines={1}>{sec.title}</Text>
                        <Text style={s.itemDescription} numberOfLines={2}>{sec.summary}</Text>
                      </View>
                      <ChevronRight size={15} color={colors.text.muted} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        )}

        {/* Log poza panelem — tylko przy szukaniu (akcje z płaskiej listy
            wyników); w kategorii log jest w jej panelu, pod przyciskami. */}
        {searchResults && renderLog()}
      </ScrollView>

      <AppBottomSheet visible={!!openSection} onClose={() => closeEntry(() => setOpenSectionId(null))} onClosed={runPendingNav} header={openSection ? <Text style={s.sheetTitle}>{openSection.title}</Text> : undefined}>
        {openSection && (
          <>
            {groupItems(openSection.id, openSection.items).map((g, gi) => (
              <View key={g.title ?? gi} style={[s.sectionBlock, gi > 0 && s.sheetGroup]}>
                {!!g.title && <Text style={s.groupCap} accessibilityRole="header">{g.title}</Text>}
                <View style={[s.sectionCard, s.sheetCard]}>
                  {g.items.map((item, i) => renderItem(item, i === g.items.length - 1))}
                </View>
              </View>
            ))}
            {renderLog()}
          </>
        )}
      </AppBottomSheet>

      {/* Potwierdzenie przywrócenia (2026-11-11) — nadpisuje dane na telefonie,
          więc user MUSI zobaczyć z kiedy jest kopia i co w niej jest. */}
      <BackupContentsSheet visible={contentsOpen} onClose={() => setContentsOpen(false)} onBackupNow={backupNow} busy={backupBusy} lastAt={backupLastAt} />
      <AppBottomSheet visible={!!restoreMeta || !!filePick} onClose={() => { if (!restoring) { setRestoreMeta(null); setFilePick(null); } }} scrollable={false}>
        {(restoreMeta || filePick) && (
          <View style={s.restoreBody}>
            <Text style={s.restoreTitle}>{filePick ? 'Wczytać kopię z pliku?' : 'Przywrócić kopię?'}</Text>
            <Text style={s.restoreText}>{filePick
              ? `${filePick.name}${filePick.createdAt ? ` (${fmtBackupDate(filePick.createdAt)})` : ''}: ${describeSummary(filePick)}.`
              : `Kopia z ${fmtBackupDate(restoreMeta!.createdAt)}: ${describeSummary(restoreMeta!)}.`}</Text>
            <Text style={s.restoreText}>Wróci to, co jest w kopii. Nowsze wpisy z chmury zostaną.{Platform.OS === 'web' ? ' Obecne dane najpierw pobiorą się jako plik kopii.' : ' Obecne dane zostaną zapisane w pliku sapp2-przed-przywroceniem.json, na wszelki wypadek.'}</Text>
            {!filePick && keptMeta && restoreMeta !== keptMeta && (
              <TouchableOpacity onPress={() => { haptic.tap(); setRestoreMeta(keptMeta); }} disabled={restoring} style={s.keptRow} activeOpacity={0.7} accessibilityRole="button">
                <Text style={s.keptTxt}>Jest też starsza, pełniejsza kopia</Text>
                <Text style={s.keptSub}>{`${fmtBackupDate(keptMeta.createdAt)}: ${describeSummary(keptMeta)}`}</Text>
              </TouchableOpacity>
            )}
            {restoreError && <Text style={s.restoreError}>Nie udało się: {restoreError}</Text>}
            <View style={s.restoreActions}>
              <TouchableOpacity style={s.restoreCancel} onPress={() => { haptic.tap(); setRestoreMeta(null); setFilePick(null); }} disabled={restoring} activeOpacity={0.7}>
                <Text style={s.restoreCancelLabel}>Anuluj</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.restoreConfirm, restoring && { opacity: 0.5 }]} onPress={() => { haptic.tap(); confirmRestore(); }} disabled={restoring} activeOpacity={0.7}>
                <Text style={s.restoreConfirmLabel}>{restoring ? 'Przywracam…' : 'Przywróć'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </AppBottomSheet>
      <AppBottomSheet visible={logoutOpen} onClose={() => setLogoutOpen(false)} scrollable={false}>
        <View style={s.restoreBody}>
          <Text style={s.restoreTitle}>Wylogować?</Text>
          <Text style={s.restoreText}>Dane zostają w telefonie. Do czasu ponownego zalogowania appka nie zapisuje zmian w chmurze i nie przysyła przypomnień.</Text>
          {logoutErr && <Text style={s.restoreError}>Nie udało się: {logoutErr}</Text>}
          <View style={s.restoreActions}>
            <TouchableOpacity style={s.restoreCancel} onPress={() => { haptic.tap(); setLogoutOpen(false); }} activeOpacity={0.7}>
              <Text style={s.restoreCancelLabel}>Anuluj</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.restoreConfirm} onPress={() => { haptic.tap(); handleLogout(); }} activeOpacity={0.7}>
              <Text style={s.restoreConfirmLabel}>Wyloguj</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AppBottomSheet>
      <WidgetAppearanceSheet visible={!!widgetOpen} widget={widgetOpen ?? 'tasks'} onClose={() => setWidgetOpen(null)} />
      <CategoriesSheet visible={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
      <CategoryRulesSheet visible={rulesOpen} onClose={() => setRulesOpen(false)} />
      <BankMissedSheet visible={missedOpen} onClose={() => setMissedOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} onExport={() => fileExport(false)} />
      <AppHealthSheet visible={healthOpen} onClose={() => closeEntry(() => setHealthOpen(false))} rows={healthRows}
        onFix={(r) => {
          backTo.current = null;
          setHealthOpen(false);
          setTimeout(() => { if (r.route) openScreen(r.route); else if (r.section) setOpenSectionId(r.section); }, 280);
        }} />
      <LazyMount visible={hlTagsOpen}>
        <HighlightTagsSheet visible={hlTagsOpen} onClose={() => setHlTagsOpen(false)} />
      </LazyMount>
      {/* Własny LazyMount (2026-12-26) — siedział w cudzym i okno nigdy się nie otwierało. */}
      <LazyMount visible={devCalOpen}>
        <DeviceCalendarsSheet visible={devCalOpen} onClose={() => setDevCalOpen(false)} />
      </LazyMount>
      <LazyMount visible={peopleOpen}>
        <PeopleSheet visible={peopleOpen} onClose={() => setPeopleOpen(false)} />
      </LazyMount>
      <LazyMount visible={bgActOpen}>
        <BgActivitySheet visible={bgActOpen} onClose={() => setBgActOpen(false)} />
      </LazyMount>
      <ThresholdsSheet visible={thresholdsOpen} onClose={() => setThresholdsOpen(false)} />
      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <DashboardLayoutSheet visible={layoutOpen} onClose={() => setLayoutOpen(false)} />
      <ErrorLogSheet visible={errorsOpen} onClose={() => setErrorsOpen(false)} header={`Sapp ${BUILD_INFO.version} · build ${BUILD_INFO.buildNumber} · ${BUILD_INFO.commit} · ${runningUpdateLabel()}`} />
      <RemoteReportsSheet visible={remoteOpen} onClose={() => setRemoteOpen(false)} header={`Sapp ${BUILD_INFO.version} · build ${BUILD_INFO.buildNumber} · ${BUILD_INFO.commit} · ${runningUpdateLabel()}`} />
      {introShow ? <IntroPreview pref={introShow} onDone={() => setIntroShow(null)} /> : null}
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  restoreBody: { gap: spacing[2], paddingVertical: spacing[1] },
  restoreTitle: { fontSize: 18, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  restoreText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 18 },
  keptRow: { backgroundColor: c.ui.in2, borderRadius: 14, padding: spacing[3], gap: 2 },
  keptTxt: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  keptSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  restoreError: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
  restoreActions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  restoreCancel: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  restoreCancelLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  restoreConfirm: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.text.bright },
  restoreConfirmLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
  safe: { flex: 1, backgroundColor: c.bg.screen },
  // `fontSize`/`fontFamily`/`color` wyrównane do `.h1` ze spec (2026-11-02, patrz
  // komentarz przy renderze sekcji) — ten sam nagłówkowy styl co Dashboard/Daily/
  // Finanse/Zadania. Zostaje wyśrodkowany + z `ChevronLeft` (nie lewo wyrównany jak
  // na tabach) — Ustawienia są PUSHowanym ekranem z realnym "wstecz", nie tabem,
  // ten konkretny layout-wybór jest nawigacją, nie stylem, i spec go nie definiuje.

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    marginHorizontal: spacing[4], marginBottom: spacing[3],
    backgroundColor: c.bg.card, borderRadius: radius.tile,
    paddingHorizontal: spacing[3], height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text.primary, padding: 0 },

  scroll: { paddingHorizontal: spacing[4], paddingBottom: spacing[4], gap: spacing[4] },
  noResults: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', marginTop: spacing[4] },

  // Blok sekcji = podpis `.cap` ze spec (10px/700/uppercase, ten sam co podpisy
  // kafli na Daily/Zadaniach) + karta z wierszami wprost pod nim — ZASTĘPUJE
  // (2026-11-02) poprzedni `categoryRow`/`categoryIcon`/`categoryTitle`/
  // `categorySubtitle` "kafel-kategoria, tap wchodzi w pełną listę" (USUNIĘTE).
  sectionBlock: { gap: spacing[2] },
  sectionCap: {
    fontSize: 12, fontFamily: 'Inter_700Bold', letterSpacing: 0.4, color: c.text.secondary,
    marginLeft: spacing[1],
  },
  sheetGroup: { marginTop: spacing[4] },
  groupCap: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginLeft: spacing[1] },
  sectionCard: {
    backgroundColor: c.bg.card, borderRadius: radius.tile,
    overflow: 'hidden',
  },
  // Karta w arkuszu sekcji: `ui.in` bez ramki (zasada 3) — w kolorze arkusza zlewała się z nim.
  sheetCard: { backgroundColor: c.ui.in },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[3],
    paddingHorizontal: spacing[3], paddingVertical: spacing[3],
  },
  // "Stopniowany" układ (2026-11-01) — wcięty + gęstszy wiersz pod rodzicem.
  itemDivider: { borderBottomWidth: 1, borderBottomColor: c.border.subtle },
  itemIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  itemTextCol: { flex: 1, gap: 1 },
  itemLabel: { flexShrink: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  itemDescription: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },

  statusBox: { backgroundColor: c.ui.in, borderRadius: radius.tile, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  statusTxt: { fontSize: 13, lineHeight: 18, color: c.text.secondary, fontFamily: 'Inter_600SemiBold' },
  logBox: { backgroundColor: c.ui.in, borderRadius: radius.tile, padding: spacing[3], gap: 6 },
  logCopyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end',
    paddingHorizontal: spacing[2], paddingVertical: 4, marginBottom: 2,
  },
  logCopyLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  logLine: { fontSize: 12, color: c.text.secondary, fontFamily: 'monospace' },
}));

export { ErrorBoundary } from '@/components/ScreenError';
