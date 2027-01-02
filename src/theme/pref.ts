// Zapis wyboru motywu (2027-01-02): czyste funkcje, bez react-native; czyta i zapisuje theme/mode.ts.
export type ThemeMode = 'dark' | 'light';
/** Dodatkowe motywy (theme/skins.ts). Galaktyka jest tylko ciemna, cute mają wariant jasny i ciemny (2027-01-02). */
export type Skin = 'galaxy' | 'candy' | 'kitty' | 'clouds';
export type CuteSkin = Exclude<Skin, 'galaxy'>;
export type Tone = 'light' | 'dark' | 'system';
export const SKINS: readonly Skin[] = ['galaxy', 'candy', 'kitty', 'clouds'];
/** Wariant z samej nazwy motywu („candy”), jak przed dodaniem wariantów. */
const NATURAL: Record<Skin, ThemeMode> = { galaxy: 'dark', candy: 'light', kitty: 'light', clouds: 'dark' };
export type BaseTheme = 'dark' | 'light' | 'system' | Skin;
/** Zapisany wybór: sam motyw albo motyw cute z wariantem („kitty-dark”). */
export type ThemePref = BaseTheme | `${CuteSkin}-${Tone}`;

/** Motyw i wariant z zapisu; wariant mają tylko motywy cute. */
export function splitPref(p: ThemePref): { theme: BaseTheme; tone: Tone | null } {
  const [theme, tone] = p.split('-') as [BaseTheme, Tone | undefined];
  return { theme, tone: isCute(theme) ? tone ?? NATURAL[theme] : null };
}
export const isCute = (t: BaseTheme): t is CuteSkin => t !== 'galaxy' && SKINS.includes(t as Skin);

/** Nieznany zapis (np. z nowszej wersji) = ciemny. */
export function cleanPref(v: string | null): ThemePref {
  const [theme, tone, rest] = (v ?? '').split('-');
  if (rest != null) return 'dark';
  if (tone != null) return isCute(theme as BaseTheme) && ['light', 'dark', 'system'].includes(tone) ? (v as ThemePref) : 'dark';
  return theme === 'light' || theme === 'system' || SKINS.includes(theme as Skin) ? (theme as ThemePref) : 'dark';
}

/** Nowy zapis po wyborze motywu: wariant zostaje, gdy przechodzisz między cute; z ciemnego i jasnego bierze ich jasność. */
export function withTheme(now: ThemePref, theme: BaseTheme): ThemePref {
  if (!isCute(theme)) return theme;
  const was = splitPref(now);
  return `${theme}-${was.tone ?? (was.theme === 'light' || was.theme === 'system' ? was.theme : 'dark')}`;
}
