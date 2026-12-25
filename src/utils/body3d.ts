// Ludzik 3D w formularzu Ciało (2026-12-21, user: „ludzik w 3D, zaznacza się na ludziku, idziesz głębiej: całe ciało →
// głowa → zęby → które bolą; pomyłka = wstecz”). Klatki i mapy stukania: scripts/body-render (README). Tu czyste funkcje
// (__tests__/body3d.test.ts): co jest pod palcem, dokąd prowadzi stuknięcie, co podświetlić. Obraz: components/wellbeing/Body3D.
import HIT from '@/data/bodyHit.json';
import { AREA_BY_ID, type AreaId, type Pain, type Side } from '@/types/wellbeing';

export type ViewKey = 'body' | 'muscles' | 'head' | 'torso' | 'organs' | 'musclesTorso' | 'armL' | 'armR' | 'legL' | 'legR' | 'handL' | 'handR' | 'footL' | 'footR' | 'teeth';
/** `per` = klatek w jednym pliku (2026-12-22: 16 klatek w 2 plikach `key` i `key.2`, ostrzejsze obrazy); brak = wszystkie w jednym. */
export interface Sheet { w: number; h: number; cell: number; cols: number; per?: number; parts: string[]; frames: string[] }
export type Place = Pick<Pain, 'area' | 'part' | 'side' | 'detail' | 'teeth'>;
export interface Level { view: ViewKey; from?: AreaId }

const SHEETS = HIT as unknown as Record<string, Sheet>;
const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Arkusz(e) widoku: osobno dla kobiety i mężczyzny (kończyny też — 2026-12-23: u faceta w widoku ręki była kobieca
 *  pierś), głowa wspólna (skan), zęby = góra + dół. */
