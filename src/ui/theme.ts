import { StyleSheet } from 'react-native';
import { isLight, SKIN } from '@/theme/mode';
import { SKIN_TONES, type SkinTones } from '@/theme/skins';

const C_DARK = {
  bg: '#000000',
  screen: '#000000', // tło całego ekranu; przezroczyste w motywie z obrazkiem (theme/skins.ts)
  tile: '#141414',
  tilePressed: '#181818',
  in: '#1C1C1C',
  in2: '#232323',
  solid: '#232323', // `in2`, które nigdy nie prześwituje (plakietka na jasnym kafelku)
  ghost: '#101010',
  line: '#222222',
  txt: '#D6D6D6',
  hi: '#F2F2F2',
  mut: '#8A8A8A',
  dim: '#3A3A3A',
  ok: '#22C55E',
  okLine: '#1E4D2E',
  warn: '#EF4444',
  warnInk: '#F87171', // = accent.redTxt: napisy i ikony; `warn` = tła, obwódki, kropki
  warnBg: '#3A1414',
  warnTxt: '#FCA5A5',
  ur: '#1E3A8A',
  urTxt: '#C7D2FE',
  deep: '#D6D6D6',
  rem: '#8C8C8C',
  light: '#4A4A4A',
  awake: '#EF4444',
  // tekst/ikona na odwróconym tle (C.txt / C.hi): aktywna zakładka, „hot” kafel, cena
  inv: '#000000',
  invMut: 'rgba(0,0,0,.55)',
  // „hot” kafel i aktywna zakładka: tło i napisy. W motywie dodatkowym szkło z połyskiem (components/design/Gloss.tsx).
  hot: '#D6D6D6',
  hotTxt: '#000000',
  hotMut: 'rgba(0,0,0,.55)',
  live: '#22C55E', // trwający event
};
// Jasny motyw (2026-12-13) — patrz theme/mode.ts i theme/colors.ts.
const C_LIGHT: typeof C_DARK = {
  bg: '#EEEEF0', screen: '#EEEEF0', tile: '#FFFFFF', tilePressed: '#F4F4F6', in: '#F1F1F3', in2: '#E7E7EA', solid: '#E7E7EA', ghost: '#F6F6F7', line: '#E3E3E6',
  txt: '#26262A', hi: '#0B0B0C', mut: '#68686F', dim: '#C4C4C9', ok: '#14713A', okLine: '#BBF7D0', warn: '#C81E1E', warnInk: '#C81E1E',
  warnBg: '#FEE2E2', warnTxt: '#B91C1C', ur: '#DCE5FF', urTxt: '#1E3A8A', deep: '#26262A', rem: '#6E6E75', light: '#B5B5BB',
  awake: '#DC2626',
  inv: '#FFFFFF', invMut: 'rgba(255,255,255,.62)', hot: '#26262A', hotTxt: '#FFFFFF', hotMut: 'rgba(255,255,255,.62)', live: '#14713A',
};
const tinted = (k: SkinTones): typeof C_DARK => ({
  ...(isLight ? C_LIGHT : C_DARK), bg: k.bg, screen: 'transparent', tile: k.card, tilePressed: k.pressed, in: k.in, in2: k.in2, solid: k.pop, ghost: k.ghost, line: k.line,
  txt: k.txt, hi: k.hi, mut: k.mut, dim: k.dim, deep: k.txt, rem: k.mid, light: k.low, inv: k.bg,
  hot: k.hot?.[0] ?? k.card, hotTxt: k.hotTxt ?? k.hi, hotMut: k.hotMut ?? k.txt, live: k.live,
  ...(k.ink && { warnInk: k.ink.redTxt, ok: k.ink.green }),
});
export const C = SKIN ? tinted(SKIN_TONES[SKIN]) : isLight ? C_LIGHT : C_DARK;

export const R = { tile: 18, inner: 10, sheet: 28, btn: 16, chip: 12, tag: 6 };
export const S = { x: 12, gap: 8, pad: 12, rowGap: 4 };

/**
 * Android ignoruje fontWeight przy custom fontach – każda waga to osobna rodzina.
 * Ładowanie: useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black })
 * z pakietu @expo-google-fonts/inter. NIGDY nie używaj fontWeight razem z tymi rodzinami.
 */
export const F = {
  r: 'Inter_400Regular',
  sb: 'Inter_600SemiBold',
  b: 'Inter_700Bold',
  xb: 'Inter_800ExtraBold',
  bl: 'Inter_900Black',
};

const base = { includeFontPadding: false } as const;

export const T = StyleSheet.create({
  num: { ...base, fontFamily: F.xb, fontSize: 30, lineHeight: 32, letterSpacing: -1.2, color: C.hi, fontVariant: ['tabular-nums'] },
  numXl: { ...base, fontFamily: F.xb, fontSize: 38, lineHeight: 38, letterSpacing: -1.4, color: C.hi, fontVariant: ['tabular-nums'] },
  unit: { ...base, fontFamily: F.sb, fontSize: 11, lineHeight: 13, letterSpacing: 1.2, color: C.mut, textTransform: 'uppercase', marginTop: 4 },
  lab: { ...base, fontFamily: F.xb, fontSize: 11, lineHeight: 13, letterSpacing: 0.6, color: C.txt, textTransform: 'uppercase', marginTop: 10 },
  // caption kafelka: zwykła wielkość liter, NIE uppercase
  cap: { ...base, fontFamily: F.b, fontSize: 12, lineHeight: 14, letterSpacing: 0, color: C.txt },
  capR: { ...base, fontFamily: F.sb, fontSize: 11, lineHeight: 13, color: C.mut },
  row: { ...base, fontFamily: F.sb, fontSize: 12, lineHeight: 15, color: C.txt },
  rowHi: { ...base, fontFamily: F.b, fontSize: 13, lineHeight: 16, color: C.hi },
  rowSub: { ...base, fontFamily: F.sb, fontSize: 11, lineHeight: 13, color: C.mut, marginTop: 2 },
  small: { ...base, fontFamily: F.b, fontSize: 12, lineHeight: 14, color: C.mut },
  body: { ...base, fontFamily: F.b, fontSize: 12, lineHeight: 17, color: C.txt },
  h1: { ...base, fontFamily: F.xb, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: C.hi },
  sheetSt: { ...base, fontFamily: F.xb, fontSize: 11, letterSpacing: 1.4, color: C.mut, textTransform: 'uppercase' },
  sheetH: { ...base, fontFamily: F.xb, fontSize: 20, lineHeight: 26, letterSpacing: -0.5, color: C.hi, marginTop: 4, marginBottom: 12 },
});
