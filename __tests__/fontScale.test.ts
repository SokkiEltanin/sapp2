jest.mock('react-native', () => ({ Dimensions: { get: () => ({ fontScale: 1 }) }, Platform: { OS: 'android' } }));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
import { worthReload } from '@/services/fontScale';

it('start od nowa po zmianie czcionki: raz na zmianę, nigdy w kółko', () => {
  expect(worthReload(null, 1.3, 1000)).toBe(true);
  expect(worthReload('1.3@1000', 1.3, 2000)).toBe(false);
  expect(worthReload('1.3@1000', 1, 2000)).toBe(true);
  expect(worthReload('1.3@1000', 1.3, 62_000)).toBe(true);
});
