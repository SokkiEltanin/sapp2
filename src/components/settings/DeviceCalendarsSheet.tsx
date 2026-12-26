import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, AppState } from 'react-native';
import { Check } from 'lucide-react-native';
import { spacing, radius, themedStyles, useColors } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useDeviceCalendarStore } from '@/store/deviceCalendarStore';
import { deviceCalendarsSupported, deviceCalendarPermission, deviceCalendarPermState, listDeviceCalendars, countDeviceEvents, type DeviceCalendar } from '@/services/deviceCalendar';
import { autoPickCalendars } from '@/utils/deviceCalendarMap';
import { refreshGoogleCalendarNow } from '@/hooks/useGoogleCalendarSync';
import { haptic } from '@/utils/haptics';

// Kalendarze z telefonu (2026-12-19, user: „u dziewczyny na Xiaomi z listopada w ogóle nie łapie”): appka widziała
// tylko główny Kalendarz Google. Tu zaznacza się kalendarze telefonu (Xiaomi, lokalny, inne konto, drugi kalendarz
// Google), których wydarzenia mają trafić do appki — kalendarz, Dashboard, Praca, zegarek. Tylko odczyt.
// Ile wydarzeń w ±2 miesiące — od razu widać, w którym kalendarzu są np. zmiany.
const countLabel = (n: number) => (n === 0 ? 'pusty (±2 mies.)' : `${n} ${n === 1 ? 'wydarzenie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'wydarzenia' : 'wydarzeń'} (±2 mies.)`);

export default function DeviceCalendarsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const c = useColors();
  const ids = useDeviceCalendarStore((st) => st.ids);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [list, setList] = useState<DeviceCalendar[]>([]);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const changed = useRef(false);
  const supported = deviceCalendarsSupported();

  const load = useCallback(async (ask: boolean) => {
    const ok = await deviceCalendarPermission(ask);
    setGranted(ok);
    setBlocked(!ok && (await deviceCalendarPermState()) === 'blocked');
    const l = ok ? await listDeviceCalendars() : [];
    setList(l);
    // Pierwsza zgoda: zaznacz same (bez świąt/urodzin) — wcześniej nic nie było zaznaczone i zmiany z „Rodziny” nie wchodziły.
    if (l.length && !useDeviceCalendarStore.getState().chosen) { useDeviceCalendarStore.getState().autoPick(autoPickCalendars(l)); changed.current = true; }
    setCounts(l.length ? await countDeviceEvents(l.map((k) => k.id)) : new Map());
  }, []);

  useEffect(() => {
    if (!visible || !supported) return;
    changed.current = false;
    load(false).catch(() => {});
  }, [visible, supported, load]);
  // Powrót z ustawień appki (zgoda zablokowana → włączona ręcznie): sprawdź jeszcze raz.
  useEffect(() => {
    if (!visible || !supported) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(false).catch(() => {}); });
    return () => sub.remove();
  }, [visible, supported, load]);

  const close = () => {
    if (changed.current) refreshGoogleCalendarNow().catch(() => {});
    onClose();
  };

  return (
    <AppBottomSheet visible={visible} onClose={close} header={
      <View>
        <Text style={s.title}>Kalendarze z telefonu</Text>
        <Text style={s.sub}>Wydarzenia z zaznaczonych kalendarzy trafią do appki: kalendarz, Dashboard i Praca (zmiany). Tylko do odczytu — zmieniasz je w kalendarzu telefonu. Główny Kalendarz Google appka ma już z połączenia.</Text>
      </View>
    }>
      {!supported ? (
        <Text style={s.empty}>Ta wersja appki nie umie czytać kalendarzy telefonu — zainstaluj nowy APK (Ustawienia → Aplikacja).</Text>
      ) : granted === false ? (
        <View style={s.permBox}>
          <Text style={s.empty}>{blocked ? 'Zgoda wyłączona — w ustawieniach appki: Uprawnienia → Kalendarz → Zezwól.' : 'Appka potrzebuje zgody na odczyt kalendarza telefonu.'}</Text>
          <TouchableOpacity style={s.permBtn} activeOpacity={0.8} onPress={() => { haptic.tap(); load(true).catch(() => {}); }}>
            <Text style={s.permTxt}>{blocked ? 'Otwórz ustawienia appki' : 'Zezwól na odczyt kalendarza'}</Text>
          </TouchableOpacity>
        </View>
      ) : granted && list.length === 0 ? (
        <Text style={s.empty}>Na telefonie nie ma kalendarzy.</Text>
      ) : (
        list.map((k) => {
          const on = ids.includes(k.id);
          return (
            <TouchableOpacity key={k.id} style={s.row} activeOpacity={0.75} onPress={() => { haptic.select(); changed.current = true; useDeviceCalendarStore.getState().toggle(k.id); }}>
              <View style={[s.dot, { backgroundColor: k.color }]} />
              <View style={s.mid}>
                <Text style={s.name} numberOfLines={1}>{k.title}</Text>
                <Text style={s.acc} numberOfLines={1}>{[k.account ? (k.google ? `Google · ${k.account}` : k.account) : '', countLabel(counts.get(k.id) ?? 0), k.hidden ? 'ukryty w telefonie' : ''].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={[s.box, on && s.boxOn]}>{on && <Check size={14} color={c.bg.primary} strokeWidth={3} />}</View>
            </TouchableOpacity>
          );
        })
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2, paddingBottom: spacing[2], lineHeight: 16 },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[3], lineHeight: 18 },
  permBox: { gap: spacing[2], paddingBottom: spacing[3] },
  permBtn: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.text.primary },
  permTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.bg.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.ui.in2 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  mid: { flex: 1 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  acc: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.text.muted, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.text.primary, borderColor: c.text.primary },
}));
