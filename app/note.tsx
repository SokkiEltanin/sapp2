import { goBack } from '@/services/nav';
import { create } from 'zustand';
import { offerUndo, removeWithUndo } from '@/services/undo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Platform, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Pin, PinOff, Trash2, Check, X, Plus, Undo2, Share2, Eraser, Pencil, Folder, Brush, PenLine, Type, NotebookText, Eye, EyeOff, Hand, Highlighter, PaintBucket, EllipsisVertical } from 'lucide-react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import ColorPicker from '@/components/notes/ColorPicker';
import ColorCreator from '@/components/notes/ColorCreator';
import PagePattern from '@/components/notes/PagePattern';
import { PAGE_PRESETS, PATTERNS, pageInk } from '@/utils/notePage';
import type { NotePageStyle } from '@/types/notes';
import { StrokesLayer, StrokesExport } from '@/components/notes/DrawingCanvas';
import { strokesSvg, exportFrame, EXPORT_W } from '@/utils/drawingExport';
import { useNoteViewStore, tileCutY } from '@/store/noteViewStore';
import FolderSheet, { type FolderSheetMode } from '@/components/notes/FolderSheet';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useNotesStore, genNoteId } from '@/store/notesStore';
import type { Note, NoteItem, NoteStroke } from '@/types/notes';
import { isEmptyNote } from '@/utils/notes';
import DrawingCanvas, { type DrawTool, type PressureInfo, type PenKind } from '@/components/notes/DrawingCanvas';
import RichTextEditor from '@/components/notes/RichTextEditor';
import { hasFormatting, type TextRun } from '@/utils/richText';
import { haptic } from '@/utils/haptics';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { usePenStore } from '@/store/penStore';

// Edytor notatki (2026-11-14). Pełny ekran (rysowanie potrzebuje miejsca).
// Zapis: tekst/lista lokalnie w stanie, do store'a z opóźnieniem 400 ms (pisanie
// nie zapisuje persist przy każdej literze); rysunek — po każdej kresce. Wyjście z
// pustą notatką = notatka znika (bez śmieciowych pustych wpisów).
const PEN_COLORS = ['#F2F2F2', '#EF4444', '#FBBF24', '#22C55E', '#60A5FA', '#A78BFA'];
// Grubości (2026-11-18): 5 do wyboru w panelu pióra — kółko w podglądzie ma realny rozmiar kreski.
const PEN_WIDTHS = [2, 4, 6, 9, 14];
// Narzędzia (2026-11-22, user: "więcej pędzli / ołówków"): rysowanie w DrawingCanvas's strokeEl.
const PEN_KINDS: [PenKind, string, string, typeof PenLine][] = [
  ['pen', 'Pióro', 'stała grubość', PenLine],
  ['brush', 'Pędzel', 'nacisk = grubość', Brush],
  ['pencil', 'Ołówek', 'cienki, jak grafit', Pencil],
  ['marker', 'Zakreślacz', 'przezroczysty', Highlighter],
];
const kindIcon = (k: PenKind) => (PEN_KINDS.find((x) => x[0] === k) ?? PEN_KINDS[0])[3];
// Wiersz tekstu strony (RichTextEditor: natywnie 15/22 od 8 px, komputer 16/24 od 12 px) —
// linie wzoru wypadają pod wierszami.
const ROW = Platform.OS === 'web' ? { step: 24, top: 12 } : { step: 22, top: 8 };

// Dolna krawędź rysunku w px (kreski trzymane w jednostkach szerokości) — strona
// rośnie, żeby było miejsce pod najniższą kreską.
function strokesBottom(strokes: NoteStroke[], w: number): number {
  let max = 0;
  for (const st of strokes) for (let i = 1; i < st.p.length; i += 2) if (st.p[i] > max) max = st.p[i];
  return max * w;
}

