import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { HealthLog } from '@/utils/monthCards';
import type { RecordKey, Rec } from '@/utils/records';
import type { HealthDaySnapshot } from '@/types/health';
import { safeStorage } from '@/services/safeStorage';

// Kolekcja (2026-11-17): karty miesięcy + rekordy. Tu tylko to, czego nie da się
// odtworzyć z innych danych:
// - `healthLog` — własny długi dziennik kroków/snu (Health Connect w appce trzyma 30 dni,
//   a rekordy i karty potrzebują całej historii),
// - `manual` — rekordy wpisane ręcznie ("43k kroków"), `confirmed` — potwierdzone,
// - `cardsSeen` — ostatnia karta, którą user już widział (popup 1. dnia miesiąca),
// - `yearSeen` — ostatnie podsumowanie roku, które już wyskoczyło (31.12 / styczeń).
// Synchronizowane dokumentem `collection` (cloudSync, `merge` sumuje dziennik).
interface CollectionData {
  healthLog: HealthLog;
  manual: Partial<Record<RecordKey, Rec>>;
  confirmed: Partial<Record<RecordKey, string>>;
  cardsSeen: string | null;
  yearSeen: number | null;
  t: number;
  tm: number; // kiedy zmieniono ręczne/potwierdzone rekordy — `t` rusza też dziennik kroków, więc telefon zawsze „wygrywał”
  tk: Record<string, number>; // to samo osobno dla każdego rekordu: kroki wpisane na telefonie i sen na komputerze zostają oba (2026-12-27)
}
interface CollectionState extends CollectionData {
  absorbHealth: (history: Record<string, HealthDaySnapshot>) => void;
  setManual: (key: RecordKey, rec: Rec | null) => void;
  confirm: (key: RecordKey, sig: string | null) => void;
  markSeen: (key: string) => void;
  markYearSeen: (year: number) => void;
  merge: (remote: Record<string, any>) => void;
}

const data = (s: CollectionData): CollectionData => ({ healthLog: s.healthLog, manual: s.manual, confirmed: s.confirmed, cardsSeen: s.cardsSeen, yearSeen: s.yearSeen ?? null, t: s.t, tm: s.tm ?? 0, tk: s.tk ?? {} });

export const useCollectionStore = create<CollectionState>()(
  persist(
    (set, get) => ({
      healthLog: {}, manual: {}, confirmed: {}, cardsSeen: null, yearSeen: null, t: 0, tm: 0, tk: {},
      absorbHealth: (history) => {
        const log = get().healthLog;
        let changed = false;
        const next = { ...log };
        for (const [d, h] of Object.entries(history)) {
          const cur = log[d];
          // Brak albo zero to brak odczytu, nie poprawka — zostaje to, co już zapisane (2026-12-27).
          const row: [number | null, number | null] = [h.steps || cur?.[0] || (h.steps ?? null), h.sleepMinutes || cur?.[1] || (h.sleepMinutes ?? null)];
          if (row[0] == null && row[1] == null) continue;
          if (!cur || cur[0] !== row[0] || cur[1] !== row[1]) { next[d] = row; changed = true; }
        }
        if (changed) set({ healthLog: next, t: Date.now() });
      },
      setManual: (key, rec) => {
        const manual = { ...get().manual };
        if (rec) manual[key] = rec; else delete manual[key];
        set({ manual, t: Date.now(), tm: Date.now(), tk: { ...get().tk, [key]: Date.now() } });
      },
      confirm: (key, sig) => {
        const confirmed = { ...get().confirmed };
        if (sig) confirmed[key] = sig; else delete confirmed[key];
        set({ confirmed, t: Date.now(), tm: Date.now(), tk: { ...get().tk, [key]: Date.now() } });
      },
      markSeen: (key) => { if ((get().cardsSeen ?? '') < key) set({ cardsSeen: key, t: Date.now() }); },
      markYearSeen: (year) => { if ((get().yearSeen ?? 0) < year) set({ yearSeen: year, t: Date.now() }); },
      merge: (r) => {
        const cur = get();
        const remoteT = typeof r?._t === 'number' ? r._t : typeof r?.t === 'number' ? r.t : 0;
        const newer = remoteT > cur.t;
        const log: HealthLog = { ...(r?.healthLog ?? {}), ...cur.healthLog };
        const remoteTm = typeof r?.tm === 'number' ? r.tm : 0;
        const newerRec = remoteTm || cur.tm ? remoteTm > (cur.tm ?? 0) : newer;
        const rtk = (r?.tk && typeof r.tk === 'object' ? r.tk : {}) as Record<string, number>, ctk = cur.tk ?? {};
        // Rekord po rekordzie: nowsza zmiana danego klucza; bez własnego czasu (starsza wersja appki) decyduje całość.
        const perKey = <V,>(mine: Partial<Record<RecordKey, V>>, theirs: unknown): Partial<Record<RecordKey, V>> => {
          if (!theirs || typeof theirs !== 'object') return mine;
          const their = theirs as Partial<Record<RecordKey, V>>;
          const out: Partial<Record<RecordKey, V>> = {};
          for (const k of new Set([...Object.keys(mine), ...Object.keys(their)] as RecordKey[])) {
            const a = ctk[k] ?? 0, b = rtk[k] ?? 0;
            const v = (a || b ? b > a : newerRec) ? their[k] : mine[k];
            if (v !== undefined) out[k] = v;
          }
          return out;
        };
        // Dzień z obu stron: nowszy odczyt (Health Connect poprawia też w dół), brak = z drugiej strony.
        for (const [d, v] of Object.entries((r?.healthLog ?? {}) as HealthLog)) {
          const c = cur.healthLog[d];
          if (c && Array.isArray(v)) log[d] = newer ? [v[0] || c[0], v[1] || c[1]] : [c[0] || v[0], c[1] || v[1]];
        }
        const seen = [cur.cardsSeen, r?.cardsSeen].filter((x): x is string => typeof x === 'string').sort().pop() ?? null;
        set({
          healthLog: log,
          manual: perKey(cur.manual, r?.manual),
          confirmed: perKey(cur.confirmed, r?.confirmed),
          tk: Object.fromEntries([...new Set([...Object.keys(ctk), ...Object.keys(rtk)])].map((k) => [k, Math.max(ctk[k] ?? 0, rtk[k] ?? 0)])),
          cardsSeen: seen,
          yearSeen: Math.max(cur.yearSeen ?? 0, typeof r?.yearSeen === 'number' ? r.yearSeen : 0) || null,
          t: Math.max(cur.t, remoteT), tm: Math.max(cur.tm ?? 0, remoteTm),
        });
      },
    }),
    { name: 'collection-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => data(s) },
  ),
);
