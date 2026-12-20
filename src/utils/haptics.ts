import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Faza 2.6 (2026-11-01) — port z sapp 1:1, uproszczony: sapp miał `appSettings.ts`
// (duży, ogólny store ustawień) — sapp2 nie ma takiego pliku, więc stan "wibracje
// włączone?" jest tu lokalnym, cache'owanym AsyncStorage-flagiem (ten sam wzorzec co
// dawny `ownName.ts`: wczytane raz przy starcie, potem czysta synchroniczna funkcja bez
// await w gorącej ścieżce — haptyka musi odpalać się NATYCHMIAST przy tapie, nie po
// odczycie z dysku).
//
// JEDEN globalny przełącznik w Ustawieniach (ARCHITECTURE.md §Ogólne, ustalone
// 2026-10-26: "NIE per-ekran — jeśli jakiś ekran okaże się zbyt »wibrujący«,
// wyciszamy to w kodzie tego ekranu, nie dodajemy osobnego przełącznika w UI").
const KEY = 'haptics_enabled_v1';
let enabled = true; // domyślnie włączone, jak w sapp

export function isHapticsEnabled(): boolean {
  return enabled;
}

export async function setHapticsEnabled(v: boolean): Promise<void> {
  enabled = v;
  try { await AsyncStorage.setItem(KEY, v ? '1' : '0'); } catch {}
}

export async function loadHapticsEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    enabled = raw === null ? true : raw === '1';
  } catch { enabled = true; }
  return enabled;
}

// Siła (2026-11-15, user: "poddodawaj wibracje... bardziej większe uczucie
// haptyczne"). Na Androidzie `Light` z expo-haptics jest ledwo wyczuwalny, więc
// domyślnie 'medium' = tap jako Medium. Zmiana w Ustawieniach → Ogólne.
export type HapticStrength = 'light' | 'medium' | 'strong';
const SKEY = 'haptics_strength_v1';
let strength: HapticStrength = 'medium';
export const HAPTIC_STRENGTH_LABEL: Record<HapticStrength, string> = { light: 'lekka', medium: 'średnia', strong: 'mocna' };
export const getHapticStrength = () => strength;
export async function setHapticStrength(v: HapticStrength): Promise<void> {
  strength = v;
  try { await AsyncStorage.setItem(SKEY, v); } catch {}
}
export async function loadHapticStrength(): Promise<HapticStrength> {
  try {
    const raw = await AsyncStorage.getItem(SKEY);
    if (raw === 'light' || raw === 'medium' || raw === 'strong') strength = raw;
  } catch {}
  return strength;
}

const ok = () => enabled;
const I = Haptics.ImpactFeedbackStyle;
const TAP: Record<HapticStrength, Haptics.ImpactFeedbackStyle> = { light: I.Light, medium: I.Medium, strong: I.Heavy };
const MEDIUM: Record<HapticStrength, Haptics.ImpactFeedbackStyle> = { light: I.Medium, medium: I.Heavy, strong: I.Heavy };

// Bez dubla (2026-11-29, user: "posprawdzaj wibracje w wielu miejscach"): przycisk i funkcja, którą woła, mogą
// oba wołać haptic — drugi `tap` w ciągu 90 ms jest pomijany, więc można dopisywać `haptic.tap()` bez obaw.
let lastAt = 0;
const fresh = () => { const now = Date.now(); const ok2 = now - lastAt > 90; lastAt = now; return ok2; };
const mark = () => { lastAt = Date.now(); return true; };

// Wzorce systemowe Androida (2026-12-06, user: "Samsung ma naprawdę wiele paternów, szkoda ich nie
// wykorzystać, żeby przyciski nie były puste"). `performAndroidHapticsAsync` = performHapticFeedback
// widoku — One UI gra pod te stałe własne, dopracowane wzorce (krótki klik przełącznika, tyknięcie
// zegara, podwójne potwierdzenie), zamiast surowego buzzu Vibratora. Działa z OTA (moduł natywny już
// jest w APK). Uwaga: podlega systemowemu "Wibracje przy dotyku" — gdy wyłączone, te nic nie robią;
// `tap` (przyciski) zostaje na Vibratorze z siłą z Ustawień, żeby zawsze był czuć. Starsze Androidy
// bez danej stałej → fallback na zwykłą wibrację expo-haptics.
const A = Haptics.AndroidHaptics;
const sys = (t: Haptics.AndroidHaptics, fallback: () => Promise<void>) =>
  Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(t).catch(fallback) : fallback();

