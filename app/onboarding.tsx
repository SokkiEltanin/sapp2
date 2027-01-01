import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Platform, Linking, AppState, BackHandler } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AlarmClock, Bell, Landmark, Watch, Smartphone, Check, CalendarDays } from 'lucide-react-native';
import { linkGoogleCalendar } from '@/hooks/useCalendarLink';
import Logo from '@/ui/Logo';
import Toggle from '@/components/design/Toggle';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useProfileStore } from '@/store/profileStore';
import { useModulesStore, MODULES, type ModuleKey } from '@/store/modulesStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useBankQueue } from '@/store/bankQueueStore';
import { fixStatus, notifyStatus } from '@/services/notifyTests';
import { exactAlarmsAllowed } from '@/services/alarmTrigger';
import { ensureHealthConnect, isHealthConnectAvailable } from '@/services/healthConnectService';
import { useHealthStore } from '@/store/healthStore';
import { screenTimeAvailable, openScreenAccess } from '@/services/screenTime';
import { findOldPhoneBackup, restoreToNewPhone, type BackupMeta } from '@/services/cloudBackup';
import { logError } from '@/services/errorLog';
import { describeSummary, fmtBackupDate } from '@/components/settings/settingsSections';
import { haptic } from '@/utils/haptics';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';

// Pierwsze uruchomienie (2026-12-12, pod sprzedaż): imię → moduły → uprawnienia (każde z "po co" i bez
// przymusu) → gotowe. Bramka w app/_layout.tsx kieruje tu nowego usera po zalogowaniu; istniejących pomija.
// Wszystko da się potem zmienić w Ustawieniach (Profil, Moduły, Finanse → bank, Zegarek, Czas z telefonem).
type PermKey = 'calendar' | 'notif' | 'alarm' | 'bank' | 'health' | 'screen';
const PERMS: { key: PermKey; icon: typeof Bell; title: string; why: string; module?: ModuleKey }[] = [
  // Osobno od logowania (2026-12-13): logowanie prosi tylko o imię i e-mail — patrz services/googleAuth.ts.
  { key: 'calendar', icon: CalendarDays, title: 'Kalendarz Google', why: 'Twoje wydarzenia w appce (Start, Zadania), a nowe wydarzenia z appki trafiają do kalendarza.' },
  { key: 'notif', icon: Bell, title: 'Powiadomienia', why: 'Przypomnienia o zadaniach, rachunkach i terminach.' },
  // Android 14+ nie daje tej zgody nowym instalacjom (2026-12-19) — bez niej przypomnienia mogą się spóźniać.
  { key: 'alarm', icon: AlarmClock, title: 'Dokładne przypomnienia', why: 'Przypomnienie co do minuty, także przy zgaszonym ekranie. W ustawieniach włącz „Alarmy i przypomnienia”.' },
  { key: 'bank', icon: Landmark, title: 'Płatności z banku', why: 'Appka czyta powiadomienia z aplikacji banku i sama dopisuje wydatki. Nic nie wysyła dalej.' },
  { key: 'health', icon: Watch, title: 'Zegarek i zdrowie', why: 'Kroki i sen z zegarka lub opaski (przez Health Connect). Markę wybierzesz w Ustawieniach → Połączenia.', module: 'watch' },
  { key: 'screen', icon: Smartphone, title: 'Czas z telefonem', why: 'Ile czasu spędzasz w appkach. Dane zostają na telefonie.', module: 'screenTime' },
];

