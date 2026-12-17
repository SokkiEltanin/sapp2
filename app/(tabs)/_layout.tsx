import { Tabs, router, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useMemo, useRef } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useAnimStore } from '@/store/animStore';
import { swipeLocked } from '@/utils/swipeLock';
import { haptic } from '@/utils/haptics';
import { NavBar } from '@/ui/NavBar';
import { colors } from '@/theme/colors';
import { Platform, useWindowDimensions } from 'react-native';
import { DesktopTabs } from '@/ui/DesktopTabs';
import { desktopLayout } from '@/utils/desktopColumns';

// Faza 3.9 (design/rn kit) — dolny pasek podmieniony na NavBar z kitu (1:1 z makietą:
// kwadrat ustawień osobno + grupa 4 ikon), Tabs bez pagera/swipe (`animation: 'none'`,
// jak poprzednio) renderuje go sam przez `tabBar`, więc nie trzeba już ręcznie liczyć
// aktywnej trasy z `usePathname()` jak stary TabBar.tsx robił — expo-router/
// `@react-navigation` dają to przez `state` w `BottomTabBarProps`.
export default function TabsLayout() {
  const nav = useAnimStore((st) => st.nav);
  // Komputer, szerokie okno → zakładki jako kolumny obok siebie (src/ui/DesktopTabs.tsx).
  const { width } = useWindowDimensions();
  const desk = Platform.OS === 'web' ? desktopLayout(width) : null;
  if (desk) return <DesktopTabs layout={desk} />;
  return (
    <SwipeTabs>
    <Tabs
      tabBar={(p) => <NavBar {...p} onSettingsPress={() => router.push('/settings' as any)} />}
      screenOptions={{
        headerShown: false,
        // Z gestem (Ustawienia → Nawigacja) zakładki przesuwają się w bok; bez — natychmiast, jak dawniej.
        animation: nav === 'swipe' ? 'shift' : 'none',
        // Wydajność (2026-11-13, user: "wchodzę w finanse... wszystko się odświeża
        // i lekko laguje"): niewidoczne zakładki są zamrożone — zmiana w store
        // (np. nowy wydatek) nie przelicza Dashboardu/Daily/Zadań w tle; zakładka
        // renderuje się raz, z aktualnym stanem, dopiero gdy na nią wejdziesz.
        freezeOnBlur: true,
        sceneStyle: { backgroundColor: colors.bg.primary },
      }}
    >
      {/* Kolejność jawna (bez tego expo-router rejestruje trasy w kolejności
          wczytywania plików, nie alfabetycznej ani wg designu) — ma być
          Dashboard/Daily/Finanse/Zadania, 1:1 z makietą. */}
      <Tabs.Screen name="index" />
      <Tabs.Screen name="daily" />
      <Tabs.Screen name="finances" />
      <Tabs.Screen name="tasks" />
    </Tabs>
    </SwipeTabs>
  );
}

// Gest zmiany zakładki (2026-12-17, Ustawienia → Nawigacja → „pasek + gest”). Ręczna aktywacja: rusza
// dopiero przy wyraźnie poziomym ruchu (żeby nie psuć przewijania w pionie), a gdy dotyk zaczął się na
// elemencie z własnym poziomym gestem (utils/swipeLock.ts — auto, suwaki, poziome listy) — odpada od razu.
const ORDER = ['/', '/daily', '/finances', '/tasks'] as const;

function SwipeTabs({ children }: { children: React.ReactNode }) {
  const nav = useAnimStore((st) => st.nav);
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const start = useRef({ x: 0, y: 0 });
  const gesture = useMemo(() => Gesture.Pan()
    .enabled(nav === 'swipe')
    .manualActivation(true)
    .runOnJS(true)
    .onTouchesDown((e) => { const t = e.allTouches[0]; if (t) start.current = { x: t.absoluteX, y: t.absoluteY }; })
    .onTouchesMove((e, st) => {
      const t = e.allTouches[0];
      if (!t || e.numberOfTouches > 1 || swipeLocked()) { st.fail(); return; }
      const dx = t.absoluteX - start.current.x, dy = t.absoluteY - start.current.y;
      if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) st.fail();
      else if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 2) st.activate();
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) < 70 && Math.abs(e.velocityX) < 500) return;
      const i = ORDER.indexOf(pathRef.current as (typeof ORDER)[number]);
      if (i < 0) return;
      const next = ORDER[i + (e.translationX < 0 ? 1 : -1)];
      if (!next) return;
      haptic.select();
      router.navigate(next as never);
    }), [nav]);
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ flex: 1 }} collapsable={false}>{children}</View>
    </GestureDetector>
  );
}
