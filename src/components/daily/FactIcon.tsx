import { memo, useContext } from 'react';
import { View, Animated } from 'react-native';
import { Pix, useLoop, wrap, useActive, type Sprite, type Palette } from '@/components/design/pixelAnim';
import { artFor, ART_SIZE, type ArtSprite } from '@/utils/factArt';
import { lightPal } from '@/utils/factText';
import { isLight } from '@/theme/mode';
import { PageCtx } from '@/components/daily/yearAnim';
import type { Fact } from '@/utils/factsData';

// Ikona pixel-art KONKRETNEJ ciekawostki (2026-11-25, user: "tematyczne — mózg, sen z księżycem
// czy łóżkiem — i żeby były wygenerowane"): rysunek 16×16 z src/data/factArt.json (generator
// scripts/gen-fact-art.py), wybór w utils/factArt.ts. Ten sam silnik co pogoda/saldo
// (components/design/pixelAnim.tsx): spokojne unoszenie (±1 piksel) i jedna mrugająca iskierka.
const SPARK: Sprite = ['.W.', 'WWW', '.W.'];
const SPARK_P: Palette = { W: '#F5F5F4' };

export default memo(function FactIcon({ fact, px = 3 }: { fact: Pick<Fact, 'id' | 'cat' | 'topic' | 'teaser'>; px?: number }) {
  return <ArtIcon art={artFor(fact)} px={px} />;
});

/** Ta sama ikona po motywie, bez ciekawostki (strony „Twojego roku”, 2026-12-30). */
export const ArtIcon = memo(function ArtIcon({ art, px = 3 }: { art: ArtSprite; px?: number }) {
  const page = useContext(PageCtx).on;
  const run = useActive() && page; // sąsiednie strony „Twojego roku” stoją
  const bob = useLoop(2600, run, true);
  const blink = useLoop(3400, run);
  const size = ART_SIZE * px;
  const sp = Math.max(1, px - 1);
  return (
    <View style={{ width: size + sp, height: size + px }} pointerEvents="none">
      <Animated.View style={{ marginTop: px, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -px] }) }] }}>
        <Pix sprite={art.rows} palette={isLight ? lightPal(art.pal) : art.pal} px={px} />
      </Animated.View>
      <Animated.View style={{
        position: 'absolute', right: 0, top: 0,
        opacity: wrap(blink, 0, 0, 1).interpolate({ inputRange: [0, 0.12, 0.26, 1], outputRange: [0, 1, 0, 0] }),
      }}>
        <Pix sprite={SPARK} palette={isLight ? lightPal(SPARK_P) : SPARK_P} px={sp} />
      </Animated.View>
    </View>
  );
});
