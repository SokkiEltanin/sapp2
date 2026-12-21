// Ludzik 3D w formularzu Ciało (2026-12-21, user: „ludzik w 3D, zaznacza się na ludziku, idziesz głębiej: całe ciało →
// głowa → zęby → które bolą; pomyłka = wstecz”). Klatki i mapy stukania: scripts/body-render (README). Tu czyste funkcje
// (__tests__/body3d.test.ts): co jest pod palcem, dokąd prowadzi stuknięcie, co podświetlić. Obraz: components/wellbeing/Body3D.
import HIT from '@/data/bodyHit.json';
import { AREA_BY_ID, type AreaId, type Pain, type Side } from '@/types/wellbeing';

export type ViewKey = 'body' | 'organsBody' | 'muscles' | 'head' | 'torso' | 'organs' | 'musclesTorso' | 'armL' | 'armR' | 'legL' | 'legR' | 'handL' | 'handR' | 'teeth';
export interface Sheet { w: number; h: number; cell: number; cols: number; parts: string[]; frames: string[] }
export type Place = Pick<Pain, 'area' | 'part' | 'side' | 'detail' | 'teeth'>;
export interface Level { view: ViewKey; from?: AreaId }

const SHEETS = HIT as unknown as Record<string, Sheet>;
const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Arkusz(e) widoku: ciało i tułów osobno dla kobiety i mężczyzny, zęby = góra + dół. */
export function sheetKeys(view: ViewKey, sex: 'f' | 'm'): string[] {
  if (view === 'teeth') return ['teethU', 'teethL'];
  if (view === 'body' || view === 'torso' || LAYER_OF[view] !== undefined) return [`${view}-${sex}`];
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

/** Mapa klatki jako siatka indeksów części (0 = tło, 1 = parts[0]…). */
const gridCache = new Map<string, { gw: number; gh: number; g: Uint8Array }>();
function gridOf(key: string, frame: number) {
  const ck = `${key}:${frame}`;
  const hit = gridCache.get(ck);
  if (hit) return hit;
  const sh = SHEETS[key];
  const gw = Math.ceil(sh.w / sh.cell), gh = Math.ceil(sh.h / sh.cell);
  const g = new Uint8Array(gw * gh);
  rows(key, frame).forEach((r, gy) => {
    let gx = 0;
    for (const [ch, len] of r) { const v = ch === '.' ? 0 : AL.indexOf(ch) + 1; if (v) g.fill(v, gy * gw + gx, gy * gw + gx + len); gx += len; }
  });
  const out = { gw, gh, g };
  gridCache.set(ck, out);
  return out;
}

/** Obrys części jako gładka ścieżka SVG w px obrazu (2026-12-21, user: „zaznaczenie spikselowane, z nierównymi
 *  krawędziami — zrób smooth”): marching squares po środkach kratek mapy, pętle wygładzone krzywymi (Q przez środki
 *  krawędzi). Dziury i osobne kawałki: fillRule evenodd. */
const pathCache = new Map<string, string>();
export function regionPath(key: string, frame: number, ids: string[]): string {
  const sh = SHEETS[key];
  if (!sh || !ids.length) return '';
  const ck = `${key}:${frame}:${ids.join(',')}`;
  const cached = pathCache.get(ck);
  if (cached !== undefined) return cached;
  const want = new Set(ids.map((id) => sh.parts.indexOf(id) + 1).filter((v) => v > 0));
  const { gw, gh, g } = gridOf(key, frame);
  const c = sh.cell;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && want.has(g[y * gw + x]);
  // punkty = środki krawędzi między środkami kratek; klucz: 2× współrzędne w kratkach (całkowite)
  const adj = new Map<number, number[]>();
  const K = (x2: number, y2: number) => (y2 + 2) * 4096 + (x2 + 2);
  const link = (a: number, b: number) => { (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a); };
  for (let y = -1; y < gh; y++) for (let x = -1; x < gw; x++) {
    const a = on(x, y), b = on(x + 1, y), d = on(x, y + 1), e = on(x + 1, y + 1);
    const m = (a ? 1 : 0) | (b ? 2 : 0) | (e ? 4 : 0) | (d ? 8 : 0);
    if (m === 0 || m === 15) continue;
    const T = K(2 * x + 1, 2 * y), R = K(2 * x + 2, 2 * y + 1), B = K(2 * x + 1, 2 * y + 2), Lf = K(2 * x, 2 * y + 1);
    switch (m) {
      case 1: case 14: link(Lf, T); break;
      case 2: case 13: link(T, R); break;
      case 4: case 11: link(R, B); break;
      case 8: case 7: link(B, Lf); break;
      case 3: case 12: link(Lf, R); break;
      case 6: case 9: link(T, B); break;
      case 5: link(Lf, B); link(T, R); break; // siodło: rogi po przekątnej osobno
      case 10: link(Lf, T); link(R, B); break;
    }
  }
  const px = (k: number) => [((k % 4096) - 2) / 2 * c + c / 2, (Math.floor(k / 4096) - 2) / 2 * c + c / 2];
  const f = (v: number) => Math.round(v * 10) / 10;
  const seen = new Set<number>();
  let d = '';
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: number[] = [];
    let prev = -1, cur = start;
    while (!seen.has(cur)) {
      seen.add(cur); loop.push(cur);
      const nb = adj.get(cur)!;
      const next = nb[0] !== prev ? nb[0] : nb[1];
      if (next === undefined) break;
      prev = cur; cur = next;
    }
    if (loop.length < 3) continue;
    let P = loop.map(px);
    // wygładzenie schodków z kratek mapy (3 przejścia średniej z sąsiadami; pętla minimalnie się kurczy)
    for (let it = 0; it < 3 && P.length > 6; it++) P = P.map((q, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
    const mid = (i: number) => { const p = P[i % P.length], q = P[(i + 1) % P.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
    const m0 = mid(P.length - 1);
    d += `M${f(m0[0])} ${f(m0[1])}`;
    for (let i = 0; i < P.length; i++) { const m = mid(i); d += `Q${f(P[i][0])} ${f(P[i][1])} ${f(m[0])} ${f(m[1])}`; }
    d += 'Z';
  }
  pathCache.set(ck, d);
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
/** Mięśnie (2026-12-21, user: „mięśnie, że po treningu boli — przełącznik: skóra, narządy, mięśnie”): grupa → miejsce.
 *  Id z L/R na końcu = strona ciała. */
const MUSCLE_PART: Record<string, [AreaId | 'arm' | 'leg', string]> = {
  pec: ['chest', 'pec'], delt: ['arm', 'delt'], biceps: ['arm', 'biceps'], triceps: ['arm', 'triceps'], forearm: ['arm', 'forearm'],
  abs: ['belly', 'abs'], oblique: ['belly', 'oblique'], traps: ['upperBack', 'traps'], lats: ['upperBack', 'lats'], erectors: ['lowerBack', 'erectors'],
  glutes: ['glutes', 'gluteus'], quads: ['leg', 'quads'], adductor: ['leg', 'adductors'], hamstring: ['leg', 'hamstrings'], calf: ['leg', 'calf'], shin: ['leg', 'shin'],
};
function musclePlace(id: string): Place {
  const { base, side } = S(id);
  const [a, part] = MUSCLE_PART[base] ?? ['chest', base];
  if (a === 'arm' || a === 'leg') return { area: `${a}${side === 'P' ? 'R' : 'L'}` as AreaId, part };
  return { area: a, part, ...(side ? { side } : {}) };
}
/** Mięsień zgłoszony w warstwie „Mięśnie” świeci też na skórze (najbliższa część skóry). */
const MUSCLE_SKIN: Record<string, string> = {
  delt: 'shoulder', biceps: 'upperArm', triceps: 'upperArm', quads: 'thigh', adductors: 'thigh', hamstrings: 'thigh',
  pec: 'breast', abs: 'navel', oblique: 'bellySide', traps: 'betweenBlades', lats: 'shoulderBlade', erectors: 'lumbar', gluteus: 'buttock',
};
/** Warstwy przełącznika (skóra / narządy / mięśnie) na poziomie całego ciała i tułowia — ta sama kamera i klatki,
 *  więc obrót zostaje. Głębiej (głowa, ręka…) przełącznika nie ma. */
export const LAYERS: Record<'body' | 'torso', [ViewKey, ViewKey, ViewKey]> = { body: ['body', 'organsBody', 'muscles'], torso: ['torso', 'organs', 'musclesTorso'] };
const LAYER_OF: Partial<Record<ViewKey, 'body' | 'torso'>> = { organsBody: 'body', muscles: 'body', organs: 'torso', musclesTorso: 'torso' };
export const layersOf = (v: ViewKey): [ViewKey, ViewKey, ViewKey] | null => (v === 'body' || v === 'torso' ? LAYERS[v] : LAYER_OF[v] ? LAYERS[LAYER_OF[v]!] : null);
export const isTorsoView = (v: ViewKey) => v === 'torso' || LAYER_OF[v] === 'torso';
const isMuscles = (v: ViewKey) => v === 'muscles' || v === 'musclesTorso';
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
  if (view === 'organs' || view === 'organsBody') return { place: { ...(ORGAN_PLACE[id] ?? { area: level.from ?? 'chest', part: null }) } };
  if (isMuscles(view)) return { place: musclePlace(id) };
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
    case 'body': case 'organsBody': case 'muscles': return null;
    case 'head': return { area: level.from === 'neck' ? 'neck' : 'head', part: null };
    case 'torso': case 'organs': case 'musclesTorso': return { area: level.from ?? 'chest', part: null };
    case 'teeth': return { area: 'head', part: 'teeth' };
    case 'handL': return { area: 'armL', part: 'hand' };
    case 'handR': return { area: 'armR', part: 'hand' };
    default: return { area: level.view as AreaId, part: null };
  }
}

export function levelTitle(level: Level): string {
  switch (level.view) {
    case 'body': case 'organsBody': case 'muscles': return 'Całe ciało';
    case 'head': return level.from === 'neck' ? 'Szyja' : 'Głowa';
    case 'torso': case 'organs': case 'musclesTorso': return AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów';
    case 'teeth': return 'Zęby';
    case 'handL': return 'Lewa dłoń';
    case 'handR': return 'Prawa dłoń';
    default: return AREA_BY_ID[level.view as AreaId]?.label ?? '';
  }
}
export function wholeLabel(level: Level): string {
  switch (level.view) {
    case 'head': return level.from === 'neck' ? 'Cała szyja' : 'Cała głowa';
    case 'torso': case 'organs': case 'musclesTorso': return `${AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów'} — cały obszar`;
    case 'teeth': return 'Zęby ogólnie';
    case 'handL': case 'handR': return 'Cała dłoń';
    case 'armL': case 'armR': return 'Cała ręka';
    case 'legL': case 'legR': return 'Cała noga';
    default: return 'Cały obszar';
  }
}

/** Czy ból leży w części `id` tego widoku (do zaznaczenia na ludziku). */
export function painIn(level: Level, id: string, pain: Pain): boolean {
  let p = pain;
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
  // ból mięśnia na skórze: porównujemy z najbliższą częścią skóry (biceps → ramię, pośladkowy → pośladek…)
  if (!isMuscles(level.view) && p.part && MUSCLE_SKIN[p.part] && AREA_BY_ID[p.area]?.parts.find((x) => x.id === p.part)?.muscle) p = { ...p, part: MUSCLE_SKIN[p.part] };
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
  return (AREA_BY_ID[area]?.parts ?? []).filter((x) => !onFigure.has(x.id) && !x.organ && !x.muscle && (!x.sex || x.sex === sex)).map((x) => ({ area, id: x.id, label: x.label, sided: x.sided }));
}
