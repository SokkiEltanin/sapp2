import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { readBgLog, clearBgLog, type BgEntry } from '@/services/bgActivity';
import { summarizeBgDay, dayBounds } from '@/utils/bgActivitySummary';
import { haptic } from '@/utils/haptics';

// Praca w tle (2026-12-11, user: „dodaj rejestr, co appka robi — porównamy jutro ze zużyciem w Samsungu”).
const DAYS = ['Dziś', 'Wczoraj', '2 dni temu'];
const dur = (ms: number) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} min` : ms >= 60000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 1000)} s`);
const hm = (t: number) => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const KIND_LABEL: Record<BgEntry['k'], string> = { ekran: 'ekran', tlo: 'tło', zadanie: 'zadanie', krok: 'krok', chmura: 'chmura', powiadomienie: 'powiad.', start: 'start' };

export default function BgActivitySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const [log, setLog] = useState<BgEntry[]>([]);
  const [day, setDay] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (visible) readBgLog().then(setLog); }, [visible]);
  const [from, to] = dayBounds(day);
  const sum = useMemo(() => summarizeBgDay(log, from, to), [log, from, to]);
  const entries = useMemo(() => log.filter((e) => e.t >= from && e.t < to).reverse(), [log, from, to]);

  const rows: [string, string][] = [
    ['Na ekranie', `${dur(sum.screenMs)} · ${sum.screenSessions}× otwarta`],
    ['JS żył w tle', sum.bgAliveTicks ? `~${dur(sum.bgAliveTicks * 5 * 60000)} (${sum.bgAliveTicks} tyknięć co 5 min)` : 'nie'],
    ['Odświeżanie w tle', sum.taskRuns ? `${sum.taskRuns}× · łącznie ${dur(sum.taskMs)}` : 'nie było'],
    ['Chmura po schowaniu', sum.cloudN ? `${sum.cloudN}× · ${dur(sum.cloudMs)}` : 'nie było'],
    ['Powiadomienia w tle', String(sum.notifN)],
    ['Starty JS', `${sum.startsFg} na ekranie · ${sum.startsBg} w tle`],
    ['Bateria (z rejestru)', sum.batteryFrom != null ? `${sum.batteryFrom}% → ${sum.batteryTo}%` : '—'],
  ];
  const report = () => [
    `Praca w tle — ${DAYS[day]} (${new Date(from).toLocaleDateString('pl-PL')})`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...sum.steps.map((x) => `  krok ${x.label}: ${x.n}× · ${dur(x.ms)}`),
    '', ...entries.slice(0, 150).map((e) => `${hm(e.t)} ${KIND_LABEL[e.k]} ${e.l}${e.ms != null ? ` · ${dur(e.ms)}` : ''}${e.b != null ? ` · ${e.b}%` : ''}`),
  ].join('\n');

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92} header={
      <View>
        <Text style={s.title}>Praca w tle</Text>
        <Text style={s.sub}>Co appka robiła, gdy była schowana — porównaj z Ustawieniami → Bateria.</Text>
        <View style={s.chips}>
          {DAYS.map((l, i) => (
            <TouchableOpacity key={l} style={[s.chip, day === i && s.chipOn]} onPress={() => { haptic.select(); setDay(i); }} activeOpacity={0.75}>
              <Text style={[s.chipTxt, day === i && s.chipTxtOn]}>{l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    }>
      {rows.map(([k, v]) => (
        <View key={k} style={s.row}>
          <Text style={s.k}>{k}</Text>
          <Text style={s.v}>{v}</Text>
        </View>
      ))}
      {sum.steps.length > 0 && (
        <>
          <Text style={s.label}>Kroki odświeżania w tle (łącznie)</Text>
          {sum.steps.map((x) => (
            <View key={x.label} style={s.row}>
              <Text style={s.k}>{x.label}</Text>
              <Text style={s.v}>{x.n}× · {dur(x.ms)}</Text>
            </View>
          ))}
        </>
      )}
      <View style={s.actions}>
        <TouchableOpacity style={s.btn} activeOpacity={0.8} onPress={async () => { haptic.tap(); await Clipboard.setStringAsync(report()); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          <Text style={s.btnTxt}>{copied ? 'Skopiowano' : 'Kopiuj raport'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.btn, s.btnGhost]} activeOpacity={0.8} onPress={async () => { haptic.tap(); await clearBgLog(); setLog([]); }}>
          <Text style={[s.btnTxt, s.btnGhostTxt]}>Wyczyść</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.label}>Zdarzenia ({entries.length})</Text>
      {entries.length === 0 && <Text style={s.empty}>Brak zapisów tego dnia — rejestr zbiera od tej wersji.</Text>}
      {entries.slice(0, 200).map((e, i) => (
        <View key={`${e.t}_${i}`} style={s.ev}>
          <Text style={s.evTime}>{hm(e.t)}</Text>
          <Text style={s.evKind}>{KIND_LABEL[e.k]}</Text>
          <Text style={s.evTxt} numberOfLines={1}>{e.l}{e.ms != null ? ` · ${dur(e.ms)}` : ''}{e.b != null ? ` · ${e.b}%` : ''}</Text>
        </View>
      ))}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  chips: { flexDirection: 'row', gap: spacing[2], paddingVertical: spacing[2] },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.bg.elevated },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3], paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.ui.line },
  k: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  v: { flexShrink: 1, textAlign: 'right', fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  label: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: spacing[4], marginBottom: spacing[1] },
  actions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  btn: { flex: 1, height: 42, borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  btnGhost: { backgroundColor: c.bg.elevated },
  btnGhostTxt: { color: c.text.secondary },
  empty: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[2] },
  ev: { flexDirection: 'row', gap: 8, paddingVertical: 5 },
  evTime: { width: 40, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  evKind: { width: 58, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  evTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
}));
