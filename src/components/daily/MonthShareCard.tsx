import { forwardRef } from 'react';
import Svg, { G, Rect, Circle, Text as SvgText } from 'react-native-svg';
import { colors } from '@/theme/colors';
import { tr } from '@/i18n';
import { money } from '@/utils/money';
import { plural } from '@/utils/plural';
import { barHeights, type MonthDetail } from '@/utils/monthDetail';
import { PART, monthTitle, saying, type YouTile } from './MonthCards';

// Karta miesiąca jako obrazek (2026-12-27): ten sam układ co na ekranie, narysowany w SVG, żeby dało się go zrzucić do PNG
// przez `toDataURL` bez nowej biblioteki natywnej (services/shareImage.ts). Bez listy zakupów i bez bólu
// (kafel „Ciało” zostaje tylko w appce).
export const SHARE_W = 360;
const P = 20, IN = SHARE_W - 2 * P;

/** Łamanie zdania na wiersze — SVG sam nie zawija. */
export function wrapLines(t: string, n: number): string[] {
  const out: string[] = [];
  for (const w of t.split(/\s+/)) {
    const last = out[out.length - 1];
    if (last != null && `${last} ${w}`.length <= n) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  return out.slice(0, 4);
}

const forShare = (tiles: YouTile[]) => tiles.filter((t) => t.l !== 'Ciało');
const layout = (m: MonthDetail, all: YouTile[]) => {
  const tiles = forShare(all);
  const say = saying(m);
  const lines = wrapLines([say.a, `${say.b ?? ''}${say.c ?? ''}`].filter(Boolean).map((x) => tr(x!)).join(' '), 46);
  const yBar = 104 + lines.length * 18 + 8;
  const yDays = yBar + 92;
  const yYou = yDays + (m.peak != null ? 100 : 0);
  return { tiles, lines, yBar, yDays, yYou, h: yYou + Math.ceil(tiles.length / 3) * 62 + 34 };
};
export const shareHeight = (m: MonthDetail, tiles: YouTile[]) => layout(m, tiles).h;

const MonthShareCard = forwardRef<any, { m: MonthDetail; tiles: YouTile[] }>(function MonthShareCard({ m, tiles: all }, ref) {
  const c = m.card;
  const { tiles, lines, yBar, yDays, yYou, h } = layout(m, all);
  const T = (x: number, y: number, size: number, w: 6 | 7 | 9, fill: string, t: string, anchor: 'start' | 'end' = 'start') => (
    <SvgText key={`${x}-${y}-${t}`} x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor}
      fontFamily={w === 9 ? 'Inter_900Black' : w === 7 ? 'Inter_700Bold' : 'Inter_600SemiBold'}>{tr(t)}</SvgText>
  );
  const parts = ([['Stałe', c.fixed, PART.fixed], ['Zmienne', c.variable, PART.variable], ['Jedzenie', c.food, PART.food]] as const);
  const sum = parts.reduce((a, p) => a + p[1], 0) || 1;
  let at = P;
  const bars = barHeights(m.days.map((d) => d.v));
  const bw = IN / Math.max(m.days.length, 1);
  return (
    <Svg ref={ref} width={SHARE_W} height={h} viewBox={`0 0 ${SHARE_W} ${h}`}>
      <Rect x={0} y={0} width={SHARE_W} height={h} fill={colors.bg.primary} />
      {T(P, 36, 18, 9, colors.text.bright, monthTitle(c))}
      {T(SHARE_W - P, 36, 12, 6, colors.text.muted, `${c.count} ${plural(c.count, 'płatność', 'płatności', 'płatności')}`, 'end')}
      {T(P, 82, 38, 9, colors.text.bright, `${money(c.spent)} zł`)}
      {lines.map((l, i) => T(P, 106 + i * 18, 13, 6, colors.text.secondary, l))}
      {parts.filter((p) => p[1] > 0).map(([l, v, col]) => { const w = (v / sum) * IN; const x = at; at += w; return <Rect key={l} x={x} y={yBar} width={Math.max(1, w - 2)} height={12} rx={3} fill={col} opacity={0.85} />; })}
      {parts.map(([l, v, col], i) => {
        const x = P + i * (IN / 3);
        return <G key={l}><Circle cx={x + 4} cy={yBar + 32} r={3.5} fill={col} />{T(x + 13, yBar + 36, 12, 7, colors.text.secondary, l)}{T(x, yBar + 56, 15, 9, colors.text.bright, money(v))}</G>;
      })}
      {m.peak != null && <G>
        {T(P, yDays, 12, 7, colors.text.primary, 'Dzień po dniu')}
        {m.days.map((d, i) => { const bh = Math.max(2, bars[i].h * 56); return <Rect key={d.d} x={P + i * bw + 1} y={yDays + 70 - bh} width={Math.max(1, bw - 2)} height={bh} rx={1.5} fill={i === m.peak ? colors.text.primary : colors.ui.dim} />; })}
        {bars.map((b, i) => (b.cut ? <Rect key={`c${i}`} x={P + i * bw} y={yDays + 20} width={bw} height={2} fill={colors.bg.primary} /> : null))}
      </G>}
      {tiles.map((t, i) => {
        const x = P + (i % 3) * (IN / 3), y = yYou + Math.floor(i / 3) * 62;
        return <G key={t.l}>{T(x, y + 14, 12, 6, colors.text.muted, t.l)}{T(x, y + 36, 18, 9, colors.text.bright, t.unit === '/ 5' || t.unit === 'km' ? `${t.v} ${t.unit}` : t.v)}</G>;
      })}
      {T(SHARE_W - P, h - 16, 12, 9, colors.text.muted, 'Sapp', 'end')}
    </Svg>
  );
});
export default MonthShareCard;
