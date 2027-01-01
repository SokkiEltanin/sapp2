import type { Expense, ReceiptItem } from '@/types/finances';
import { isOthersMoney } from './payer';
import { canonicalProductName, exactWeight, fixUnits, normalizeProductName, piecesFor, productGroupKey, splitCamel, type WeightMemory } from './productMemory';
import { isLiquidName, unitKg } from './productStats';
import { storeKey } from './categorySuggest';
import { round2 } from './money';

// Ceny produktów (2027-01-01, user: „co z tego, że weźmiesz cenę za masło, które jedno będzie 205 gram, a drugie 250 i będziesz
// mówił, że cena obniżyła się, a tak naprawdę się gramatura zmieniła”). Porównujemy WYŁĄCZNIE cenę za 100 g, 100 ml albo sztukę;
// zakup bez znanego rozmiaru nie bierze udziału. Każda nazwa to osobny produkt („Masło Ekstra”, „Super Vita”), a rozmiar w nazwie
// do niej nie należy, więc 200 g i 170 g tego samego masła to jedna historia. Nic nie jest zapisywane poza rozmiarem (productMemory).

export type PriceUnit = 'g' | 'ml' | 'szt';
export interface Buy { date: string; name: string; store: string; paid: number; size?: number; per?: number; unit?: PriceUnit } // size: kg/l/szt. w jednej paczce
export interface PriceChange { usual: number; last: number; pct: number; from?: number; to?: number } // from/to = zmiana opakowania
export interface PricedProduct {
  key: string;
  groupKey: string;
  label: string;
  names: string[];       // surowe nazwy z paragonów (pod nie zapisuje się rozmiar)
  foodSubcat?: string;
  nonFoodCategory?: string;
  buys: Buy[];           // od najstarszego
  unit?: PriceUnit;      // brak = nie wiemy, ile tego jest
  last?: Buy;            // ostatni zakup ze znanym rozmiarem
  change?: PriceChange;
  weighed: boolean;
  skipped: boolean;      // „nie porównuj”
}

const PCS = /(\d{1,3})\s*(?:szt|kaps|tabl|rol(?:ek|ki)?|sasz)/i;
const SIZE = /(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|szt\.?|sztuk|kaps\.?|tabl\.?|rolek|rolki|sasz\.?)(?![a-ząćęłńóśżź])/gi;

/** „MasłoEkstraMlek200g” → „Masło Ekstra Mlek” */
export function productName(name: string): string {
  const s = splitCamel(fixUnits(name).replace(SIZE, ' ')).replace(/\s+/g, ' ').replace(/[\s.,;:-]+$/, '').trim();
  return s || name.trim();
}

const SIZE_KG = /\d\s*(?:kg|g|ml|l)(?![a-ząćęłńóśżź])/i;

/** Rozmiar tylko pewny: wpisany dla tej nazwy, wydrukowany w nazwie albo towar ważony. Z podobnej nazwy nie zgadujemy. */
export function packOf(it: Pick<ReceiptItem, 'name' | 'quantity'>, mem: WeightMemory, date?: string): { size: number; unit: PriceUnit } | undefined {
  const pcs = piecesFor(it.name, mem);
  if (pcs != null) return pcs > 0 ? { size: pcs, unit: 'szt' } : undefined;
  const weighed = it.quantity > 0 && !Number.isInteger(it.quantity);
  if (weighed || exactWeight(it.name, mem) != null || SIZE_KG.test(fixUnits(it.name))) {
    const kg = unitKg(it, mem, date);
    return kg != null ? { size: kg, unit: isLiquidName(it.name, mem) ? 'ml' : 'g' } : undefined;
  }
  const n = +(PCS.exec(it.name)?.[1] ?? 0);
  return n > 0 ? { size: n, unit: 'szt' } : undefined;
}

/**
 * Pod które nazwy zapisać rozmiar: te, z których sklep nic nie drukuje. Gdy drukuje w każdej, poprawiamy tylko ostatnią
 * („Masło 200g” nie może dostać 170 g od „Masło 170g”, choć to jeden produkt).
 */
export const namesToSize = (p: Pick<PricedProduct, 'names'>, lastName: string): string[] => {
  const bare = p.names.filter((n) => !SIZE_KG.test(fixUnits(n)) && !PCS.test(n));
  return bare.length ? bare : [lastName];
};

