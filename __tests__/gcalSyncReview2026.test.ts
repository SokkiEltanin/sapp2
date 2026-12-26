// 2026-12-26 — nieudane pobranie kalendarza Google nie czyści wydarzeń.
/* eslint-disable import/first */
const mockConnected = { on: true };
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: {}, Linking: {} }));
jest.mock('@/services/googleAuth', () => ({ calendarConnected: async () => mockConnected.on, configureGoogle: async () => {} }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { googleCalendarService as g } from '@/services/googleCalendarService';
import { loadGcalCache, saveGcalCache } from '@/services/gcalCache';
import { useCalendarStore } from '@/store/calendarStore';
import { todayISO } from '@/utils/date';

beforeEach(async () => { await AsyncStorage.clear(); mockConnected.on = true; useCalendarStore.setState({ gcalEvents: [] }); });
const resp = (status: number, body: any = { items: [] }) => ({ ok: status < 400, status, json: async () => body });

test('błąd serwera i brak dostępu to wyjątek, brak połączenia z kalendarzem to pusta lista', async () => {
  await g.storeToken('t'); (global as any).fetch = async () => resp(503);
  await expect(g.fetchEvents()).rejects.toThrow('503');
  await AsyncStorage.clear();
  await expect(g.fetchEvents()).rejects.toThrow('brak dostępu');
  mockConnected.on = false;
  await expect(g.fetchEvents()).resolves.toEqual([]);
});
test('po 401 odświeżenie dostaje odrzucony token (żeby Google go zapomniał) i pobiera ponownie', async () => {
  await g.storeToken('stary');
  const seen: string[] = [];
  const spy = jest.spyOn(g, 'refreshToken').mockResolvedValue('nowy');
  (global as any).fetch = async (_u: string, o: any) => { seen.push(o.headers.Authorization); return resp(seen.length === 1 ? 401 : 200); };
  await expect(g.fetchEvents()).resolves.toEqual([]);
  expect(spy).toHaveBeenCalledWith('stary');
  expect(seen).toEqual(['Bearer stary', 'Bearer nowy']);
  spy.mockRestore();
});
test('zapamiętany kalendarz wraca po starcie w tle, ale nie nadpisuje świeżego', async () => {
  const ev = (id: string) => ({ id, title: id, date: todayISO(), allDay: true, priority: 'normal', createdAt: 'x' }) as any;
  await saveGcalCache([ev('gcal-1')]);
  await loadGcalCache();
  expect(useCalendarStore.getState().gcalEvents.map((e) => e.id)).toEqual(['gcal-1']);
  useCalendarStore.setState({ gcalEvents: [ev('gcal-2')] });
  await loadGcalCache();
  expect(useCalendarStore.getState().gcalEvents.map((e) => e.id)).toEqual(['gcal-2']);
});
test('ta sama treść kalendarza nie zmienia stanu', () => {
  const ev = [{ id: 'gcal-1', title: 'a' }] as any;
  useCalendarStore.getState().setGcalEvents(ev);
  const before = useCalendarStore.getState();
  useCalendarStore.getState().setGcalEvents(JSON.parse(JSON.stringify(ev)));
  expect(useCalendarStore.getState()).toBe(before);
});
