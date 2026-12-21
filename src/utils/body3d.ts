// Ludzik 3D w formularzu Ciało (2026-12-21, user: „ludzik w 3D, zaznacza się na ludziku, idziesz głębiej: całe ciało →
// głowa → zęby → które bolą; pomyłka = wstecz”). Klatki i mapy stukania: scripts/body-render (README). Tu czyste funkcje
// (__tests__/body3d.test.ts): co jest pod palcem, dokąd prowadzi stuknięcie, co podświetlić. Obraz: components/wellbeing/Body3D.
import HIT from '@/data/bodyHit.json';
import { AREA_BY_ID, type AreaId, type Pain, type Side } from '@/types/wellbeing';

export type ViewKey = 'body' | 'head' | 'torso' | 'organs' | 'armL' | 'armR' | 'legL' | 'legR' | 'handL' | 'handR' | 'teeth';
export interface Sheet { w: number; h: number; cell: number; cols: number; parts: string[]; frames: string[] }
export type Place = Pick<Pain, 'area' | 'part' | 'side' | 'detail' | 'teeth'>;
export interface Level { view: ViewKey; from?: AreaId }

const SHEETS = HIT as unknown as Record<string, Sheet>;
const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Arkusz(e) widoku: ciało i tułów osobno dla kobiety i mężczyzny, zęby = góra + dół. */
export function sheetKeys(view: ViewKey, sex: 'f' | 'm'): string[] {
  if (view === 'teeth') return ['teethU', 'teethL'];
  if (view === 'body' || view === 'torso' || view === 'organs') return [`${view}-${sex}`];
  return [view];
}
export const sheetOf = (key: string): Sheet | null => SHEETS[key] ?? null;

const rowCache = new Map<string, [string, number][][]>();
function rows(key: string, frame: number): [string, number][][] {
  const ck = `${key}:${frame}`;
  const hit = rowCache.get(ck);
  if (hit) return hit;
  const sh = SHEETS[key];
  const out = (sh?.frames[frame] ?? '').split('|').map((r) => {
    const runs: [string, number][] = [];
    const re = /([a-zA-Z.])(\d*)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(r))) runs.push([m[1], m[2] ? Number(m[2]) : 1]);
    return runs;
  });
  rowCache.set(ck, out);
  return out;
}

/** Część pod punktem (px obrazu klatki) albo null. Lekki margines: pusty punkt tuż przy części też ją trafia. */
export function partAt(key: string, frame: number, x: number, y: number): string | null {
  const sh = SHEETS[key];
  if (!sh) return null;
  const at = (gx: number, gy: number): string | null => {
    const r = rows(key, frame)[gy];
    if (!r || gx < 0) return null;
    let cx = 0;
    for (const [ch, len] of r) { if (gx < cx + len) return ch === '.' ? null : sh.parts[AL.indexOf(ch)] ?? null; cx += len; }
    return null;
  };
  const gx = Math.floor(x / sh.cell), gy = Math.floor(y / sh.cell);
  const direct = at(gx, gy);
  if (direct) return direct;
  for (let r = 1; r <= 3; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
    const v = at(gx + dx, gy + dy);
    if (v) return v;
  }
  return null;
}

/** Obrys części jako ścieżka SVG w px obrazu (kratki mapy). */
export function regionPath(key: string, frame: number, ids: string[]): string {
  const sh = SHEETS[key];
  if (!sh || !ids.length) return '';
  const want = new Set(ids.map((id) => AL[sh.parts.indexOf(id)]).filter(Boolean));
  const c = sh.cell;
  let d = '';
  rows(key, frame).forEach((r, gy) => {
    let gx = 0;
    for (const [ch, len] of r) {
      if (want.has(ch)) d += `M${gx * c} ${gy * c}h${len * c}v${c}h${-len * c}z`;
      gx += len;
    }
  });
  return d;
}

