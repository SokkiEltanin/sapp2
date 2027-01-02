import type { ReactElement } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { SKIN_KEY, type SkinKey } from '@/theme/skins';

// Obrazek liczony skryptem scripts/space/space.py (bez cudzych zdjęć). Jeden plik w pamięci dla wszystkich ekranów.
const ART: Record<SkinKey, number> = {
  'galaxy-dark': require('../../../assets/space/milky-way.webp'),
  'candy-light': require('../../../assets/cute/candy.webp'), 'candy-dark': require('../../../assets/cute/candy-dark.webp'),
  'kitty-light': require('../../../assets/cute/kitty.webp'), 'kitty-dark': require('../../../assets/cute/kitty-dark.webp'),
  'clouds-light': require('../../../assets/cute/clouds-light.webp'), 'clouds-dark': require('../../../assets/cute/clouds.webp'),
};

/** Tło motywu pod ekranem. `screenLayout` stosu (app/_layout.tsx) owija nim każdy ekran, bo ekran bez własnego tła
 *  prześwitywałby przy przejściu na poprzedni; korzenie ekranów mają wtedy `bg.screen` = przezroczyste. */
export default function SkinBackdrop({ children }: { children: ReactElement }): ReactElement {
  if (!SKIN_KEY) return children;
  return (
    <View style={s.root}>
      <Image source={ART[SKIN_KEY]} style={s.art} resizeMode="cover" fadeDuration={0} accessible={false} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.primary },
  art: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
