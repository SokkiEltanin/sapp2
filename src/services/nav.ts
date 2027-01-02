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

/** Nawigator główny (app/_layout.tsx): tylko on wie, co leży na stosie pod spodem. */
export const rootNav: { ref: { getRootState?: () => any } | null } = { ref: null };
/** Nazwy ekranów na głównym stosie od spodu; `(tabs)` = zakładki. Pusta lista = jeszcze nie wiadomo. */
export function stackNames(): string[] {
  let st: any;
  try { st = rootNav.ref?.getRootState?.(); } catch { return []; }
  while (st?.routes?.length === 1 && st.routes[0].name === '__root') st = st.routes[0].state;
  return (st?.routes ?? []).map((r: { name: string }) => r.name);
}

/**
 * Ekran spoza zakładek (2027-01-02). `push` zawsze dokłada nowy, więc drugie powiadomienie o opłacie albo Ustawienia
 * otwarte z Przewodnika zostawiały na stosie kopie. Jest na wierzchu → tylko parametry, leży niżej → powrót do niego.
 */
export function openScreen(to: string | { pathname: string; params?: Record<string, string> }): void {
  const path = typeof to === 'string' ? to : to.pathname, name = path.split('?')[0].replace(/^\//, '');
  const names = stackNames(), top = names[names.length - 1];
  if (!path.includes('?') && top === name) { if (typeof to !== 'string' && to.params) router.setParams(to.params as any); }
  else if (names.includes(name)) router.dismissTo(to as any);
  else router.push(to as any);
}

type TabPath = '/' | '/finances' | '/tasks' | '/daily';
/**
 * Zakładka z dowolnego ekranu (2026-12-27). `navigate` spoza zakładek dokładało na stos DRUGI komplet zakładek —
 * po czterech wynikach szukania appka liczyła wszystko pięć razy. `dismissTo` wraca do istniejącego, a gdy zakładki są już na
 * wierzchu, zwykłe `navigate`: `dismissTo` trafia wtedy do samych zakładek, które go nie znają, i nic się nie dzieje (2027-01-02).
 */
export function openTab(pathname: TabPath, params?: Record<string, string>): void {
  const to = (params ? { pathname, params } : pathname) as any;
  const names = stackNames();
  if (names[names.length - 1] !== '(tabs)' && router.canDismiss()) router.dismissTo(to);
  else router.navigate(to);
}

/** Parametr obsłużony → znika; na komputerze także z adresu (F5 otwierało zamknięte okno od nowa). */
export function clearParams(...keys: string[]): void {
  router.setParams(Object.fromEntries(keys.map((k) => [k, undefined])) as any);
  if (Platform.OS === 'web' && typeof window !== 'undefined') setTimeout(() => window.history.replaceState(window.history.state, '', window.location.pathname), 50);
}
