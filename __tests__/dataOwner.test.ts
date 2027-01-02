import AsyncStorage from '@react-native-async-storage/async-storage';
import * as own from '@/services/dataOwner';
import { freezeStores } from '@/services/safeStorage';

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('expo-updates', () => ({ reloadAsync: async () => {} }));

test('druga karta po zmianie konta przeładowuje się, zamiast wysłać dane poprzedniej osoby', async () => {
  expect(await own.ensureDataOwner('A')).toBe('ok');
  await AsyncStorage.clear(); await AsyncStorage.setItem('data-owner-uid', 'B'); // pierwsza karta wyczyściła dane i wpisała B
  expect(own.ownerChangedElsewhere('data-owner-uid', 'B')).toBe(true);
  expect(own.ownerChangedElsewhere('data-owner-uid', 'A')).toBe(false);
  expect(await own.ensureDataOwner('B')).toBe('wiped');
  freezeStores(false);
});