const S = (id: string): { base: string; side?: Side } => (/[a-z][LR]$/.test(id) ? { base: id.slice(0, -1), side: id.endsWith('L') ? 'L' : 'P' } : { base: id });
const TORSO_AREA: Record<string, AreaId> = {
  sternum: 'chest', breast: 'chest', ribs: 'chest', stomach: 'belly', leftUpper: 'belly', rightUpper: 'belly', navel: 'belly', lowerBelly: 'belly', bellySide: 'belly',
  groin: 'pelvis', bladder: 'pelvis', shoulderBlade: 'upperBack', betweenBlades: 'upperBack', lumbar: 'lowerBack', kidney: 'lowerBack', buttock: 'glutes', tailbone: 'glutes',
};
const HEAD_PART: Record<string, string> = { nose: 'sinus' };
/** Widok „Narządy” (2026-12-21, user: „model realnego wnętrza: serce, płuca, jelita, wątroba”; „przełącznik widoku
 *  ciała: skóra, narządy, mięśnie”): narząd → miejsce bólu. Zapis jak przy skórze (obszar + część), więc ból żołądka
 *  stuknięty na skórze i na narządzie to ten sam ból; to miejsce, nie diagnoza (ból bywa promieniujący). */
const ORGAN_PLACE: Record<string, Place> = {
  heart: { area: 'chest', part: 'heart' }, lungL: { area: 'chest', part: 'lungs' }, lungR: { area: 'chest', part: 'lungs' },
  trachea: { area: 'chest', part: 'trachea' }, esophagus: { area: 'chest', part: 'esophagus' },
  liver: { area: 'belly', part: 'liver' }, gallbladder: { area: 'belly', part: 'gallbladder' }, stomach: { area: 'belly', part: 'stomach' },
  spleen: { area: 'belly', part: 'spleen' }, pancreas: { area: 'belly', part: 'pancreas' },
  smallIntestine: { area: 'belly', part: 'intestine' }, colon: { area: 'belly', part: 'colon' }, appendix: { area: 'belly', part: 'appendix' },
  kidneyL: { area: 'lowerBack', part: 'kidney', side: 'L' }, kidneyR: { area: 'lowerBack', part: 'kidney', side: 'P' },
  bladder: { area: 'pelvis', part: 'bladder' },
};
/** Przełącznik widoku tułowia: skóra ↔ narządy (ta sama kamera i klatki, więc obrót zostaje). */
export const isTorsoView = (v: ViewKey) => v === 'torso' || v === 'organs';
const NECK = new Set(['throat', 'nape', 'neckSide']);
const TORSO_FROM = new Set<AreaId>(['chest', 'belly', 'pelvis', 'upperBack', 'lowerBack', 'glutes']);
const FINGERS = new Set(['thumb', 'index', 'middle', 'ring', 'pinky']);
const limbOf = (view: ViewKey) => (view.endsWith('L') ? 'L' : 'R');

/** Stuknięcie w część: głębszy widok albo gotowe miejsce bólu. */
export function tapResult(level: Level, id: string): { drill: Level } | { place: Place } {
  const { view } = level;
  if (view === 'body') {
    if (id === 'head' || id === 'neck') return { drill: { view: 'head', from: id } };
    if (TORSO_FROM.has(id as AreaId)) return { drill: { view: 'torso', from: id as AreaId } };
    if (id === 'armL' || id === 'armR' || id === 'legL' || id === 'legR') return { drill: { view: id } };
    return { place: { area: id as AreaId, part: null } };
  }
  if (view === 'head') {
    if (id === 'mouth') return { drill: { view: 'teeth', from: 'head' } };
    const { base, side } = S(id);
    return { place: { area: NECK.has(base) ? 'neck' : 'head', part: HEAD_PART[base] ?? base, ...(side ? { side } : {}) } };
  }
  if (view === 'organs') return { place: { ...(ORGAN_PLACE[id] ?? { area: level.from ?? 'chest', part: null }) } };
  if (view === 'torso') {
    const { base, side } = S(id);
    return { place: { area: TORSO_AREA[base] ?? level.from ?? 'chest', part: base, ...(side ? { side } : {}) } };
  }
  if (view === 'armL' || view === 'armR') {
    if (id === 'hand') return { drill: { view: view === 'armL' ? 'handL' : 'handR' } };
    return { place: { area: view, part: id } };
  }
  if (view === 'legL' || view === 'legR') return { place: { area: view, part: id } };
  if (view === 'handL' || view === 'handR') {
    const area: AreaId = limbOf(view) === 'L' ? 'armL' : 'armR';
    if (id === 'wrist') return { place: { area, part: 'wrist' } };
    return { place: { area, part: FINGERS.has(id) ? 'fingers' : 'hand', detail: id } };
  }
  return { place: { area: 'head', part: 'teeth', teeth: [Number(id)] } };
}

