import { router } from 'expo-router';
import { Platform } from 'react-native';
import { haptic } from '@/utils/haptics';

// Bezpieczne "wstecz" (2026-11-14, user: "posprawdzaj ekrany jak cofam"): gdy ekran
// otwarto bez historii (link z widgetu, odświeżenie strony na komputerze), zwykłe
// router.back() nie ma dokąd wrócić i nic się nie dzieje — wtedy Dashboard.
export function goBack(): void {
  haptic.tap();
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

type TabPath = '/' | '/finances' | '/tasks' | '/daily';
/**
 * Zakładka z dowolnego ekranu (2026-12-27). `navigate` spoza zakładek dokładało na stos DRUGI komplet zakładek —
 * po czterech wynikach szukania appka liczyła wszystko pięć razy. `dismissTo` wraca do istniejącego.
 */
export function openTab(pathname: TabPath, params?: Record<string, string>): void {
  const to = (params ? { pathname, params } : pathname) as any;
  if (router.canDismiss()) router.dismissTo(to);
  else router.navigate(to);
}

/** Parametr obsłużony → znika; na komputerze także z adresu (F5 otwierało zamknięte okno od nowa). */
export function clearParams(...keys: string[]): void {
  router.setParams(Object.fromEntries(keys.map((k) => [k, undefined])) as any);
  if (Platform.OS === 'web' && typeof window !== 'undefined') setTimeout(() => window.history.replaceState(window.history.state, '', window.location.pathname), 50);
}
