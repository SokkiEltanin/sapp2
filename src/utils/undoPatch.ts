/**
 * Cofanie po czasie i po zamknięciu appki (2026-12-29, dzwoneczek). Zmiana zapisana jako dane (co było, co jest), nie jako funkcja:
 * `v` = wartość, `k` = pola obiektu, `l` = elementy listy po id. Cofnięcie rusza tylko to, co od tamtej pory się nie zmieniło,
 * więc późniejsze poprawki zostają. Testy: __tests__/undoPatch.test.ts.
 */
export type Patch =
  | { v: { b?: unknown; a?: unknown } }
  | { k: Record<string, Patch> }
  | { l: { id: string; at: number; b?: unknown; a?: unknown; p?: Patch }[] };

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const STAMP = 'updatedAt'; // sam znacznik czasu to nie zmiana, a przy cofnięciu i tak dostaje „teraz”

export function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (Array.isArray(x) && Array.isArray(y)) return x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (!isObj(x) || !isObj(y)) return false;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (k !== STAMP && !same(x[k], y[k])) return false;
  return true;
}

const idOf = (x: unknown): string | null => {
  if (typeof x === 'string' || typeof x === 'number') return String(x);
  const id = isObj(x) ? x.id ?? x.tag ?? x.at : null;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : null;
};
/** Pozycje listy po id albo null, gdy elementy nie mają własnych, różnych id. */
function index(list: unknown[]): Map<string, number> | null {
  const m = new Map<string, number>();
  for (let i = 0; i < list.length; i++) { const id = idOf(list[i]); if (id == null || m.has(id)) return null; m.set(id, i); }
  return m;
}

export function diff(b: unknown, a: unknown): Patch | null {
  if (b === a) return null;
  if (Array.isArray(b) && Array.isArray(a)) {
    const bi = index(b), ai = index(a);
    const order = (list: unknown[], other: Map<string, number>) => list.map(idOf).filter((id) => other.has(id!)).join('\n');
    if (bi && ai && order(b, ai) === order(a, bi)) {
      const l: Extract<Patch, { l: unknown }>['l'] = [];
      b.forEach((x, at) => {
        const id = idOf(x)!, j = ai.get(id);
        if (j == null) l.push({ id, at, b: x });
        else if (a[j] !== x) { const p = diff(x, a[j]); if (p) l.push({ id, at, p }); }
      });
      a.forEach((x, at) => { const id = idOf(x)!; if (!bi.has(id)) l.push({ id, at, a: x }); });
      return l.length ? { l } : null;
    }
  } else if (isObj(b) && isObj(a)) {
    const k: Record<string, Patch> = {};
    for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
      if (key === STAMP) continue;
      const p = diff(b[key], a[key]);
      if (p) k[key] = p;
    }
    return Object.keys(k).length ? { k } : null;
  }
  return same(b, a) ? null : { v: { b, a } };
}

/** `hit` = coś wróciło, `miss` = coś zostało, bo zmieniło się później. */
export interface Undone { value: unknown; hit: boolean; miss: boolean }

export function undo(cur: unknown, p: Patch, now: number = Date.now()): Undone {
  if ('v' in p) {
    if (same(cur, p.v.a)) return { value: p.v.b, hit: true, miss: false };
    return { value: cur, hit: false, miss: !same(cur, p.v.b) };
  }
  if ('k' in p) {
    if (!isObj(cur)) return { value: cur, hit: false, miss: true };
    const out: Obj = { ...cur };
    let hit = false, miss = false;
    for (const [key, q] of Object.entries(p.k)) {
      const r = undo(cur[key], q, now);
      hit ||= r.hit; miss ||= r.miss;
      if (r.hit) { if (r.value === undefined) delete out[key]; else out[key] = r.value; }
    }
    return { value: hit ? stamp(out, now) : cur, hit, miss };
  }
  if (!Array.isArray(cur)) return { value: cur, hit: false, miss: true };
  let out = [...cur], hit = false, miss = false;
  // najpierw znikają dodane, potem wracają usunięte od najniższego miejsca — wtedy zapisane miejsca pasują
  for (const e of p.l) {
    const i = out.findIndex((x) => idOf(x) === e.id);
    if (e.p) {
      if (i < 0) { miss = true; continue; }
      const r = undo(out[i], e.p, now);
      if (r.hit) out[i] = r.value;
      hit ||= r.hit; miss ||= r.miss;
    } else if ('a' in e && i >= 0) {
      if (same(out[i], e.a)) { out = out.filter((_, j) => j !== i); hit = true; } else miss = true;
    }
  }
  for (const e of p.l) {
    if (!('b' in e) || out.some((x) => idOf(x) === e.id)) continue;
    out.splice(Math.min(e.at, out.length), 0, stamp(e.b, now));
    hit = true;
  }
  return { value: hit ? out : cur, hit, miss };
}

function stamp(x: unknown, now: number): unknown {
  if (!isObj(x) || x[STAMP] === undefined) return x;
  return { ...x, [STAMP]: typeof x[STAMP] === 'number' ? now : new Date(now).toISOString() };
}
