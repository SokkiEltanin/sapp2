import { goBack } from '@/services/nav';
import { offerUndo, removeWithUndo } from '@/services/undo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Keyboard, View, Text, StyleSheet, TouchableOpacity, TextInput, Platform, Pressable, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { CommonActions } from '@react-navigation/native';
import { stackAfterPin } from '@/services/notesNav';
import { ChevronLeft, Pin, PinOff, Trash2, Plus, Share2, Folder, PenLine, Type, NotebookText, Eye, PaintBucket, EllipsisVertical, ListChecks, ListPlus, ListEnd, ListX } from 'lucide-react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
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
import { emptyLists, insertList, itemsIn, joinNote, noteHas, removeList, shiftStrokes, splitNote, type NoteBody } from '@/utils/noteBlocks';
import DrawingCanvas, { type DrawTool } from '@/components/notes/DrawingCanvas';
import DrawTools, { PEN_COLORS, PEN_WIDTHS, usePressure, type DrawPanel } from '@/components/notes/DrawTools';
import ListBlock, { LIST_GEO } from '@/components/notes/ListBlock';
import RichTextEditor, { type RichControl } from '@/components/notes/RichTextEditor';
import { isEn } from '@/i18n';
import { haptic } from '@/utils/haptics';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { usePenStore } from '@/store/penStore';

