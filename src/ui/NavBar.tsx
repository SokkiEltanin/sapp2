import Gloss from '@/components/design/Gloss';
import { openScreen } from '@/services/nav';
import React from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Settings, LayoutGrid, Activity, CreditCard, CalendarDays, Search, Bell, LucideIcon } from 'lucide-react-native';
import { haptic } from '@/utils/haptics';
import { C, R } from './theme';
import FitText from './FitText';
import { useBell } from '@/hooks/useBell';
import { spot } from '@/services/spots';
import { usePopupStore } from '@/store/popupStore';

/**
 * Dolny pasek: po lewej kafel Ustawienia + Szukaj, po prawej (pod kciukiem) grupa 4 zakładek.
 * Użycie (expo-router):  <Tabs tabBar={(p) => <NavBar {...p} />} screenOptions={{ headerShown: false, animation: 'none' }}>
 * Bottom tabs NIE są swipowalne – nie używaj material-top-tabs / PagerView
 * (to one powodują, że krawędzie sąsiednich ekranów wchodzą w kadr).
 *
 * Dopasuj nazwy tras do swoich plików w app/(tabs)/.
 */
const SETTINGS = 'settings';
// Nazwy tras dopasowane do app/(tabs)/*.tsx tej appki (sapp2): index/daily/
// finances/tasks — kit miał "finance" (bez "s"), stąd ta jedna zmiana.
const ICONS: Record<string, LucideIcon> = {
  index: LayoutGrid,
  daily: Activity,
  finances: CreditCard,
  tasks: CalendarDays,
};

// `onSettingsPress` (dopasowanie do app/(tabs)/, jak prosi komentarz w kicie) —
// Ustawienia w tej appce to STACK-route POZA grupą `(tabs)` (app/settings.tsx), nie
// piąta zakładka w tym Tabs navigatorze, więc `navigation.navigate('settings')` w
// obrębie tego navigatora nie miałoby dokąd trafić. Reszta kitu (grid, ikony,
// podświetlenie) zostaje 1:1.
// Podpisy (2026-12-29, user: „czytelne dla nowych”): „Start”, bo „Dashboard” nie mieści się w 46 px.
const TAB_LABEL: Record<string, string> = { index: 'Start', daily: 'Daily', finances: 'Finanse', tasks: 'Zadania' };

export function NavBar({ state, navigation, onSettingsPress }: BottomTabBarProps & { onSettingsPress: () => void }) {
  const insets = useSafeAreaInsets();
  const active = state.routes[state.index]?.name;
  const go = (name: string) => {
    haptic.tap();
    if (name !== active) navigation.navigate(name as never);
  };
  const { width } = useWindowDimensions();
  const bell = useBell();
  // Trzy ikony po lewej: węższe, żeby zakładki pod kciukiem nie zmalały poniżej 44 px (telefon 360).
  const side = [st.sideBtn, bell.on && { width: width < 345 ? 34 : 36 }];
  const labels = usePopupStore((x) => x.navLabels) && width >= 345;
  const main = state.routes.filter((r) => r.name !== SETTINGS);

  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {/* Rzadko używane po LEWEJ (2026-12-17, user: „wyszukiwarka i ustawienia niech będą po
          lewej… reszta na prawo, żeby zakładki były pod kciukiem”). */}
      <View style={st.side} ref={spot('nav-side')} collapsable={false}>
        <Pressable onPress={() => { haptic.tap(); onSettingsPress(); }} style={side} accessibilityLabel="Ustawienia">
          <Settings size={19} strokeWidth={2} color={C.mut} />
        </Pressable>
        {/* Szukaj w całej appce (2026-11-14) — akcja, nie zakładka. */}
        <Pressable onPress={() => { haptic.tap(); openScreen('/search'); }} style={side} accessibilityLabel="Szukaj w appce">
          <Search size={18} strokeWidth={2.2} color={C.mut} />
        </Pressable>
        {bell.on && (
          <Pressable onPress={bell.open} style={side} accessibilityLabel={bell.news ? 'Ostatnie 24 godziny, jest coś nowego' : 'Ostatnie 24 godziny'}>
            <Bell size={18} strokeWidth={2.2} color={bell.news ? C.txt : C.mut} />
            {bell.news && <View style={st.dot} />}
          </Pressable>
        )}
      </View>
      <View style={st.group} ref={spot('nav-tabs')} collapsable={false}>
        {main.map((r) => {
          const Icon = ICONS[r.name] ?? LayoutGrid;
          const on = r.name === active;
          return (
            <Pressable key={r.key} onPress={() => go(r.name)} style={[st.btn, on && st.on]}
              accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={TAB_LABEL[r.name] ?? r.name}>
              {on && <Gloss radius={13} />}
              {/* Własna warstwa: w przeglądarce gradient (absolute) zakrywał ikonę. */}
              <View style={st.icon}><Icon size={labels ? 19 : 20} strokeWidth={2.2} color={on ? C.hotTxt : C.mut} /></View>
              {labels && <FitText style={[st.lab, on && { color: C.hotTxt }]} minimumFontScale={0.85} allowFontScaling={false}>{TAB_LABEL[r.name] ?? r.name}</FitText>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 6, backgroundColor: C.screen },
  side: { height: 62, flexDirection: 'row', gap: 2, padding: 5, borderRadius: R.tile, backgroundColor: C.tile },
  sideBtn: { width: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 14, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: C.txt },
  group: { flex: 1, height: 62, flexDirection: 'row', gap: 2, padding: 5, borderRadius: R.tile, backgroundColor: C.tile },
  btn: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 3 },
  lab: { maxWidth: '100%', paddingHorizontal: 2, fontSize: 11, fontFamily: 'Inter_600SemiBold', color: C.mut, letterSpacing: -0.3 },
  icon: { position: 'relative', zIndex: 1 },
  on: { backgroundColor: C.hot },
});
