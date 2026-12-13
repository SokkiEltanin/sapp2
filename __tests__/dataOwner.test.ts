jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-updates', () => ({ reloadAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureDataOwner } from '@/services/dataOwner';

beforeEach(() => AsyncStorage.clear());

test('pierwsze uruchomienie: obecne dane należą do zalogowanego', async () => {
  await AsyncStorage.setItem('expenses', '[1]');
  expect(await ensureDataOwner('A')).toBe('ok');
  expect(await AsyncStorage.getItem('expenses')).toBe('[1]');
  expect(await AsyncStorage.getItem('data-owner-uid')).toBe('A');
});

test('to samo konto po ponownym logowaniu: dane zostają', async () => {
  await AsyncStorage.multiSet([['data-owner-uid', 'A'], ['expenses', '[1]']]);
  expect(await ensureDataOwner('A')).toBe('ok');
  expect(await AsyncStorage.getItem('expenses')).toBe('[1]');
});

test('inne konto: czyści dane poprzedniego, zostawia motyw', async () => {
  await AsyncStorage.multiSet([['data-owner-uid', 'A'], ['expenses', '[1]'], ['theme-pref', 'light']]);
  expect(await ensureDataOwner('B')).toBe('wiped');
  expect(await AsyncStorage.getItem('expenses')).toBeNull();
  expect(await AsyncStorage.getItem('theme-pref')).toBe('light');
  expect(await AsyncStorage.getItem('data-owner-uid')).toBe('B');
});
