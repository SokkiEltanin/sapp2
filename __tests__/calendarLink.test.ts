jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/firebase', () => ({ auth: {} }));
jest.mock('firebase/auth', () => ({}));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { calendarConnected } from '@/services/googleAuth';

beforeEach(() => AsyncStorage.clear());

test('nowe konto: kalendarz niepołączony', async () => {
  expect(await calendarConnected()).toBe(false);
});

test('stare konto (logowanie jeszcze z kalendarzem, jest token): połączony i zapamiętany', async () => {
  await AsyncStorage.setItem('gcal_access_token', 'x');
  expect(await calendarConnected()).toBe(true);
  expect(await AsyncStorage.getItem('gcal-connected')).toBe('1');
});

test('odłączony ręcznie zostaje odłączony mimo starego tokenu', async () => {
  await AsyncStorage.multiSet([['gcal-connected', '0'], ['gcal_access_token', 'x']]);
  expect(await calendarConnected()).toBe(false);
});
