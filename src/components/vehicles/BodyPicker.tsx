import { memo } from 'react';
import { Text, ScrollView, TouchableOpacity, StyleSheet, useWindowDimensions, Platform } from 'react-native';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { bodiesFor, type CarBody, type VehicleKind } from '@/types/vehicles';
import { CarThumb } from '@/components/vehicles/CarSpin';
import { lockSwipe } from '@/utils/swipeLock';

// Wybór nadwozia (2026-12-12, user: "ulepsz wybór modelu"): poziomy pasek kart z miniaturą bryły w kolorze
// lakieru zamiast samych nazw — widać od razu, czym różni się kombi od liftbacka.
// Szerokość karty = 2,6 karty na szerokość arkusza (2026-12-13, user: „nie widać, że lista przewija się w bok”) —
// trzecia karta zawsze wystaje, więc widać, że jest ich więcej.
const GAP = 8, VISIBLE = 2.6, SHEET_PAD = 60;

export default memo(function BodyPicker({ kind, value, paint, onChange }: { kind: VehicleKind; value: CarBody; paint: string; onChange: (b: CarBody) => void }) {
  const s = makeS();
  const win = useWindowDimensions().width;
  const inner = Math.min(win, Platform.OS === 'web' ? 560 : win) - SHEET_PAD;
  const cardW = Math.floor((inner - GAP * 2) / VISIBLE);
  return (
    <ScrollView horizontal onTouchStart={lockSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} style={s.scroll}>
      {bodiesFor(kind).map((b) => {
        const on = b.key === value;
        return (
          <TouchableOpacity key={b.key} style={[s.card, { width: cardW }, on && s.cardOn]} activeOpacity={0.8} accessibilityLabel={`Nadwozie: ${b.label}`}
            onPress={() => { haptic.tap(); onChange(b.key); }}>
            <CarThumb body={b.key} paint={paint} w={cardW - 8} />
            <Text style={[s.txt, on && s.txtOn]} numberOfLines={1}>{b.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  scroll: { marginHorizontal: -spacing[1] },
  row: { gap: GAP, paddingHorizontal: spacing[1], paddingVertical: 2 },
  card: { alignItems: 'center', paddingTop: 2, paddingBottom: 8, borderRadius: radius.md, backgroundColor: c.bg.primary, borderWidth: 1.5, borderColor: 'transparent' },
  cardOn: { borderColor: c.text.bright, backgroundColor: c.bg.elevated },
  txt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 0 },
  txtOn: { color: c.text.primary },
}));
