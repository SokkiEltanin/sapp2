import type { Dict } from '../translate';
import { WORDS } from './words';
import { COMMON } from './common';
import { SETTINGS } from './settings';
import { MAIN } from './main';
import { SETTINGS_SHEETS } from './settingsSheets';

// Słowniki angielskie (2026-12-16) — po jednym pliku na obszar appki; klucz = dokładny polski tekst z kodu.
export const EN: Dict = { ...COMMON, ...MAIN, ...SETTINGS, ...SETTINGS_SHEETS };
export const EN_WORDS: Dict = WORDS;
