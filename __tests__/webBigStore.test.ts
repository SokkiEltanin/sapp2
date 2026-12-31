const mockMem = new Map<string, string>(), mockBig = new Map<string, string>();
let mockFail = false;
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {
  getItem: async (k: string) => mockMem.get(k) ?? null, setItem: async (k: string, v: string) => { mockMem.set(k, v); }, removeItem: async (k: string) => { mockMem.delete(k); },
  multiGet: async (ks: string[]) => ks.map((k) => [k, mockMem.get(k) ?? null]), multiSet: async (ps: [string, string][]) => { for (const [k, v] of ps) mockMem.set(k, v); },
  multiRemove: async (ks: string[]) => { for (const k of ks) mockMem.delete(k); }, getAllKeys: async () => [...mockMem.keys()],
} }));
jest.mock('@/services/webBigStore', () => ({
  hasBig: () => true, bigGet: async (k: string) => mockBig.get(k) ?? null,
  bigSet: async (k: string, v: string) => { if (mockFail) throw new Error('okno prywatne'); mockBig.set(k, v); }, bigRemove: async (k: string) => { mockBig.delete(k); },
}));
import { BIG_MARK, brokenKeys, readLogical, safeStorage, storageUsage } from '@/services/safeStorage';

const big = 'x'.repeat(900_000);
beforeEach(() => { mockMem.clear(); mockBig.clear(); mockFail = false; });

test('komputer: duża wartość idzie do IndexedDB, w localStorage zostaje znacznik', async () => {
  await safeStorage.setItem('wydatki', big);
  const mark = mockMem.get('wydatki')!;
  expect(mark.startsWith(BIG_MARK)).toBe(true);
  expect(await safeStorage.getItem('wydatki')).toBe(big);
  expect((await readLogical(() => true)).wydatki).toBe(big); // kopia zapasowa ma pełne dane, nie znacznik
  expect(await storageUsage()).toMatchObject({ total: big.length, local: mark.length });
  await safeStorage.setItem('wydatki', big + '2');
  expect(mockMem.get('wydatki')).not.toBe(mark); // druga karta ma dostać zdarzenie
});
test('stare kawałki z localStorage przenoszą się same i zwalniają miejsce', async () => {
  mockMem.set('a', '__chunks__:2'); mockMem.set('a__c0', 'b'.repeat(400_000)); mockMem.set('a__c1', 'c');
  const v = (await safeStorage.getItem('a'))!;
  await safeStorage.setItem('a', v + 'd');
  expect([...mockMem.keys()]).toEqual(['a']);
  expect(await safeStorage.getItem('a')).toBe(v + 'd');
});
test('zmniejszenie wraca do localStorage, a druga karta nie gubi znacznika', async () => {
  await safeStorage.setItem('b', big);
  mockMem.set('b', 'małe z drugiej karty'); mockBig.delete('b');
  await safeStorage.setItem('b', big + '1');
  expect(await safeStorage.getItem('b')).toBe(big + '1');
  await safeStorage.setItem('b', 'małe');
  expect(mockMem.get('b')).toBe('małe'); expect(mockBig.has('b')).toBe(false);
});
test('baza niedostępna → po staremu w kawałkach; brak rekordu → klucz do pobrania z chmury', async () => {
  mockFail = true;
  await safeStorage.setItem('c', big);
  expect(mockMem.get('c')).toBe('__chunks__:3');
  expect(await safeStorage.getItem('c')).toBe(big);
  mockMem.set('d', BIG_MARK + '1');
  expect(await safeStorage.getItem('d')).toBeNull();
  expect(await brokenKeys()).toContain('d');
});
