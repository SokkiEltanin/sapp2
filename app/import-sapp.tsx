import { goBack } from '@/services/nav';
import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClipboardPaste, FileJson, X, CheckCircle2, AlertTriangle } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { importSappPayload, type ImportResult } from '@/services/dataImportFromSapp';
import { haptic } from '@/utils/haptics';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';

// Ekran "Importuj dane z sapp" (2026-11-09, user: "musimy dodac zeby eksport
// zrobic z sapp danych do sapp2 - głównie zależy mi na finansach i paragonach
// wstecz oraz humor") — sapp i sapp2 to OSOBNE projekty Firebase, więc appka nie
// może po prostu sama sięgnąć po dane sapp. sapp JUŻ ma gotowy eksport (Ustawienia
// → Dane → "Kopia zapasowa" → eksportuje cały JSON, Share Sheet) — ten ekran to
// druga połówka: wklej treść tego pliku (otwórz go gdziekolwiek wylądował —
// mail/Drive/Pliki, zaznacz całość, kopiuj) ALBO wybierz plik bezpośrednio
// (2026-11-09, user: "daj w imporcie danych możliwość przesłania pliku json bo
// na tamtym koncie [nie dało się/nie wygodnie] wkleić a ja mam to jako plik") —
// appka sparsuje i wstawi wydatki/paragony, humor i (od 2026-11-11) subskrypcje (patrz
// src/services/dataImportFromSapp.ts po pełny opis mapowania — reszta bloku,
// kalendarz/zadania/praca/pojazdy, świadomie pomijana, sapp2 ma te podsystemy
// własne). Bezpieczne odpalić wielokrotnie — dedup po id, ponowny import tego
// samego pliku nic nie zdubluje.
//
// 2026-11-09, bug fix — user: "dane sie nie zaczynały złapało cała apke...
// nawet nie pokazuje wczytywanie danych". Dwie osobne przyczyny, obie
// naprawione: (1) `importSappPayload` sam dostał fix (patrz jego komentarz w
// dataImportFromSapp.ts — wstawianie było O(n) zapisów do AsyncStorage w
// pętli zamiast jednego); (2) TU, duży plik NIE trafia już do `text`/
// kontrolowanej `TextInput` — RN-owy multiline TextInput z megabajtami
// tekstu sam w sobie potrafi zawiesić UI thread (layout/miara tekstu przy
// KAŻDYM renderze). Plik wczytany przyciskiem trzyma się w `filePayload`
// (poza drzewem renderowanego tekstu) — ekran pokazuje tylko kompaktową
// kartę "nazwa + rozmiar", nie całą treść. Wklejanie (mniejsze, user widzi
// co wkleja) zostaje w `TextInput` bez zmian.
export default function ImportSappScreen() {
  const s = makeS();
  const ks = useKeyboardScroll();   // pole nisko na ekranie → przewiń nad klawiaturę
  const [text, setText] = useState('');
  const [filePayload, setFilePayload] = useState<{ name: string; content: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clearFile = () => { haptic.tap(); setFilePayload(null); };

  const pasteFromClipboard = async () => {
    const t = await Clipboard.getStringAsync();
    if (t) { haptic.tap(); setFilePayload(null); setText(t); }
  };

  // `expo-document-picker` — natywny system-file-picker (Storage Access
  // Framework na Androidzie, bez żadnego dodatkowego uprawnienia w app.json:
  // user sam wybiera plik w systemowym UI, appka dostaje tylko TEN jeden
  // URI). `copyToCacheDirectory: true`, bo niektóre providery (Google Drive,
  // mail-attachment) dają content:// URI nieczytelne bezpośrednio —
  // skopiowana wersja w cache zawsze czyta się przez `FileSystem`. Web ma
  // inną ścieżkę odczytu (`asset.file`, standardowy `File`/`Blob`) —
  // `expo-file-system`'s `readAsStringAsync` nie ogarnia tam `blob:` URI.
  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/*', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const content = asset.file ? await asset.file.text() : await FileSystem.readAsStringAsync(asset.uri);
      haptic.tap();
      setText('');
      setFilePayload({ name: asset.name || 'plik.json', content });
      setError(null);
      setResult(null);
    } catch {
      haptic.error();
      setError('Nie udało się odczytać wybranego pliku — spróbuj zamiast tego skopiować jego treść i wkleić poniżej.');
    }
  };

  const runImport = () => {
    const payload = filePayload?.content ?? text;
    if (!payload.trim() || importing) return;
    setError(null);
    setResult(null);
    setImporting(true);
    // Oddaj klatkę renderu (spinner + disabled przyciski) PRZED ciężką, synchroniczną
    // pracą — `importSappPayload` dla dużego eksportu i tak zajmie chwilę JS threada
    // (parsowanie + mapowanie tysięcy wpisów), bez tego `setImporting(true)` nigdy by
    // się nie zdążyło namalować (ta sama klatka co wywołanie importu).
    setTimeout(() => {
      try {
        const r = importSappPayload(payload);
        haptic.success();
        setResult(r);
      } catch {
        haptic.error();
        setError('Nie udało się odczytać tego jako eksport sapp — sprawdź, czy to CAŁY plik JSON (nie jego fragment).');
      } finally {
        setImporting(false);
      }
    }, 30);
  };

  const hasPayload = !!(filePayload || text.trim());

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Importuj z sapp" onBack={goBack} />

      <ScrollView ref={ks.ref} onScroll={ks.onScroll} scrollEventThrottle={16} contentContainerStyle={[s.scroll, ks.kb > 0 && { paddingBottom: spacing[4] + ks.kb }]} keyboardShouldPersistTaps="handled">
        <Text style={s.group}>Jak to zrobić</Text>
        <View style={s.card}>
          {['W sapp otwórz Ustawienia → Dane → „Kopia zapasowa” i wyeksportuj plik.', 'Tutaj wybierz ten plik albo wklej skopiowaną treść.', 'Stuknij „Importuj”.'].map((t, i) => (
            <View key={t} style={s.step}>
              <Text style={s.stepN}>{i + 1}</Text>
              <Text style={s.stepTxt}>{t}</Text>
            </View>
          ))}
        </View>

        <Text style={s.group}>Plik z sapp</Text>
        <View style={s.card}>
          <View style={s.pasteActions}>
            <TouchableOpacity onPress={() => { haptic.tap(); pickFile(); }} style={s.pasteBtn} activeOpacity={0.8} disabled={importing}>
              <FileJson size={16} color={colors.text.secondary} />
              <Text style={s.pasteBtnLabel}>Wybierz plik</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={pasteFromClipboard} style={s.pasteBtn} activeOpacity={0.8} disabled={importing}>
              <ClipboardPaste size={16} color={colors.text.secondary} />
              <Text style={s.pasteBtnLabel}>Wklej ze schowka</Text>
            </TouchableOpacity>
          </View>

          {filePayload ? (
            <View style={s.fileCard}>
              <FileJson size={16} color={colors.text.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={s.fileName} numberOfLines={1}>{filePayload.name}</Text>
                <Text style={s.fileSize}>{(filePayload.content.length / 1024).toFixed(0)} KB wczytane</Text>
              </View>
              <TouchableOpacity onPress={clearFile} style={s.fileClearBtn} hitSlop={8} disabled={importing} accessibilityLabel="Zamknij">
                <X size={14} color={colors.text.muted} />
              </TouchableOpacity>
            </View>
          ) : (
            <TextInput
              value={text}
              onChangeText={setText}
              style={s.textarea}
              multiline
              placeholder="Wklej tu całą treść pliku sapp-export-....json"
              placeholderTextColor={colors.text.muted}
              editable={!importing}
            />
          )}

          <TouchableOpacity
            style={[s.importBtn, (!hasPayload || importing) && s.importBtnDisabled]}
            onPress={() => { haptic.tap(); runImport(); }}
            disabled={!hasPayload || importing}
            activeOpacity={0.8}
          >
            {importing ? <ActivityIndicator size="small" color={colors.bg.primary} /> : null}
            <Text style={s.importBtnLabel}>{importing ? 'Importuję…' : 'Importuj'}</Text>
          </TouchableOpacity>
        </View>
        {!result && <Text style={s.hint}>Przejdą wydatki z paragonami, humor i stałe opłaty. Kalendarz i zadania zostają takie, jak tu masz. Ten sam plik możesz wczytać drugi raz, nic się nie zdubluje.</Text>}

        {error && (
          <View style={[s.card, s.errorCard]}>
            <AlertTriangle size={16} color={colors.accent.redTxt} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        {result && (
          <View style={[s.card, s.resultCard]}>
            <CheckCircle2 size={18} color={colors.accent.green} />
            <View style={{ flex: 1 }}>
              <Text style={s.resultTitle}>Zaimportowano</Text>
              <Text style={s.resultLine}>Wydatki/paragony: {result.expensesAdded} nowych{result.expensesSkipped > 0 ? ` (${result.expensesSkipped} już było)` : ''}</Text>
              <Text style={s.resultLine}>Humor: {result.moodAdded} nowych{result.moodSkipped > 0 ? ` (${result.moodSkipped} już było)` : ''}</Text>
              <Text style={s.resultLine}>Stałe opłaty: {result.subscriptionsAdded} nowych{result.subscriptionsSkipped > 0 ? ` (${result.subscriptionsSkipped} już było)` : ''}</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },

  scroll: { padding: spacing[4], paddingTop: spacing[2] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[3] },
  group: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, marginBottom: 6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 6 },
  stepN: { width: 28, height: 28, lineHeight: 28, borderRadius: 14, overflow: 'hidden', textAlign: 'center', backgroundColor: c.ui.in, fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.primary },
  stepTxt: { flex: 1, fontSize: 14, lineHeight: 19, fontFamily: 'Inter_600SemiBold', color: c.text.primary },

  hint: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, marginBottom: spacing[3] },

  pasteActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pasteBtn: {
    flexGrow: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3],
  },
  pasteBtnLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  textarea: {
    marginTop: spacing[2], minHeight: 110, backgroundColor: c.ui.in, borderRadius: radius.md,
    padding: spacing[3], fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.primary, textAlignVertical: 'top',
  },

  fileCard: {
    marginTop: spacing[2], flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    backgroundColor: c.ui.in, borderRadius: radius.md,
    paddingLeft: spacing[3], paddingRight: 4, paddingVertical: 6,
  },
  fileName: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  fileSize: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  fileClearBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  importBtn: {
    marginTop: spacing[3], backgroundColor: c.text.bright, borderRadius: radius.md, height: 50,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2],
  },
  importBtnDisabled: { opacity: 0.4 },
  importBtnLabel: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.bg.primary },

  errorCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  errorText: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, lineHeight: 17 },

  resultCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  resultTitle: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: 4 },
  resultLine: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 2 },
}));

export { ErrorBoundary } from '@/components/ScreenError';
