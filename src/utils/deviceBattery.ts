// Bateria urządzeń na Dashboardzie (2026-11-16, user: "paski naładowania urządzeń
// zamiast kafelka Ciekawostek"). Czyste funkcje — kafel i testy.
export interface WatchBattery { level: number; charging: boolean; model: string; t: number; temp?: number }

export function parseWatchBattery(raw: string | null | undefined): WatchBattery | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    const level = Number(j.level);
    if (!Number.isFinite(level) || level < 0 || level > 100) return null;
    return { level: Math.round(level), charging: !!j.charging, model: String(j.model ?? ''), t: Number(j.t) || 0, ...(Number.isFinite(Number(j.temp)) && j.temp != null ? { temp: Number(j.temp) } : {}) };
  } catch { return null; }
}

/** "teraz" / "12 min temu" / "3 h temu" / "2 dni temu". */
export function ageLabel(t: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 2) return 'teraz';
  if (min < 60) return `${min} min temu`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h temu`;
  return `${Math.round(h / 24)} dni temu`;
}

/** Kolor paska: ładuje = zielony, ≤ próg = czerwony, ≤ próg+15 = pomarańczowy. */
export function batteryTone(level: number, charging: boolean, lowPct: number): 'charge' | 'low' | 'mid' | 'ok' {
  if (charging) return 'charge';
  if (level <= lowPct) return 'low';
  if (level <= lowPct + 15) return 'mid';
  return 'ok';
}


// ── Historia i analiza (2026-11-17, user: "kiedy ostatnio ładowane, temperatura, wykresy,
// zużycie od ostatniego ładowania"). Próbki z natywnego BatteryLog: {t, l, c, tp}.
export interface BatSample { t: number; l: number; c: boolean; tp?: number }

export function parseBatteryLog(raw: string | null | undefined): BatSample[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((x) => ({ t: Number(x?.t), l: Number(x?.l), c: !!x?.c, ...(Number.isFinite(Number(x?.tp)) && x?.tp != null ? { tp: Number(x.tp) } : {}) }))
      .filter((x) => Number.isFinite(x.t) && x.t > 0 && Number.isFinite(x.l) && x.l >= 0 && x.l <= 100)
      .sort((a, b) => a.t - b.t);
  } catch { return []; }
}

export interface BatteryAnalysis {
  chargedAt: number | null;      // kiedy skończyło się ostatnie ładowanie (null = brak w historii / ładuje)
  chargedTo: number | null;      // do ilu %
  chargingSince: number | null;  // gdy ładuje teraz — od kiedy
  drainPerHour: number | null;   // %/h od końca ładowania (≥ 1 h danych)
  hoursLeft: number | null;      // przy tym tempie do 0%
  sinceCharge: BatSample[];      // próbki od końca ładowania (do wykresu)
  tempNow: number | null;
  tempMax24h: number | null;
  chargeGuessed: boolean;        // ładowania nie widać w odczytach — wynika ze skoku poziomu w górę (czas ≈)
  sparse: boolean;               // od ładowania są dziury > GAP_MS — zużycie liczone tylko z ciągłych odcinków
}

/** Przerwa między odczytami, której nie łączymy (2026-12-20, Xiaomi: bez zegarka odczyty są prawie tylko przy
 *  otwartej appce — wcześniej wykres/zużycie przeciągały linię przez całe noce i ładowania). */
export const GAP_MS = 3 * 3600000;
/** Skok poziomu w górę bez ładowania w odczytach = ładowanie w dziurze. */
const JUMP = 3;

export function analyzeBattery(samples: BatSample[], now = Date.now()): BatteryAnalysis {
  const out: BatteryAnalysis = { chargedAt: null, chargedTo: null, chargingSince: null, drainPerHour: null, hoursLeft: null, sinceCharge: [], tempNow: null, tempMax24h: null, chargeGuessed: false, sparse: false };
  if (!samples.length) return out;
  const last = samples[samples.length - 1];
  const temps = samples.filter((x) => x.tp != null && now - x.t <= 24 * 3600000).map((x) => x.tp!);
  out.tempMax24h = temps.length ? Math.max(...temps) : null;
  out.tempNow = last.tp ?? null;
  if (last.c) {
    let i = samples.length - 1;
    while (i > 0 && samples[i - 1].c) i--;
    out.chargingSince = samples[i].t;
    return out;
  }
  // koniec ostatniego ładowania = ostatnia próbka z ładowaniem ALBO ostatni skok poziomu w górę (ładowanie w dziurze)
  let k = -1, guessed = false;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (samples[i].c) { k = i; break; }
    if (i > 0 && !samples[i - 1].c && samples[i].l >= samples[i - 1].l + JUMP) { k = i; guessed = true; break; }
  }
  if (guessed) {
    out.sinceCharge = samples.slice(k);
    out.chargedAt = samples[k].t; out.chargedTo = samples[k].l; out.chargeGuessed = true;
  } else {
    const run = samples.slice(k >= 0 ? k + 1 : 0);
    out.sinceCharge = k >= 0 ? [samples[k], ...run] : run;
    if (k >= 0) { out.chargedAt = samples[k].t; out.chargedTo = Math.max(samples[k].l, run[0]?.l ?? 0); }
  }
  // zużycie tylko z par odczytów bez dziury (noc bez odczytów nie rozmywa tempa)
  let drop = 0, ms = 0;
  const sc = out.sinceCharge;
  for (let i = 1; i < sc.length; i++) {
    const dt = sc[i].t - sc[i - 1].t;
    if (dt > GAP_MS) { out.sparse = true; continue; }
    if (sc[i].c) continue;
    drop += sc[i - 1].l - sc[i].l; ms += dt;
  }
  if (ms >= 3600000 && drop > 0) {
    out.drainPerHour = Math.round((drop / (ms / 3600000)) * 10) / 10;
    out.hoursLeft = out.drainPerHour > 0 ? Math.round((last.l / out.drainPerHour) * 10) / 10 : null;
  }
  return out;
}

/** Temperatura baterii: ok < 38 °C, ciepła 38–42, gorąca > 42. */
export const tempTone = (c: number): 'ok' | 'warm' | 'hot' => (c > 42 ? 'hot' : c >= 38 ? 'warm' : 'ok');

/**
 * Historia baterii na dłużej (2026-11-22, user: "dane mają się zapisywać, żeby potem nie było
 * pustych"): telefon natywnie trzyma ~4 dni — appka DOPISUJE je do swojej historii (zamiast
 * zastępować), trzyma `keepDays` dni, starsze niż 2 doby przerzedza do jednej próbki na
 * 30 min (zostawia zmiany ładowania, potrzebne do "ostatnio ładowany").
 */
export function mergeBatLogs(a: BatSample[], b: BatSample[], now = Date.now(), keepDays = 30): BatSample[] {
  const byT = new Map<number, BatSample>();
  for (const x of [...a, ...b]) if (x && Number.isFinite(x.t)) byT.set(x.t, x);
  const all = [...byT.values()].filter((x) => now - x.t <= keepDays * 86400000).sort((p, q) => p.t - q.t);
  const out: BatSample[] = [];
  const fresh = now - 2 * 86400000;
  for (let i = 0; i < all.length; i++) {
    const x = all[i];
    const prev = out[out.length - 1];
    const next = all[i + 1];
    const keep = x.t >= fresh || !prev || prev.c !== x.c || (next && next.c !== x.c) || Math.floor(x.t / 1800000) !== Math.floor(prev.t / 1800000);
    if (keep) out.push(x);
  }
  return out.slice(-1500);
}

/** Odcinki wykresu: dziura > GAP_MS = przerwa w linii (zamiast prostej przez całą noc/ładowanie). */
export function splitAtGaps<T extends { t: number }>(pts: T[], gap = GAP_MS): T[][] {
  const out: T[][] = [];
  for (const p of pts) {
    const cur = out[out.length - 1];
    if (!cur || p.t - cur[cur.length - 1].t > gap) out.push([p]); else cur.push(p);
  }
  return out;
}
