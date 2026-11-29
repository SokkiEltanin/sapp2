import fs from 'fs';
import path from 'path';
import { BACKUP_PARTS, BACKUP_SETTINGS_KEYS, partCounts, otherKeys, shouldBackupKey, summarizeSnapshot } from '../src/utils/backupSnapshot';

// Czy wszystko, co appka zapisuje, jest w kopii i wraca po przywróceniu (2026-11-29).
const storeDir = path.join(__dirname, '../src/store');
const files = fs.readdirSync(storeDir).filter((f) => f.endsWith('.ts') && f !== 'allStores.ts');
const src = (f: string) => fs.readFileSync(path.join(storeDir, f), 'utf8');

describe('pokrycie kopii', () => {
  it('każdy store z persist ma przypisaną część kopii albo jest ustawieniem', () => {
    const known = new Set([...BACKUP_PARTS.flatMap((p) => p.keys), ...BACKUP_SETTINGS_KEYS]);
    const missing: string[] = [];
    for (const f of files) {
      for (const m of src(f).matchAll(/name: '([^']+)'/g)) {
        const key = m[1];
        if (!shouldBackupKey(key)) continue; // cache-*: odtwarzalne
        if (!known.has(key)) missing.push(`${f}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('każdy store z persist przeładowuje się po przywróceniu (allStores.ts)', () => {
    const registry = fs.readFileSync(path.join(storeDir, 'allStores.ts'), 'utf8');
    const missing: string[] = [];
    for (const f of files) {
      for (const m of src(f).matchAll(/export const (use\w+) = create[^\n]*\n\s*persist\(/g)) {
        if (!new RegExp(`\\b${m[1]}\\b`).test(registry)) missing.push(m[1]);
      }
    }
    expect(missing).toEqual([]);
  });

  it('części nie dublują kluczy', () => {
    const all = [...BACKUP_PARTS.flatMap((p) => p.keys), ...BACKUP_SETTINGS_KEYS];
    expect(new Set(all).size).toBe(all.length);
  });

  it('liczy pozycje, brak klucza = -1, nieznane klucze osobno', () => {
    const z = (state: object) => JSON.stringify({ state, version: 0 });
    const entries = {
      'expenses-store-v1': z({ expenses: [{}, {}, {}] }),
      'vehicles-storage': z({ vehicles: [{ fuelLog: [{}, {}], maintenance: [{}], odometerLog: [] }] }),
      'good-things-v1': z({ items: [{}] }),
      'merchant_memory_v1': JSON.stringify({ biedronka: {}, orlen: {} }),
      'product_name_aliases': JSON.stringify({ a: 'b' }),
      'product_price_memory': JSON.stringify({ x: 1, y: 2 }),
      'thresholds-v1': z({ t: {} }),
      'cos-nowego': '1',
    };
    const c = partCounts(entries);
    expect(c.expenses).toBe(3);
    expect(c.vehicles).toBe(4);
    expect(c.good).toBe(1);
    expect(c.merchants).toBe(2);
    expect(c.products).toBe(3);
    expect(c.mood).toBe(-1);
    expect(c.settings).toBe(1);
    expect(otherKeys(entries)).toEqual(['cos-nowego']);
    expect(summarizeSnapshot(entries).parts?.expenses).toBe(3);
  });

  it('token Google i stan synchronizacji nie idą do kopii', () => {
    expect(shouldBackupKey('gcal_access_token')).toBe(false);
    expect(shouldBackupKey('sync-docs-v2')).toBe(false);
    expect(shouldBackupKey('people-v1')).toBe(true);
  });
});
