import fs from 'fs';
import path from 'path';
import { LOCAL_ONLY_STORES } from '../src/utils/syncScope';

// Każdy zapisywany store jest synchronizowany albo świadomie lokalny (2026-12-19).
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('pokrycie synchronizacji', () => {
  const persisted = [...read('src/store/allStores.ts').split('ALL_PERSISTED_STORES')[1].matchAll(/\b(use\w+Store|useBankQueue)\b/g)].map((m) => m[1]);
  const synced = new Set([...read('src/services/cloudSync.ts').matchAll(/S\((use\w+)\)/g)].map((m) => m[1]));
  it('każdy store z persist: w chmurze albo na liście lokalnych', () => {
    const missing = [...new Set(persisted)].filter((n) => !synced.has(n) && !LOCAL_ONLY_STORES[n]);
    expect(missing).toEqual([]);
  });
  it('lista lokalnych nie zawiera synchronizowanych', () => {
    expect(Object.keys(LOCAL_ONLY_STORES).filter((n) => synced.has(n))).toEqual([]);
  });
});
