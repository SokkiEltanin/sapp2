// Dwa urządzenia, jedna chmura, losowe zmiany raz z zasięgiem, raz bez, z zamykaniem appki (2027-01-01). Na końcu oba mają to samo,
// nic dodanego nie znika, usunięte nie wraca, a każde pole ma wartość z ostatniej zmiany na którymś z nich. Więcej zestawów: SYNC_SEEDS=1,2,3 npx jest syncTwoDevices
/* eslint-disable @typescript-eslint/no-require-imports */
type Cb = (snap: any) => void;
interface Dev { id: string; off: boolean; missed: (() => void)[]; listeners: Map<string, Set<Cb>> }
const mockDb = new Map<string, any>();
const mockVer = new Map<string, number>();
const mockDevs: Dev[] = [];
const mockCur: { dev: Dev | null } = { dev: null };
let mockNow = 1000;
const mockIsDoc = (p: string) => p.includes('/sync_docs/');
const mockErr = () => Object.assign(new Error('offline'), { code: 'unavailable' });
const mockDoc = (p: string, fromCache = false) => ({ exists: () => !fromCache && mockDb.has(p), data: () => (fromCache ? undefined : mockDb.get(p)), metadata: { hasPendingWrites: false, fromCache } });
const mockWrite = (ref: string, d: any) => {
  const v = JSON.parse(JSON.stringify(d));
  if (d._s) { const at = ++mockNow; v._s = { toMillis: () => at }; }
  mockDb.set(ref, v); mockVer.set(ref, (mockVer.get(ref) ?? 0) + 1);
};
const mockEmit = (refs: string[]) => {
  for (const dev of mockDevs) for (const ref of refs) {
    const data = mockDb.get(ref);
    const i = ref.lastIndexOf('/'), path = ref.slice(0, i), id = ref.slice(i + 1);
    const go = () => {
      for (const cb of dev.listeners.get(path) ?? []) cb({ docs: [], docChanges: () => [{ type: 'modified', doc: { id, data: () => data, metadata: { hasPendingWrites: false } } }], metadata: { fromCache: false } });
      if (mockIsDoc(ref)) for (const cb of dev.listeners.get(ref) ?? []) cb(mockDoc(ref));
    };
    setTimeout(() => (dev.off ? dev.missed.push(go) : go()), 1);
  }
};
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove: () => {} }) } }));
jest.mock('@/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } }, withTimeout: (p: any) => p }));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('firebase/firestore', () => {
  const dev = mockCur.dev!; // każde urządzenie ładuje moduły osobno, więc ma własny zasięg i nasłuch
  const inCol = (c: string, after = 0) => [...mockDb.entries()].filter(([k, v]) => k.startsWith(`${c}/`) && (!after || (v._s?.toMillis?.() ?? 0) > after));
  return {
    collection: (_d: unknown, ...p: string[]) => p.join('/'), doc: (_d: unknown, ...p: string[]) => p.join('/'),
    query: (c: string, w: any) => ({ c, w }), where: (_f: any, _o: any, v: any) => v,
    Timestamp: { fromMillis: (ms: number) => ({ ms }) }, serverTimestamp: () => ({ sentinel: true }),
    enableNetwork: async () => {}, disableNetwork: async () => {},
    getDoc: async (p: string) => mockDoc(p, dev.off),
    getDocs: async (q: any) => ({ metadata: { fromCache: dev.off }, docs: dev.off ? [] : inCol(q.c ?? q, q.w?.ms).map(([k, v]) => ({ id: k.slice(k.lastIndexOf('/') + 1), data: () => v, metadata: {} })) }),
    onSnapshot: (q: any, a: any, b?: any) => {
      const cb: Cb = typeof a === 'function' ? a : b;
      const path = typeof q === 'string' ? q : q.c, after = typeof q === 'string' ? 0 : q.w.ms;
      if (!dev.listeners.has(path)) dev.listeners.set(path, new Set());
      dev.listeners.get(path)!.add(cb);
      const first = () => {
        if (!dev.listeners.get(path)?.has(cb)) return;
        if (mockIsDoc(path)) { cb(mockDoc(path, dev.off)); return; }
        const all = dev.off ? [] : inCol(path, after).map(([k, v]) => ({ id: k.slice(path.length + 1), data: () => v, metadata: { hasPendingWrites: false } }));
        cb({ docs: all, docChanges: () => all.map((doc) => ({ type: 'added', doc })), metadata: { fromCache: dev.off } });
      };
      setTimeout(() => { first(); if (dev.off) dev.missed.push(first); }, 0);
      return () => dev.listeners.get(path)?.delete(cb);
    },
    setDoc: async (ref: string, d: any) => { if (dev.off) throw mockErr(); mockWrite(ref, d); mockEmit([ref]); },
    runTransaction: async (_d: unknown, fn: any) => {
      for (let n = 0; n < 8; n++) {
        const ops: [string, any][] = [], seen = new Map<string, number>();
        const out = await fn({
          get: async (p: string) => { if (dev.off) throw mockErr(); seen.set(p, mockVer.get(p) ?? 0); await new Promise((r) => setTimeout(r, 1)); return mockDoc(p); },
          set: (r: string, d: any) => { ops.push([r, d]); },
        });
        if (dev.off) throw mockErr();
        if ([...seen].some(([p, v]) => (mockVer.get(p) ?? 0) !== v)) continue; // ktoś zapisał w międzyczasie → jeszcze raz
        for (const [r, d] of ops) mockWrite(r, d);
        mockEmit(ops.map(([r]) => r));
        return out;
      }
      throw Object.assign(new Error('contention'), { code: 'aborted' });
    },
    writeBatch: () => {
      const ops: [string, any][] = [];
      return { set: (r: string, d: any) => { ops.push([r, d]); }, commit: async () => { if (dev.off) throw mockErr(); for (const [r, d] of ops) mockWrite(r, d); mockEmit(ops.map(([r]) => r)); } };
    },
  };
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function boot(id: string) {
  const dev: Dev = { id, off: false, missed: [], listeners: new Map() };
  mockDevs.push(dev); mockCur.dev = dev;
  let m: any;
  jest.isolateModules(() => {
    m = {
      sync: require('@/services/cloudSync'), ex: require('@/store/expensesStore').useExpensesStore, cal: require('@/store/calendarStore').useCalendarStore,
      veh: require('@/store/vehiclesStore').useVehiclesStore, notes: require('@/store/notesStore').useNotesStore,
      bal: require('@/store/balanceStore').useBalanceStore, thr: require('@/store/thresholdsStore').useThresholdsStore, ppl: require('@/store/peopleStore').usePeopleStore,
      mem: require('@/store/productMemoryStore').useProductMemoryStore, mod: require('@/store/modulesStore').useModulesStore, prof: require('@/store/profileStore').useProfileStore,
    };
  });
  return { dev, ...m } as { dev: Dev; sync: typeof import('@/services/cloudSync'); ex: any; cal: any; veh: any; notes: any; bal: any; thr: any; ppl: any; mem: any; mod: any; prof: any };
}
type D = ReturnType<typeof boot>;
const online = (d: D) => { d.dev.off = false; d.dev.missed.splice(0).forEach((f) => f()); };
const sorted = (a: any[]) => [...a].sort((x, y) => (x.id < y.id ? -1 : 1));

jest.setTimeout(120000);
const SEEDS: number[] = (process.env.SYNC_SEEDS ?? '1').split(',').map(Number);
test.each(SEEDS)('dwa urządzenia dochodzą do tego samego (zestaw %i)', async (seed: number) => {
  let r = seed * 7919;
  const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  mockDb.clear(); mockVer.clear(); for (const x of mockDevs) x.listeners.clear();
  mockDevs.length = 0;
  const A = boot('A'), B = boot('B'), both = [A, B];
  const log: string[] = [];
  const want = new Map<string, Record<string, any>>(); // id → ostatnia wartość każdego pola na każdym urządzeniu
  const gone = new Set<string>(), touchedAfter = new Set<string>();
  const later: Promise<unknown>[] = [], undone = new Set<string>();
  let n = 0;
  const stamp = () => new Date().toISOString();
  const set = (d: D, id: string, p: Record<string, any>) => { const w = want.get(id) ?? {}; for (const [k, v] of Object.entries(p)) w[k] = { ...(w[k] ?? {}), [d.dev.id]: v, last: v }; want.set(id, w); if (gone.has(id)) touchedAfter.add(id); };

  A.veh.getState().addVehicle({ name: 'Auto', kind: 'car', plate: '', tag: 'Auto' });
  const car = A.veh.getState().vehicles[0].id;
  await A.sync.startCloudSync('u1'); await wait(500); await A.sync.syncNow('u1'); await B.sync.startCloudSync('u1'); await wait(500);
  expect(B.veh.getState().vehicles.map((v: any) => v.id)).toEqual([car]);

  const ops: ((d: D) => void)[] = [
    (d) => { const id = `e${++n}`, amount = n + 0.37; log.push(`${d.dev.id} + ${id}`); d.ex.getState().addExpense({ id, type: 'expense', amount, date: '2026-12-20', note: id, tags: [], source: 'manual', createdAt: stamp(), updatedAt: stamp() }); set(d, id, { amount }); },
    (d) => { const e = pick<any>(d.ex.getState().expenses); if (!e) return; const amount = ++n + 0.5; log.push(`${d.dev.id} ${e.id}.amount=${amount}`); d.ex.getState().updateExpense(e.id, { amount }); set(d, e.id, { amount }); },
    (d) => { const e = pick<any>(d.ex.getState().expenses); if (!e) return; const expenseCategory = `k${++n}`; log.push(`${d.dev.id} ${e.id}.kat=${expenseCategory}`); d.ex.getState().updateExpense(e.id, { expenseCategory }); set(d, e.id, { expenseCategory }); },
    (d) => { if (rnd() < 0.5) return; const e = pick<any>(d.ex.getState().expenses); if (!e) return; log.push(`${d.dev.id} − ${e.id}`); d.ex.getState().deleteExpense(e.id); gone.add(e.id); touchedAfter.delete(e.id); },
    (d) => { const id = `t${++n}`; log.push(`${d.dev.id} + ${id}`); d.cal.getState().addTask({ id, title: id, completed: false, priority: 'medium', tags: [], createdAt: stamp(), updatedAt: stamp() }); set(d, id, { title: id }); },
    (d) => { const t = pick<any>(d.cal.getState().tasks); if (!t) return; const title = `tyt${++n}`; log.push(`${d.dev.id} ${t.id}=${title}`); d.cal.getState().updateTask(t.id, { title }); set(d, t.id, { title }); },
    (d) => { const v = d.veh.getState().vehicles[0]; if (!v) return; const f = d.veh.getState().addFuelLog(v.id, { date: '2026-12-2' + (n % 10), liters: ++n, odometerKm: 1000 + n, full: true }); log.push(`${d.dev.id} + paliwo ${f.id}`); set(d, `fuel:${f.id}`, {}); },
    (d) => { // „Cofnij” po usunięciu: ten sam wydatek wraca chwilę później, także w trakcie wysyłania usunięcia
      const e = pick<any>(d.ex.getState().expenses); if (!e || gone.has(e.id)) return;
      const ms = Math.floor(rnd() * 900); log.push(`${d.dev.id} − ${e.id} i cofnij po ${ms}`); d.ex.getState().deleteExpense(e.id);
      later.push(wait(ms).then(() => { if (!d.ex.getState().expenses.some((x: any) => x.id === e.id)) d.ex.getState().addExpense(e); undone.add(e.id); }));
    },
    (d) => { const nt = pick<any>(d.notes.getState().notes); if (!nt) { const { id } = d.notes.getState().create('text'); log.push(`${d.dev.id} + notatka ${id}`); return; } const title = `nt${++n}`; log.push(`${d.dev.id} notatka ${nt.id}=${title}`); d.notes.getState().update(nt.id, { title }); set(d, nt.id, { title }); },
  ];
  for (let round = 0; round < 7; round++) {
    for (const d of both) {
      const x = rnd();
      if (x < 0.3) { d.dev.off = true; log.push(`${d.dev.id} bez sieci`); } else if (d.dev.off) { online(d); log.push(`${d.dev.id} sieć`); }
      if (x > 0.85) { const tlo = rnd() < 0.5; if (tlo) await d.sync.pauseCloudSync(); else d.sync.stopCloudSync(); await wait(5); await d.sync.startCloudSync('u1'); log.push(`${d.dev.id} ${tlo ? 'tło i powrót' : 'restart'}`); }
    }
    for (let i = 0, k = 2 + Math.floor(rnd() * 5); i < k; i++) { pick(ops)(pick(both)); await wait(3 + Math.floor(rnd() * 30)); }
    await wait(rnd() < 0.5 ? 60 : 700);
  }
  await Promise.all(later);
  for (const d of both) online(d);
  for (let i = 0; i < 3; i++) { for (const d of both) await d.sync.syncNow('u1'); await wait(700); }

  const fail = (why: string) => { throw new Error(`${why}\n${log.join('\n')}`); };
  const ex = both.map((d) => sorted(d.ex.getState().expenses)), ta = both.map((d) => sorted(d.cal.getState().tasks)), fu = both.map((d) => sorted(d.veh.getState().vehicles[0]?.fuelLog ?? []));
  const diff = (k: string, [a, b]: any[][]) => { const x = a.map((v) => JSON.stringify(Object.entries(v).sort())), y = b.map((v) => JSON.stringify(Object.entries(v).sort())); const d1 = x.find((v) => !y.includes(v)), d2 = y.find((v) => !x.includes(v)); if (d1 || d2) fail(`${k}: A≠B\nA ${d1}\nB ${d2}`); };
  const no = both.map((d) => sorted(d.notes.getState().notes)); diff('notatki', no);
  diff('wydatki', ex); diff('zadania', ta); diff('paliwo', fu);
  const have = new Map<string, any>([...ex[0], ...ta[0], ...no[0]].map((v: any) => [v.id, v]));
  for (const f of fu[0] as any[]) have.set(`fuel:${f.id}`, f);
  for (const [id, fields] of want) {
    const v = have.get(id);
    if (gone.has(id)) { if (v && !touchedAfter.has(id) && !undone.has(id)) fail(`${id} wrócił po usunięciu`); continue; }
    if (!v) fail(`${id} zniknął${undone.has(id) ? ' mimo cofnięcia' : ''}`);
    if (undone.has(id)) continue; // „Cofnij” przywraca wersję sprzed usunięcia
    for (const [k, x] of Object.entries(fields)) if (!Object.values(x).includes(v[k])) fail(`${id}.${k}: jest ${v[k]}, zmiany ${JSON.stringify(x)}`); // oba zmieniły to samo pole → jedna z ostatnich wartości
  }
  for (const d of both) d.sync.stopCloudSync();
  await wait(1700); // opóźniony zapis stanu na dysk
});

// Ustawienia to pojedyncze dokumenty łączone pole po polu: saldo, progi, osoby, profil, moduły, pamięć produktów.
test.each(SEEDS)('ustawienia na dwóch urządzeniach (zestaw %i)', async (seed: number) => {
  let r = seed * 104729;
  const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  mockDb.clear(); mockVer.clear(); for (const x of mockDevs) x.listeners.clear();
  mockDevs.length = 0;
  const A = boot('A'), B = boot('B'), both = [A, B];
  const log: string[] = [], want = new Map<string, Record<string, any>>(), gone = new Map<string, string>(), edits = new Map<string, Set<string>>();
  let n = 0;
  const set = (d: D, k: string, v: any) => { log.push(`${d.dev.id} ${k}=${JSON.stringify(v)}`); want.set(k, { ...(want.get(k) ?? {}), [d.dev.id]: v }); edits.set(k, (edits.get(k) ?? new Set()).add(d.dev.id)); };
  const view = (d: D): Record<string, any> => ({
    saldo: d.bal.getState().offset ?? 0, ...Object.fromEntries(Object.entries(d.thr.getState().t).map(([k, v]) => [`prog.${k}`, v])),
    ...Object.fromEntries(d.ppl.getState().people.map((x: any) => [`osoba.${x.id}`, x.name])), ...Object.fromEntries(Object.entries(d.mod.getState().on).map(([k, v]) => [`mod.${k}`, v])),
    imie: d.prof.getState().name, kroki: d.prof.getState().stepGoal,
    ...Object.fromEntries((['aliases', 'foodSubcat', 'nonFood'] as const).flatMap((f) => Object.entries(d.mem.getState()[f]).map(([k, v]) => [`${f}.${k}`, v]))),
  });
  await wait(20); // dane z dysku wczytane
  if (seed % 2 === 0) { A.bal.getState().setOffset(100); A.ppl.getState().add('Start'); A.mem.getState().patch({ aliases: { mleko: 'Mleko' } }); A.mod.getState().set('facts', false); } // nieparzyste: oba urządzenia zaczynają od domyślnych
  await A.sync.startCloudSync('u1'); await wait(1500); await A.sync.syncNow('u1'); await B.sync.startCloudSync('u1'); await wait(500);
  const start = view(A); expect(view(B)).toEqual(start);

  const ops: ((d: D) => void)[] = [
    (d) => { d.bal.getState().setOffset(++n + 0.25); set(d, 'saldo', n + 0.25); },
    (d) => { const v = 50 + (++n % 50); d.thr.getState().set({ budgetWarnPct: v }); set(d, 'prog.budgetWarnPct', v); },
    (d) => { const v = 5 + (++n % 17); d.thr.getState().set({ reminderHour: v }); set(d, 'prog.reminderHour', v); },
    (d) => { const x = d.ppl.getState().add(`Osoba ${++n}`); set(d, `osoba.${x.id}`, x.name); },
    (d) => { const x = pick<any>(d.ppl.getState().people); if (!x) return; d.ppl.getState().update(x.id, { name: `Zmiana ${++n}` }); set(d, `osoba.${x.id}`, `Zmiana ${n}`); },
    (d) => { const x = pick<any>(d.ppl.getState().people); if (!x) return; d.ppl.getState().remove(x.id); gone.set(`osoba.${x.id}`, d.dev.id); log.push(`${d.dev.id} − osoba.${x.id}`); },
    (d) => { const k = pick(['work', 'mood', 'vehicles']), v = !d.mod.getState().on[k]; d.mod.getState().set(k, v); set(d, `mod.${k}`, v); },
    (d) => { d.prof.getState().setProfile({ name: `Imię ${++n}` }); set(d, 'imie', `Imię ${n}`); },
    (d) => { const k = pick(['mleko', 'ser', 'chleb', 'sok']), f = pick(['aliases', 'foodSubcat']); d.mem.getState().patch({ [f]: { ...d.mem.getState()[f], [k]: `w${++n}` } }); set(d, `${f}.${k}`, `w${n}`); },
  ];
  for (let round = 0; round < 7; round++) {
    for (const d of both) {
      const x = rnd();
      if (x < 0.3) { d.dev.off = true; log.push(`${d.dev.id} bez sieci`); } else if (d.dev.off) { online(d); log.push(`${d.dev.id} sieć`); }
      if (x > 0.8) { const tlo = rnd() < 0.5; if (tlo) await d.sync.pauseCloudSync(); else d.sync.stopCloudSync(); await wait(5); await d.sync.startCloudSync('u1'); log.push(`${d.dev.id} ${tlo ? 'tło i powrót' : 'restart'}`); }
    }
    for (let i = 0, k = 1 + Math.floor(rnd() * 5); i < k; i++) { pick(ops)(pick(both)); await wait(3 + Math.floor(rnd() * 30)); }
    await wait(rnd() < 0.5 ? 60 : 1300);
  }
  for (const d of both) online(d);
  for (let i = 0; i < 3; i++) { for (const d of both) await d.sync.syncNow('u1'); await wait(1300); }

  const [a, b] = both.map(view), fail = (why: string) => { throw new Error(`${why}\n${log.join('\n')}`); };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) fail(`${k}: A ${a[k]} ≠ B ${b[k]}`);
  for (const k of Object.keys(start)) if (!want.has(k) && !gone.has(k) && a[k] !== start[k]) fail(`${k}: nikt nie ruszał, było ${start[k]}, jest ${a[k]}`);
  for (const [k, by] of gone) if (k in a && ![...(edits.get(k) ?? [])].some((d) => d !== by)) fail(`${k} wrócił po usunięciu`);
  for (const [k, v] of want) if (!gone.has(k) && !Object.values(v).includes(a[k])) fail(`${k}: jest ${a[k]}, zmiany ${JSON.stringify(v)}`);
  for (const d of both) d.sync.stopCloudSync();
  await wait(1700);
});
