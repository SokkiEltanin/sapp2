import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { deleteAccount } from '@/services/accountDelete';
import { haptic } from '@/utils/haptics';

// Usuń konto i dane (2026-12-13, pkt 9). Dwa stuknięcia (wzorzec „Na pewno?” z appki) + ponowne logowanie Google.
export default function DeleteAccountSheet({ visible, onClose, onExport }: { visible: boolean; onClose: () => void; onExport: () => void }) {
  const s = makeS();
  const [armed, setArmed] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = () => { if (step) return; setArmed(false); setError(null); onClose(); };
  const go = async () => {
    if (!armed) { haptic.tap(); setArmed(true); return; }
    haptic.error();
    setError(null);
    try {
      await deleteAccount(setStep);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      setError(/cancel/i.test(msg) ? 'Przerwane — nic nie usunięto.' : `Nie udało się: ${msg}`);
      setStep(null);
      setArmed(false);
    }
  };
  return (
    <AppBottomSheet visible={visible} onClose={close} header={<Text style={s.title}>Usuń konto i dane</Text>}>
      <Text style={s.p}>Znikną na zawsze:</Text>
      <Text style={s.li}>• wszystkie dane w chmurze (zadania, wydatki, pojazdy, notatki, humor, kopie zapasowe…)</Text>
      <Text style={s.li}>• Twoje konto w Sapp2</Text>
      <Text style={s.li}>• dane na tym telefonie</Text>
      <Text style={s.p}>Na innych urządzeniach z tym kontem appka Cię wyloguje, ale dane, które już tam są, zostaną w pamięci — wyczyść je tam ręcznie (odinstaluj appkę). Konto Google zostaje.</Text>
      <TouchableOpacity onPress={() => { haptic.tap(); onExport(); }} disabled={!!step} style={s.ghost}>
        <Text style={s.ghostTxt}>Najpierw zapisz kopię do pliku</Text>
      </TouchableOpacity>
      {error && <Text style={s.err}>{error}</Text>}
      <TouchableOpacity onPress={go} disabled={!!step} style={[s.btn, armed && s.btnArmed]} activeOpacity={0.8}>
        {step ? (
          <View style={s.row}><ActivityIndicator color="#fff" /><Text style={s.btnTxt}>{step}</Text></View>
        ) : (
          <Text style={[s.btnTxt, !armed && { color: colors.accent.redTxt }]}>{armed ? 'Na pewno? Stuknij jeszcze raz' : 'Usuń konto i dane'}</Text>
        )}
      </TouchableOpacity>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  p: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[3], lineHeight: 18 },
  li: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.primary, marginTop: 4, lineHeight: 18 },
  ghost: { marginTop: spacing[4], paddingVertical: 12, borderRadius: radius.btn, backgroundColor: c.ui.in, alignItems: 'center' },
  ghostTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  btn: { marginTop: spacing[3], marginBottom: spacing[3], paddingVertical: 14, borderRadius: radius.btn, borderWidth: 1, borderColor: c.accent.red, alignItems: 'center' },
  btnArmed: { backgroundColor: c.accent.red },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  err: { marginTop: spacing[3], fontSize: 13, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
}));
