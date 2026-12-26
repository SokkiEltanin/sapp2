import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Settings, LayoutGrid, Activity, CreditCard, CalendarDays, Search, LucideIcon } from 'lucide-react-native';
import { router } from 'expo-router';
import { haptic } from '@/utils/haptics';
import { C, R } from './theme';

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
const TAB_LABEL: Record<string, string> = { index: 'Dashboard', daily: 'Daily', finances: 'Finanse', tasks: 'Zadania' };

export function NavBar({ state, navigation, onSettingsPress }: BottomTabBarProps & { onSettingsPress: () => void }) {
  const insets = useSafeAreaInsets();
  const active = state.routes[state.index]?.name;
  const go = (name: string) => {
    haptic.tap();
    if (name !== active) navigation.navigate(name as never);
  };
  const main = state.routes.filter((r) => r.name !== SETTINGS);

  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {/* Rzadko używane po LEWEJ (2026-12-17, user: „wyszukiwarka i ustawienia niech będą po
          lewej… reszta na prawo, żeby zakładki były pod kciukiem”). */}
      <View style={st.side}>
        <Pressable onPress={() => { haptic.tap(); onSettingsPress(); }} style={st.sideBtn} accessibilityLabel="Ustawienia">
          <Settings size={19} strokeWidth={2} color={C.mut} />
        </Pressable>
        {/* Szukaj w całej appce (2026-11-14) — akcja, nie zakładka. */}
        <Pressable onPress={() => { haptic.tap(); router.push('/search' as any); }} style={st.sideBtn} accessibilityLabel="Szukaj w appce">
          <Search size={18} strokeWidth={2.2} color={C.mut} />
        </Pressable>
      </View>
      <View style={st.group}>
        {main.map((r) => {
          const Icon = ICONS[r.name] ?? LayoutGrid;
          const on = r.name === active;
          return (
            <Pressable key={r.key} onPress={() => go(r.name)} style={[st.btn, on && st.on]}
              accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={TAB_LABEL[r.name] ?? r.name}>
              <Icon size={20} strokeWidth={2.2} color={on ? C.inv : C.mut} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 6, backgroundColor: C.bg },
  side: { height: 62, flexDirection: 'row', gap: 2, padding: 5, borderRadius: R.tile, backgroundColor: C.tile },
  sideBtn: { width: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  group: { flex: 1, height: 62, flexDirection: 'row', gap: 4, padding: 5, borderRadius: R.tile, backgroundColor: C.tile },
  btn: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: C.txt },
});
