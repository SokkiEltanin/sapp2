import type { Note, NoteItem, NoteList, NoteStroke } from '@/types/notes';
import { fitRuns, normalize, sliceRuns, type TextRun } from './richText';

// Jedna notatka = tekst z listami w środku + rysunek na tej samej stronie (2026-12-31, user: „jeden sandbox, w którym
// mogę pisać, kliknąć dodaj listę”). `Note.text` zostaje jednym ciągiem, `lists` mówi, gdzie stoją listy. Czysta logika —
// edytor (app/note.tsx), kafel Daily (NotePage), karta (NoteCard), widget. Testy: __tests__/noteBlocks.test.ts.
export interface NotePart { id: string; text: string; runs: TextRun[] }
/** `parts[0]`, lista `lists[0]`, `parts[1]`, lista `lists[1]`, … — tekstów jest zawsze o jeden więcej niż list. */
export interface NoteBody { parts: NotePart[]; lists: string[] }
type Src = Pick<Note, 'kind' | 'text' | 'items'> & Partial<Pick<Note, 'runs' | 'lists' | 'strokes'>>;
const FIRST = 'l0';

/** Listy notatki. Stara lista (bez `lists`) = jedna lista pod tekstem. */
export function listsOf(n: Src): NoteList[] {
  if (n.lists?.length) return [...n.lists].sort((a, b) => a.at - b.at);
  return n.kind === 'list' || n.items.some((i) => i.text.trim()) ? [{ id: FIRST, at: n.text.length }] : [];
}

export function splitNote(n: Src): NoteBody {
  const runs = fitRuns(n.runs, n.text.length);
  const lists = listsOf(n);
  const parts: NotePart[] = [];
  let pos = 0;
  lists.forEach((l, i) => {
    const end = Math.min(n.text.length, Math.max(pos, l.at));
    parts.push({ id: i ? lists[i - 1].id : '', text: n.text.slice(pos, end), runs: sliceRuns(runs, pos, end) });
    pos = n.text[end] === '\n' ? end + 1 : end;
  });
  parts.push({ id: lists.length ? lists[lists.length - 1].id : '', text: n.text.slice(pos), runs: sliceRuns(runs, pos, n.text.length) });
  return { parts, lists: lists.map((l) => l.id) };
}

/** Z powrotem do zapisu: części łączy znak nowej linii (w miejscu listy). */
export function joinNote(b: NoteBody): { text: string; runs: TextRun[] | undefined; lists: NoteList[] | undefined } {
  if (b.parts.every((p) => !p.text)) return { text: '', runs: undefined, lists: b.lists.length ? b.lists.map((id) => ({ id, at: 0 })) : undefined };
  let text = '';
  const runs: TextRun[] = [], lists: NoteList[] = [];
  b.parts.forEach((p, i) => {
    text += p.text;
    runs.push(...fitRuns(p.runs, p.text.length));
    if (i >= b.lists.length) return;
    lists.push({ id: b.lists[i], at: text.length });
    text += '\n'; runs.push({ n: 1 });
  });
  const all = normalize(runs);
  return { text, runs: all.length > 1 || Object.keys(all[0] ?? {}).length > 1 ? all : undefined, lists: lists.length ? lists : undefined };
}

/** Pozycje listy; bez przypisania albo z nieznanej listy (usunięta na innym urządzeniu) → pierwsza. */
export const itemsIn = (items: NoteItem[], lists: string[], id: string): NoteItem[] =>
  items.filter((i) => (i.l && lists.includes(i.l) ? i.l === id : id === lists[0]));

/** Nowa lista pod wierszem z kursorem; pusty wiersz pod kursorem ustępuje jej miejsca. */
export function insertList(b: NoteBody, part: number, cursor: number, id: string): NoteBody {
  const p = b.parts[part];
  if (!p) return b;
  const nl = p.text.indexOf('\n', Math.max(0, cursor));
  const end = nl < 0 ? p.text.length : nl;
  const from = p.text.lastIndexOf('\n', end - 1);
  const blank = !p.text.slice(from + 1, end).trim();
  const upTo = blank ? Math.max(0, from) : end;
  const next = nl < 0 ? p.text.length : nl + 1;
  const parts = [...b.parts];
  parts.splice(part, 1,
    { ...p, text: p.text.slice(0, upTo), runs: sliceRuns(fitRuns(p.runs, p.text.length), 0, upTo) },
    { id, text: p.text.slice(next), runs: sliceRuns(fitRuns(p.runs, p.text.length), next, p.text.length) });
  return { parts, lists: [...b.lists.slice(0, part), id, ...b.lists.slice(part)] };
}

/** Lista znika, tekst nad i pod nią schodzi się w jeden. */
export function removeList(b: NoteBody, id: string): NoteBody {
  const i = b.lists.indexOf(id);
  if (i < 0) return b;
  const a = b.parts[i], c = b.parts[i + 1];
  const glue = a.text && c.text ? 1 : 0;
  const parts = [...b.parts];
  parts.splice(i, 2, { id: a.id, text: a.text + (glue ? '\n' : '') + c.text, runs: normalize([...fitRuns(a.runs, a.text.length), ...(glue ? [{ n: 1 }] : []), ...fitRuns(c.runs, c.text.length)]) });
  return { parts, lists: b.lists.filter((x) => x !== id) };
}