// Inne niż Samsung (2026-12-20, user: „u mojej dziewczyny wibracje nie działają, u mnie super”): expo-haptics gra
// krótkie fale z amplitudą 30–70/255 — na słabszych silniczkach (Xiaomi i in.) nieczuć, a wzorce systemowe
// (performHapticFeedback) MIUI wycina przy wyłączonych „Wibracjach przy dotyku”. Tam: zwykła wibracja o domyślnej
// sile silniczka (RN Vibration, VIBRATE w app.json), długość wg siły z Ustawień. Samsung bez zmian.
const maker = String((Platform.constants as { Manufacturer?: string; Brand?: string } | undefined)?.Manufacturer ?? (Platform.constants as { Brand?: string } | undefined)?.Brand ?? '').toLowerCase();
export const plainVibration = Platform.OS === 'android' && !maker.includes('samsung');
const MS: Record<HapticStrength, number> = { light: 12, medium: 20, strong: 32 };
const buzz = (p: number | number[]) => { try { Vibration.vibrate(p); } catch {} return Promise.resolve(); };
const plain = {
  tap: () => ok() && fresh() && buzz(MS[strength]),
  tick: () => ok() && mark() && buzz(10),
  fineTick: () => false as const, // gęste ząbki: krótkie buzzy zlewają się w brzęczenie
  select: () => ok() && fresh() && buzz(MS[strength]),
  toggle: (on: boolean) => ok() && fresh() && buzz(on ? MS[strength] + 8 : MS[strength]),
  key: () => ok() && fresh() && buzz(MS[strength]),
  longPress: () => ok() && mark() && buzz(MS[strength] + 20),
  dragStart: () => ok() && mark() && buzz(MS[strength] + 10),
  gestureEnd: () => ok() && mark() && buzz(12),
  medium: () => ok() && mark() && buzz(MS[strength] + 15),
  success: () => ok() && mark() && buzz([0, MS[strength], 70, MS[strength]]),
  error: () => ok() && mark() && buzz([0, 35, 60, 35, 60, 35]),
  warn: () => ok() && mark() && buzz([0, 30, 80, 30]),
};

const rich = {
  /** Zwykły przycisk — Vibrator z siłą z Ustawień (zawsze wyczuwalny). */
  tap: () => ok() && fresh() && Haptics.impactAsync(TAP[strength]),
  /** Ząbek kółka/wykresu/suwaka — tyknięcie zegara (jak przy ustawianiu budzika). */
  tick: () => ok() && mark() && sys(A.Clock_Tick, Haptics.selectionAsync),
  /** Bardzo gęste ząbki (np. szybkie przewijanie liczby) — najlżejsze, system może je pominąć. */
  fineTick: () => ok() && mark() && sys(A.Segment_Frequent_Tick, Haptics.selectionAsync),
  /** Wybór jednej z opcji (chip, segment, zakładka, pigułka). */
  select: () => ok() && fresh() && sys(A.Segment_Tick, () => Haptics.impactAsync(TAP[strength])),
  /** Przełącznik / checkbox — inny klik dla włączenia i wyłączenia. */
  toggle: (on: boolean) => ok() && fresh() && sys(on ? A.Toggle_On : A.Toggle_Off, () => Haptics.impactAsync(on ? MEDIUM[strength] : TAP[strength])),
  /** Klawisz / dodanie pozycji / krok w formularzu — krótki "klawiaturowy" klik. */
  key: () => ok() && fresh() && sys(A.Keyboard_Tap, () => Haptics.impactAsync(TAP[strength])),
  /** Przytrzymanie, które coś robi (menu, usuń tag, przeciągnij). */
  longPress: () => ok() && mark() && sys(A.Long_Press, () => Haptics.impactAsync(MEDIUM[strength])),
  /** Złapanie elementu do przeciągania / koniec gestu. */
  dragStart: () => ok() && mark() && sys(A.Drag_Start, () => Haptics.impactAsync(MEDIUM[strength])),
  gestureEnd: () => ok() && mark() && sys(A.Gesture_End, Haptics.selectionAsync),
  medium: () => ok() && mark() && Haptics.impactAsync(MEDIUM[strength]),
  /** Zapisano / gotowe — systemowe "potwierdzenie". */
  success: () => ok() && mark() && sys(A.Confirm, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Nie da się / błąd — systemowe "odrzucenie". */
  error: () => ok() && mark() && sys(A.Reject, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  warn: () => ok() && mark() && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

export const haptic: typeof rich = plainVibration ? plain : rich;
