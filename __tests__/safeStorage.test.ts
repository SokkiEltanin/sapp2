const mockMem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockMem.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockMem.set(k, v); },
    removeItem: async (k: string) => { mockMem.delete(k); },
    multiGet: async (ks: string[]) => ks.map((k) => [k, mockMem.get(k) ?? null]),
    multiSet: async (ps: [string, string][]) => { for (const [k, v] of ps) mockMem.set(k, v); },
    multiRemove: async (ks: string[]) => { for (const k of ks) mockMem.delete(k); },
    getAllKeys: async () => [...mockMem.keys()],
  },
}));
import { safeStorage, readLogical, writeLogical, storageUsage, brokenKeys, freezeStores } from '@/services/safeStorage';
import { CHUNK_CHARS } from '@/utils/storageChunks';

describe('pamięć odporna na duże wartości', () => {
  beforeEach(() => mockMem.clear());
  it('mała wartość bez zmian, duża w kawałkach, odczyt skleja', async () => {
    await safeStorage.setItem('a', 'x');
    expect(mockMem.get('a')).toBe('x');
    const big = 'ą'.repeat(CHUNK_CHARS * 2 + 5);
    await safeStorage.setItem('notes', big);
    expect(mockMem.get('notes')).toBe('__chunks__:3');
    expect(mockMem.get('notes__c2')!.length).toBe(5);
    expect(await safeStorage.getItem('notes')).toBe(big);
  });
  it('zmniejszenie usuwa stare kawałki; usunięcie czyści wszystko', async () => {
    await safeStorage.setItem('n', 'y'.repeat(CHUNK_CHARS * 3));
    await safeStorage.setItem('n', 'y'.repeat(CHUNK_CHARS + 1));
    expect(mockMem.has('n__c2')).toBe(false);
    await safeStorage.setItem('n', 'małe');
    expect([...mockMem.keys()]).toEqual(['n']);
    await safeStorage.removeItem('n');
    expect(mockMem.size).toBe(0);
  });
  it('brak kawałka = store pusty, ale klucz zapisany jako uszkodzony (synchronizacja pobierze całość)', async () => {
    mockMem.set('k', '__chunks__:2'); mockMem.set('k__c0', 'a');
    await expect(safeStorage.getItem('k')).resolves.toBeNull();
    expect(await brokenKeys()).toEqual(['k']);
    const broken: string[] = [];
    expect(await readLogical((x) => x === 'k', broken)).toEqual({});
    expect(broken).toEqual(['k']); // kopia wie, że czegoś brakuje
  });
  it('dwa zapisy naraz przy progu: zostaje drugi, w całości', async () => {
    await safeStorage.setItem('q', 'a'.repeat(CHUNK_CHARS + 5));
    const w1 = safeStorage.setItem('q', 'b'.repeat(CHUNK_CHARS + 9)), w2 = safeStorage.setItem('q', 'c'.repeat(CHUNK_CHARS - 5));
    await Promise.all([w1, w2]);
    expect(await safeStorage.getItem('q')).toBe('c'.repeat(CHUNK_CHARS - 5));
    expect([...mockMem.keys()]).toEqual(['q']);
  });
  it('wstrzymane zapisy (inne konto, przywracanie): store nie nadpisze, kopia pisze dalej', async () => {
    freezeStores(true);
    await safeStorage.setItem('z', 'stare');
    await writeLogical([['z', 'nowe']]);
    freezeStores(false);
    expect(mockMem.get('z')).toBe('nowe');
  });
  it('kopie: odczyt logiczny skleja i pomija kawałki; zapis dzieli', async () => {
    await writeLogical([['big', 'z'.repeat(CHUNK_CHARS + 10)], ['s', '1']]);
    const all = await readLogical(() => true);
    expect(Object.keys(all).sort()).toEqual(['big', 's']);
    expect(all.big.length).toBe(CHUNK_CHARS + 10);
    const u = await storageUsage();
    expect(u.biggest[0]).toEqual({ key: 'big', size: CHUNK_CHARS + 10 + '__chunks__:2'.length });
  });
  it('zmiana przed końcem pierwszego wczytania nie nadpisuje danych pustym stanem', async () => {
    mockMem.set('zad', 'stare');
    const r = safeStorage.getItem('zad');
    const w = safeStorage.setItem('zad', 'puste');
    expect(await r).toBe('stare');
    await w;
    expect(mockMem.get('zad')).toBe('stare');
    await safeStorage.setItem('zad', 'nowe');
    expect(mockMem.get('zad')).toBe('nowe');
  });
  it('pierwszy start (dysk pusty): wczesny zapis nie ginie', async () => {
    const r = safeStorage.getItem('nowy');
    const w = safeStorage.setItem('nowy', 'x');
    expect(await r).toBeNull();
    await w;
    expect(mockMem.get('nowy')).toBe('x');
  });
  it('nieudany odczyt: pusty stan z pamięci nie zastępuje danych na dysku', async () => {
    mockMem.set('err', 'dane');
    const A = jest.requireMock('@react-native-async-storage/async-storage').default, was = A.getItem;
    A.getItem = async () => { throw new Error('baza zajęta'); };
    await expect(safeStorage.getItem('err')).rejects.toThrow('baza zajęta');
    A.getItem = was;
    await safeStorage.setItem('err', 'puste').catch(() => {});
    expect(mockMem.get('err')).toBe('dane');
  });
});
