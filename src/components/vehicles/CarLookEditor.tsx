import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, AppState } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, ArrowRight, TriangleAlert } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { CAR_BODIES, CAR_PAINTS, DEFAULT_CAR_PAINT, rimColorOf, bodyOf, bodiesFor, type Vehicle, type CarRimColor, type CarLights, type CarBlinker } from '@/types/vehicles';
import CarSpin, { bodyHas } from '@/components/vehicles/CarSpin';
import BodyPicker from '@/components/vehicles/BodyPicker';
import PaintPicker, { GlossPicker, glossLabel } from '@/components/vehicles/PaintPicker';
import Segmented from '@/components/design/Segmented';
import { urgentDeadline } from '@/utils/vehicleDeadlines';

// Wygląd auta w Pojazdy → Edytuj (2026-12-13, user: „formularz chaotyczny; felgi białe brzydkie; migacze i światła
// klikanie lepiej”). Jeden blok w stałej kolejności: podgląd → nadwozie → lakier → połysk → felgi → światła.
// Felgi: wzór (tylko Klasyk) w segmentach + kolor jako 3 kółka z metalicznym gradientem. Światła: segmenty mocy +
// osobny rząd migaczy (◀ ⚠ ▶) — ponowne stuknięcie wyłącza migacz.
const RIM: { k: CarRimColor; l: string; g: [string, string, string] }[] = [
  { k: 'silver', l: 'Srebrne', g: ['#d9dde2', '#8d939b', '#c4c9cf'] },
  { k: 'graphite', l: 'Grafit', g: ['#7a7f86', '#3b3f45', '#5d6168'] },
  { k: 'black', l: 'Czarne', g: ['#3a3c40', '#0d0e10', '#24262a'] },
];
const LIGHTS: { key: CarLights; label: string }[] = [
  { key: 'auto', label: 'Auto' }, { key: 'off', label: 'Wył.' }, { key: 'parking', label: 'Postoj.' }, { key: 'low', label: 'Mijania' }, { key: 'high', label: 'Drogowe' },
];
const BLINK: { k: Exclude<CarBlinker, 'off'>; Icon: typeof ArrowLeft; l: string }[] = [
  { k: 'left', Icon: ArrowLeft, l: 'Lewy migacz' }, { k: 'hazard', Icon: TriangleAlert, l: 'Awaryjne' }, { k: 'right', Icon: ArrowRight, l: 'Prawy migacz' },
];
const AMBER = '#FFA21A';