/** „Cały obszar” na danym poziomie (albo null na całym ciele). */
export function wholePlace(level: Level): Place | null {
  switch (level.view) {
    case 'body': return null;
    case 'head': return { area: level.from === 'neck' ? 'neck' : 'head', part: null };
    case 'torso': case 'organs': return { area: level.from ?? 'chest', part: null };
    case 'teeth': return { area: 'head', part: 'teeth' };
    case 'handL': return { area: 'armL', part: 'hand' };
    case 'handR': return { area: 'armR', part: 'hand' };
    default: return { area: level.view as AreaId, part: null };
  }
}

export function levelTitle(level: Level): string {
  switch (level.view) {
    case 'body': return 'Całe ciało';
    case 'head': return level.from === 'neck' ? 'Szyja' : 'Głowa';
    case 'torso': case 'organs': return AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów';
    case 'teeth': return 'Zęby';
    case 'handL': return 'Lewa dłoń';
    case 'handR': return 'Prawa dłoń';
    default: return AREA_BY_ID[level.view as AreaId]?.label ?? '';
  }
}
export function wholeLabel(level: Level): string {
  switch (level.view) {
    case 'head': return level.from === 'neck' ? 'Cała szyja' : 'Cała głowa';
    case 'torso': case 'organs': return `${AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów'} — cały obszar`;
    case 'teeth': return 'Zęby ogólnie';
    case 'handL': case 'handR': return 'Cała dłoń';
    case 'armL': case 'armR': return 'Cała ręka';
    case 'legL': case 'legR': return 'Cała noga';
    default: return 'Cały obszar';
  }
}

/** Czy ból leży w części `id` tego widoku (do zaznaczenia na ludziku). */
export function painIn(level: Level, id: string, p: Pain): boolean {
  const r = tapResult(level, id);
  if ('drill' in r) {
    const d = r.drill;
    if (d.view === 'head') return p.area === (d.from === 'neck' ? 'neck' : 'head');
    if (d.view === 'torso') return p.area === d.from;
    if (d.view === 'teeth') return p.area === 'head' && (p.part === 'teeth' || p.part === 'mouth');
    if (d.view === 'handL' || d.view === 'handR') return p.area === level.view && (p.part === 'hand' || p.part === 'fingers');
    return p.area === d.view;
  }
  const q = r.place;
  if (q.teeth?.length) return p.area === 'head' && p.part === 'teeth' && !!p.teeth?.includes(q.teeth[0]);
  if (p.area !== q.area || p.part !== q.part) return false;
  if (q.side && p.side && p.side !== 'LP' && p.side !== q.side) return false;
  if (q.detail && p.detail && q.detail !== p.detail) return false;
  return true;
}

/** Części widoku z bólem → siła (najmocniejsza z bólów w tej części). */
export function marksFor(level: Level, sex: 'f' | 'm', pains: { p: Pain; level: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  const ids = new Set<string>();
  for (const k of sheetKeys(level.view, sex)) for (const id of sheetOf(k)?.parts ?? []) ids.add(id);
  for (const id of ids) for (const { p, level: l } of pains) if (painIn(level, id, p)) out[id] = Math.max(out[id] ?? 0, l);
  return out;
}

/** Części obszarów tułowia, których nie ma na ludziku („ból miesiączkowy”, rwa kulszowa…) — jako przyciski pod widokiem.
 *  Narządy (`organ`) stuka się w widoku „Narządy”. */
export function extraParts(level: Level, sex: 'f' | 'm'): { area: AreaId; id: string; label: string; sided?: boolean }[] {
  const area = isTorsoView(level.view) ? level.from : level.view === 'head' ? (level.from === 'neck' ? 'neck' : 'head') : null;
  if (!area) return [];
  const onFigure = new Set([...Object.keys(TORSO_AREA), 'forehead', 'crown', 'occiput', 'temple', 'eye', 'ear', 'sinus', 'mouth', 'teeth', 'jaw', 'cheek', 'chin', 'throat', 'nape', 'neckSide']);
  return (AREA_BY_ID[area]?.parts ?? []).filter((x) => !onFigure.has(x.id) && !x.organ && (!x.sex || x.sex === sex)).map((x) => ({ area, id: x.id, label: x.label, sided: x.sided }));
}
