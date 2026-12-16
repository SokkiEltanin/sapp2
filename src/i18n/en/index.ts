import type { Dict } from '../translate';
import { WORDS } from './words';
import { COMMON } from './common';

// Słowniki angielskie (2026-12-16) — po jednym pliku na obszar appki; klucz = dokładny polski tekst z kodu.
export const EN: Dict = { ...COMMON };
export const EN_WORDS: Dict = WORDS;