export default function NoteScreen() {
  const kb = useKeyboardHeight();
  const s = makeS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const note = useNotesStore((st) => st.notes.find((n) => n.id === id));
  const update = useNotesStore((st) => st.update);
  const remove = useNotesStore((st) => st.remove);
  const setPinned = useNotesStore((st) => st.setPinned);
  const folders = useNotesStore((st) => st.folders);
  const [folderSheet, setFolderSheet] = useState<FolderSheetMode | null>(null);

  const [title, setTitle] = useState(note?.title ?? '');
  const [text, setText] = useState(note?.text ?? '');
  const [runs, setRuns] = useState<TextRun[] | undefined>(note?.runs);
  const [items, setItems] = useState<NoteItem[]>(note?.items ?? []);
  const [tool, setTool] = useState<DrawTool>({ color: PEN_COLORS[0], width: PEN_WIDTHS[1], eraser: false, kind: 'pen' });
  // Odczyt nacisku (2026-11-18, user: "rysowanie laguje"): stan w małym store poza ekranem —
  // wcześniej useState tutaj przerysowywał CAŁY ekran notatki (edytor tekstu!) 10×/s w trakcie
  // rysowania. Teraz odświeża się tylko <PressureLabel>. Ostatni odczyt zostaje 2 s.
  const pressureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setPressure = useCallback((p: PressureInfo | null) => {
    if (pressureTimer.current) clearTimeout(pressureTimer.current);
    if (p) usePressureLive.setState({ p });
    else pressureTimer.current = setTimeout(() => usePressureLive.setState({ p: null }), 2000);
  }, []);
  // Tekst + rysunek w jednej notatce (2026-11-15, user: "połączyć TEKST RYSUNEK... po
  // prostu narzędzie wybrać tekst albo rysunek"): przełącznik narzędzia na dole, kreski
  // leżą na tej samej "stronie" co tekst i przewijają się razem z nim.
  // S-Pen (2026-11-18): palec przewija dopiero, gdy appka wykryła rysik (inaczej bez rysika
  // nie dałoby się rysować); "+ strona" dokłada wysokość ekranu pod rysunkiem.
  const penFinger = usePenStore((st) => st.fingerScroll);
  const penSeen = usePenStore((st) => st.stylusSeen);
  const penScroll = penFinger && penSeen;
  const penButton = usePenStore((st) => st.buttonEraser);
  const [extraPages, setExtraPages] = useState(0);
  const pageScroll = useRef<any>(null);
  const pageY = useRef(0);
  const pageY0 = useRef(0);
  const [mode, setMode] = useState<'text' | 'draw'>(note?.kind === 'drawing' || (!!note && !note.text && note.strokes.length > 0) ? 'draw' : 'text');

  // Cofnij / ponów kreskę (2026-11-24, user: "na komputerze Ctrl+Z, żeby cofało ostatnią linię").
  // Przycisk Cofnij i skróty robią to samo; cofnięte kreski czekają na "ponów" (Ctrl+Y /
  // Ctrl+Shift+Z), dopóki nie narysujesz nowej (wtedy ponawianie przepada, jak w edytorach).
  // Historia CAŁYCH list kresek (2026-12-27): po gumce „Cofnij” oddaje startą kreskę, wcześniej kasowało następną.
  // Kreski zmienione na innym urządzeniu (inna lista niż ostatnio zapisana stąd) kasują historię.
  const hist = useRef<{ past: NoteStroke[][]; future: NoteStroke[][]; cur: NoteStroke[] | null }>({ past: [], future: [], cur: null });
  const putStrokes = useCallback((next: NoteStroke[]) => {
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    if (!n) return;
    const h = hist.current;
    hist.current = { past: [...(h.cur == null || h.cur === n.strokes ? h.past : []), n.strokes].slice(-50), future: [], cur: next };
    useNotesStore.getState().update(n.id, { strokes: next });
  }, [id]);
  const undoStroke = useCallback(() => {
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    if (!n) return;
    const h = hist.current, mine = h.cur === n.strokes;
    const past = mine ? h.past : [];
    // Świeżo otwarta notatka nie ma historii — wtedy schodzi ostatnia kreska.
    const prev = past.length ? past[past.length - 1] : n.strokes.length ? n.strokes.slice(0, -1) : null;
    if (!prev) return;
    hist.current = { past: past.slice(0, -1), future: [...(mine ? h.future : []), n.strokes], cur: prev };
    useNotesStore.getState().update(n.id, { strokes: prev });
  }, [id]);
  const redoStroke = useCallback(() => {
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    const h = hist.current;
    if (!n || h.cur !== n.strokes || !h.future.length) return;
    const next = h.future[h.future.length - 1];
    hist.current = { past: [...h.past, n.strokes].slice(-50), future: h.future.slice(0, -1), cur: next };
    useNotesStore.getState().update(n.id, { strokes: next });
  }, [id]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      // Pisanie w polu tekstowym (w trybie tekstu) = zwykłe cofanie tekstu przeglądarki.
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (typing && mode === 'text') return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redoStroke(); else undoStroke();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, undoStroke, redoStroke]);
  const [viewH, setViewH] = useState(0);
  const [pageW, setPageW] = useState(0);
  const [pageH, setPageH] = useState(0);
  const [showPage, setShowPage] = useState(false); // panel: kolor i wzór strony
  const [pageCreator, setPageCreator] = useState(false);
  // Linia "widoczne na Dashboardzie" (2026-11-15) — store/noteViewStore.ts.
  const tile = useNoteViewStore((st) => st.tile);
  const guide = useNoteViewStore((st) => st.guide);
  const toggleGuide = useNoteViewStore((st) => st.toggleGuide);
  const setStorePageW = useNoteViewStore((st) => st.setPageW);
  const cutY = tileCutY(tile, pageW);
  const [showColors, setShowColors] = useState(false);
  const [showPen, setShowPen] = useState(false); // panel: pióro/pędzel + grubość
  const [menuOpen, setMenuOpen] = useState(false);
  const afterMenu = useRef<(() => void) | null>(null); // następne okno dopiero po zamknięciu tego
  // Eksport rysunku jako obraz (2026-11-24): komputer = PNG z <canvas>, telefon = niewidoczny
  // StrokesExport → toDataURL → plik w cache → systemowe "Udostępnij" (expo-sharing, nowe APK).
  const [exportReq, setExportReq] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const exportRef = useRef<any>(null);
  useEffect(() => {
    if (!exportMsg) return;
    const t = setTimeout(() => setExportMsg(null), 3500);
    return () => clearTimeout(t);
  }, [exportMsg]);
  useEffect(() => {
    if (!exportReq || Platform.OS === 'web') return;
    const t = setTimeout(() => {
      const svg = exportRef.current;
      if (!svg?.toDataURL) { setExportReq(false); setExportMsg('Nie udało się zrobić obrazu'); return; }
      svg.toDataURL(async (b64: string) => {
        setExportReq(false);
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const Sharing = require('expo-sharing');
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const FileSystem = require('expo-file-system/legacy');
          const uri = `${FileSystem.cacheDirectory}rysunek-${Date.now()}.png`;
          await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Udostępnij rysunek' });
        } catch {
          setExportMsg('Udostępnianie obrazu działa od nowej wersji appki (APK)');
        }
      });
    }, 80);
    return () => clearTimeout(t);
  }, [exportReq]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Partial<Note>>({});

  const flush = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (id && Object.keys(pending.current).length) { update(id, pending.current); pending.current = {}; }
  };
  const save = (patch: Partial<Note>) => {
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };

  // Zmiana z drugiego urządzenia przy otwartej notatce (2026-12-26): pola, których tu właśnie nie edytujesz, biorą nową
  // wersję — wcześniej pierwsza litera zapisywała stary tekst na nowy.
  useEffect(() => {
    if (!note) return;
    const p = pending.current;
    if (!('title' in p)) setTitle(note.title ?? '');
    if (!('text' in p)) { setText(note.text ?? ''); setRuns(note.runs); }
    if (!('items' in p)) setItems(note.items ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.updatedAt]);

  // Schowanie appki / zamknięcie karty przed upływem 400 ms gubiło ostatnie słowa.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') flushRef.current(); });
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const onHide = () => flushRef.current();
    if (web) window.addEventListener('pagehide', onHide);
    return () => { sub.remove(); if (web) window.removeEventListener('pagehide', onHide); };
  }, []);

  // Wyjście: dopisz zaległe zmiany; pusta notatka znika.
  useEffect(() => () => {
    flush();
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    if (n && isEmptyNote(n)) useNotesStore.getState().remove(n.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!note) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.header}>
          <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.headBtn}><ChevronLeft size={22} color={colors.text.primary} /></TouchableOpacity>
        </View>
        <Text style={s.missing}>Tej notatki już nie ma.</Text>
      </SafeAreaView>
    );
  }

  const setItemsSave = (next: NoteItem[]) => { setItems(next); save({ items: next }); };
  // „Cofnij” wstawia tylko usunięte pozycje na ich miejsca — to, co dopisano po usunięciu, zostaje (2026-12-27).
  const removeItems = (gone: NoteItem[], label: string | null) => {
    const ids = new Set(gone.map((x) => x.id));
    const at = new Map(items.map((x, i) => [x.id, i]));
    const whole = { ...note, title: note.title, items };
    setItemsSave(items.filter((x) => !ids.has(x.id)));
    if (!label) return;
    flushRef.current(); // zapis od razu: dzwoneczek porównuje store sprzed i po
    offerUndo(label, () => {
      flushRef.current();
      const st = useNotesStore.getState();
      const n = st.notes.find((x) => x.id === note.id);
      // Notatka zniknęła jako pusta po wyjściu — wraca z usuniętymi pozycjami.
      if (!n) { useNotesStore.setState({ notes: [...st.notes, { ...whole, items: gone, updatedAt: new Date().toISOString() }] }); return; }
      const next = [...n.items];
      for (const g of gone) if (!next.some((x) => x.id === g.id)) next.splice(Math.min(at.get(g.id) ?? next.length, next.length), 0, g);
      st.update(n.id, { items: next });
      setItems(next);
    });
  };
  const addItem = (afterIdx?: number) => {
    const it: NoteItem = { id: genNoteId('it'), text: '', done: false };
    const next = [...items];
    next.splice(afterIdx == null ? next.length : afterIdx + 1, 0, it);
    setItemsSave(next);
    setFocusId(it.id);
  };
  // Nowa kreska zamyka wysunięte panele narzędzi (2026-11-24, user: "zakładka pędzli zostaje").
  const strokesChange = (strokes: NoteStroke[]) => { putStrokes(strokes); if (showPen) setShowPen(false); if (showColors) setShowColors(false); };
  const exportDrawing = () => {
    haptic.tap();
    const bg = note.page?.bg ?? colors.bg.primary;
    if (Platform.OS !== 'web') { if (note.strokes.length) setExportReq(true); return; }
    const r = strokesSvg(note.strokes, { bg, light: ink.light });
    if (!r) return;
    const img = new (window as any).Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = r.w; c.height = r.h;
      c.getContext('2d')!.drawImage(img, 0, 0);
      c.toBlob((blob) => {
        if (!blob) return;
        const name = `${(note.title || 'rysunek').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'rysunek'}.png`;
        const file = new File([blob], name, { type: 'image/png' });
        const nav = navigator as any;
        if (nav.canShare?.({ files: [file] })) { nav.share({ files: [file], title: note.title || 'Rysunek' }).catch(() => {}); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        setExportMsg(`Zapisano ${name}`);
      }, 'image/png');
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}`;
  };
  // Strona (2026-11-22): zapis od razu (jak kreski) — brak tła i wzoru = pole usunięte.
  const pg = note.page;
  const ink = pageInk(pg);
  const setPage = (patch: Partial<NotePageStyle>) => {
    const next: NotePageStyle = { ...pg, ...patch };
    if (!next.bg) delete next.bg;
    if (!next.pattern || next.pattern === 'none') delete next.pattern;
    update(note.id, { page: Object.keys(next).length ? next : undefined });
  };

  /** Do listy; pusta, dopiero co otwarta notatka nie zostaje po drodze. */
  const allNotes = () => {
    flush();
    const n = useNotesStore.getState().notes.find((x) => x.id === note.id);
    if (n && isEmptyNote(n)) useNotesStore.getState().remove(n.id);
    router.dismissTo('/notes' as any);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.headBtn} hitSlop={{ top: 8, bottom: 8, left: 8 }}><ChevronLeft size={22} color={colors.text.primary} /></TouchableOpacity>
        {/* Lista notatek od razu w nagłówku (2026-12-29, user: „muszę kliknąć 3 kropki, później wszystkie notatki”). */}
        <TouchableOpacity onPress={() => { haptic.tap(); allNotes(); }} accessibilityLabel="Wszystkie notatki" style={s.headBtn} hitSlop={{ top: 8, bottom: 8 }}><NotebookText size={19} color={colors.text.primary} /></TouchableOpacity>
        <TextInput
          value={title}
          onChangeText={(t) => { setTitle(t); save({ title: t }); }}
          placeholder={note.kind === 'list' ? 'Lista' : note.kind === 'drawing' ? 'Rysunek' : 'Tytuł'}
          placeholderTextColor={colors.text.muted}
          style={s.titleInput}
        />
        <TouchableOpacity onPress={() => { haptic.tap(); setPinned(note.id, !note.pinned); }} style={s.headBtn} hitSlop={8} accessibilityLabel={note.pinned ? 'Odepnij z Daily' : 'Przypnij w Daily'}>
          {note.pinned ? <Pin size={18} color={colors.accent.orange} /> : <PinOff size={18} color={colors.text.muted} />}
        </TouchableOpacity>
        {/* Rzadsze rzeczy pod „…” (2026-12-26) — pięć ikon zostawiało na tytuł ~90 px. */}
        <TouchableOpacity onPress={() => { haptic.tap(); flush(); setMenuOpen(true); }} style={s.headBtn} hitSlop={8} accessibilityLabel="Więcej: katalog, strona, usuń">
          <EllipsisVertical size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      {showPage && note.kind !== 'list' && (
        <View style={s.pagePanel}>
          <Text style={s.pageLabel}>Kolor strony</Text>
          <View style={s.pageRow}>
            <TouchableOpacity onPress={() => { haptic.tap(); setPage({ bg: undefined }); }} style={[s.pageSwatch, s.pageTheme, !pg?.bg && s.pageSwatchOn]} accessibilityLabel="Kolor strony: jak motyw">
              <Text style={s.pageThemeTxt}>A</Text>
            </TouchableOpacity>
            {PAGE_PRESETS.map((p) => (
              <TouchableOpacity key={p.bg} onPress={() => { haptic.tap(); setPage({ bg: p.bg }); }}
                style={[s.pageSwatch, { backgroundColor: p.bg }, pg?.bg?.toUpperCase() === p.bg && s.pageSwatchOn]} accessibilityLabel={`Kolor strony: ${p.label}`} />
            ))}
            {!!pg?.bg && !PAGE_PRESETS.some((p) => p.bg === pg.bg?.toUpperCase()) && <View style={[s.pageSwatch, { backgroundColor: pg.bg }, s.pageSwatchOn]} />}
            <TouchableOpacity onPress={() => { haptic.tap(); setPageCreator(true); }} style={[s.pageSwatch, s.pageCustom]} accessibilityLabel="Własny kolor strony">
              <Plus size={14} color={colors.text.primary} />
            </TouchableOpacity>
          </View>
          <Text style={s.pageLabel}>Wzór</Text>
          <View style={s.pageRow}>
            {PATTERNS.map((p) => {
              const on = (pg?.pattern ?? 'none') === p.id;
              return (
                <TouchableOpacity key={p.id} onPress={() => { haptic.tap(); setPage({ pattern: p.id }); }} style={[s.patBtn, on && s.patBtnOn]} accessibilityLabel={`Wzór strony: ${p.label}`}>
                  <View style={[s.patPreview, { backgroundColor: pg?.bg ?? colors.bg.primary }]}>
                    <PagePattern pattern={p.id} width={44} height={30} step={8} top={4} color={ink.pattern ?? colors.text.muted} />
                  </View>
                  <Text style={[s.patTxt, on && { color: colors.text.bright }]}>{p.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <ColorCreator visible={pageCreator} initial={pg?.bg} onClose={() => setPageCreator(false)} onPick={(c) => setPage({ bg: c })} />
        </View>
      )}

      {(note.kind === 'text' || note.kind === 'drawing') && (
        // Klawiatura (2026-11-15, user: "klawiatura zasłania pisanie"): RN 0.81 na
        // Androidzie jest edge-to-edge — okno nie kurczy się pod klawiaturę, a
        // KeyboardAvoidingView bez `behavior` nic nie robi. Realna wysokość klawiatury
        // jako padding — pasek formatowania i przełącznik Tekst/Rysunek nad nią.
        <View style={{ flex: 1, paddingBottom: kb }}>
          <View style={[{ flex: 1 }, pg?.bg ? { backgroundColor: pg.bg } : null]} onLayout={(e: LayoutChangeEvent) => setViewH(e.nativeEvent.layout.height)}>
            {viewH > 0 && (
              <RichTextEditor
                text={text}
                runs={runs}
                onChange={(t, r) => { setText(t); setRuns(r); save({ text: t, runs: hasFormatting(r) ? r : undefined }); }}
                autoFocus={mode === 'text' && !note.text && note.strokes.length === 0}
                editable={mode === 'text'}
                toolbar={mode === 'text'}
                page={{
                  ink: ink.text ? { text: ink.text, muted: ink.muted!, light: ink.light } : undefined,
                  // Nieskończona strona (2026-11-18): "+ strona" na dole dokłada wysokość ekranu.
                  minHeight: Math.max(viewH - 54, strokesBottom(note.strokes, pageW) + 160) + extraPages * Math.max(1, viewH - 54),
                  wrap: (field) => (
                    // GH ScrollView: rysik aktywuje gest kreski (scroll się nie rusza), palec przy
                    // `fingerScroll` odpada z gestu i przewija stronę.
                    // W trybie rysunku przewija gest płótna (dwa palce / palec przy S-Penie) przez
                    // scrollTo — natywny scroll wyłączony, bo wygrywał z kreską (2026-11-18).
                    <GHScrollView ref={pageScroll} style={{ flex: 1 }} scrollEnabled={mode === 'text'} keyboardShouldPersistTaps="handled"
                      scrollEventThrottle={16} onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }}>
                      <View onLayout={(e: LayoutChangeEvent) => { setPageW(e.nativeEvent.layout.width); setPageH(e.nativeEvent.layout.height); setStorePageW(e.nativeEvent.layout.width); }}>
                        {!!pg?.pattern && pageW > 0 && (
                          <PagePattern pattern={pg.pattern} width={pageW} height={pageH} step={ROW.step} top={pg.pattern === 'lines' ? ROW.top + ROW.step : ROW.top} color={ink.pattern ?? colors.ui.line} />
                        )}
                        {field}
                        {guide && cutY != null && (
                          <View style={[s.guide, { top: cutY }]} pointerEvents="none">
                            <Text style={s.guideLabel}>widoczne w Daily ↑</Text>
                          </View>
                        )}
                        {mode === 'draw' ? (
                          <View style={StyleSheet.absoluteFill}>
                            <DrawingCanvas strokes={note.strokes} onChange={strokesChange} tool={tool} light={ink.light} onPressure={setPressure} fingerScroll={penScroll} buttonEraser={penButton}
                              onScrollStart={() => { pageY0.current = pageY.current; }}
                              onScrollBy={(dy) => pageScroll.current?.scrollTo({ y: Math.max(0, pageY0.current - dy), animated: false })} />
                          </View>
                        ) : note.strokes.length > 0 && pageW > 0 ? (
                          <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <StrokesLayer strokes={note.strokes} width={pageW} height={Math.max(viewH, strokesBottom(note.strokes, pageW) + 160)} light={ink.light} />
                          </View>
                        ) : null}
                      </View>
                      {mode === 'draw' && (
                        <TouchableOpacity style={s.addPage} onPress={() => { haptic.tap(); setExtraPages((n) => n + 1); }} accessibilityLabel="Dodaj stronę">
                          <Plus size={16} color={colors.text.secondary} />
                          <Text style={s.addPageTxt}>strona niżej</Text>
                        </TouchableOpacity>
                      )}
                    </GHScrollView>
                  ),
                }}
              />
            )}
          </View>
          {/* Dolny pasek (2026-11-18, user: "navbar za duży — pióro/pędzel mniejsze, pisanie obok
              jako T"): JEDEN niski rząd ikon — T/✎ (tekst albo rysunek), przy rysunku: pióro,
              pędzel, palec, gumka, cofnij; oko = linia kafla. Kolory i grubości rząd niżej. */}
          {mode === 'draw' && showColors && (
            <View style={s.colorPanel}>
              <ColorPicker base={PEN_COLORS} value={tool.color} onPick={(c) => setTool((t) => ({ ...t, color: c, eraser: false }))} size={26} />
            </View>
          )}
          {/* Panel narzędzia (2026-11-18, user: "pędzel/pióro jako jedno, po kliknięciu wybór i
              wielkość kółeczka z wizualizacją"): rodzaj + grubość z podglądem w bieżącym kolorze. */}
          {mode === 'draw' && showPen && (
            <View style={s.penPanel}>
              <View style={s.penKinds}>
                {PEN_KINDS.map(([k, label, desc, Icon]) => {
                  const on = tool.kind === k;
                  return (
                    <TouchableOpacity key={k} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, kind: k, eraser: false })); setShowPen(false); }} style={[s.penKind, on && s.penKindOn]} accessibilityLabel={label}>
                      <Icon size={16} color={on ? colors.bg.primary : colors.text.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.penKindTxt, on && { color: colors.bg.primary }]}>{label}</Text>
                        <Text style={[s.penKindDesc, on && { color: colors.bg.primary, opacity: 0.7 }]} numberOfLines={1}>{desc}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={s.penWidths}>
                {PEN_WIDTHS.map((w) => {
                  const on = tool.width === w;
                  const d = Math.max(4, w * 1.6);
                  return (
                    <TouchableOpacity key={w} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, width: w, eraser: false })); setShowPen(false); }} style={[s.penWidth, on && s.penWidthOn]} accessibilityLabel={`Grubość ${w}`}>
                      <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: tool.color }} />
                    </TouchableOpacity>
                  );
                })}
              </View>
              <PressureLabel brush={tool.kind === 'brush'} style={s.penPressure} />
            </View>
          )}
          {mode === 'draw' && (
            <View style={s.toolbar}>
              {PEN_COLORS.slice(0, 4).map((c) => (
                <TouchableOpacity key={c} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, color: c, eraser: false })); }}
                  style={[s.swatch, { backgroundColor: c }, !tool.eraser && tool.color === c && s.swatchOn]} accessibilityLabel={`Kolor ${c}`} />
              ))}
              <TouchableOpacity onPress={() => { haptic.tap(); setShowPen(false); setShowColors((v) => !v); }}
                style={[s.swatch, s.moreColors, !PEN_COLORS.slice(0, 4).includes(tool.color) && { backgroundColor: tool.color }, showColors && s.swatchOn]} accessibilityLabel="Więcej kolorów i moja paleta">
                {PEN_COLORS.slice(0, 4).includes(tool.color) ? <Plus size={13} color={colors.text.primary} /> : null}
              </TouchableOpacity>
            </View>
          )}
          <View style={s.modeSwitch}>
            <View style={s.seg}>
              {([['text', 'Tekst', Type], ['draw', 'Rysunek', PenLine]] as const).map(([m, label, Icon]) => {
                const on = mode === m;
                return (
                  <TouchableOpacity key={m} onPress={() => { haptic.tap(); flush(); setMode(m); setShowColors(false); setShowPen(false); }} style={[s.segBtn, on && s.toolOn]} accessibilityLabel={`Narzędzie: ${label}`}>
                    <Icon size={15} color={on ? colors.bg.primary : colors.text.primary} />
                  </TouchableOpacity>
                );
              })}
            </View>
            {mode === 'draw' && (
              <>
                <View style={s.sep} />
                {/* Jedno narzędzie: ikona pióra/pędzla + kropka w kolorze i grubości; stuknięcie = panel. */}
                <TouchableOpacity onPress={() => { haptic.tap(); setShowColors(false); setShowPen((v) => !v); if (tool.eraser) setTool((t) => ({ ...t, eraser: false })); }}
                  style={[s.penBtn, !tool.eraser && s.toolOn]} accessibilityLabel={`${PEN_KINDS.find((x) => x[0] === tool.kind)?.[1] ?? 'Pióro'} — zmień narzędzie i grubość`}>
                  {(() => { const KIcon = kindIcon(tool.kind); return <KIcon size={15} color={!tool.eraser ? colors.bg.primary : colors.text.primary} />; })()}
                  <View style={{ width: Math.max(4, tool.width * 0.9), height: Math.max(4, tool.width * 0.9), borderRadius: 8, backgroundColor: tool.color, borderWidth: 1, borderColor: 'rgba(127,127,127,0.6)' }} />
                </TouchableOpacity>
                {/* Palec rysuje / przewija — gdy appka wykryła S-Pena (inaczej palec zawsze rysuje). */}
                {penSeen && (
                  <TouchableOpacity onPress={() => { haptic.tap(); usePenStore.getState().set({ fingerScroll: !penFinger }); }}
                    style={[s.iconBtn, !penFinger && s.toolOn]} accessibilityLabel={penFinger ? 'Palec przewija — stuknij, żeby rysował' : 'Palec rysuje — stuknij, żeby przewijał'}>
                    <Hand size={15} color={!penFinger ? colors.bg.primary : colors.text.primary} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => { haptic.tap(); setTool((t) => ({ ...t, eraser: !t.eraser })); }} style={[s.iconBtn, tool.eraser && s.toolOn]} accessibilityLabel="Gumka">
                  <Eraser size={15} color={tool.eraser ? colors.bg.primary : colors.text.primary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { haptic.tap(); undoStroke(); }} style={s.iconBtn} accessibilityLabel={Platform.OS === 'web' ? 'Cofnij (Ctrl+Z)' : 'Cofnij'}>
                  <Undo2 size={15} color={note.strokes.length ? colors.text.primary : colors.text.muted} />
                </TouchableOpacity>
                <TouchableOpacity onPress={exportDrawing} disabled={!note.strokes.length} style={s.iconBtn}
                  accessibilityLabel={Platform.OS === 'web' ? 'Zapisz rysunek jako obraz' : 'Udostępnij rysunek jako obraz'}>
                  <Share2 size={15} color={note.strokes.length ? colors.text.primary : colors.text.muted} />
                </TouchableOpacity>
              </>
            )}
            <View style={{ flex: 1 }} />
            <TouchableOpacity onPress={() => { haptic.tap(); toggleGuide(); }} style={[s.iconBtn, mode === 'text' && s.guideWide, guide && s.guideBtnOn]}
              accessibilityLabel={guide ? 'Ukryj linię kafelka w Daily' : 'Pokaż linię kafelka w Daily'}>
              {guide ? <Eye size={15} color={colors.text.primary} /> : <EyeOff size={15} color={colors.text.muted} />}
              {mode === 'text' && <Text style={s.guideTxt}>linia kafelka</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {note.kind === 'list' && (
        <ScrollView style={{ marginBottom: kb }} contentContainerStyle={s.listWrap} keyboardShouldPersistTaps="handled">
          {items.map((it, idx) => (
            <View key={it.id} style={s.itemRow}>
              <TouchableOpacity
                style={[s.check, it.done && s.checkOn]}
                onPress={() => { haptic.toggle(!it.done); setItemsSave(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x))); }}
                hitSlop={6}
               accessibilityLabel={`Odhacz ${it.text || 'pozycję'}`} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }}>
                {it.done && <Check size={14} color={colors.bg.primary} />}
              </TouchableOpacity>
              <TextInput
                value={it.text}
                onChangeText={(t) => setItemsSave(items.map((x) => (x.id === it.id ? { ...x, text: t } : x)))}
                onSubmitEditing={() => addItem(idx)}
                multiline={Platform.OS !== 'web'} // web: multiline = Enter łamie wiersz i pole jest dwa razy za wysokie
                submitBehavior="submit"
                autoFocus={focusId === it.id}
                placeholder="Pozycja"
                placeholderTextColor={colors.text.muted}
                style={[s.itemInput, it.done && s.itemDone]}
                returnKeyType="next"
              />
              <TouchableOpacity onPress={() => { haptic.tap(); removeItems([it], it.text.trim() ? `Usunięto: ${it.text.trim()}` : null); }} hitSlop={12} accessibilityLabel={`Usuń pozycję ${it.text}`}>
                <X size={15} color={colors.text.muted} />
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity style={s.addRow} onPress={() => { haptic.tap(); addItem(); }} activeOpacity={0.7}>
            <Plus size={16} color={colors.text.secondary} />
            <Text style={s.addLabel}>Dodaj pozycję</Text>
          </TouchableOpacity>
          {items.some((i) => i.done) && (
            <TouchableOpacity onPress={() => { haptic.tap(); removeItems(items.filter((i) => i.done), 'Usunięto odhaczone'); }} style={s.clearDone} hitSlop={10}>
              <Text style={s.clearDoneLabel}>Usuń odhaczone ({items.filter((i) => i.done).length})</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      <AppBottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)} scrollable={false}
        onClosed={() => { const a = afterMenu.current; afterMenu.current = null; a?.(); }}>
        <View style={s.menu}>
          {([
            ['Katalog', folders.find((f) => f.id === note.folderId)?.name ?? 'bez katalogu', Folder, folders.find((f) => f.id === note.folderId)?.color, () => setFolderSheet({ kind: 'pick', noteId: note.id, current: note.folderId ?? null })],
            ...(note.kind !== 'list' ? [['Strona notatki', 'kolor i wzór', PaintBucket, pg?.bg, () => setShowPage((v) => !v)]] : []),
            ['Usuń notatkę', '', Trash2, colors.accent.redTxt, () => { removeWithUndo(useNotesStore, 'notes', note, `Usunięto notatkę${note.title ? `: ${note.title}` : ''}`); goBack(); }],
          ] as [string, string, typeof Folder, string | undefined, () => void][]).map(([label, val, Icon, tint, act]) => (
            <TouchableOpacity key={label} style={s.menuRow} activeOpacity={0.7} onPress={() => { haptic.tap(); afterMenu.current = act; setMenuOpen(false); }}>
              <Icon size={18} color={tint ?? colors.text.secondary} />
              <Text style={s.menuTxt} numberOfLines={1}>{label}</Text>
              {val ? <Text style={s.menuVal} numberOfLines={1}>{val}</Text> : null}
            </TouchableOpacity>
          ))}
        </View>
      </AppBottomSheet>
      <FolderSheet mode={folderSheet} onClose={() => setFolderSheet(null)} />
      {/* eksport na telefonie: niewidoczny rysunek poza ekranem → toDataURL */}
      {exportReq && Platform.OS !== 'web' && (() => {
        const W = EXPORT_W / 2;
        const f = exportFrame(note.strokes, W);
        return f ? (
          <View style={{ position: 'absolute', left: -10000, top: 0 }} pointerEvents="none">
            <StrokesExport ref={exportRef} strokes={note.strokes} width={W} y0={f.y0} height={f.h} bg={note.page?.bg ?? colors.bg.primary} light={ink.light} />
          </View>
        ) : null;
      })()}
      {exportMsg && <View style={s.exportMsg} pointerEvents="none"><Text style={s.exportMsgTxt}>{exportMsg}</Text></View>}
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  exportMsg: { position: 'absolute', left: 16, right: 16, bottom: 90, alignItems: 'center' },
  exportMsgTxt: { backgroundColor: c.ui.in2, color: c.text.bright, fontSize: 13, fontFamily: 'Inter_700Bold', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, overflow: 'hidden' },
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[2], paddingVertical: spacing[2] },
  headBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  menu: { gap: 6 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 50, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  menuTxt: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  menuVal: { maxWidth: '45%', fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  pagePanel: { marginHorizontal: spacing[3], marginBottom: spacing[2], padding: spacing[3], gap: 8, borderRadius: radius.lg, backgroundColor: c.bg.card, borderWidth: 1, borderColor: c.border.default },
  pageLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, letterSpacing: 0.3 },
  pageRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pageSwatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.border.default },
  pageSwatchOn: { borderWidth: 2.5, borderColor: c.accent.orange },
  pageTheme: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg.primary },
  pageThemeTxt: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.secondary },
  pageCustom: { alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed' },
  patBtn: { alignItems: 'center', gap: 4, padding: 4, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent' },
  patBtnOn: { borderColor: c.text.bright },
  patPreview: { width: 44, height: 30, borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: c.border.default },
  patTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  titleInput: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingVertical: 6 },
  missing: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, padding: spacing[4] },
  body: { flex: 1, fontSize: 15, lineHeight: 22, fontFamily: 'Inter_500Medium', color: c.text.primary, paddingHorizontal: spacing[4], paddingTop: spacing[2] },

  listWrap: { paddingHorizontal: spacing[4], paddingBottom: 60 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: c.ui.line },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.text.secondary, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: c.accent.green, borderColor: c.accent.green },
  itemInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_600SemiBold', color: c.text.primary, paddingVertical: 9 },
  itemDone: { color: c.text.muted, textDecorationLine: 'line-through' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[3] },
  addLabel: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  clearDone: { alignSelf: 'flex-start', marginTop: spacing[2] },
  clearDoneLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textDecorationLine: 'underline' },

  addPage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginHorizontal: spacing[3], marginVertical: spacing[3], paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border.default },
  addPageTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  canvasBox: { flex: 1, marginHorizontal: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card, overflow: 'hidden' },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingTop: spacing[2] },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], height: 32, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  modeLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  pressure: { flex: 1, textAlign: 'right', fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing[3], paddingVertical: 6 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: c.text.bright, transform: [{ scale: 1.12 }] },
  sep: { width: 1, height: 22, backgroundColor: c.ui.line, marginHorizontal: 4 },
  toolBtn: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border.default },
  toolOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  moreColors: { borderColor: c.border.default, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  colorPanel: { paddingHorizontal: spacing[3], paddingBottom: spacing[2] },
  penPanel: { marginHorizontal: spacing[3], marginBottom: 6, padding: spacing[3], gap: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card, borderWidth: 1, borderColor: c.border.default },
  penKinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  penKind: { flexGrow: 1, flexBasis: '46%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  penKindOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  penKindTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  penKindDesc: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  penWidths: { flexDirection: 'row', justifyContent: 'space-between' },
  penWidth: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  penWidthOn: { borderColor: c.text.bright, backgroundColor: c.ui.in2 },
  penPressure: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textAlign: 'center', marginTop: -4 },
  penBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 9, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  guide: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted, opacity: 0.45 },
  guideLabel: { position: 'absolute', right: spacing[3], top: -16, fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  guideBtn: { width: 40, height: 36, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center' },
  guideWide: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  guideTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  guideBtnOn: { borderColor: c.text.muted },
  modeSwitch: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.ui.line },
  seg: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  segBtn: { width: 32, height: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border.default },
  modeTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 36, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  modeTabOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  modeTabLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingHorizontal: spacing[4], paddingBottom: spacing[2] },
}));

const usePressureLive = create<{ p: PressureInfo | null }>(() => ({ p: null }));
function PressureLabel({ brush, style }: { brush: boolean; style: any }) {
  const pressure = usePressureLive((st) => st.p);
  return (
    <Text style={style} numberOfLines={1}>
      {pressure
        ? (pressure.stylus ? `Nacisk rysika ${Math.round((pressure.pressure ?? 0) * 100)}% · ×${pressure.factor.toFixed(2).replace('.', ',')}` : `Palec · grubość z szybkości ×${pressure.factor.toFixed(2).replace('.', ',')}`)
        : brush ? 'Rysuj S-Penem — mocniej = grubiej' : ''}
    </Text>
  );
}
