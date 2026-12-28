import { setKnownVehicles } from '@/utils/vehicleMatch';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Vehicle, VehicleMaintenance, FuelLog, OdometerReading } from '@/types/vehicles';
import { safeStorage } from '@/services/safeStorage';
import { dedupeMaintenance } from '@/utils/vehicleDeadlines';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

interface VehiclesState {
  vehicles: Vehicle[];

  addVehicle: (input: Omit<Vehicle, 'id' | 'maintenance' | 'fuelLog' | 'odometerLog' | 'createdAt' | 'updatedAt'>) => Vehicle;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => void;
  setMainCar: (id: string) => void;

  addMaintenance: (vehicleId: string, entry: Omit<VehicleMaintenance, 'id'>) => VehicleMaintenance;
  updateMaintenance: (vehicleId: string, entryId: string, patch: Partial<VehicleMaintenance>) => void;
  deleteMaintenance: (vehicleId: string, entryId: string) => void;

  addFuelLog: (vehicleId: string, entry: Omit<FuelLog, 'id'>) => FuelLog;
  deleteFuelLog: (vehicleId: string, entryId: string) => void;

  addOdometerReading: (vehicleId: string, entry: Omit<OdometerReading, 'id'>) => void;
  deleteOdometerReading: (vehicleId: string, entryId: string) => void;
}

/** Pojazdy bez zdublowanych wpisów serwisu — też dla danych z chmury (services/cloudSync.ts). */
export function cleanVehicles(vs: Vehicle[]): Vehicle[] {
  let changed = false;
  const out = vs.map((v) => {
    const m = dedupeMaintenance(v.maintenance ?? []);
    if (m === v.maintenance) return v;
    changed = true;
    return { ...v, maintenance: m, updatedAt: Date.now() };
  });
  return changed ? out : vs;
}

// Offline-first AsyncStorage, ten sam wzorzec co workStore.ts/moodStore.ts — bez
// Firestore sync.
export const useVehiclesStore = create<VehiclesState>()(
  persist(
    (set, get) => ({
      vehicles: [],

      addVehicle: (input) => {
        const now = Date.now();
        // Nowe auto (2026-12-12): domyślnie neutralny hatchback zamiast Octavii z logo (stare auta bez `body` = Klasyk).
        const v: Vehicle = { ...(input.kind === 'car' && !input.body ? { body: 'hatchback' as const } : {}), ...input, id: genId('veh'), maintenance: [], fuelLog: [], odometerLog: [], createdAt: now, updatedAt: now };
        set({ vehicles: [...get().vehicles, v] });
        return v;
      },
      updateVehicle: (id, patch) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: Date.now() } : v)),
      })),
      deleteVehicle: (id) => set((s) => ({ vehicles: s.vehicles.filter((v) => v.id !== id) })),
      // Tylko JEDEN samochód może być głównym (łapie generyczne "wygląda jak paliwo"
      // wydatki, patrz utils/vehicleMatch.ts's mainCarId) — ustawienie nowego czyści
      // flagę ze wszystkich pozostałych; sprzedany zostaje głównym za swoich czasów (vehicleMatch.ts mainFor).
      setMainCar: (id) => set((s) => ({
        vehicles: s.vehicles.map((v) => ({ ...v, isMainCar: v.id === id || (!!v.soldOn && !!v.isMainCar), updatedAt: v.id === id || v.isMainCar ? Date.now() : v.updatedAt })),
      })),

      addMaintenance: (vehicleId, entry) => {
        const m: VehicleMaintenance = { ...entry, id: genId('mnt') };
        set((s) => ({
          vehicles: s.vehicles.map((v) => (v.id === vehicleId
            ? { ...v, maintenance: [m, ...v.maintenance], updatedAt: Date.now() }
            : v)),
        }));
        return m;
      },
      updateMaintenance: (vehicleId, entryId, patch) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId
          ? { ...v, maintenance: dedupeMaintenance(v.maintenance.map((m) => (m.id === entryId ? { ...m, ...patch } : m))), updatedAt: Date.now() }
          : v)),
      })),
      deleteMaintenance: (vehicleId, entryId) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId
          ? { ...v, maintenance: v.maintenance.filter((m) => m.id !== entryId), updatedAt: Date.now() }
          : v)),
      })),

      addFuelLog: (vehicleId, entry) => {
        const log: FuelLog = { ...entry, id: genId('fuel') };
        set((s) => ({
          vehicles: s.vehicles.map((v) => (v.id === vehicleId
            ? { ...v, fuelLog: [log, ...v.fuelLog], updatedAt: Date.now() }
            : v)),
        }));
        return log;
      },
      deleteFuelLog: (vehicleId, entryId) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId
          ? { ...v, fuelLog: v.fuelLog.filter((f) => f.id !== entryId), updatedAt: Date.now() }
          : v)),
      })),

      addOdometerReading: (vehicleId, entry) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId
          ? { ...v, odometerLog: [{ ...entry, id: genId('odo') }, ...v.odometerLog], updatedAt: Date.now() }
          : v)),
      })),
      deleteOdometerReading: (vehicleId, entryId) => set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId
          ? { ...v, odometerLog: v.odometerLog.filter((o) => o.id !== entryId), updatedAt: Date.now() }
          : v)),
      })),
    }),
    {
      name: 'vehicles-storage', storage: createJSONStorage(() => safeStorage),
      // Zdublowane wpisy serwisu (ten sam rodzaj + dzień) scalane przy wczytaniu (utils/vehicleDeadlines.ts).
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<VehiclesState>;
        return { ...current, ...p, vehicles: cleanVehicles(p.vehicles ?? current.vehicles) };
      },
    },
  ),
);

// Pojazdy dla podziału kosztów (utils/vehicleMatch.ts): zużyte części i tagi.
useVehiclesStore.subscribe((s, p) => { if (s.vehicles !== p.vehicles) setKnownVehicles(s.vehicles); });
setKnownVehicles(useVehiclesStore.getState().vehicles); // odczyt na webie bywa natychmiastowy, przed subskrypcją
