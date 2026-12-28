import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { PAIN_KINDS, customKindId, type Pain, type WellDay } from '@/types/wellbeing';
import { wellDayId, painFirst, shiftDate, extendPain, endPain, samePlace, isPainActive, cleanWellDays, cleanPains, closeUnconfirmed, revertPains, changedPainIds, painLabel } from '@/utils/wellbeing';
import { todayISO } from '@/utils/date';
import { plural } from '@/utils/plural';
import { offerUndo } from '@/services/undo';

// Samopoczucie (2026-12-21) — dni (sen, samopoczucie, objawy) i epizody bólu. Sync: services/cloudSync.ts
// (sync_wellbeing, sync_pains), kopia: utils/backupSnapshot.ts, lista: store/allStores.ts.
interface WellbeingState {
  days: WellDay[];
  pains: Pain[];
  /** Własne rodzaje bólu (etykiety; w `Pain.kinds` jako `c:<etykieta>`, `kindLabel`) — sync w dokumencie prefs. */
  customKinds: string[];
  addKind: (label: string) => string | null;
  removeKind: (label: string) => void;
  setDay: (date: string, patch: Partial<Omit<WellDay, 'id' | 'date' | 'createdAt' | 'updatedAt'>>) => void;
  /** Nowy ból albo — gdy to samo miejsce dalej trwa — wpis „nadal boli” na dziś. Zwraca id. */
  addPain: (p: Pick<Pain, 'area' | 'part' | 'side' | 'detail' | 'teeth' | 'since' | 'kinds' | 'note' | 'sense'>, date: string, level: number) => string;
  /** Zamknięcie formularza dziś: otwarte bóle bez „nadal boli” = przeszły (z datą ostatniego dnia z bólem), z „Cofnij”. */
  closeUnconfirmed: (date: string) => void;
  updatePain: (id: string, patch: Partial<Pain>) => void;
  stillHurts: (id: string, date: string, level?: number) => void;
  painGone: (id: string, date: string) => void;
  /** Usuń wpis siły z jednego dnia (pomyłka); pusty ból znika. */
  clearPainDay: (id: string, date: string) => void;
  deletePain: (id: string) => void;
  restorePain: (p: Pain) => void;
  /** Zrób `fn` (zmiany bólów) i zaproponuj „Cofnij” (pasek na 6 s). */
  withUndo: (label: string, fn: () => void) => void;
}