// Szkic lokalny (2026-12-13, user: „formularz wyboru auta i świateł laguje mocno”): suwaki koloru wołały zapis
// pojazdu przy każdym ruchu palca → cały ekran Pojazdy + zapis do pamięci + synchronizacja co klatkę. Teraz podgląd
// czyta szkic (od razu), a do magazynu idzie jeden zapis 0,4 s po ostatniej zmianie (i przy zamknięciu edytora).
export default memo(function CarLookEditor({ v: committed, onChange: commit }: { v: Vehicle; onChange: (patch: Partial<Vehicle>) => void }) {
  const s = makeS();
  const [draft, setDraft] = useState<Partial<Vehicle>>({});
  const pending = useRef<Partial<Vehicle>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = {};
    if (Object.keys(p).length) commitRef.current(p);
  };
  useEffect(() => { setDraft({}); return flush; }, [committed.id]);
  // Schowanie appki z otwartym edytorem: zapisz od razu (zegar 400 ms w tle stoi, a synchronizacja wysyła
  // zmiany przy schowaniu — useCloudSync czeka mikrozadanie, więc ten zapis zdąży przed wysyłką).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') flush(); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onChange = (patch: Partial<Vehicle>) => {
    setDraft((d) => ({ ...d, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };
  const v = { ...committed, ...draft };
  const body = bodyOf(v) ?? 'octavia';
  const has = bodyHas(body);
  const urgent = useMemo(() => urgentDeadline(v)?.tone === 'late', [v.maintenance, v.kind, v.odometerLog]);
  const look = { ...v, body, urgent };
  const paint = v.paint ?? DEFAULT_CAR_PAINT;
  const credit = CAR_BODIES.find((b) => b.key === body)?.credit;
  const rimColor = rimColorOf(look);
  const blinker = v.blinker ?? 'off';
  return (
    <View>
      <View style={s.preview}>
        <CarSpin paint={paint} gloss={v.gloss ?? 0} look={look} />
      </View>

      {bodiesFor(v.kind).length > 1 && (<>
        <Text style={s.label}>{v.kind === 'car' ? 'Nadwozie' : 'Model'} · <Text style={s.val}>{CAR_BODIES.find((b) => b.key === body)?.label}</Text></Text>
        <BodyPicker kind={v.kind} value={body} paint={committed.paint ?? DEFAULT_CAR_PAINT} onChange={(b) => onChange({ body: b })} />
      </>)}
      {credit ? <Text style={s.credit}>Model 3D: {credit} · Sketchfab</Text> : null}

      <Text style={s.label}>Lakier · <Text style={s.val}>{CAR_PAINTS.find((p) => p.c === paint)?.l ?? 'własny'}</Text></Text>
      <PaintPicker value={paint} onChange={(hex) => onChange({ paint: hex })} />

      <Text style={s.label}>Połysk · <Text style={s.val}>{glossLabel(v.gloss ?? 0)}</Text></Text>
      <GlossPicker value={v.gloss ?? 0} onChange={(g) => onChange({ gloss: g })} />

      {has.rims && (<>
      <Text style={s.label}>Felgi · <Text style={s.val}>{RIM.find((r) => r.k === rimColor)?.l}</Text></Text>
      {body === 'octavia' && (
        <View style={s.segRow}>
          <Segmented options={[{ key: 'hub', label: 'Kołpaki' }, { key: 'alu', label: 'Alu 5-ramion' }]} activeKey={v.rims ?? 'hub'}
            onChange={(k) => onChange({ rims: k as Vehicle['rims'] })} />
        </View>
      )}
      <View style={s.rimRow}>
        {RIM.map((r) => {
          const on = r.k === rimColor;
          return (
            <TouchableOpacity key={r.k} style={[s.rimBtn, on && s.rimBtnOn]} activeOpacity={0.8} accessibilityLabel={`Felgi ${r.l}`}
              onPress={() => { haptic.tap(); onChange({ rimColor: r.k }); }}>
              <LinearGradient colors={r.g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.rimDot}>
                <View style={s.rimHub} />
              </LinearGradient>
              <Text style={[s.rimTxt, on && s.rimTxtOn]}>{r.l}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      </>)}

      {has.lights && (<>
      <Text style={s.label}>Światła</Text>
      <View style={s.segRow}>
        <Segmented options={LIGHTS} activeKey={v.lights ?? 'auto'} onChange={(k) => onChange({ lights: k as CarLights })} />
      </View>
      {has.blinkers && <View style={s.blinkRow}>
        <Text style={s.blinkLab}>Migacz</Text>
        {BLINK.map(({ k, Icon, l }) => {
          const on = blinker === k;
          return (
            <TouchableOpacity key={k} style={[s.blinkBtn, on && s.blinkBtnOn]} activeOpacity={0.8} accessibilityLabel={l} accessibilityState={{ selected: on }}
              onPress={() => { haptic.tap(); onChange({ blinker: on ? 'off' : k }); }}>
              <Icon size={18} color={on ? '#1a1000' : colors.text.secondary} strokeWidth={2.4} />
            </TouchableOpacity>
          );
        })}
      </View>}
      <Text style={s.hint}>Auto: mijania od zachodu do wschodu słońca. Bez migacza awaryjne włączą się, gdy termin (OC, przegląd, olej…) jest przekroczony.</Text>
      </>)}
    </View>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  preview: { height: 150, borderRadius: radius.md, backgroundColor: c.bg.primary, overflow: 'hidden', marginTop: spacing[2] },
  label: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[4], marginBottom: spacing[2] },
  val: { color: c.text.secondary },
  credit: { fontSize: 10.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 6 },
  segRow: { flexDirection: 'row' },
  rimRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  rimBtn: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.bg.primary, borderWidth: 1.5, borderColor: 'transparent' },
  rimBtnOn: { borderColor: c.text.bright, backgroundColor: c.bg.elevated },
  rimDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border.default },
  rimHub: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: 'rgba(0,0,0,0.45)' },
  rimTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  rimTxtOn: { color: c.text.primary },
  hint: { color: c.text.muted, fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_500Medium', marginTop: spacing[2] },
  blinkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  blinkLab: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  blinkBtn: { width: 52, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  blinkBtnOn: { backgroundColor: AMBER },
}));
