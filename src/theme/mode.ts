import { Appearance, Platform } from 'react-native';

// Motyw (2026-12-13, NEXT_STEPS pkt 14 — jasny motyw). Kolory w appce są stałymi liczonymi przy starcie
// (`colors`, `C`, `T`, `themedStyles` cache), więc wybór musi być znany SYNCHRONICZNIE zanim załadują się moduły
// z kolorami: zapis w małym pliku (native, expo-file-system `File.textSync`) albo localStorage (web). Zmiana motywu
// = zapis + restart appki (Ustawienia → Aplikacja → Motyw). „Systemowy” wymaga APK z userInterfaceStyle=automatic.
/** Dodatkowe motywy na bazie ciemnego (theme/skins.ts). */
export type Skin = 'galaxy' | 'candy' | 'kitty' | 'clouds';
export const SKINS: readonly Skin[] = ['galaxy', 'candy', 'kitty', 'clouds'];
/** Motywy na bazie jasnego (reszta: ciemnego). */
const LIGHT_SKINS: readonly ThemePref[] = ['candy', 'kitty'];
export type ThemePref = 'dark' | 'light' | 'system' | Skin;
export type ThemeMode = 'dark' | 'light';

const KEY = 'theme-pref';
const FILE = 'theme-pref.txt';

function fileHandle(): { textSync(): string; write(s: string): void; exists: boolean; create?: () => void } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File, Paths } = require('expo-file-system');
    return new File(Paths.document, FILE);
  } catch {
    return null;
  }
}

export function readThemePref(): ThemePref {
  try {
    let v: string | null = null;
    if (Platform.OS === 'web') v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    else { const f = fileHandle(); if (f?.exists) v = f.textSync().trim(); }
    return v === 'light' || v === 'system' || SKINS.includes(v as Skin) ? (v as ThemePref) : 'dark';
  } catch {
    return 'dark';
  }
}

export function writeThemePref(p: ThemePref): void {
  try {
    if (Platform.OS === 'web') { localStorage.setItem(KEY, p); return; }
    const f = fileHandle(); if (!f) return;
    if (!f.exists) f.create?.();
    f.write(p);
  } catch {
    // brak zapisu = zostaje poprzedni motyw
  }
}

export function resolveMode(p: ThemePref): ThemeMode {
  if (p === 'system') return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  return p === 'light' || LIGHT_SKINS.includes(p) ? 'light' : 'dark';
}

/** Motyw tej sesji appki — ustalony raz przy starcie. */
export const THEME_PREF: ThemePref = readThemePref();
export const SKIN: Skin | null = SKINS.find((x) => x === THEME_PREF) ?? null;
export const MODE: ThemeMode = resolveMode(THEME_PREF);
export const isLight = MODE === 'light';