/** Listy bez żadnej wpisanej pozycji (do posprzątania przy wyjściu z notatki). */
export const emptyLists = (lists: string[], items: NoteItem[]): string[] => lists.filter((id) => !itemsIn(items, lists, id).some((i) => i.text.trim()));

/** Co jest w środku — ikonki na karcie, wybór trybu, widget. */
export function noteHas(n: Src): { text: boolean; list: boolean; draw: boolean } {
  return { text: !!n.text.trim(), list: n.items.some((i) => i.text.trim()), draw: !!n.strokes?.length };
}
/** Sama lista (kafel w Daily i widget pokazują ją do odhaczania). */
export const onlyList = (n: Src): boolean => { const h = noteHas(n); return !h.text && !h.draw && (h.list || n.kind === 'list'); };

/** Treść w kolejności strony do podglądu i widgetu: wiersze tekstu i pozycje list. */
export type NoteRow = { t: string; runs: TextRun[] } | { item: NoteItem };
export function noteRows(n: Src): NoteRow[] {
  const b = splitNote(n);
  return b.parts.flatMap((p, i): NoteRow[] => [
    ...(p.text.trim() ? [{ t: p.text, runs: p.runs }] : []),
    ...(i < b.lists.length ? itemsIn(n.items, b.lists, b.lists[i]).filter((x) => x.text.trim()).map((item) => ({ item })) : []),
  ]);
}

/** Dopisana albo usunięta treść przesuwa rysunek, który leży pod nią (`from`, `dy` w szerokościach strony, jak kreski). */
export function shiftStrokes(strokes: NoteStroke[], from: number, dy: number): NoteStroke[] {
  if (!dy) return strokes;
  let moved = false;
  const next = strokes.map((s) => {
    let top = Infinity;
    for (let i = 1; i < s.p.length; i += 2) if (s.p[i] < top) top = s.p[i];
    if (top < from) return s;
    moved = true;
    return { ...s, p: s.p.map((v, i) => (i % 2 ? Math.max(0, Math.round((v + dy) * 10000) / 10000) : v)) };
  });
  return moved ? next : strokes;
}

/** Kadr rysunku na karcie: bez zabłąkanych kropek (to one zmniejszały serduszka) i nie ciaśniej niż 1/3 strony. */
export function drawingCrop(strokes: NoteStroke[]): { x: number; y: number; w: number; h: number } | null {
  const box = (list: NoteStroke[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of list) for (let i = 0; i < s.p.length; i += 2) {
      x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); y1 = Math.max(y1, s.p[i + 1]);
    }
    return { x0, y0, x1, y1 };
  };
  const big = strokes.filter((s) => { const b = box([s]); return Math.hypot(b.x1 - b.x0, b.y1 - b.y0) > 0.025; });
  const b = box(big.length ? big : strokes);
  if (!Number.isFinite(b.x0)) return null;
  const pad = 0.03, w = Math.max(0.34, b.x1 - b.x0 + 2 * pad), h = Math.max(0.12, b.y1 - b.y0 + 2 * pad);
  return { x: (b.x0 + b.x1 - w) / 2, y: (b.y0 + b.y1 - h) / 2, w, h };
}

/** Tytuł na karcie i ile znaków treści już pokazał. Lista albo rysunek bez tytułu nie dostają podpisu — widać je same. */
export function cardTitle(n: Src & Pick<Note, 'title'>): { title: string; cut: number } {
  if (n.title.trim()) return { title: n.title.trim(), cut: 0 };
  const start = n.text.length - n.text.trimStart().length;
  if (start === n.text.length || (listsOf(n)[0]?.at ?? Infinity) < start) return { title: '', cut: 0 };
  const nl = n.text.indexOf('\n', start), end = nl < 0 ? n.text.length : nl;
  return end - start > 60 ? { title: '', cut: 0 } : { title: n.text.slice(start, end).trim(), cut: end };
}

/** Przybliżona wysokość karty (szerokość 1) — tylko do rozłożenia kart na dwie równe kolumny. */
export function cardWeight(n: Note): number {
  const { title, cut } = cardTitle(n), h = noteHas(n), c = drawingCrop(n.strokes);
  const lines = (t: string, per: number) => t.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / per)), 0);
  const text = n.text.slice(cut).trim();
  return 0.3 + (title ? 0.14 * Math.min(3, lines(title, 13)) : 0) + (text ? 0.11 * Math.min(h.list || h.draw ? 3 : 7, lines(text, 21)) : 0)
    + 0.2 * Math.min(h.text || h.draw ? 4 : 6, n.items.filter((i) => i.text.trim()).length) + (c ? Math.min(1.15, c.h / c.w) : 0);
}
/** Następna karta idzie do krótszej kolumny — kolejność czyta się nadal od góry. */
export function twoColumns(notes: Note[]): [Note[], Note[]] {
  const out: [Note[], Note[]] = [[], []], h = [0, 0];
  for (const n of notes) { const i = h[1] < h[0] ? 1 : 0; out[i].push(n); h[i] += cardWeight(n); }
  return out;
}
