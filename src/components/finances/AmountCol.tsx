import { View, StyleSheet, type TextStyle, type StyleProp } from 'react-native';
import FitText from '@/ui/FitText';
import { themedStyles } from '@/theme';

/**
 * Kwota na początku wiersza transakcji (2026-12-25, user: „po lewej kwota na grubo, później tytuł, bo teraz jest na
 * drugim końcu i wprowadza chaos”). Stała szerokość, więc tytuły zaczynają się w jednej linii; długa kwota się
 * zmniejsza. Używaj w KAŻDEJ liście transakcji; sumy grup i kategorii (wykresy) zostają po prawej.
 */
export default function AmountCol({ text, style, small }: { text: string; style?: StyleProp<TextStyle>; small?: boolean }) {
  const s = makeS();
  return (
    <View style={small ? s.colSmall : s.col}>
      <FitText style={[s.txt, small && s.txtSmall, style]} minimumFontScale={0.6}>{text}</FitText>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  col: { width: 74 },
  colSmall: { width: 72 },
  txt: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  txtSmall: { fontSize: 13 },
}));