export function sheetKeys(view: ViewKey, sex: 'f' | 'm'): string[] {
  if (view === 'teeth') return ['teethU', 'teethL'];
  if (view === 'head') return ['head'];
  return [`${view}-${sex}`];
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

/** Plama bólu nad częścią (2026-12-21, user: „bez białej otoczki, miękki gradient — trochę wylewa się za krawędzie,
 *  ale głównie strefa; że ból się rozszerza”): elipsa z rozkładu kratek części (środek + osie główne z kowariancji),
 *  powiększona o ~30 %, wypełniana w Body3D gradientem radialnym. Jedna plama na kawałek części (spójną składową). */
export interface Spot { cx: number; cy: number; rx: number; ry: number; deg: number }
const spotCache = new Map<string, Spot[]>();
export function regionSpots(key: string, frame: number, ids: string[]): Spot[] {
  const sh = SHEETS[key];
  if (!sh || !ids.length) return [];
  const ck = `${key}:${frame}:${ids.join(',')}`;
  const cached = spotCache.get(ck);
  if (cached) return cached;
  const want = new Set(ids.map((id) => sh.parts.indexOf(id) + 1).filter((v) => v > 0));
  const { gw, gh, g } = gridOf(key, frame);
  const c = sh.cell;
  const seen = new Uint8Array(gw * gh);
  const found: (Spot & { n: number; v: number })[] = [];
  for (let k0 = 0; k0 < g.length; k0++) {
    if (seen[k0] || !want.has(g[k0])) continue;
    // kawałek tej samej części; przerwa do 2 kratek go nie dzieli (cienki pasek łydki z przodu rozpadał się na kropki)
    const v = g[k0], st = [k0]; seen[k0] = 1;
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    while (st.length) {
      const k = st.pop()!, x = k % gw, y = (k - x) / gw;
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      for (let ny = y - 3; ny <= y + 3; ny++) for (let nx = x - 3; nx <= x + 3; nx++) {
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx;
        if (!seen[nk] && g[nk] === v) { seen[nk] = 1; st.push(nk); }
      }
    }
    if (n < 2) continue;
    const mx = sx / n, my = sy / n;
    const vxx = sxx / n - mx * mx, vyy = syy / n - my * my, vxy = sxy / n - mx * my;
    const tr = vxx + vyy, det = vxx * vyy - vxy * vxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
    const ang = Math.atan2(l1 - vxx, vxy || 1e-9);
    // równomierna elipsa: półoś = 2·odchylenie; ×1,3 — plama wychodzi trochę poza część
    const r = (l: number) => Math.max(1.5, 2 * Math.sqrt(l)) * c * 1.3;
    found.push({ n, v, cx: (mx + 0.5) * c, cy: (my + 0.5) * c, rx: r(l1), ry: r(l2), deg: Math.abs(vxy) < 1e-9 ? (vxx >= vyy ? 0 : 90) : (ang * 180) / Math.PI });
  }
  // Okruchy tej samej części na brzegu modelu (kilka kratek szumu mapy) dawały rządek kropek (2026-12-25).
  const big: Record<number, number> = {};
  for (const f of found) big[f.v] = Math.max(big[f.v] ?? 0, f.n);
  const out: Spot[] = found.filter((f) => f.n >= big[f.v] * 0.03).map(({ n: _n, v: _v, ...sp }) => sp);
  spotCache.set(ck, out);
  return out;
}

/** Narządy i mięśnie nie wypełniają całej sylwetki — ich plamy przycina obrys skóry z tej samej kamery. */
const OUTLINE_OF: Record<string, string> = { organs: 'torso', musclesTorso: 'torso', muscles: 'body' };
const outlineCache = new Map<string, string>();
/** Obrys modelu w klatce (ścieżka SVG w px obrazu) — plamy przycięte do niego nie świecą na tle (2026-12-25, user:
 *  „wylatuje za obrys modelu”). Brzeg kratek mapy stukania, wygładzony; dziury mają odwrotny kierunek (nonzero). */
export function outlinePath(key: string, frame: number): string {
  const [view, sex] = key.split('-');
  const k = OUTLINE_OF[view] ? `${OUTLINE_OF[view]}-${sex}` : key;
  const sh = SHEETS[k];
  if (!sh) return '';
  const ck = `${k}:${frame}`;
  const hit = outlineCache.get(ck);
  if (hit != null) return hit;
  const { gw, gh, g } = gridOf(k, frame);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && g[y * gw + x] > 0;
  // krawędzie kratek na styku z tłem, zawsze z modelem po prawej; klucz = wierzchołek początkowy
  const next = new Map<number, number[]>();
  const W = gw + 1;
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const a = y0 * W + x0, l = next.get(a);
    if (l) l.push(y1 * W + x1); else next.set(a, [y1 * W + x1]);
  };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) edge(x, y, x + 1, y);
    if (!on(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) edge(x, y + 1, x, y);
  }
  let d = '';
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const pts: [number, number][] = [];   // środki krawędzi — już ścinają narożniki kratek
      let v = start;
      for (let l = next.get(v); l?.length; l = next.get(v)) {
        const to = l.pop()!;
        pts.push([((v % W) + (to % W)) / 2, (Math.floor(v / W) + Math.floor(to / W)) / 2]);
        v = to;
        if (v === start) break;
      }
      const n = pts.length;
      if (n < 10) continue;   // pojedyncze kratki = szum mapy
      const at = (i: number) => pts[(i + n) % n];
      const sm = pts.map((_, i) => [0, 1].map((c) => ((at(i - 2)[c] + 2 * at(i - 1)[c] + 3 * at(i)[c] + 2 * at(i + 1)[c] + at(i + 2)[c]) / 9) * sh.cell));
      d += `M${sm.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
    }
  }
  outlineCache.set(ck, d);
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
/** „Narządy” na całym ciele (2026-12-23, user: „jak klikam narządy, musi od razu przybliżyć na okolice brzucha”) =
 *  przejście do widoku tułowia z narządami (`organs`, od brzucha) — Wstecz wraca do całego ciała (PainSheet.switchView). */
export const LAYERS: Record<'body' | 'torso', [ViewKey, ViewKey, ViewKey]> = { body: ['body', 'organs', 'muscles'], torso: ['torso', 'organs', 'musclesTorso'] };
const LAYER_OF: Partial<Record<ViewKey, 'body' | 'torso'>> = { muscles: 'body', organs: 'torso', musclesTorso: 'torso' };
export const layersOf = (v: ViewKey): [ViewKey, ViewKey, ViewKey] | null => (v === 'body' || v === 'torso' ? LAYERS[v] : LAYER_OF[v] ? LAYERS[LAYER_OF[v]!] : null);
export const isTorsoView = (v: ViewKey) => v === 'torso' || LAYER_OF[v] === 'torso';
const isMuscles = (v: ViewKey) => v === 'muscles' || v === 'musclesTorso';
const NECK = new Set(['throat', 'nape', 'neckSide']);
const TORSO_FROM = new Set<AreaId>(['chest', 'belly', 'pelvis', 'upperBack', 'lowerBack', 'glutes']);
const FINGERS = new Set(['thumb', 'index', 'middle', 'ring', 'pinky']);
const TOES = new Set(['bigToe', 'toe2', 'toe3', 'toe4', 'toe5']);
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
  if (isMuscles(view)) return { place: musclePlace(id) };
  if (view === 'torso') {
    const { base, side } = S(id);
    return { place: { area: TORSO_AREA[base] ?? level.from ?? 'chest', part: base, ...(side ? { side } : {}) } };
  }
  if (view === 'armL' || view === 'armR') {
    if (id === 'hand') return { drill: { view: view === 'armL' ? 'handL' : 'handR' } };
    return { place: { area: view, part: id } };
  }
  if (view === 'legL' || view === 'legR') {
    if (id === 'foot' || id === 'heel' || id === 'toes') return { drill: { view: view === 'legL' ? 'footL' : 'footR' } };
    return { place: { area: view, part: id } };
  }
  if (view === 'footL' || view === 'footR') {
    // stopa (2026-12-23, user: „to co z ręką zrób ze stopami”): kostka i pięta to części nogi, reszta = stopa / palce + dokładne miejsce
    const area: AreaId = limbOf(view) === 'L' ? 'legL' : 'legR';
    if (id === 'ankle' || id === 'heel') return { place: { area, part: id } };
    return { place: { area, part: TOES.has(id) ? 'toes' : 'foot', detail: id } };
  }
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
    case 'body': case 'muscles': return null;
    case 'head': return { area: level.from === 'neck' ? 'neck' : 'head', part: null };
    case 'torso': case 'organs': case 'musclesTorso': return { area: level.from ?? 'chest', part: null };
    case 'teeth': return { area: 'head', part: 'teeth' };
    case 'handL': return { area: 'armL', part: 'hand' };
    case 'handR': return { area: 'armR', part: 'hand' };
    case 'footL': return { area: 'legL', part: 'foot' };
    case 'footR': return { area: 'legR', part: 'foot' };
    default: return { area: level.view as AreaId, part: null };
  }
}

export function levelTitle(level: Level): string {
  switch (level.view) {
    case 'body': case 'muscles': return 'Całe ciało';
    case 'head': return level.from === 'neck' ? 'Szyja' : 'Głowa';
    case 'torso': case 'organs': case 'musclesTorso': return AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów';
    case 'teeth': return 'Zęby';
    case 'handL': return 'Lewa dłoń';
    case 'handR': return 'Prawa dłoń';
    case 'footL': return 'Lewa stopa';
    case 'footR': return 'Prawa stopa';
    default: return AREA_BY_ID[level.view as AreaId]?.label ?? '';
  }
}
export function wholeLabel(level: Level): string {
  switch (level.view) {
    case 'head': return level.from === 'neck' ? 'Cała szyja' : 'Cała głowa';
    case 'torso': case 'organs': case 'musclesTorso': return `${AREA_BY_ID[level.from ?? 'chest']?.label ?? 'Tułów'} — cały obszar`;
    case 'teeth': return 'Zęby ogólnie';
    case 'handL': case 'handR': return 'Cała dłoń';
    case 'footL': case 'footR': return 'Cała stopa';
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
    if (d.view === 'footL' || d.view === 'footR') return p.area === level.view && p.part === id;
    return p.area === d.view;
  }
  const q = r.place;
  // ból mięśnia na skórze: porównujemy z najbliższą częścią skóry (biceps → ramię, pośladkowy → pośladek…)
  if (!isMuscles(level.view) && p.part && MUSCLE_SKIN[p.part] && AREA_BY_ID[p.area]?.parts.find((x) => x.id === p.part)?.muscle) p = { ...p, part: MUSCLE_SKIN[p.part] };
  if (q.teeth?.length) return p.area === 'head' && p.part === 'teeth' && !!p.teeth?.includes(q.teeth[0]);
  // „cały obszar” (bez części) świeci na całym obszarze skóry, nie na narządach/mięśniach
  if (!p.part && p.area === q.area && !p.teeth?.length) {
    const qd = q.part ? AREA_BY_ID[q.area]?.parts.find((x) => x.id === q.part) : null;
    return !qd?.organ && !qd?.muscle && (!q.side || !p.side || p.side === 'LP' || p.side === q.side);
  }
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
