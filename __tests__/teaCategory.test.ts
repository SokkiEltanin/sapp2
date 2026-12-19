import { categorizeFoodSubcat } from '@/utils/receiptParser';

describe('herbaty i napary', () => {
  it.each([
    ['Herbata czarna Earl Grey', 'herbaty i napary'],
    ['HERBATA OWOC. MALINA', 'herbaty i napary'],
    ['Lipton Yellow Label 100T', 'herbaty i napary'],
    ['Yerba mate', 'herbaty i napary'],
    ['Herbatniki maślane', 'słodycze'],
    ['Lipton Ice Tea brzoskw.', 'napoje'],
    ['Woda mineralna', 'napoje'],
  ])('%s → %s', (name, tag) => expect(categorizeFoodSubcat(name)).toBe(tag));
});
