import { View, StyleSheet, type TextStyle, type StyleProp } from 'react-native';
import FitText from '@/ui/FitText';
import { themedStyles } from '@/theme';
import { colors } from '@/theme/colors';
import { FLOW_COLOR, txFlow } from '@/utils/txGroup';
import { pendingFxOf, formatFx } from '@/utils/fx';
import { money } from '@/utils/money';
import type { Expense } from '@/types/finances';

/**
 * Kwota na początku wiersza transakcji (2026-12-25, user: „po lewej kwota na grubo, później tytuł, bo teraz jest na
 * drugim końcu i wprowadza chaos”). Stała szerokość, więc tytuły zaczynają się w jednej linii; długa kwota się
 * zmniejsza. Używaj w KAŻDEJ liście transakcji; sumy grup i kategorii (wykresy) zostają po prawej.
 * `flow` (user: „przychód na zielono, wydatek na czerwono”) — w listach, gdzie są i wpływy, i wydatki; tam, gdzie są
 * same wydatki (auto, stałe opłaty, podział kategorii), kwota zostaje biała.
 */
export type AmountFlow = 'in' | 'out' | 'own' | 'other' | 'fx';
export default function AmountCol({ text, style, small, flow }: { text: string; style?: StyleProp<TextStyle>; small?: boolean; flow?: AmountFlow }) {
  const s = makeS();
  return (
    <View style={small ? s.colSmall : s.col}>
      <FitText style={[s.txt, small && s.txtSmall, flow === 'fx' && s.txtFx, flow && { color: flow === 'fx' ? colors.accent.orange : FLOW_COLOR[flow] }, style]} minimumFontScale={0.6}>{text}</FitText>
    </View>
  );
}

/** Kwota transakcji w kolorze kierunku, bez + i − (2026-12-25, user: „to już jest zrozumiałe, plusy i minusy to tylko zaburzają”) (czeka na przeliczenie = kwota w obcej walucie). */
export function TxAmount({ e, part }: { e: Expense; part?: number }) {
  const fx = pendingFxOf(e);
  if (fx) return <AmountCol text={formatFx(fx)} flow="fx" />;
  return <AmountCol text={money(Math.abs(part ?? e.amount))} flow={txFlow(e)} />;
}

const makeS = themedStyles((c) => StyleSheet.create({
  col: { width: 74 },
  colSmall: { width: 72 },
  txt: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  txtSmall: { fontSize: 13 },
  txtFx: { fontSize: 13 }, // „12,00 EUR” dłuższe o walutę
}));