const now = () => new Date().toISOString();
export const cleanKinds = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 30)))] : []);
const newId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const useWellbeingStore = create<WellbeingState>()(
  persist(
    (set, get) => ({
      days: [],
      pains: [],
      customKinds: [],
      addKind: (label) => {
        const l = label.trim().replace(/\s+/g, ' ').slice(0, 30);
        if (!l) return null;
        const same = (x: string) => x.toLowerCase() === l.toLowerCase();
        const builtIn = PAIN_KINDS.find((k) => same(k.label));
        if (builtIn) return builtIn.id;
        const had = get().customKinds.find(same);
        if (had) return customKindId(had);
        set((st) => ({ customKinds: [...st.customKinds, l] }));
        return customKindId(l);
      },
      removeKind: (label) => set((st) => ({ customKinds: st.customKinds.filter((k) => k !== label) })),
      setDay: (date, patch) => set((st) => {
        const id = wellDayId(date);
        const prev = st.days.find((d) => d.id === id);
        const t = now();
        if (prev) return { days: st.days.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: t } : d)) };
        return { days: [...st.days, { id, date, ...patch, createdAt: t, updatedAt: t }] };
      }),
      addPain: (p, date, level) => {
        const same = get().pains.find((x) => samePlace(x, p) && isPainActive(x, date));
        if (same) {
          const kinds = [...new Set([...same.kinds, ...p.kinds])];
          set((st) => ({ pains: st.pains.map((x) => (x.id === same.id ? { ...extendPain(x, date, level), kinds, note: p.note || x.note } : x)) }));
          return same.id;
        }
        // Dopisany dzień w środku bólu, który już minął → do tamtego wpisu, nie drugi, otwarty ból (2026-12-27).
        // Stare dni wpisywane jeden po drugim (21, 22, 23) to jeden ból, więc liczy się też dzień sąsiedni.
        const yest = shiftDate(todayISO(), -1);
        const old = date < yest;
        const edge = old ? 1 : 0, tail = date <= yest ? 1 : 0;
        const past = get().pains.find((x) => samePlace(x, p) && x.endedAt && shiftDate(painFirst(x), -edge) <= date && date <= shiftDate(x.endedAt, tail));
        if (past) {
          const kinds = [...new Set([...past.kinds, ...p.kinds])];
          set((st) => ({ pains: st.pains.map((x) => (x.id === past.id ? { ...extendPain(x, date, level), endedAt: date < x.endedAt! ? x.endedAt : old ? date : null, kinds, note: p.note || x.note } : x)) }));
          return past.id;
        }
        const t = now();
        const id = newId();
        // Dzień sprzed przedwczoraj wpisany wstecz = już po wszystkim; „nadal boli?” tylko o świeże.
        set((st) => ({ pains: [...st.pains, { id, area: p.area, part: p.part ?? null, ...(p.side ? { side: p.side } : {}), ...(p.detail ? { detail: p.detail } : {}),
          ...(p.teeth?.length ? { teeth: p.teeth } : {}), ...(p.sense && p.sense !== 'pain' ? { sense: p.sense } : {}), ...(p.since && p.since < date ? { since: p.since } : {}), kinds: p.kinds, days: { [date]: level }, endedAt: old ? date : null, ...(p.note ? { note: p.note } : {}), createdAt: t, updatedAt: t }] }));
        return id;
      },
      // Zamyka się samo, więc z „Cofnij” (2026-12-28): ból wraca jako trwający i przy następnym wpisie pyta znowu.
      closeUnconfirmed: (date) => {
        const cur = get().pains, next = closeUnconfirmed(cur, date);
        const gone = cur.filter((p, i) => p !== next[i]);
        if (!gone.length) return;
        const n = gone.length;
        get().withUndo(n === 1 ? `Przeszło: ${painLabel(gone[0])}` : `Przeszło: ${n} ${plural(n, 'miejsce', 'miejsca', 'miejsc')}`, () => set({ pains: next }));
      },
      updatePain: (id, patch) => set((st) => ({ pains: st.pains.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)) })),
      stillHurts: (id, date, level) => set((st) => ({ pains: st.pains.map((p) => (p.id === id ? extendPain(p, date, level) : p)) })),
      painGone: (id, date) => set((st) => ({ pains: st.pains.map((p) => (p.id === id ? endPain(p, date) : p)) })),
      clearPainDay: (id, date) => set((st) => ({
        pains: st.pains.flatMap((p) => {
          if (p.id !== id) return [p];
          const days = { ...p.days }; delete days[date];
          return Object.keys(days).length ? [{ ...p, days, updatedAt: now() }] : [];
        }),
      })),
      deletePain: (id) => set((st) => ({ pains: st.pains.filter((p) => p.id !== id) })),
      restorePain: (p) => set((st) => ({ pains: [...st.pains.filter((x) => x.id !== p.id), p] })),
      withUndo: (label, fn) => {
        const before = get().pains;
        fn();
        const ids = changedPainIds(before, get().pains);
        if (ids.length) offerUndo(label, () => set((st) => ({ pains: revertPains(st.pains, before, ids) })));
      },
    }),
    {
      name: 'wellbeing-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (st) => ({ days: st.days, pains: st.pains, customKinds: st.customKinds }),
      merge: (persisted, current) => {
        const v = (persisted ?? {}) as Partial<WellbeingState>;
        return { ...current, days: cleanWellDays(v.days ?? []), pains: cleanPains(v.pains ?? []), customKinds: cleanKinds(v.customKinds) };
      },
    },
  ),
);
