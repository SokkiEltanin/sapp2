// 2026-12-26 — przegląd finansów: rzeczy, które po cichu psuły kwoty albo pamięć.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { foodAmountOf } from '@/utils/food';
import { mergeReceiptInto } from '@/utils/duplicateExpense';
import { saveMerchant, loadMerchantMemory } from '@/utils/merchantMemory';
import { saveItemCategoryMemory, loadFoodSubcatMemory } from '@/utils/productMemory';

beforeEach(() => AsyncStorage.clear());

test('wykluczona pozycja nie liczy się jako jedzenie', () => {
  const it = (price: number, excluded?: boolean) => ({ name: 'x', price, quantity: 1, unitPrice: price, foodSubcat: 'inne', excluded });
  expect(foodAmountOf({ receiptItems: [it(10), it(5, true)] } as any)).toBe(10);
});
test('rodzaj jedzenia przechodzi do płatności z banku', () => {
  expect(mergeReceiptInto({ amount: 20, note: '', tags: [] } as any, { amount: 20, foodSubcat: 'restauracja' } as any).foodSubcat).toBe('restauracja');
});
test('sklep: sama nazwa nie kasuje poznanych tagów', async () => {
  await saveMerchant('orlen', { tags: ['paliwo'] });
  await saveMerchant('orlen', { name: 'Orlen', nameFrom: 'ORLEN 123' });
  expect((await loadMerchantMemory()).orlen).toMatchObject({ tags: ['paliwo'], name: 'Orlen' });
});
test('„Brak” kategorii produktu zapomina zapamiętaną', async () => {
  await saveItemCategoryMemory([{ name: 'Mleko', foodSubcat: 'nabial' }]);
  expect(Object.values(await loadFoodSubcatMemory())).toEqual(['nabial']);
  await saveItemCategoryMemory([{ name: 'Mleko' }]);                       // pozycja bez kategorii niczego nie zmienia
  expect(Object.values(await loadFoodSubcatMemory())).toEqual(['nabial']);
  await saveItemCategoryMemory([{ name: 'Mleko', catCleared: true }]);
  expect(await loadFoodSubcatMemory()).toEqual({});
});
