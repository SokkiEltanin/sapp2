import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronUp, ChevronDown, Eye, EyeOff, RotateCcw } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Segmented from '@/components/design/Segmented';
import { partOf, useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { LAYOUTS, cleanPart, defaultPart, type LayoutScreen } from '@/utils/dashboardLayout';
import { haptic } from '@/utils/haptics';
import { useModulesStore } from '@/store/modulesStore';

// Układ ekranów (Start 2026-11-14, Daily i Finanse 2026-12-31): kolejność rzędów (strzałki) i ukrywanie (oko).
export default function DashboardLayoutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const [screen, setScreen] = useState<LayoutScreen>('start');
  const st = useDashboardLayoutStore();
  const { order, hidden } = cleanPart(screen, partOf(st, screen));
  const def = defaultPart(screen);
  // Spójnie z Modułami (2026-12-12): nazwa rzędu bez wyłączonych części, a rząd bez żadnej włączonej — „moduł wyłączony”.
  const mods = useModulesStore((m) => m.on) as Record<string, boolean>;
  const on = (k: string) => mods[k] !== false;
  const day = ([['watch', 'kroki'], ['mood', 'humor'], ['body', 'ciało']] as const).filter(([k]) => on(k)).map(([, t]) => t);
  const dayName = [day.slice(0, -1).join(', '), day[day.length - 1]].filter(Boolean).join(' i ');
  const label = (id: string, l: string) => (screen === 'start'
    ? id === 'note' && !on('vehicles') ? 'Odliczanie' : id === 'factWeather' && !on('watch') ? 'Bateria i pogoda' : id === 'top' && !on('insights') ? 'Następny event' : l
    : id === 'fact' && !on('facts') ? 'Notatka' : id === 'work' && !on('work') ? 'Opłaty'
      : id === 'day' && dayName ? dayName[0].toUpperCase() + dayName.slice(1) : l);
  const modOffFor = (id: string) => (screen === 'start' && id === 'screen' && !on('screenTime'))
    || (screen === 'daily' && ((id === 'sleep' && !on('watch')) || (id === 'day' && !on('watch') && !on('mood') && !on('body'))));
  const changed = hidden.slice().sort().join() !== def.hidden.slice().sort().join() || order.join() !== def.order.join();

  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={
      <View style={s.head}>
        <Text style={s.title}>Układ ekranów</Text>
        <Segmented activeKey={screen} onChange={(k) => setScreen(k as LayoutScreen)} options={(['start', 'daily', 'fin'] as const).map((k) => ({ key: k, label: LAYOUTS[k].title }))} />
      </View>
    }>
      {order.map((id, i) => {
        const meta = LAYOUTS[screen].sections.find((x) => x.id === id)!;
        const modOff = modOffFor(id);
        const off = hidden.includes(id) || modOff;
        const name = label(id, meta.label);
        return (
          <View key={id} style={[s.row, off && s.rowOff]}>
            <View style={s.main}>
              <Text style={s.label}>{name}</Text>
              {(off || meta.fixed) && <Text style={s.hint} numberOfLines={1}>{modOff ? 'moduł wyłączony' : off ? 'ukryty' : meta.hint}</Text>}
            </View>
            <TouchableOpacity style={s.btn} onPress={() => { haptic.tap(); st.move(id, -1, screen); }} disabled={i === 0} accessibilityLabel={`${name}: wyżej`}>
              <ChevronUp size={18} color={i === 0 ? colors.ui.dim : colors.text.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={s.btn} onPress={() => { haptic.tap(); st.move(id, 1, screen); }} disabled={i === order.length - 1} accessibilityLabel={`${name}: niżej`}>
              <ChevronDown size={18} color={i === order.length - 1 ? colors.ui.dim : colors.text.primary} />
            </TouchableOpacity>
            {meta.fixed ? <View style={[s.btn, s.none]} /> : (
              <TouchableOpacity style={[s.btn, !off && s.btnOn]} onPress={() => { haptic.toggle(off); st.toggle(id, screen); }} disabled={modOff} accessibilityLabel={`${name}: ${off ? 'pokaż' : 'ukryj'}`}>
                {off ? <EyeOff size={16} color={colors.text.muted} /> : <Eye size={16} color={colors.bg.primary} />}
              </TouchableOpacity>
            )}
          </View>
        );
      })}
      {changed && (
        <TouchableOpacity style={s.reset} onPress={() => { haptic.tap(); st.reset(screen); }}>
          <RotateCcw size={13} color={colors.text.muted} />
          <Text style={s.resetLabel}>Przywróć domyślny</Text>
        </TouchableOpacity>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { gap: spacing[3], paddingBottom: spacing[3] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 60, paddingLeft: spacing[4], paddingRight: spacing[2], marginBottom: 6, borderRadius: radius.lg, backgroundColor: c.ui.in },
  rowOff: { opacity: 0.55 },
  main: { flex: 1, minWidth: 0 },
  label: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  btn: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.ui.in2, alignItems: 'center', justifyContent: 'center' },
  btnOn: { backgroundColor: c.text.bright },
  none: { backgroundColor: 'transparent' },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center', marginTop: spacing[2], minHeight: 44, paddingHorizontal: spacing[3] },
  resetLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));
