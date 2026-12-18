import { learnedNameFor } from '@/utils/merchantMemory';

describe('learnedNameFor', () => {
  const info = { tags: ['Zdrowie'], name: 'Apteka pod Aniołem', nameFrom: 'APTEKA POD ANIOLEM 12' };
  it('ta sama surowa nazwa → nauczona', () => expect(learnedNameFor(info, 'Apteka pod aniolem 12', 'blik')).toBe('Apteka pod Aniołem'));
  it('inny sklep z tym samym 1. słowem → nic', () => expect(learnedNameFor(info, 'APTEKA SLONECZNA', 'card')).toBeUndefined());
  it('stary wpis bez nameFrom → nic', () => expect(learnedNameFor({ tags: [], name: 'za tort' }, 'OLESIA N', 'card')).toBeUndefined());
  it('przelew → nigdy', () => expect(learnedNameFor({ tags: [], name: 'za tort', nameFrom: 'OLESIA N' }, 'OLESIA N', 'transfer')).toBeUndefined());
});
