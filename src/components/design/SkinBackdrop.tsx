import type { ReactElement } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { SKIN } from '@/theme/mode';

// Obrazek liczony skryptem scripts/space/space.py (bez cudzych zdjęć). Jeden plik w pamięci dla wszystkich ekranów.
const ART = { galaxy: require('../../../assets/space/milky-way.webp'), candy: require('../../../assets/cute/candy.webp'), kitty: require('../../../assets/cute/kitty.webp'), clouds: require('../../../assets/cute/clouds.webp') } as const;

/** Tło motywu pod ekranem. `screenLayout` stosu (app/_layout.tsx) owija nim każdy ekran, bo ekran bez własnego tła
 *  prześwitywałby przy przejściu na poprzedni; korzenie ekranów mają wtedy `bg.screen` = przezroczyste. */
export default function SkinBackdrop({ children }: { children: ReactElement }): ReactElement {
  if (!SKIN) return children;
  return (
    <View style={s.root}>
      <Image source={ART[SKIN]} style={s.art} resizeMode="cover" fadeDuration={0} accessible={false} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.primary },
  art: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
