import { maintKindsFor, vehicleUsesFuel, vehicleHasOdometer, isKickScooter } from '@/types/vehicles';
import { vehicleDeadlines, vehicleLamps, careStats } from '@/utils/vehicleDeadlines';
import { maintenancePresets } from '@/utils/vehicleMatch';

const m = (label: string, date: string, extra: object = {}) => ({ id: label + date, label, date, ...extra });

describe('pojazdy wg rodzaju', () => {
  it('terminy: auto 3, elektryk bez oleju, rower i hulajnoga żadnych', () => {
    expect(maintKindsFor({ kind: 'car' })).toEqual(['przeglad', 'oc', 'olej']);
    expect(maintKindsFor({ kind: 'car', fuelTypes: ['elektryczny'] })).toEqual(['przeglad', 'oc']);
    expect(maintKindsFor({ kind: 'bike' })).toEqual([]);
    expect(maintKindsFor({ kind: 'scooter', body: 'hulajnoga' })).toEqual([]);
    expect(maintKindsFor({ kind: 'scooter', body: 'skuter' })).toHaveLength(3);
    expect(vehicleDeadlines({ kind: 'bike', maintenance: [] } as any)).toEqual([]);
  });
  it('tankowanie i licznik', () => {
    expect(isKickScooter({ kind: 'scooter', body: 'hulajnoga' })).toBe(true);
    expect(vehicleUsesFuel({ kind: 'scooter', body: 'hulajnoga' })).toBe(false);
    expect(vehicleUsesFuel({ kind: 'motorcycle' })).toBe(true);
    expect(vehicleHasOdometer({ kind: 'bike' })).toBe(false);
    expect(vehicleHasOdometer({ kind: 'scooter', body: 'hulajnoga' })).toBe(true);
  });
  it('podpowiedzi bez rozrządu dla jednośladów', () => {
    for (const k of ['bike', 'motorcycle', 'scooter'] as const) {
      expect(maintenancePresets(k).map((p) => p.label)).not.toContain('Rozrząd');
    }
    expect(maintenancePresets('car', ['elektryczny']).map((p) => p.label)).not.toContain('Rozrząd');
    expect(maintenancePresets('bike').map((p) => p.label)).toContain('Czyszczenie łańcucha');
  });
  it('rower: kontrolka łańcucha i statystyki', () => {
    const now = new Date(2026, 11, 13);
    const v = { kind: 'bike' as const, maintenance: [
      m('Czyszczenie łańcucha', '2026-10-01', { intervalMonths: 1 }),
      m('Klocki hamulcowe', '2026-06-01', { cost: 80 }),
      m('Opona', '2025-05-01', { cost: 120 }),
    ] };
    const lamps = vehicleLamps(v as any, now);
    expect(lamps.map((l) => l.label)).toEqual(['Czyszczenie łańcucha']);
    expect(lamps[0].tone).toBe('late');
    const c = careStats(v as any, now);
    expect(c.chainDays).toBe(73);
    expect(c.yearCost).toBe(80);
    expect(c.totalCost).toBe(200);
    expect(c.count).toBe(2);
  });
});
