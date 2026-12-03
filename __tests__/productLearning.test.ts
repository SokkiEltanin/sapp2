import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveNameAliases, loadNameAliases, canonicalProductName,
  saveItemCategoryMemory, loadFoodSubcatMemory, loadNonFoodMemory, recallItemCategory,
} from '@/utils/productMemory';

// 2026-12-03, user: "jak poprawiam paragony, to później i tak nie łapie tego, jak poprawiłem".
describe('nauka z poprawionych paragonów', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });

  test('poprawiona nazwa wraca przy następnym paragonie (alias surowa → poprawiona)', async () => {
    await saveNameAliases([{ name: 'SER GOUD PLASTR' }], { 0: 'Ser gouda plastry' });
    const al = await loadNameAliases();
    expect(canonicalProductName('SER GOUD PLASTR', al)).toBe('Ser gouda plastry');
  });

  test('druga poprawka tej samej pozycji przepina stary alias (łańcuch)', async () => {
    await saveNameAliases([{ name: 'MLEKO UHT 3,2' }], { 0: 'Mleko' });
    await saveNameAliases([{ name: 'Mleko' }], { 0: 'Mleko UHT 3,2%' });
    const al = await loadNameAliases();
    expect(canonicalProductName('MLEKO UHT 3,2', al)).toBe('Mleko UHT 3,2%');
  });

  test('kategoria usera wygrywa i pamięta się pod nazwą surową i poprawioną', async () => {
    await saveItemCategoryMemory([{ name: 'Ser gouda plastry', parsedName: 'SER GOUD PLASTR', foodSubcat: 'nabiał' }]);
    const [food, nf] = await Promise.all([loadFoodSubcatMemory(), loadNonFoodMemory()]);
    expect(recallItemCategory('Ser gouda plastry', undefined, food, nf)).toEqual({ foodSubcat: 'nabiał' });
    expect(recallItemCategory('coś innego', 'SER GOUD PLASTR', food, nf)).toEqual({ foodSubcat: 'nabiał' });
  });

  test('niejedzeniowa pamięta się i wypiera jedzeniową (i odwrotnie)', async () => {
    await saveItemCategoryMemory([{ name: 'Chusteczki', foodSubcat: 'pieczywo' }]);
    await saveItemCategoryMemory([{ name: 'Chusteczki', nonFoodCategory: 'higiena' }]);
    let [food, nf] = await Promise.all([loadFoodSubcatMemory(), loadNonFoodMemory()]);
    expect(recallItemCategory('Chusteczki', undefined, food, nf)).toEqual({ nonFoodCategory: 'higiena' });
    expect(food.chusteczki).toBeUndefined();
    await saveItemCategoryMemory([{ name: 'Chusteczki', foodSubcat: 'przekąski' }]);
    [food, nf] = await Promise.all([loadFoodSubcatMemory(), loadNonFoodMemory()]);
    expect(recallItemCategory('Chusteczki', undefined, food, nf)).toEqual({ foodSubcat: 'przekąski' });
  });

  test('bez dokładnego trafienia → null (parser decyduje)', async () => {
    expect(recallItemCategory('Bułka', 'BULKA', {}, {})).toBeNull();
  });
});
