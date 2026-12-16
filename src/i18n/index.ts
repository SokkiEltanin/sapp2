import { isEn } from './lang';
import { makeTranslator } from './translate';
import { EN, EN_WORDS } from './en';

// Wejście tłumaczeń (2026-12-16). Po polsku `tr` zwraca tekst bez zmian (zero kosztu); po angielsku słownik
// budowany leniwie przy pierwszym użyciu. Wzorzec i zasady: ARCHITECTURE „Wersja angielska”.
let translator: ((s: string) => string) | null = null;

export function tr(s: string): string {
  if (!isEn || typeof s !== 'string') return s;
  if (!translator) translator = makeTranslator(EN, EN_WORDS).tr;
  return translator(s);
}

// Powiadomienia (notifee) też po angielsku — podmiana raz, tylko na telefonie.
if (isEn && typeof document === 'undefined') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { require('./notifee').patchNotifee(tr); } catch { /* brak modułu */ }
}

export { isEn, LANG, LANG_PREF, DATE_LOCALE, writeLangPref, type LangPref } from './lang';
