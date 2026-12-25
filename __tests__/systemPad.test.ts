import { padKeyOf } from '@/components/design/systemPad';

jest.mock('react-native', () => ({ Keyboard: {}, Platform: { OS: 'android' }, TextInput: {} }));
jest.mock('@/store/numPadStore', () => ({ useNumPadStore: { getState: () => ({ mode: 'system' }) } }));

test('klawisze telefonu → klawisze formularza', () => {
  expect(['0', '7', ',', '.', 'Backspace'].map(padKeyOf)).toEqual(['0', '7', ',', ',', 'back']);
  expect(['Enter', 'a', '-', ' ', '12', ''].map(padKeyOf)).toEqual([null, null, null, null, null, null]);
});
