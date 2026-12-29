import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveNameAliases, loadNameAliases, canonicalProductName,
  saveItemCategoryMemory, loadFoodSubcatMemory, loadNonFoodMemory, recallItemCategory,
} from '@/utils/productMemory';
import { useProductMemoryStore, productMemoryReady } from '@/store/productMemoryStore';

// 2026-12-03, user: "jak poprawiam paragony, to później i tak nie łapie tego, jak poprawiłem".
describe('nauka z poprawionych paragonów', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await productMemoryReady();
    useProductMemoryStore.setState({ aliases: {}, foodSubcat: {}, nonFood: {}, price: {}, weight: {}, t: 0 });
  });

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

  test('podpowiedziana kategoria nie jest nauką, zmiana i „Brak” już tak', async () => {
    const mine = async () => recallItemCategory('Farba biała', undefined, await loadFoodSubcatMemory(), await loadNonFoodMemory());
    await saveItemCategoryMemory([{ name: 'Farba biała', nonFoodCategory: 'remont' }], true);
    expect(await mine()).toBeNull();
    await saveItemCategoryMemory([{ name: 'Farba biała', nonFoodCategory: 'hobby' }], true);
    expect(await mine()).toEqual({ nonFoodCategory: 'hobby' });
    await saveItemCategoryMemory([{ name: 'Farba biała', nonFoodCategory: 'remont' }], true);
    expect(await mine()).toEqual({ nonFoodCategory: 'remont' });
    await saveItemCategoryMemory([{ name: 'Farba biała', catCleared: true }], true);
    expect(await mine()).toEqual({});
  });

  test('bez dokładnego trafienia → null (parser decyduje)', async () => {
    expect(recallItemCategory('Bułka', 'BULKA', {}, {})).toBeNull();
  });

  test('chmura: gotowy wynik łączenia zastępuje mapy', async () => {
    await saveNameAliases([{ name: 'SER GOUD' }], { 0: 'Ser gouda' });
    useProductMemoryStore.getState().replace({ aliases: { ...useProductMemoryStore.getState().aliases, 'ser goud': 'Ser gouda plastry', 'mleko uht': 'Mleko' } });
    const al = await loadNameAliases();
    expect(al['ser goud']).toBe('Ser gouda plastry');
    expect(al['mleko uht']).toBe('Mleko');
    expect(al['ser gouda']).toBe('Ser gouda');
  });

  test('stare luźne klucze product_* wlewają się do store’a i znikają', async () => {
    await AsyncStorage.setItem('product_name_aliases', JSON.stringify({ 'chleb raz': 'Chleb' }));
    await useProductMemoryStore.persist.rehydrate();
    await productMemoryReady();
    expect((await loadNameAliases())['chleb raz']).toBe('Chleb');
    expect(await AsyncStorage.getItem('product_name_aliases')).toBeNull();
  });
});
