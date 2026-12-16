// Bez importu react-native (czyta go też plural.ts w testach): web = jest localStorage.
const isWeb = () => typeof window !== 'undefined' && typeof (window as any).localStorage !== 'undefined' && typeof document !== 'undefined';

// Język appki (2026-12-16, wersja angielska). Jak motyw (theme/mode.ts): wybór znany SYNCHRONICZNIE przy starcie
// (mały plik na telefonie / localStorage w webie), zmiana = zapis + restart appki. Domyślnie polski — appka
// powstała po polsku i obecni użytkownicy nie mogą się obudzić z angielskim; „jak system” do wyboru.
export type LangPref = 'pl' | 'en' | 'system';
export type Lang = 'pl' | 'en';

const KEY = 'lang-pref';
const FILE = 'lang-pref.txt';

function fileHandle(): { textSync(): string; write(s: string): void; exists: boolean; create?: () => void } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File, Paths } = require('expo-file-system');
    return new File(Paths.document, FILE);
  } catch {
    return null;
  }
}

export function readLangPref(): LangPref {
  try {
    let v: string | null = null;
    if (isWeb()) v = localStorage.getItem(KEY);
    else if (typeof jest === 'undefined') { const f = fileHandle(); if (f?.exists) v = f.textSync().trim(); }
    return v === 'en' || v === 'system' ? v : 'pl';
  } catch {
    return 'pl';
  }
}

export function writeLangPref(p: LangPref): void {
  try {
    if (isWeb()) { localStorage.setItem(KEY, p); return; }
    const f = fileHandle(); if (!f) return;
    if (!f.exists) f.create?.();
    f.write(p);
  } catch {
    // brak zapisu = zostaje poprzedni język
  }
}

export function systemLang(): Lang {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    return loc.toLowerCase().startsWith('pl') ? 'pl' : 'en';
  } catch {
    return 'pl';
  }
}

export function resolveLang(p: LangPref): Lang {
  return p === 'system' ? systemLang() : p;
}

/** Język tej sesji appki — ustalony raz przy starcie. */
export const LANG_PREF: LangPref = readLangPref();
export const LANG: Lang = resolveLang(LANG_PREF);
export const isEn = LANG === 'en';
/** Locale do toLocale*String — daty po angielsku, liczby dalej jak w Polsce (złotówki). */
export const DATE_LOCALE = isEn ? 'en-GB' : 'pl-PL';
