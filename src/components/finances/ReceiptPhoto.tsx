import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Camera, FileText, Images } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { pickReceiptPhoto, readReceiptPhoto, receiptPdfAvailable, type ReceiptSource } from '@/services/receiptPhoto';
import { logError } from '@/services/errorLog';
import { useExpensesStore } from '@/store/expensesStore';
import { knownNames } from '@/utils/receiptNames';
import { foreignCurrency } from '@/utils/receiptParser';
import { photoReceipts, type PhotoReceipt } from '@/utils/receiptPhotoText';

export type PhotoState = { kind: 'idle' } | { kind: 'reading' } | { kind: 'error'; text: string } | { kind: 'done'; all: PhotoReceipt[]; at: number };

/** Nazwy z zapisanych paragonów: „Koto” ze zdjęcia dostaje znaną pisownię, zamiast zakładać drugi produkt. */
const boughtNames = () => knownNames(useExpensesStore.getState().expenses.flatMap((e) => (e.receiptItems ?? []).filter((i) => i.kind !== 'deposit').map((i) => i.name)));

/** Paragon ze zdjęcia w formularzu wydatku (2026-12-28). `onText` dostaje tekst i idzie tą samą drogą co wklejka. */
export function useReceiptPhoto(onText: (text: string) => void) {
  const [state, setState] = useState<PhotoState>({ kind: 'idle' });
  const run = useRef(0); // zamknięty formularz albo nowe zdjęcie = stary odczyt już nic nie wpisuje
  useEffect(() => () => { run.current++; }, []);

  const read = async (path: string) => {
    const me = ++run.current, pdf = /\.pdf$/i.test(path);
    setState({ kind: 'reading' });
    try {
      const all = photoReceipts(await readReceiptPhoto(path), boughtNames());
      if (me !== run.current) return;
      if (!all.length) { setState({ kind: 'error', text: pdf ? 'W tym pliku nie widać paragonu.' : 'Nie widać paragonu. Zrób zdjęcie z bliska, na płasko i przy dobrym świetle.' }); haptic.warn(); return; }
      setState({ kind: 'done', all, at: 0 });
      onText(all[0].text);
      haptic.success();
    } catch (e: any) {
      logError('paragon ze zdjęcia', e);
      if (me !== run.current) return;
      setState({ kind: 'error', text: /memory|OutOfMemory|bind/i.test(String(e?.message)) ? 'Zabrakło pamięci w telefonie. Zamknij inne aplikacje i spróbuj jeszcze raz.' : pdf ? 'Nie udało się odczytać pliku. PDF z hasłem trzeba najpierw odblokować.' : 'Nie udało się odczytać zdjęcia. Spróbuj jeszcze raz.' });
      haptic.warn();
    }
  };
  const take = async (from: ReceiptSource) => {
    haptic.tap();
    try {
      const path = await pickReceiptPhoto(from);
      if (path) await read(path);
    } catch {
      setState({ kind: 'error', text: from === 'camera' ? 'Nie udało się otworzyć aparatu.' : from === 'pdf' ? 'Nie udało się otworzyć pliku.' : 'Nie udało się otworzyć galerii.' });
    }
  };
  const choose = (i: number) => {
    if (state.kind !== 'done' || i === state.at) return;
    haptic.select();
    setState({ ...state, at: i });
    onText(state.all[i].text);
  };
  const reset = () => { run.current++; setState({ kind: 'idle' }); };
  return { state, read, take, choose, reset };
}

/** Wybór: aparat, galeria albo plik PDF (e-paragon). */
export function PhotoPanel({ take }: { take: (from: ReceiptSource) => void }) {
  const s = makeS();
  return (
    <View style={s.panel}>
      <View style={s.row}>
        <TouchableOpacity style={s.btn} onPress={() => take('camera')} activeOpacity={0.7}>
          <Camera size={16} color={colors.text.bright} />
          <Text style={s.btnLabel} numberOfLines={1}>Zrób zdjęcie</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.btn} onPress={() => take('gallery')} activeOpacity={0.7}>
          <Images size={16} color={colors.text.bright} />
          <Text style={s.btnLabel} numberOfLines={1}>Z galerii</Text>
        </TouchableOpacity>
      </View>
      {receiptPdfAvailable && (
        <TouchableOpacity style={[s.btn, s.wide]} onPress={() => take('pdf')} activeOpacity={0.7}>
          <FileText size={16} color={colors.text.bright} />
          <Text style={s.btnLabel} numberOfLines={1}>E-paragon PDF</Text>
        </TouchableOpacity>
      )}
      <Text style={s.hint}>Cały paragon w kadrze, na płasko. Zdjęcie nie wychodzi z telefonu i znika po odczycie.</Text>
    </View>
  );
}

/** Pasek stanu: czytanie, błąd, wybór z kilku paragonów, kontrola sumy. */
export function PhotoStatus({ state, choose, mismatch, seen }: { state: PhotoState; choose: (i: number) => void; mismatch: boolean; seen: boolean }) {
  const s = makeS();
  if (state.kind === 'idle') return null;
  if (state.kind === 'reading') {
    return (
      <View style={s.status} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={colors.text.secondary} />
        <Text style={s.statusText}>Czytam paragon, to potrwa kilka sekund…</Text>
      </View>
    );
  }
  if (state.kind === 'error') return <View style={s.status} accessibilityLiveRegion="polite"><Text style={s.statusText}>{state.text}</Text></View>;
  const r = state.all[state.at];
  // Różnicę pokazuje już formularz („Na paragonie… różnica…”), liczoną na bieżąco po poprawkach.
  const foreign = foreignCurrency(r.text);
  const note = foreign ? `Paragon w ${foreign}: wpisz kwotę w złotych.` : r.total <= 0 && !seen ? 'Nie widać sumy na zdjęciu, sprawdź kwotę.' : r.sure && !mismatch ? 'Pozycje zgadzają się z sumą na paragonie.' : null;
  if (!note && state.all.length < 2) return null;
  return (
    <View style={s.done}>
      {state.all.length > 1 && (
        <View style={s.chips}>
          {state.all.map((x, i) => (
            <TouchableOpacity key={i} style={[s.chip, i === state.at && s.chipOn]} onPress={() => choose(i)} activeOpacity={0.7}>
              <Text style={[s.chipLabel, i === state.at && s.chipLabelOn]} numberOfLines={1}>{`${x.storeName ?? `Paragon ${i + 1}`}${x.total > 0 ? ` · ${zl(x.total)}` : ''}`}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {note && <Text style={s.hint}>{note}</Text>}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  panel: { gap: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[2] },
  btn: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], paddingHorizontal: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in },
  wide: { flex: 0 },
  btnLabel: { flexShrink: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.bright },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 48, paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in },
  statusText: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  done: { gap: spacing[2], marginBottom: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { minHeight: 40, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
}));
