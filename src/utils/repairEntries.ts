// Uszkodzone wpisy (2026-12-31): jeden wydatek bez daty albo zadanie bez tagów wywracały KAŻDY ekran, także po restarcie
// (ręcznie zmieniona kopia, wpis z innej wersji, NaN zapisany jako null). Brakujące pole dostaje bezpieczną wartość, przy
// wczytaniu z dysku (`repairOnLoad` w persist.merge) i przy zmianach z chmury (cloudSync listBinding).
// NIE wyrzucamy wpisów: zniknięcie byłoby dla synchronizacji usunięciem. Zdrowa lista = ta sama referencja (bez zapisu i wysyłki).
type Rec = Record<string, unknown>;
interface Rule { ok: (v: unknown) => boolean; def: (x: Rec, v: unknown) => unknown }

const isStr = (v: unknown) => typeof v === 'string';
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
const pad = (n: number) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Data wpisu bez daty: dzień utworzenia albo zmiany, w ostateczności dzisiaj. */
const someDay = (x: Rec) => {
  for (const v of [x.createdAt, x.updatedAt]) {
    if (isDay(v)) return (v as string).slice(0, 10);
    if (isNum(v) && (v as number) > 1e12 && (v as number) < 8e15) return new Date(v as number).toISOString().slice(0, 10);
  }
  return today();
};
const str = (def = ''): Rule => ({ ok: isStr, def: () => def });
const num = (def = 0): Rule => ({ ok: isNum, def: () => def });
const bool = (def = false): Rule => ({ ok: (v) => typeof v === 'boolean', def: () => def });
const day: Rule = { ok: isDay, def: someDay };
const stamp: Rule = { ok: (v) => isStr(v) || isNum(v), def: (x) => `${someDay(x)}T12:00:00.000Z` };
/** Rodzaj z listy: naprawiamy tylko BRAK. Nieznana wartość może być z nowszej wersji appki, więc zostaje. */
const kind = (def: string): Rule => ({ ok: (v) => isStr(v) && v !== '', def: () => def });
/** Lista: zły element wypada, dobre zostają. */
const arr = (each: (v: unknown) => boolean): Rule => ({ ok: (v) => Array.isArray(v) && v.every(each), def: (_, v) => (Array.isArray(v) ? v.filter(each) : []) });
const optArr = (each: (v: unknown) => boolean): Rule => ({ ok: (v) => v === undefined || (Array.isArray(v) && v.every(each)), def: (_, v) => (Array.isArray(v) ? v.filter(each) : undefined) });
/** Pole może nie istnieć, ale gdy jest, musi być właściwe (null i śmieci → brak). */
const opt = (r: (v: unknown) => boolean): Rule => ({ ok: (v) => v === undefined || r(v), def: () => undefined });
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);

type Shape = Record<string, Rule>;
const item = (i: unknown) => isObj(i) && isStr(i.name) && isNum(i.price);
export const SHAPES = {
  expense: {
    type: kind('expense'), amount: num(), date: day, note: str(), tags: arr(isStr), createdAt: stamp, updatedAt: stamp, storeName: opt(isStr), vehicleOff: optArr(isStr),
    // Pozycja paragonu bez nazwy albo ceny zostaje (z „” i 0), żeby lista zgadzała się z papierem.
    receiptItems: { ok: (v) => v === undefined || (Array.isArray(v) && v.every(item)),
      def: (_, v) => (Array.isArray(v) ? v.filter(isObj).map((i) => (item(i) ? i : { ...i, name: isStr(i.name) ? i.name : '', price: isNum(i.price) ? i.price : 0 })) : undefined) },
  },
  task: { title: str(), status: kind('pending'), priority: kind('normal'), tags: arr(isStr), createdAt: stamp, updatedAt: stamp, subtasks: optArr(isObj) },
  event: { title: str(), date: day, allDay: bool(true), startTime: opt(isStr), endTime: opt(isStr), endDate: opt(isDay) },
  subscription: { name: str(), amount: num(), billingCycle: kind('monthly'), nextBillingDate: day, reminderDaysBefore: num(), active: bool(true), tags: optArr(isStr), endDate: opt(isStr), startDate: opt(isStr) },
  budget: { scope: kind('all'), limit: num() },
  employer: { name: str('Pracodawca'), monthlySalary: num(), hoursPerMonth: num(), paySenders: optArr(isStr), excludedPayMonths: optArr(isStr), workPrefix: opt(isStr),
    deductions: optArr((d) => isObj(d) && isStr(d.name) && isNum(d.amount) && isStr(d.since)) },
  replacement: { name: str(), every: num(1), unit: kind('m'), lastDate: day, history: arr(isStr), remindDaysBefore: num(-1), keywords: arr(isStr) },
  warranty: { name: str(), bought: day, until: opt(isDay), returnUntil: opt(isDay), price: opt(isNum), store: opt(isStr), expenseId: opt(isStr) },
  note: { kind: kind('text'), title: str(), text: str(), items: arr((i) => isObj(i) && isStr(i.text)), strokes: arr((x) => isObj(x) && Array.isArray(x.p)), pinned: bool(), createdAt: stamp, updatedAt: stamp },
  folder: { name: str(), color: str('#8E8E93') },
  good: { date: day, text: str() },
} satisfies Record<string, Shape>;
export type ShapeName = keyof typeof SHAPES;

export function repairList<T>(items: T[], name: ShapeName): T[] {
  if (!Array.isArray(items)) return [];
  const shape = Object.entries(SHAPES[name] as Shape);
  let changed = false;
  const out: T[] = [];
  for (const it of items) {
    if (!isObj(it) || !isStr((it as Rec).id)) { changed = true; continue; } // nie wpis: bez id nie ma go też w chmurze
    let fixed: Rec | null = null;
    for (const [k, r] of shape) if (!r.ok((it as Rec)[k])) {
      fixed = fixed ?? { ...(it as Rec) };
      const v = r.def(it as Rec, (it as Rec)[k]);
      if (v === undefined) delete fixed[k]; else fixed[k] = v;
    }
    if (fixed) changed = true;
    out.push((fixed ?? it) as T);
  }
  return changed ? out : items;
}

/** `merge` dla persist: jak domyślny zustand, tylko listy przechodzą przez naprawę. */
export const repairOnLoad = (lists: Record<string, ShapeName>) => <S extends object>(persisted: unknown, current: S): S => {
  const p = isObj(persisted) ? { ...persisted } : {};
  for (const [k, n] of Object.entries(lists)) if (k in p) p[k] = repairList(p[k] as unknown[], n);
  return { ...current, ...p };
};