/** Cena za 100 g / 100 ml albo za sztukę. */
export const perUnit = (paid: number, quantity: number, size: number, unit: PriceUnit) => {
  const q = quantity > 0 ? quantity : 1;
  return paid / (size * q) / (unit === 'szt' ? 1 : 10);
};

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const shift = (d: string, days: number) => { const t = new Date(`${d.slice(0, 10)}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + days); return Number.isNaN(t.getTime()) ? '' : t.toISOString().slice(0, 10); };

export function priceChange(buys: Buy[], unit: PriceUnit): PriceChange | undefined {
  const known = buys.filter((b) => b.per != null && b.unit === unit);
  const last = known[known.length - 1];
  if (!last) return undefined;
  const base = known.filter((b) => b.date <= shift(last.date, -21) && b.date >= shift(last.date, -400));
  if (!base.length) return undefined;
  const usual = median(base.map((b) => b.per!)), pct = Math.round((last.per! / usual - 1) * 100);
  if (!(usual > 0) || last.per! / usual > 3 || usual / last.per! > 3) return undefined; // źle odczytana kwota albo waga, nie podwyżka
  const was = median(base.map((b) => b.size!)), now = last.size!;
  const resized = Math.abs(now / was - 1) > 0.02;
  return { usual: round2(usual), last: round2(last.per!), pct, ...(resized ? { from: was, to: now } : {}) };
}

export function buildPrices(expenses: Expense[], aliases: Record<string, string> = {}, mem: WeightMemory = {}): PricedProduct[] {
  const ids = new Map<string, { key: string; groupKey: string; label: string }>();
  const idOf = (raw: string) => {
    let id = ids.get(raw);
    if (!id) {
      const named = aliases[normalizeProductName(raw)];
      const label = productName(named ?? raw);
      id = { key: normalizeProductName(label).replace(/ /g, ''), groupKey: productGroupKey(canonicalProductName(raw, aliases)), label };
      ids.set(raw, id);
    }
    return id;
  };
  const packs = new Map<string, ReturnType<typeof packOf>>();
  const map = new Map<string, PricedProduct>();
  const rows = expenses.filter((e) => e.receiptItems?.length && e.type !== 'income' && !isOthersMoney(e)).sort((a, b) => a.date.localeCompare(b.date));
  for (const e of rows) {
    const day = e.date.slice(0, 10); // wydatek z banku ma w dacie też godzinę („2027-01-01T06:37:30”)
    for (const it of e.receiptItems!) {
      const raw = it.name?.trim();
      if (!raw || it.kind === 'deposit' || it.excluded || !(it.price > 0)) continue;
      const id = idOf(raw);
      let p = map.get(id.key);
      if (!p) map.set(id.key, p = { ...id, names: [], buys: [], weighed: false, skipped: false });
      if (!p.names.includes(raw)) p.names.push(raw);
      p.label = id.label; // najświeższa pisownia
      if (it.foodSubcat) { p.foodSubcat = it.foodSubcat; p.nonFoodCategory = undefined; } else if (it.nonFoodCategory) p.nonFoodCategory = it.nonFoodCategory;
      const weighed = it.quantity > 0 && !Number.isInteger(it.quantity);
      const ck = `${raw}|${weighed ? it.quantity : ''}|${day}`;
      if (!packs.has(ck)) packs.set(ck, packOf({ name: raw, quantity: it.quantity }, mem, day));
      const pack = packs.get(ck);
      if (weighed && pack?.size === 1) p.weighed = true;
      p.buys.push({
        date: day, name: raw, store: e.storeName?.trim() ?? '', paid: it.price,
        ...(pack ? { size: pack.size, unit: pack.unit, per: perUnit(it.price, it.quantity, pack.size, pack.unit) } : {}),
      });
    }
  }
  for (const p of map.values()) {
    p.skipped = p.names.some((n) => piecesFor(n, mem) === 0);
    if (p.skipped) continue;
    p.last = [...p.buys].reverse().find((b) => b.per != null);
    p.unit = p.last?.unit;
    if (p.unit) p.change = priceChange(p.buys, p.unit);
  }
  return [...map.values()];
}

const since = (now: Date, days: number) => shift(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, -days);

/** O co warto zapytać: kupowane co najmniej 2 razy w ostatnim roku, bez rozmiaru; najczęstsze na górze. */
export function missingSizes(all: PricedProduct[], now: Date = new Date()): PricedProduct[] {
  const from = since(now, 365);
  return all
    .filter((p) => !p.skipped && !p.unit && (p.foodSubcat ? p.foodSubcat !== 'fast food' : /^(higiena|chemia|zwierzęta)$/.test(p.nonFoodCategory ?? '')))
    .map((p) => ({ p, n: p.buys.filter((b) => b.date >= from).length }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.p);
}

/** Co podrożało i staniało: ostatni zakup z pół roku, różnica od 3%. Najpierw podwyżki. */
export function priceMoves(all: PricedProduct[], now: Date = new Date()): PricedProduct[] {
  const from = since(now, 183);
  return all.filter((p) => p.change && Math.abs(p.change.pct) >= 3 && p.last!.date >= from).sort((a, b) => b.change!.pct - a.change!.pct);
}

/** Warianty jednej grupy („Masło”): te z ceną od najtańszego, na końcu bez rozmiaru. */
export function groupPrices(all: PricedProduct[], groupKey: string): PricedProduct[] {
  return all.filter((p) => p.groupKey === groupKey)
    .sort((a, b) => (a.last?.per ?? Infinity) - (b.last?.per ?? Infinity) || b.buys.length - a.buys.length || a.label.localeCompare(b.label));
}

/** Gdzie taniej: mediana z pół roku w każdym sklepie, gdy są co najmniej dwa. */
export function storePrices(p: PricedProduct, now: Date = new Date()): { store: string; per: number }[] {
  const from = since(now, 183), by = new Map<string, { store: string; v: number[] }>();
  for (const b of p.buys) {
    if (b.per == null || b.unit !== p.unit || b.date < from || !b.store) continue;
    const k = storeKey(b.store), g = by.get(k) ?? { store: b.store, v: [] };
    g.v.push(b.per); by.set(k, g);
  }
  return by.size < 2 ? [] : [...by.values()].map((g) => ({ store: g.store, per: round2(median(g.v)) })).sort((a, b) => a.per - b.per);
}

export interface SizeOption { size: number; unit: PriceUnit }
const DEFAULTS: Record<string, SizeOption[]> = {
  pieczywo: [{ size: 1, unit: 'szt' }, { size: 0.5, unit: 'g' }, { size: 0.4, unit: 'g' }],
  jajka: [{ size: 10, unit: 'szt' }, { size: 6, unit: 'szt' }, { size: 15, unit: 'szt' }],
  napoje: [{ size: 1, unit: 'ml' }, { size: 1.5, unit: 'ml' }, { size: 0.5, unit: 'ml' }],
  'słodycze': [{ size: 0.1, unit: 'g' }, { size: 0.2, unit: 'g' }, { size: 1, unit: 'szt' }],
  chemia: [{ size: 1, unit: 'ml' }, { size: 0.5, unit: 'ml' }, { size: 1, unit: 'szt' }],
  higiena: [{ size: 1, unit: 'szt' }, { size: 0.25, unit: 'ml' }, { size: 0.5, unit: 'ml' }],
};
const ANY: SizeOption[] = [{ size: 0.2, unit: 'g' }, { size: 0.5, unit: 'g' }, { size: 1, unit: 'szt' }];

/** Podpowiedzi rozmiaru: to, co już znamy z podobnych produktów, potem typowe dla kategorii. */
export function sizeOptions(p: PricedProduct, all: PricedProduct[], n = 3): SizeOption[] {
  const count = new Map<string, { o: SizeOption; c: number }>();
  for (const q of all) {
    if (q.groupKey !== p.groupKey || q.weighed) continue;
    for (const b of q.buys) if (b.size && b.unit) { const k = `${b.size}${b.unit}`; const x = count.get(k); if (x) x.c++; else count.set(k, { o: { size: b.size, unit: b.unit }, c: 1 }); }
  }
  const out = [...count.values()].sort((a, b) => b.c - a.c).map((x) => x.o);
  for (const o of [...(DEFAULTS[p.foodSubcat ?? p.nonFoodCategory ?? ''] ?? []), ...ANY]) if (!out.some((x) => x.size === o.size && x.unit === o.unit)) out.push(o);
  return out.slice(0, n);
}

const num = (v: number) => String(Math.round(v * 1000) / 1000).replace('.', ',');
/** „200 g”, „1,5 l”, „10 szt.” */
export function fmtSize(size: number, unit: PriceUnit): string {
  if (unit === 'szt') return `${num(size)} szt.`;
  return size < 1 ? `${num(size * 1000)} ${unit}` : `${num(size)} ${unit === 'ml' ? 'l' : 'kg'}`;
}
export const perLabel = (unit: PriceUnit): string => (unit === 'szt' ? 'za sztukę' : unit === 'ml' ? 'za 100 ml' : 'za 100 g');
