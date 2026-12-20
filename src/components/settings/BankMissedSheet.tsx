import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Share } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import BankTeachSheet, { type TeachInput } from './BankTeachSheet';
import { bankBody, type CaughtFormat } from '@/utils/bankTemplates';
import { zl } from '@/utils/money';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useBankQueue } from '@/store/bankQueueStore';
import { removeWithUndo, offerUndo } from '@/services/undo';
import { missedReport, MISSED_MAX } from '@/utils/bankMissed';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Niezłapane z banku (2026-12-13): powiadomienia z kwotą, których parser nie rozpoznał.
// „Wyślij autorowi” = systemowe udostępnianie — nic nie wychodzi z telefonu bez stuknięcia.
export default function BankMissedSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const missed = useBankQueue((st) => st.missed ?? []);
  const clear = useBankQueue((st) => st.clearMissed);
  const templates = useBankQueue((st) => st.templates ?? []);
  const caught = useBankQueue((st) => st.caught ?? []);
  const [teach, setTeach] = useState<TeachInput | null>(null);
  const [fromCaught, setFromCaught] = useState<CaughtFormat | null>(null);
  const openCaught = (f: CaughtFormat) => {
    haptic.tap();
    setFromCaught(f);
    setTeach({ body: f.example, pkg: f.pkg, guess: { amount: f.amount, store: f.store, direction: f.direction, method: f.method } });
  };
  // „Wyczyść listę” z „Cofnij” (2026-12-20, audyt UX) — to próbki do nauki formatu; nowe, które przyszły w międzyczasie, zostają na górze.
  const clearWithUndo = () => {
    haptic.tap();
    const prev = useBankQueue.getState().missed ?? [];
    clear();
    offerUndo(`Wyczyszczono niezłapane (${prev.length})`, () => useBankQueue.setState((st) => {
      const cur = st.missed ?? [];
      return { missed: [...cur, ...prev.filter((m) => !cur.some((c) => c.title === m.title && c.text === m.text))].slice(0, MISSED_MAX) };
    }));
  };
  const send = () => { haptic.tap(); Share.share({ message: missedReport(missed) }).catch(() => {}); };
  return (
    <>
    <AppBottomSheet visible={visible && !teach} onClose={onClose} header={<Text style={s.title}>Wzory powiadomień</Text>}>
      <Text style={s.p}>Jak appka czyta powiadomienia z banku. <Text style={s.b}>Stuknij powiadomienie</Text>, zaznacz kwotę i sklep — appka nauczy się tego formatu. Kody BLIK i hasła nie są zapisywane, numery kont i kart są zamaskowane.</Text>
      {templates.length > 0 && (
        <>
          <Text style={s.cap}>Twoje wzory ({templates.length})</Text>
          {templates.map((t) => (
            <View key={t.id} style={s.tpl}>
              <TouchableOpacity style={{ flex: 1 }} onPress={() => { haptic.tap(); setTeach({ body: t.example, pkg: t.pkg, edit: t }); }}>
                <Text style={s.itText} numberOfLines={2}>{t.example}</Text>
                <Text style={s.meta}>{t.direction === 'in' ? 'wpływ' : 'wydatek'} · stuknij, by poprawić</Text>
              </TouchableOpacity>
              <TouchableOpacity hitSlop={10} accessibilityLabel="Usuń wzór" onPress={() => { haptic.tap(); removeWithUndo(useBankQueue, 'templates', t, 'Usunięto wzór'); }}><Trash2 size={18} color={s.meta.color as string} /></TouchableOpacity>
            </View>
          ))}
        </>
      )}
      {caught.length > 0 && (
        <>
          <Text style={s.cap}>Złapane formaty ({caught.length})</Text>
          {caught.map((f) => (
            <View key={f.id} style={s.tpl}>
              <TouchableOpacity style={{ flex: 1 }} onPress={() => openCaught(f)}>
                <Text style={s.itText} numberOfLines={2}>{f.example}</Text>
                <Text style={s.meta} numberOfLines={1}>{[`${f.count}×`, `${f.direction === 'in' ? '+' : '−'}${f.read.currency === 'PLN' ? zl(f.read.amount) : `${f.read.amount} ${f.read.currency}`}`, f.read.store, 'stuknij, by sprawdzić'].filter(Boolean).join(' · ')}</Text>
              </TouchableOpacity>
              <TouchableOpacity hitSlop={10} accessibilityLabel="Usuń format" onPress={() => { haptic.tap(); removeWithUndo(useBankQueue, 'caught', f, 'Usunięto format', { touch: false }); }}><Trash2 size={18} color={s.meta.color as string} /></TouchableOpacity>
            </View>
          ))}
        </>
      )}
      {(templates.length > 0 || caught.length > 0) && <Text style={s.cap}>Niezłapane</Text>}
      {missed.length === 0 ? (
        <Text style={s.empty}>{caught.length ? 'Pusto — wszystko z banku zostało rozpoznane.' : 'Nic jeszcze nie przyszło z banku.'}</Text>
      ) : (
        <>
          {missed.map((m) => (
            <TouchableOpacity key={m.at + m.text} style={s.item} activeOpacity={0.7} onPress={() => { haptic.tap(); setTeach({ body: bankBody(m.title, m.text), pkg: m.pkg }); }}>
              <Text style={s.meta} numberOfLines={1}>{m.pkg ?? 'bank'} · {new Date(m.at).toLocaleString(DATE_LOCALE, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
              {!!m.title && <Text style={s.itTitle}>{m.title}</Text>}
              <Text style={s.itText}>{m.text}</Text>
              <Text style={s.teach}>Naucz appkę →</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity onPress={send} style={s.btn} activeOpacity={0.8}>
            <Text style={s.btnTxt}>Wyślij autorowi</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={clearWithUndo} style={s.ghost}>
            <Text style={s.ghostTxt}>Wyczyść listę</Text>
          </TouchableOpacity>
        </>
      )}
    </AppBottomSheet>
    <BankTeachSheet
      input={teach}
      onClose={() => { setTeach(null); setFromCaught(null); }}
      // własny wzór z formatu zastępuje go na liście (kolejne takie powiadomienia czyta już wzór)
      onSaved={() => { if (fromCaught) useBankQueue.setState((st) => ({ caught: (st.caught ?? []).filter((x) => x.id !== fromCaught.id) })); }}
    />
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  p: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2], lineHeight: 18 },
  empty: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.muted, marginVertical: spacing[5], textAlign: 'center' },
  item: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  meta: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  itTitle: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, marginTop: 4 },
  b: { fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  cap: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing[4] },
  tpl: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[2], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  teach: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.accent.blue, marginTop: 6 },
  itText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 2, lineHeight: 18 },
  btn: { marginTop: spacing[4], paddingVertical: 14, borderRadius: radius.btn, backgroundColor: c.text.primary, alignItems: 'center' },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  ghost: { marginTop: spacing[2], marginBottom: spacing[3], paddingVertical: 12, borderRadius: radius.btn, alignItems: 'center' },
  ghostTxt: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
}));
