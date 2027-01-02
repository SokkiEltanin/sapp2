import { openScreen } from '@/services/nav';
import { Tabs, router } from 'expo-router';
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
  // Komputer, szerokie okno → zakładki jako kolumny obok siebie (src/ui/DesktopTabs.tsx).
  const { width } = useWindowDimensions();
  const desk = Platform.OS === 'web' ? desktopLayout(width) : null;
  if (desk) return <DesktopTabs layout={desk} />;
  return (
    <Tabs
      tabBar={(p) => <NavBar {...p} onSettingsPress={() => openScreen('/settings')} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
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
  );
}