// Jedna notatka zamiast trzech rodzajów (2026-12-31, user: „jeden taki sandbox”): tekst z listami w środku i rysunek na tej
// samej stronie. Tryb wybiera się na dole, a jego kolor biorą narzędzia i kursor (niebieski tekst, zielona lista, biały
// rysunek); stuknięcie w treść samo przełącza tryb. Układ treści: utils/noteBlocks.ts.
// Edytor notatki (2026-11-14). Pełny ekran (rysowanie potrzebuje miejsca).
// Zapis: tekst/lista lokalnie w stanie, do store'a z opóźnieniem 400 ms (pisanie
// nie zapisuje persist przy każdej literze); rysunek — po każdej kresce. Wyjście z
// pustą notatką = notatka znika (bez śmieciowych pustych wpisów).
// Wiersz tekstu strony (RichTextEditor: 15/22 od 5 px) —
// linie wzoru wypadają pod wierszami.
const ROW = { step: 22, top: 5 };
type Mode = 'text' | 'list' | 'draw';
const MODES: [Mode, string, typeof Type][] = [['text', 'Tekst', Type], ['list', 'Lista', ListChecks], ['draw', 'Rysuj', PenLine]];
const modeColor = (m: Mode) => (m === 'text' ? colors.accent.blue : m === 'list' ? colors.accent.green : colors.text.bright);
type Doc = Pick<Note, 'text' | 'runs' | 'lists' | 'items'>;
const docOf = (n?: Note): Doc => ({ text: n?.text ?? '', runs: n?.runs, lists: n?.lists, items: n?.items ?? [] });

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
  const navigation = useNavigation();
  const note = useNotesStore((st) => st.notes.find((n) => n.id === id));
  const update = useNotesStore((st) => st.update);
  const setPinned = useNotesStore((st) => st.setPinned);
  const folders = useNotesStore((st) => st.folders);
  const [folderSheet, setFolderSheet] = useState<FolderSheetMode | null>(null);

  const [title, setTitle] = useState(note?.title ?? '');
  // Treść w jednym miejscu; `docRef` = najnowsza wersja dla szybkich zmian pod rząd (Enter, Enter).
  const [doc, setDocState] = useState<Doc>(() => docOf(note));
  const docRef = useRef(doc);
  const setDoc = (d: Doc) => { docRef.current = d; setDocState(d); };
  const kind = note?.kind ?? 'text';
  const body = useMemo(() => splitNote({ kind, ...doc }), [kind, doc]);
  const [tool, setTool] = useState<DrawTool>({ color: PEN_COLORS[0], width: PEN_WIDTHS[1], eraser: false, kind: 'pen' });
  const setPressure = usePressure();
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
  const [mode, setMode] = useState<Mode>(() => {
    if (!note) return 'text';
    const h = noteHas(note);
    return note.kind === 'drawing' && !h.text && !h.list ? 'draw' : note.kind === 'list' && !h.text ? 'list' : h.draw && !h.text && !h.list ? 'draw' : 'text';
  });
  const [part, setPart] = useState(0);            // pole tekstu z kursorem
  const [list, setList] = useState<string | null>(null); // lista, na której działa pasek
  const rich = useRef<RichControl | null>(null);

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
  const [drawPanel, setDrawPanel] = useState<DrawPanel>(null);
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
    // Miejsca list idą razem z tekstem.
    if (!('text' in p) || !('items' in p)) {
      const cur = docRef.current;
      setDoc({ ...('text' in p ? { text: cur.text, runs: cur.runs, lists: cur.lists } : { text: note.text ?? '', runs: note.runs, lists: note.lists }), items: 'items' in p ? cur.items : note.items ?? [] });
    }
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
    tidyRef.current();
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    if (n && isEmptyNote(n)) useNotesStore.getState().remove(n.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Rysunek jedzie z treścią ── Zmiana wysokości po edycji (nowy wiersz, pozycja, lista) przesuwa kreski leżące pod nią.
  const boxes = useRef(new Map<string, { y: number; h: number }>());
  const bodyH = useRef(0);
  const edit = useRef({ from: 0, until: 0 });
  const mark = (key: string) => {
    const b = boxes.current.get(key);
    if (b) edit.current = { from: b.y + b.h - 6, until: Date.now() + 1200 };
  };
  const moveDrawing = (from: number, dy: number) => {
    const n = useNotesStore.getState().notes.find((x) => x.id === id);
    if (!n || !n.strokes.length || pageW <= 0) return;
    const go = (st: NoteStroke[]) => shiftStrokes(st, from / pageW, dy / pageW);
    const next = go(n.strokes);
    if (next === n.strokes) return;
    const h = hist.current;
    hist.current = { past: h.past.map(go), future: h.future.map(go), cur: h.cur === n.strokes ? next : h.cur };
    useNotesStore.getState().update(n.id, { strokes: next });
  };
  const onBodyLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height, dy = h - bodyH.current, first = !bodyH.current;
    bodyH.current = h;
    if (first || Math.abs(dy) < 1 || Date.now() > edit.current.until) return;
    moveDrawing(edit.current.from, dy);
    edit.current.from += dy;
  };
  const place = (key: string) => (e: LayoutChangeEvent) => { const { y, height } = e.nativeEvent.layout; boxes.current.set(key, { y, h: height }); };

  // ── Treść ──
  const nowBody = () => splitNote({ kind, ...docRef.current });
  const putBody = (b: NoteBody, items = docRef.current.items) => {
    const j = joinNote(b);
    // Stara notatka „lista” bez list w środku (usunięta) nie może udawać, że nadal ją ma.
    const patch: Partial<Note> = { ...j, items, ...(kind === 'list' && !j.lists ? { kind: 'text' } : {}) };
    setDoc({ ...j, items });
    save(patch);
  };
  const setItems = (items: NoteItem[]) => putBody(nowBody(), items);
  // Wyjście: listy bez pozycji znikają, rysunek pod nimi podjeżdża.
  const tidyRef = useRef(() => {});
  tidyRef.current = () => {
    let b = nowBody(), items = docRef.current.items;
    const before = items, gone = emptyLists(b.lists, items);
    // Od dołu, żeby pozycje wyższych list były jeszcze aktualne.
    for (const l of docRef.current.lists || items.length ? [...b.lists].reverse() : []) {
      const blank = itemsIn(items, b.lists, l).filter((x) => !x.text.trim()), at = boxes.current.get(`l${l}`), whole = gone.includes(l);
      if (!whole && !blank.length) continue;
      // Ze znikającą listą schodzą się teksty nad i pod nią, więc znika też puste pole obok.
      const near = [b.parts[b.lists.indexOf(l) + 1], b.parts[b.lists.indexOf(l)]].find((x) => !x.text);
      const gap = whole && near ? boxes.current.get(`p${near.id}`)?.h ?? 0 : 0;
      if (at) moveDrawing(at.y + at.h - 6, whole ? -at.h - gap : -LIST_GEO.row * blank.length);
      items = items.filter((x) => !blank.includes(x));
      if (whole) b = removeList(b, l);
    }
    if (gone.length ? b.lists.length < nowBody().lists.length : items !== before) putBody(b, items);
    flush();
  };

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

  // „Cofnij” wstawia tylko usunięte pozycje na ich miejsca — to, co dopisano po usunięciu, zostaje (2026-12-27).
  const removeItems = (gone: NoteItem[], label: string | null) => {
    const ids = new Set(gone.map((x) => x.id));
    const items = docRef.current.items;
    const at = new Map(items.map((x, i) => [x.id, i]));
    const whole = { ...note, ...docRef.current };
    setItems(items.filter((x) => !ids.has(x.id)));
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
      const lists = nowBody().lists;
      mark(`l${gone[0]?.l && lists.includes(gone[0].l) ? gone[0].l : lists[0]}`);
      st.update(n.id, { items: next });
      setDoc({ ...docRef.current, items: next });
    });
  };
  const newItem = (l: string): NoteItem => ({ id: genNoteId('it'), text: '', done: false, l });
  const addItem = (l: string, afterId: string | null) => {
    mark(`l${l}`);
    const items = docRef.current.items, mine = itemsIn(items, nowBody().lists, l);
    const it = newItem(l);
    const i = items.findIndex((x) => x.id === (afterId ?? mine[mine.length - 1]?.id));
    const next = [...items];
    next.splice(i < 0 ? next.length : i + 1, 0, it);
    setItems(next);
    setMode('list'); setList(l); setFocusId(it.id);
  };
  const removeItem = (l: string, it: NoteItem, focusPrev?: boolean) => {
    mark(`l${l}`);
    const mine = itemsIn(docRef.current.items, nowBody().lists, l);
    const i = mine.findIndex((x) => x.id === it.id);
    if (focusPrev) {
      if (i > 0) setFocusId(mine[i - 1].id);
      else if (mine.length === 1) { dropList(l, false); return; }
    }
    removeItems([it], it.text.trim() ? `Usunięto: ${it.text.trim()}` : null);
  };
  /** Nowa lista pod wierszem z kursorem (w trybie Lista: pod bieżącą), od razu z pierwszą pozycją. */
  const newList = () => {
    const b = nowBody();
    const c = mode === 'list' && curList ? { part: b.lists.indexOf(curList) + 1, at: 0 } : rich.current?.cursor() ?? { part: b.parts.length - 1, at: 0 };
    const at = Math.min(c.part, b.parts.length - 1), l = genNoteId('l');
    mark(`p${b.parts[at].id}`);
    const it = newItem(l);
    putBody(insertList(b, at, c.at, l), [...docRef.current.items, it]);
    setMode('list'); setList(l); setFocusId(it.id);
  };
  const dropList = (l: string, undo: boolean) => {
    const b = nowBody(), i = b.lists.indexOf(l);
    if (i < 0) return;
    mark(`l${l}`);
    const mine = itemsIn(docRef.current.items, b.lists, l), before = docRef.current;
    putBody(removeList(b, l), before.items.filter((x) => !mine.includes(x)));
    setList(null); setMode('text'); rich.current?.focus(i);
    if (!undo || !mine.some((x) => x.text.trim())) return;
    flushRef.current();
    offerUndo('Usunięto listę', () => {
      flushRef.current();
      const st = useNotesStore.getState(), n = st.notes.find((x) => x.id === note.id);
      if (!n) { useNotesStore.setState({ notes: [...st.notes, { ...note, ...before, updatedAt: new Date().toISOString() }] }); return; }
      // Tekst dopisany po usunięciu zostaje: lista wraca na koniec, gdy notatka się zmieniła, inaczej na swoje miejsce.
      const same = n.text === joinNote(removeList(b, l)).text;
      const back = same ? joinNote(b) : joinNote({ parts: [...splitNote(n).parts, { id: l, text: '', runs: [] }], lists: [...splitNote(n).lists, l] });
      const items = [...n.items, ...mine.map((x) => ({ ...x, l })).filter((x) => !n.items.some((y) => y.id === x.id))];
      mark(`p${b.parts[i].id}`);
      st.update(n.id, { ...back, items });
      setDoc({ ...back, items });
    });
  };
  const curList = list && body.lists.includes(list) ? list : body.lists[Math.min(part, body.lists.length - 1)] ?? null;
  const curItems = curList ? itemsIn(doc.items, body.lists, curList) : [];
  const go = (m: Mode) => {
    haptic.tap(); flush(); setDrawPanel(null);
    if (m === 'draw') { Keyboard.dismiss(); if (Platform.OS === 'web') (document.activeElement as HTMLElement | null)?.blur?.(); setMode(m); return; }
    if (m === 'list') {
      if (!body.lists.length) { newList(); return; }
      setMode(m); setList(curList);
      if (curList && !curItems.length) addItem(curList, null);
      return;
    }
    setMode(m);
    rich.current?.focus(Math.min(part, body.parts.length - 1));
  };
  // Nowa kreska zamyka wysunięte panele narzędzi (2026-11-24, user: "zakładka pędzli zostaje").
  const strokesChange = (strokes: NoteStroke[]) => { putStrokes(strokes); if (drawPanel) setDrawPanel(null); };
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

  const togglePin = () => {
    haptic.tap();
    setPinned(note.id, !note.pinned);
    const st = note.pinned ? null : navigation.getState(), routes = st && stackAfterPin(st.routes);
    if (st && routes) navigation.dispatch(CommonActions.reset({ ...st, routes, index: routes.length - 1 } as any));
  };

  /** Do listy; pusta, dopiero co otwarta notatka nie zostaje po drodze. */
  const allNotes = () => {
    tidyRef.current();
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
          placeholder="Tytuł"
          placeholderTextColor={colors.text.muted}
          style={s.titleInput}
        />
        <TouchableOpacity onPress={togglePin} style={s.headBtn} hitSlop={8} accessibilityLabel={note.pinned ? 'Odepnij z Daily' : 'Przypnij w Daily'}>
          {note.pinned ? <Pin size={18} color={colors.accent.orange} /> : <PinOff size={18} color={colors.text.muted} />}
        </TouchableOpacity>
        {/* Rzadsze rzeczy pod „…” (2026-12-26) — pięć ikon zostawiało na tytuł ~90 px. */}
        <TouchableOpacity onPress={() => { haptic.tap(); flush(); setMenuOpen(true); }} style={s.headBtn} hitSlop={8} accessibilityLabel="Więcej: katalog, strona, usuń">
          <EllipsisVertical size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      {showPage && (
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

      {/* Klawiatura (2026-11-15, user: "klawiatura zasłania pisanie"): RN 0.81 na Androidzie jest edge-to-edge — okno nie
          kurczy się pod klawiaturę. Realna wysokość jako padding: narzędzia i tryby stoją nad nią. */}
      <View style={{ flex: 1, paddingBottom: kb }}>
        <RichTextEditor
          parts={body.parts}
          active={part}
          onActive={(i) => { setPart(i); setMode('text'); }}
          onChange={(i, t, r) => {
            const b = nowBody();
            if (!b.parts[i]) return;
            if (t.split('\n').length !== b.parts[i].text.split('\n').length || t.length !== b.parts[i].text.length) mark(`p${b.parts[i].id}`);
            putBody({ ...b, parts: b.parts.map((x, k) => (k === i ? { ...x, text: t, runs: r } : x)) });
          }}
          autoFocus={mode === 'text' && isEmptyNote(note)}
          control={rich}
          editable={mode !== 'draw'}
          ink={ink.text ? { text: ink.text, muted: ink.muted!, light: ink.light } : undefined}
          accent={modeColor('text')}
          placeholder={(i) => (mode === 'draw' ? '' : body.parts.length === 1 ? 'Pisz…' : i === body.parts.length - 1 ? 'Pisz dalej…' : '')}
        >
          {(field, bar) => (
            <>
              <View style={[{ flex: 1 }, pg?.bg ? { backgroundColor: pg.bg } : null]} onLayout={(e: LayoutChangeEvent) => setViewH(e.nativeEvent.layout.height)}>
                {/* GH ScrollView: w trybie rysunku przewija gest płótna (dwa palce / palec przy S-Penie) przez scrollTo —
                    natywny scroll wyłączony, bo wygrywał z kreską (2026-11-18). */}
                <GHScrollView ref={pageScroll} style={{ flex: 1 }} scrollEnabled={mode !== 'draw'} keyboardShouldPersistTaps="handled"
                  scrollEventThrottle={16} onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }}>
                  <View style={{ minHeight: Math.max(viewH, note.strokes.length ? strokesBottom(note.strokes, pageW) + 160 : 0) + extraPages * viewH }}
                    onLayout={(e: LayoutChangeEvent) => { setPageW(e.nativeEvent.layout.width); setPageH(e.nativeEvent.layout.height); setStorePageW(e.nativeEvent.layout.width); }}>
                    {!!pg?.pattern && pageW > 0 && (
                      <PagePattern pattern={pg.pattern} width={pageW} height={pageH} step={ROW.step} top={pg.pattern === 'lines' ? ROW.top + ROW.step : ROW.top} color={ink.pattern ?? colors.ui.line} />
                    )}
                    <View onLayout={onBodyLayout}>
                      {body.parts.map((p, i) => {
                        const l = body.lists[i];
                        return [
                          <View key={`p${p.id}`} onLayout={place(`p${p.id}`)}>{field(i)}</View>,
                          l ? (
                            <View key={`l${l}`} onLayout={place(`l${l}`)}>
                              <ListBlock items={itemsIn(doc.items, body.lists, l)} on={mode === 'list' && curList === l} drawing={mode === 'draw'} accent={modeColor('list')}
                                ink={ink.text ? { text: ink.text, muted: ink.muted! } : undefined} focusId={focusId}
                                onFocus={(x) => { setMode('list'); setList(l); setFocusId(x); }}
                                onText={(x, t) => { mark(`l${l}`); setItems(docRef.current.items.map((y) => (y.id === x ? { ...y, text: t } : y))); }}
                                onToggle={(x) => setItems(docRef.current.items.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))}
                                onAdd={(after) => addItem(l, after)}
                                onRemove={(x, prev) => removeItem(l, x, prev)}
                                onLeave={(x) => {
                                  mark(`l${l}`);
                                  setItems(docRef.current.items.filter((y) => y.id !== x.id));
                                  setMode('text'); rich.current?.focus(i + 1);
                                }} />
                            </View>
                          ) : null,
                        ];
                      })}
                    </View>
                    {/* Pusta reszta strony: stuknięcie = piszesz na końcu. */}
                    <Pressable style={{ flex: 1, minHeight: 60 }} onPress={() => rich.current?.focus(body.parts.length - 1)} accessible={false} />
                    {guide && note.pinned && cutY != null && (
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
              </View>
              <View style={s.dock}>
                {mode === 'text' ? bar : mode === 'draw' ? (
                  <DrawTools tool={tool} setTool={setTool} panel={drawPanel} setPanel={setDrawPanel} canUndo={note.strokes.length > 0} onUndo={undoStroke} />
                ) : (
                  <View style={s.listBar}>
                    <TouchableOpacity style={[s.tool, { backgroundColor: `${modeColor('list')}2E` }]} onPress={() => { haptic.tap(); if (curList) addItem(curList, null); else newList(); }} accessibilityLabel="Dodaj pozycję">
                      <Plus size={20} strokeWidth={2.4} color={modeColor('list')} />
                    </TouchableOpacity>
                    <TouchableOpacity style={s.tool} onPress={() => { haptic.tap(); newList(); }} accessibilityLabel="Nowa lista niżej">
                      <ListPlus size={19} color={colors.text.primary} />
                    </TouchableOpacity>
                    <Text style={s.listCount} numberOfLines={1}>{curItems.some((x) => x.text.trim()) ? `${curItems.filter((x) => x.done).length} ${isEn ? 'of' : 'z'} ${curItems.filter((x) => x.text.trim()).length}` : ''}</Text>
                    {curItems.some((x) => x.done) && (
                      <>
                        <TouchableOpacity style={s.tool} accessibilityLabel="Odhaczone na dół" onPress={() => {
                          haptic.tap();
                          const mine = new Set(curItems.map((x) => x.id)), all = docRef.current.items;
                          setItems([...all.filter((x) => !mine.has(x.id)), ...curItems.filter((x) => !x.done), ...curItems.filter((x) => x.done)]);
                        }}>
                          <ListEnd size={19} color={colors.text.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity style={s.tool} accessibilityLabel="Usuń odhaczone" onPress={() => { haptic.tap(); if (curList) mark(`l${curList}`); removeItems(curItems.filter((x) => x.done), 'Usunięto odhaczone'); }}>
                          <ListX size={19} color={colors.text.primary} />
                        </TouchableOpacity>
                      </>
                    )}
                    {curList && (
                      <TouchableOpacity style={s.tool} accessibilityLabel="Usuń listę" onPress={() => { haptic.tap(); dropList(curList, true); }}>
                        <Trash2 size={18} color={colors.text.muted} />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
                <View style={s.modes}>
                  {MODES.map(([m, label, Icon]) => {
                    const on = mode === m;
                    return (
                      <TouchableOpacity key={m} style={[s.mode, on && { backgroundColor: modeColor(m) }]} onPress={() => go(m)} activeOpacity={0.8}
                        accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Narzędzie: ${label}`}>
                        <Icon size={18} strokeWidth={2.4} color={on ? colors.bg.primary : modeColor(m)} />
                        <Text style={[s.modeTxt, on && { color: colors.bg.primary }]} numberOfLines={1}>{label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </>
          )}
        </RichTextEditor>
      </View>

      <AppBottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)} scrollable={false}
        onClosed={() => { const a = afterMenu.current; afterMenu.current = null; a?.(); }}>
        <View style={s.menu}>
          {([
            ['Katalog', folders.find((f) => f.id === note.folderId)?.name ?? 'bez katalogu', Folder, folders.find((f) => f.id === note.folderId)?.color, () => setFolderSheet({ kind: 'pick', noteId: note.id, current: note.folderId ?? null })],
            ['Strona notatki', 'kolor i wzór', PaintBucket, pg?.bg, () => setShowPage((v) => !v)],
            ...(note.strokes.length ? [[Platform.OS === 'web' ? 'Zapisz rysunek jako obraz' : 'Udostępnij rysunek', '', Share2, undefined, exportDrawing]] : []),
            ...(note.pinned ? [['Linia kafelka w Daily', guide ? 'widać' : 'ukryta', Eye, undefined, toggleGuide]] : []),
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

  dock: { paddingHorizontal: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[2], gap: spacing[2] },
  listBar: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5, borderRadius: radius.lg, backgroundColor: c.bg.card },
  tool: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  listCount: { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted },
  modes: { flexDirection: 'row', gap: spacing[2] },
  mode: { flex: 1, minWidth: 0, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: radius.lg, backgroundColor: c.bg.card },
  modeTxt: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  addPage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginHorizontal: spacing[3], marginVertical: spacing[3], paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border.default },
  addPageTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  guide: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted, opacity: 0.45 },
  guideLabel: { position: 'absolute', right: spacing[3], top: -16, fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));

export { ErrorBoundary } from '@/components/ScreenError';
