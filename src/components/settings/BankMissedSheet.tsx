import { View, Text, StyleSheet, TouchableOpacity, Share } from 'react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useBankQueue } from '@/store/bankQueueStore';
import { missedReport } from '@/utils/bankMissed';
import { haptic } from '@/utils/haptics';

// Niezłapane z banku (2026-12-13): powiadomienia z kwotą, których parser nie rozpoznał.
// „Wyślij autorowi” = systemowe udostępnianie — nic nie wychodzi z telefonu bez stuknięcia.
export default function BankMissedSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const missed = useBankQueue((st) => st.missed ?? []);
  const clear = useBankQueue((st) => st.clearMissed);
  const send = () => { haptic.tap(); Share.share({ message: missedReport(missed) }).catch(() => {}); };
  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={<Text style={s.title}>Niezłapane z banku</Text>}>
      <Text style={s.p}>Powiadomienia z aplikacji banku z kwotą, których appka nie rozpoznała jako płatności. Wyślij je autorowi — dopisze Twój bank. Kody BLIK i hasła nie są zapisywane, numery kont i kart są zamaskowane.</Text>
      {missed.length === 0 ? (
        <Text style={s.empty}>Pusto — wszystko z banku zostało rozpoznane.</Text>
      ) : (
        <>
          {missed.map((m) => (
            <View key={m.at + m.text} style={s.item}>
              <Text style={s.meta} numberOfLines={1}>{m.pkg ?? 'bank'} · {new Date(m.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
              {!!m.title && <Text style={s.itTitle}>{m.title}</Text>}
              <Text style={s.itText}>{m.text}</Text>
            </View>
          ))}
          <TouchableOpacity onPress={send} style={s.btn} activeOpacity={0.8}>
            <Text style={s.btnTxt}>Wyślij autorowi</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { haptic.tap(); clear(); }} style={s.ghost}>
            <Text style={s.ghostTxt}>Wyczyść listę</Text>
          </TouchableOpacity>
        </>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  p: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2], lineHeight: 18 },
  empty: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.muted, marginVertical: spacing[5], textAlign: 'center' },
  item: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  meta: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  itTitle: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, marginTop: 4 },
  itText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 2, lineHeight: 18 },
  btn: { marginTop: spacing[4], paddingVertical: 14, borderRadius: radius.btn, backgroundColor: c.text.primary, alignItems: 'center' },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  ghost: { marginTop: spacing[2], marginBottom: spacing[3], paddingVertical: 12, borderRadius: radius.btn, alignItems: 'center' },
  ghostTxt: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
}));
