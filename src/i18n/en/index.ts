import type { Dict } from '../translate';
import { WORDS } from './words';
import { COMMON } from './common';
import { SETTINGS } from './settings';
import { MAIN } from './main';
import { MISC, NOTIFY } from './misc';
import { FACT_VIZ } from './factViz';
import { WORK_NOTES } from './workNotes';
import { DAILY } from './daily';
import { MONTH_CARDS } from './monthCards';
import { VEHICLES } from './vehicles';
import { FINANCES } from './finances';
import { DASH_TASKS } from './dashTasks';
import { SETTINGS_SHEETS } from './settingsSheets';
import { WELLBEING } from './wellbeing';
import { FIXES, FIX_WORDS } from './fixes';

// Słowniki angielskie (2026-12-16) — po jednym pliku na obszar appki; klucz = dokładny polski tekst z kodu.
export const EN: Dict = { ...COMMON, ...MAIN, ...MISC, ...NOTIFY, ...FACT_VIZ, ...WORK_NOTES, ...DAILY, ...MONTH_CARDS, ...VEHICLES, ...FINANCES, ...DASH_TASKS, ...SETTINGS, ...SETTINGS_SHEETS, ...WELLBEING, ...FIXES };
export const EN_WORDS: Dict = { ...WORDS, ...FIX_WORDS };
