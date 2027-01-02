import { Children, Component, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { logError } from '@/services/errorLog';
import { radius, spacing, themedStyles } from '@/theme';

// Wydajność (2026-11-13, user: "klikam finanse i lekko laguje... wszystko się
// odświeża, te produkty, te samochody"). Ukryte okienka (sheety) były zamontowane
// CAŁY CZAS w ekranach zakładek, więc ich ciężkie wyliczenia (katalog produktów,
// szukanie duplikatów O(n²), dane "Wydatki") liczyły się przy wejściu na ekran i
// przy KAŻDEJ zmianie wydatków — mimo że nikt ich nie oglądał.
//
// LazyMount: dziecko istnieje TYLKO gdy okienko jest otwarte (+ chwilę po
// zamknięciu, żeby animacja zamykania AppBottomSheet — 200 ms — się dokończyła).
// Zasada dla nowego kodu: każdy sheet z niebanalnymi wyliczeniami w ekranie
// zakładki owijamy w <LazyMount visible={…}>.
export function useLazyMount(visible: boolean, keepMs = 450): boolean {
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) { setMounted(true); return; }
    const t = setTimeout(() => setMounted(false), keepMs);
    return () => clearTimeout(t);
  }, [visible, keepMs]);
  return visible || mounted;
}

/** Okno, które się nie narysowało: krótki komunikat, który da się zamknąć, zamiast czarnego ekranu (2027-01-01). */
function BrokenSheet({ onClose }: { onClose: () => void }) {
  const s = makeS();
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.back}>
        <View style={s.box}>
          <Text style={s.title}>To okno się wywaliło</Text>
          <Text style={s.txt}>Zapisane w Ustawienia → Diagnostyka → Dziennik błędów. Dane są bezpieczne.</Text>
          <TouchableOpacity style={s.btn} onPress={onClose} accessibilityRole="button"><Text style={s.btnTxt}>Zamknij</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

class SheetGuard extends Component<{ children: ReactNode }, { bad: boolean; hidden: boolean }> {
  state = { bad: false, hidden: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { logError('okno', e); }
  // Rodzic trzyma „otwarte”, więc zamykamy jego funkcją; gdy jej nie ma, chowamy sam komunikat.
  close = () => {
    this.setState({ hidden: true });
    for (const c of Children.toArray(this.props.children)) if (isValidElement<{ onClose?: () => void }>(c)) c.props.onClose?.();
  };
  render() { return !this.state.bad ? this.props.children : this.state.hidden ? null : <BrokenSheet onClose={this.close} />; }
}

/** Zamknięte okno odmontowuje też strażnika, więc następne otwarcie próbuje od nowa. */
export default function LazyMount({ visible, children }: { visible: boolean; children: ReactNode }) {
  return useLazyMount(visible) ? <SheetGuard>{children}</SheetGuard> : null;
}

const makeS = themedStyles((c) => StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing[5] },
  box: { width: '100%', maxWidth: 360, backgroundColor: c.bg.sheet, borderRadius: radius.xl, padding: spacing[5], gap: spacing[3] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  txt: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 18 },
  btn: { minHeight: 46, borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