export default function OnboardingScreen() {
  const s = makeS();
  const ks = useKeyboardScroll();   // pole nisko na ekranie → przewiń nad klawiaturę
  const [step, setStep] = useState(0);
  const [name, setName] = useState(useProfileStore.getState().name);
  const mods = useModulesStore((st) => st.on);
  const setMod = useModulesStore((st) => st.set);
  const [granted, setGranted] = useState<Partial<Record<PermKey, boolean>>>({});
  const android = Platform.OS === 'android';
  // Zgoda na dokładne alarmy tylko, gdy jej brak (Android 12+, na 14+ domyślnie wyłączona).
  const [alarmNeeded, setAlarmNeeded] = useState(false);
  useEffect(() => { exactAlarmsAllowed().then((v) => setAlarmNeeded(v === false)).catch(() => {}); }, []);
  // Prawdziwy stan zgód (2026-12-20, audyt UX): „✓” po odmowie wprowadzało w błąd — przypomnienia by nie działały.
  // Powiadomienia i dokładne alarmy sprawdzane w systemie (też po powrocie z ustawień); bank i czas z telefonu nie
  // mają odczytu zgody w JS — zostają „✓” po otwarciu ustawień.
  const refreshReal = useCallback(async () => {
    if (!android) return;
    const st = await notifyStatus().catch(() => null);
    if (!st) return;
    setGranted((g) => ({ ...g, notif: st.permission === true, ...(st.exactAlarm != null ? { alarm: st.exactAlarm } : {}) }));
  }, [android]);
  useEffect(() => { if (step === 2) refreshReal(); }, [step, refreshReal]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') refreshReal(); });
    return () => sub.remove();
  }, [refreshReal]);
  // Nowy telefon (2027-01-01): konto ma kopię z poprzedniego → zamiast pytania o imię propozycja przywrócenia.
  const [old, setOld] = useState<BackupMeta | null>(null);
  const [back2, setBack2] = useState<'no' | 'busy' | 'error' | 'yes'>('no');
  const touched = useRef(false); // ktoś już pisze imię albo poszedł dalej — nie podmieniaj mu ekranu
  useEffect(() => { findOldPhoneBackup().then((m) => { if (m && !touched.current) setOld(m); }).catch(() => {}); }, []);
  const restore = async () => {
    if (!old || back2 === 'busy') return;
    haptic.tap();
    setBack2('busy');
    try { await restoreToNewPhone(old); setBack2('yes'); setOld(null); setStep(android ? 2 : 3); }
    catch (e) { logError('przywracanie na nowym telefonie', e); setBack2('error'); }
  };
  const perms = PERMS.filter((p) => (!p.module || mods[p.module] !== false) && (p.key !== 'alarm' || alarmNeeded));

  // Przewodnik już zrobiony (wejście z adresu) → Dashboard.
  const done = useOnboardingStore((st) => st.done);
  const leaving = useRef(false);
  useEffect(() => { if (done && !leaving.current) router.replace('/'); }, [done]);
  // `to` = od razu pierwszy wpis (2026-12-26): na Dashboardzie, gdzie lądował „Zaczynamy”, nie ma przycisku „+”.
  const finish = (to?: '/finances' | '/tasks') => {
    haptic.tap();
    leaving.current = true;
    if (name.trim()) useProfileStore.getState().setProfile({ name: name.trim() }); // „Pomiń” gubiło wpisane imię
    useOnboardingStore.getState().finish(back2 !== 'yes'); // ktoś, kto wraca, podpowiedzi zna
    router.replace((to ? { pathname: to, params: { add: '1' } } : '/') as any);
  };
  const back = useCallback(() => setStep((n) => Math.max(back2 === 'yes' ? 2 : 0, n === 3 && !android ? 1 : n - 1)), [android, back2]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (step === 0) return false; back(); return true; });
    return () => sub.remove();
  }, [step, back]);
  const next = () => {
    haptic.tap();
    touched.current = true;
    if (step === 0 && name.trim()) useProfileStore.getState().setProfile({ name: name.trim() });
    // Na webie uprawnień nie ma — od razu "gotowe".
    setStep((n) => (n === 1 && !android ? 3 : n + 1));
  };

  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const ask = async (k: PermKey) => {
    haptic.tap();
    try {
      if (k === 'calendar') { if (!(await linkGoogleCalendar())) return; }
      else if (k === 'notif' || k === 'alarm') {
        await fixStatus(k === 'notif' ? 'permission' : 'exactAlarm');
        await refreshReal();
        return;
      }
      else if (k === 'bank') {
        useBankQueue.getState().setEnabled(true);
        await Linking.sendIntent('android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS');
      } else if (k === 'health') {
        if (!(await isHealthConnectAvailable())) { setHealthMsg('Brak Health Connect. Zainstaluj je ze Sklepu Play i spróbuj w Ustawieniach → Połączenia.'); return; }
        const r = await ensureHealthConnect();
        if (!r.ok) { setHealthMsg('Bez zgody. Możesz dać ją później w Ustawieniach → Połączenia.'); return; }
        setHealthMsg(null);
        useHealthStore.getState().setConnected(true);
      } else if (k === 'screen') {
        if (!screenTimeAvailable()) return;
        openScreenAccess();
      }
      setGranted((g) => ({ ...g, [k]: true }));
    } catch { /* odmowa/brak modułu — user może wrócić do tego w Ustawieniach */ }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.dots}>
        {[0, 1, 2, 3].filter((i) => android || i !== 2).map((i) => <View key={i} style={[s.dot, i === step && s.dotOn]} />)}
      </View>
      <ScrollView ref={ks.ref} onScroll={ks.onScroll} scrollEventThrottle={16} contentContainerStyle={[s.body, ks.kb > 0 && { paddingBottom: spacing[6] + ks.kb }]} keyboardShouldPersistTaps="handled">
        {step === 0 && old && (
          <>
            <View style={s.logoWrap}><Logo size={36} /></View>
            <Text style={s.title}>Witaj ponownie!</Text>
            <Text style={s.sub}>Wydatki, zadania i notatki wrócą same. Z kopii dorzucę resztę: historię banku, nauczone sklepy i ustawienia przypomnień.</Text>
            <View style={s.perm}>
              <Text style={s.rowTitle}>{`Kopia: ${fmtBackupDate(old.createdAt)}`}</Text>
              <Text style={s.rowWhy}>{describeSummary(old)}</Text>
            </View>
            {back2 === 'error' && <Text style={s.err}>Nie udało się pobrać kopii. Sprawdź internet i spróbuj jeszcze raz.</Text>}
          </>
        )}
        {step === 0 && !old && (
          <>
            <View style={s.logoWrap}><Logo size={36} /></View>
            <Text style={s.title}>Cześć!</Text>
            <Text style={s.sub}>Sapp zbiera w jednym miejscu wydatki, zadania, kalendarz i notatki. Kilka krótkich kroków, wszystko zmienisz później w Ustawieniach.</Text>
            <Text style={s.label}>Jak masz na imię?</Text>
            <TextInput
              style={s.input} value={name} onChangeText={(t) => { touched.current = true; setName(t); }} placeholder="Imię"
              placeholderTextColor={colors.text.muted} autoCapitalize="words" returnKeyType="next" onSubmitEditing={next}
            />
          </>
        )}
        {step === 1 && (
          <>
            <Text style={s.title}>Czego używasz?</Text>
            <Text style={s.sub}>Wyłącz to, czego nie potrzebujesz, a zniknie z ekranów. Finanse, zadania, kalendarz i notatki są zawsze.</Text>
            {MODULES.map((m) => (
              <TouchableOpacity key={m.key} style={s.row} activeOpacity={0.8} onPress={() => setMod(m.key, !(mods[m.key] !== false))}
                accessibilityRole="switch" accessibilityState={{ checked: mods[m.key] !== false }} accessibilityLabel={`${m.label}. ${m.hint}`}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{m.label}</Text>
                  <Text style={s.rowWhy}>{m.hint}</Text>
                </View>
                <View pointerEvents="none"><Toggle value={mods[m.key] !== false} onValueChange={() => {}} /></View>
              </TouchableOpacity>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            <Text style={s.title}>Na co pozwalasz?</Text>
            <Text style={s.sub}>Niczego nie musisz. Bez zgód appka też działa, tylko część rzeczy wpisujesz ręcznie.</Text>
            {perms.map((p) => {
              const Icon = p.icon;
              const ok = granted[p.key];
              return (
                <View key={p.key} style={s.perm}>
                  <View style={s.permHead}>
                  <Icon size={18} color={colors.text.secondary} />
                  <Text style={[s.rowTitle, { flex: 1 }]}>{p.title}</Text>
                  <TouchableOpacity style={[s.pill, ok && s.pillOk]} onPress={() => ask(p.key)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={ok ? `${p.title}: jest zgoda` : `Zezwól: ${p.title}`}>
                    {ok ? <Check size={18} color={colors.accent.green} /> : <Text style={s.pillTxt}>Zezwól</Text>}
                  </TouchableOpacity>
                  </View>
                  <Text style={s.rowWhy}>{(p.key === 'health' && healthMsg) || p.why}</Text>
                </View>
              );
            })}
          </>
        )}
        {step === 3 && (
          <>
            <View style={s.logoWrap}><Check size={32} color={colors.accent.green} /></View>
            <Text style={s.title}>Gotowe{name.trim() ? `, ${name.trim()}` : ''}</Text>
            <Text style={s.sub}>{back2 === 'yes' ? 'Dane z poprzedniego telefonu wczytują się w tle.' : 'Na każdym ekranie krótko pokażę, co gdzie jest. Do przewodnika wrócisz w Ustawieniach.'}</Text>
          </>
        )}
      </ScrollView>
      <View style={s.foot}>
        {step === 0 && old ? (
          <>
            <TouchableOpacity onPress={() => { haptic.tap(); setOld(null); }} disabled={back2 === 'busy'} style={s.side}><Text style={s.skip}>Nie teraz</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btn, back2 === 'busy' && { opacity: 0.6 }]} onPress={restore} disabled={back2 === 'busy'} activeOpacity={0.8}><Text style={s.btnTxt}>{back2 === 'busy' ? 'Przywracam…' : 'Przywróć'}</Text></TouchableOpacity>
          </>
        ) : step === 3 && back2 === 'yes' ? (
          <TouchableOpacity style={[s.btn, { flex: 1 }]} onPress={() => finish()} activeOpacity={0.8}><Text style={s.btnTxt}>Zaczynamy</Text></TouchableOpacity>
        ) : step < 3 ? (
          <>
            <TouchableOpacity onPress={() => finish()} style={s.side}><Text style={s.skip}>Pomiń</Text></TouchableOpacity>
            {step > (back2 === 'yes' ? 2 : 0) && <TouchableOpacity onPress={() => { haptic.tap(); back(); }} style={[s.side, { marginLeft: 'auto' }]}><Text style={s.skip}>Wstecz</Text></TouchableOpacity>}
            <TouchableOpacity style={s.btn} onPress={next} activeOpacity={0.8}><Text style={s.btnTxt}>Dalej</Text></TouchableOpacity>
          </>
        ) : (
          <View style={{ flex: 1, gap: spacing[2] }}>
            <View style={{ flexDirection: 'row', gap: spacing[2] }}>
              <TouchableOpacity style={[s.btn, s.btnHalf]} onPress={() => finish('/finances')} activeOpacity={0.8}><Text style={s.btnTxt}>Dodaj wydatek</Text></TouchableOpacity>
              <TouchableOpacity style={[s.btn, s.btnHalf]} onPress={() => finish('/tasks')} activeOpacity={0.8}><Text style={s.btnTxt}>Dodaj zadanie</Text></TouchableOpacity>
            </View>
            <TouchableOpacity style={s.later} onPress={() => finish()} activeOpacity={0.8}><Text style={s.skip}>Rozejrzę się</Text></TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: spacing[4] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.ui.dim },
  dotOn: { width: 18, backgroundColor: c.text.primary },
  body: { width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing[4], paddingVertical: spacing[6], gap: spacing[3] },
  logoWrap: {
    width: 84, height: 84, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', alignSelf: 'center',
    backgroundColor: c.bg.card, marginBottom: spacing[2],
  },
  title: { fontSize: 30, fontFamily: 'Inter_900Black', color: c.text.primary, textAlign: 'center' },
  sub: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, textAlign: 'center', lineHeight: 20, marginBottom: spacing[3] },
  label: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  input: {
    backgroundColor: c.bg.card, borderRadius: radius.lg, paddingHorizontal: spacing[4], height: 54,
    fontSize: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[3], minHeight: 64 },
  perm: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[3], gap: 4 },
  permHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  err: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, textAlign: 'center', lineHeight: 18 },
  rowTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowWhy: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, marginTop: 2 },
  pill: { borderRadius: radius.full, paddingHorizontal: spacing[3], height: 42, justifyContent: 'center', backgroundColor: c.text.primary, minWidth: 76, alignItems: 'center' },
  pillOk: { backgroundColor: `${colors.accent.green}22` },
  pillTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  foot: { width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[3], paddingHorizontal: spacing[4], paddingBottom: spacing[5], paddingTop: spacing[2] },
  side: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 4 },
  skip: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  btn: { backgroundColor: c.text.primary, borderRadius: radius.lg, paddingHorizontal: spacing[6], height: 52, justifyContent: 'center', alignItems: 'center', minWidth: 140 },
  btnHalf: { flex: 1, minWidth: 0, paddingHorizontal: spacing[2] },
  later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));

export { ErrorBoundary } from '@/components/ScreenError';
