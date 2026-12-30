import { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Square, CheckSquare, Trash2, Tag as TagIcon, TriangleAlert, Percent, ChevronUp } from 'lucide-react-native';
import { parseDiscountInput, setItemDiscount, grossPrice } from '@/utils/receiptDiscount';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import type { ReceiptItem } from '@/types/finances';
import { FOOD_SUBCATS, FOOD_SUBCAT_META } from '@/utils/food';
import { NON_FOOD_SUBCATS, NON_FOOD_SUBCAT_META } from '@/utils/nonFood';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { suggestSimilarName, priceFor, priceAnomaly, type PriceMemory } from '@/utils/productMemory';
import { haptic } from '@/utils/haptics';
import NumberInput from '@/components/design/NumberInput';
import { zl } from '@/utils/money';

// Zaokrąglenie DO WYŚWIETLENIA (user, 2026-11-01: "z owoców przeliczyło i
// wywaliło dużo liczb po przecinku... max 3 po przecinku") — wagi (owoce/warzywa
// na sztuki/kg) i ceny-po-przeliczeniu bywają długimi floatami (szum
// zmiennoprzecinkowy z dzielenia przy parsowaniu wagi). `quantity` = 3 miejsca
// (waga w kg potrzebuje tej precyzji), `unitPrice`/`price` = 2 (złotówki/grosze).
const round = (n: number, dp: number): number => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};

// Wiersz pozycji paragonu — współdzielony przez tryb "wklej paragon" (sparsowane
// pozycje, część z nich `suspect` po `receiptParser.ts`) i "dodaj ręcznie" (świeże,
// puste pozycje). Checkbox z LEWEJ = "licz się do sumy" (odznaczony domyślnie dla
// `suspect` — parser podejrzewa nagłówek/sumę, nie realny produkt), kosz z PRAWEJ —
// ten sam układ co TaskRow (kosz/checkbox po przeciwnych stronach), żeby cała appka
// czytała się tym samym językiem gestów.
//
// Podpowiedzi z pamięci produktowej (2026-11-01, zamyka gap z Fazy 2.2 — user:
// "wpisuję nazwę... sugeruje... klikam"): `suggestSimilarName` sprawdzane na BLUR
// pola nazwy (nie co klawisz — kosztowny fuzzy-match po całym katalogu), pasmo
// niepewności [0.45, 0.60) — za blisko żeby zignorować, za daleko żeby auto-scalić,
// user potwierdza jednym tapem. `priceAnomaly` ostrzega gdy cena jednostkowa jest
// rażąco wyższa niż typowa dla tej nazwy (OCR złapał złą liczbę / wkradła się linia
// SUMA) — nigdy dla niższej/promocyjnej ceny.
export default function ReceiptItemRow({
  item,
  onChange,
  onDelete,
  priceMemory = {},
  knownNames = [],
  open = true,
  onToggle,
}: {
  item: ReceiptItem;
  onChange: (patch: Partial<ReceiptItem>) => void;
  onDelete: () => void;
  priceMemory?: PriceMemory;
  knownNames?: string[];
  // Zwinięta = jedna linia (2026-11-23, user: "za dużo napisów, chaos" — pozycje paragonu w 1 linii,
  // stuknięcie = pełna edycja). Rodzic trzyma, która pozycja jest rozwinięta (jedna naraz).
  open?: boolean;
  onToggle?: () => void;
}) {
  const s = makeS();
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [pickerGroup, setPickerGroup] = useState<'food' | 'var'>(item.nonFoodCategory ? 'var' : 'food');
  useCategoriesVersion(); // nazwy/kolory kategorii z Ustawień
  const [discountInput, setDiscountInput] = useState<string | null>(null);
  const [nameSuggestion, setNameSuggestion] = useState<string | null>(null);

  const included = !item.excluded;
  const meta = item.foodSubcat
    ? FOOD_SUBCAT_META[item.foodSubcat]
    : item.nonFoodCategory
      ? NON_FOOD_SUBCAT_META[item.nonFoodCategory]
      : undefined;
  const priceFlag = item.kind !== 'deposit' ? priceAnomaly(item.unitPrice, priceFor(item.name, priceMemory)) : null;

  const checkNameSuggestion = () => {
    if (!item.name.trim()) { setNameSuggestion(null); return; }
    setNameSuggestion(suggestSimilarName(item.name, knownNames));
  };
  const acceptSuggestion = () => {
    if (!nameSuggestion) return;
    const known = priceFor(nameSuggestion, priceMemory);
    onChange({ name: nameSuggestion, ...(item.unitPrice === 0 && known ? { unitPrice: known.last, price: known.last * item.quantity } : {}) });
    setNameSuggestion(null);
  };

  const setNum = (field: 'quantity' | 'unitPrice' | 'price', n: number | undefined) => {
    const v = n ?? 0;
    // Wpisana cena łączna (promocje typu "2 za 7,99") → cena za sztukę = (łączna + zniżka) / ilość
    // (2026-12-10, user: "wpisuję ilość i cenę za wszystkie, a nie pokazuje jednostkowej").
    if (field === 'price') {
      const price = round(v, 2);
      const q = item.quantity > 0 ? item.quantity : 1;
      onChange({ price, unitPrice: round((price + (item.discount ?? 0)) / q, 2) });
      return;
    }
    const quantity = round(field === 'quantity' ? v : item.quantity, 3);
    const unitPrice = round(field === 'unitPrice' ? v : item.unitPrice, 2);
    // Zniżka zostaje przy zmianie ilości/ceny jednostkowej (cena = ilość × jedn. − zniżka).
    // Samej zniżki nie ruszamy: w trakcie pisania „12” jest chwila z „1” i przycięta zniżka już by nie wróciła.
    onChange({ quantity, unitPrice, price: Math.max(0, round(quantity * unitPrice - (item.discount ?? 0), 2)) });
  };

  // Zniżka (2026-11-14): kwota albo procent ("20%") od ceny PRZED rabatem; wpis
  // ZASTĘPUJE zniżkę pozycji (nie dokłada), 0 albo pusto przy edycji = usuń.
  const submitDiscount = () => {
    haptic.key();
    const n = parseDiscountInput(discountInput ?? '', grossPrice(item));
    if (n != null) {
      const next = setItemDiscount(item, n);
      onChange({ ...next, discount: next.discount, promotion: next.promotion });
    }
    setDiscountInput(null);
  };
  const hasDiscount = (item.discount ?? 0) > 0;

  if (!open) {
    return (
      <TouchableOpacity style={[s.line, !included && s.rowExcluded]} onPress={() => { haptic.tap(); onToggle?.(); }} activeOpacity={0.7}
        accessibilityLabel={`${item.name || 'Pozycja'}, ${zl(item.price)} — edytuj`}>
        <TouchableOpacity onPress={() => { haptic.toggle(!included); onChange({ excluded: included }); }} hitSlop={10}
          accessibilityRole="checkbox" accessibilityState={{ checked: included }} accessibilityLabel={`Licz pozycję ${item.name || 'bez nazwy'}`}>
          {included ? <CheckSquare size={16} color={colors.text.secondary} /> : <Square size={16} color={colors.text.muted} />}
        </TouchableOpacity>
        <View style={[s.lineDot, { backgroundColor: item.kind === 'deposit' ? colors.text.muted : meta?.color ?? colors.ui.in2 }]} />
        <Text style={[s.lineName, !included && s.textMuted, !item.name && { color: colors.text.muted }]} numberOfLines={1}>
          {item.name || 'bez nazwy'}
        </Text>
        {priceFlag && <TriangleAlert size={12} color={colors.accent.redTxt} />}
        {item.quantity !== 1 && <Text style={s.lineQty}>{String(round(item.quantity, 3)).replace('.', ',')}×</Text>}
        {hasDiscount && <Text style={s.lineDisc}>−{item.discount!.toFixed(2).replace('.', ',')}</Text>}
        <Text style={[s.linePrice, !included && s.textMuted]}>{item.price.toFixed(2).replace('.', ',')}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[s.row, item.kind === 'deposit' && s.rowDeposit, !included && s.rowExcluded]}>
      <View style={s.topLine}>
        <TouchableOpacity onPress={() => { haptic.toggle(!included); onChange({ excluded: included }); }} hitSlop={8}
          accessibilityRole="checkbox" accessibilityState={{ checked: included }} accessibilityLabel={`Licz pozycję ${item.name || 'bez nazwy'}`}>
          {included
            ? <CheckSquare size={18} color={colors.text.bright} />
            : <Square size={18} color={colors.text.muted} />}
        </TouchableOpacity>
        <TextInput
          value={item.name}
          onChangeText={(name) => { onChange({ name }); if (nameSuggestion) setNameSuggestion(null); }}
          onBlur={checkNameSuggestion}
          style={[s.nameInput, !included && s.textMuted]}
          placeholder="Nazwa produktu"
          placeholderTextColor={colors.text.muted}
        />
        <TouchableOpacity onPress={() => { haptic.medium(); onDelete?.(); }} hitSlop={8} accessibilityLabel="Usuń">
          <Trash2 size={16} color={colors.text.muted} />
        </TouchableOpacity>
        {onToggle && (
          <TouchableOpacity onPress={() => { haptic.tap(); onToggle(); }} hitSlop={8} accessibilityLabel="Zwiń pozycję">
            <ChevronUp size={16} color={colors.text.secondary} />
          </TouchableOpacity>
        )}
      </View>

      {nameSuggestion && (
        <TouchableOpacity style={s.suggestionRow} onPress={() => { haptic.key(); acceptSuggestion(); }} activeOpacity={0.7}>
          <Text style={s.suggestionText}>Czy to: <Text style={s.suggestionName}>{nameSuggestion}</Text>?</Text>
        </TouchableOpacity>
      )}

      {priceFlag && (
        <View style={s.anomalyRow}>
          <TriangleAlert size={11} color={colors.accent.redTxt} />
          <Text style={s.anomalyText}>Zwykle ~{zl(priceFlag.typical)} — sprawdź cenę</Text>
        </View>
      )}

      <View style={s.numLine}>
        {/* `NumberInput` (2026-11-11) — wcześniej `value={String(liczba)}` +
            parsowanie co znak: "0," → 0 → "0", więc wagi typu "0,5 kg" nie
            dało się w ogóle wpisać. */}
        <NumberInput
          value={round(item.quantity, 3)}
          onChangeValue={(n) => setNum('quantity', n)}
          style={s.numInput}
        />
        <Text style={s.numSep}>×</Text>
        <NumberInput
          value={round(item.unitPrice, 2)}
          onChangeValue={(n) => setNum('unitPrice', n)}
          style={s.numInput}
        />
        <Text style={s.numSep}>=</Text>
        <NumberInput
          value={round(item.price, 2)}
          onChangeValue={(n) => setNum('price', n)}
          style={[s.numInput, s.priceInput]}
        />
        <Text style={s.currency}>zł</Text>
      </View>

      <View style={s.metaLine}>
        {item.kind !== 'deposit' && (
          <TouchableOpacity style={s.tagChip} onPress={() => { haptic.tap(); setTagPickerOpen((v) => !v); }} activeOpacity={0.7}>
            <TagIcon size={10} color={meta?.color ?? colors.text.muted} />
            <Text style={s.tagChipLabel}>{meta?.label ?? 'Nie-jedzenie'}</Text>
          </TouchableOpacity>
        )}
        {discountInput === null ? (
          item.kind !== 'deposit' && (hasDiscount ? (
            <TouchableOpacity style={s.discChip} onPress={() => { haptic.tap(); setDiscountInput(String(item.discount).replace('.', ',')); }} activeOpacity={0.7} accessibilityLabel="Zmień zniżkę">
              <Percent size={10} color={colors.accent.green} />
              <Text style={s.discChipLabel}>−{zl(item.discount!)}</Text>
              <Text style={s.discWas}>{grossPrice(item).toFixed(2).replace('.', ',')}</Text>
              {item.promotion ? <Text style={s.discPromo} numberOfLines={1}>{item.promotion}</Text> : null}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={s.addDiscChip} onPress={() => { haptic.tap(); setDiscountInput(''); }} activeOpacity={0.7} accessibilityLabel="Dodaj zniżkę">
              <Percent size={10} color={colors.text.secondary} />
              <Text style={s.addDiscountLabel}>Zniżka</Text>
              {item.promotion ? <Text style={s.discPromo} numberOfLines={1}>{item.promotion}</Text> : null}
            </TouchableOpacity>
          ))
        ) : (
          <View style={s.discountRow}>
            <TextInput
              value={discountInput}
              onChangeText={setDiscountInput}
              keyboardType="numbers-and-punctuation"
              placeholder="zł albo %"
              placeholderTextColor={colors.text.muted}
              style={s.discountInput}
              autoFocus
              selectTextOnFocus
              onSubmitEditing={submitDiscount}
              onBlur={submitDiscount}
            />
            <Text style={s.discHint}>np. 3,99 albo 20% · 0 = usuń</Text>
          </View>
        )}
      </View>

      {/* Wybór kategorii w dwóch krokach (2026-11-14, user: "najpierw czy jedzenie czy
          nie, a potem dopiero kategoria — teraz trzeba scrollować i ucina"):
          przełącznik grupy + siatka kategorii tej grupy (zawija się, bez scrolla). */}
      {tagPickerOpen && item.kind !== 'deposit' && (
        <View style={s.picker}>
          <View style={s.groupSeg}>
            {([['food', 'Jedzenie'], ['var', 'Nie jedzenie']] as const).map(([g, label]) => (
              <TouchableOpacity key={g} style={[s.groupItem, pickerGroup === g && s.groupOn]} onPress={() => { haptic.select(); setPickerGroup(g); }} activeOpacity={0.8}>
                <Text style={[s.groupLabel, pickerGroup === g && s.groupLabelOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[s.groupItem, !item.foodSubcat && !item.nonFoodCategory && s.groupOn]}
              onPress={() => { haptic.toggle(false); onChange({ foodSubcat: undefined, nonFoodCategory: undefined, catCleared: true }); setTagPickerOpen(false); }}
              activeOpacity={0.8}
            >
              <Text style={[s.groupLabel, !item.foodSubcat && !item.nonFoodCategory && s.groupLabelOn]}>Brak</Text>
            </TouchableOpacity>
          </View>
          <View style={s.chipWrap}>
            {(pickerGroup === 'food' ? FOOD_SUBCATS : NON_FOOD_SUBCATS).map((sc) => {
              const on = pickerGroup === 'food' ? item.foodSubcat === sc.tag : item.nonFoodCategory === sc.tag;
              return (
                <TouchableOpacity
                  key={sc.tag}
                  style={[s.pickerChip, on && { backgroundColor: sc.color }]}
                  onPress={() => {
                    haptic.select();
                    onChange(pickerGroup === 'food' ? { foodSubcat: sc.tag, nonFoodCategory: undefined, catCleared: undefined } : { nonFoodCategory: sc.tag, foodSubcat: undefined, catCleared: undefined });
                    setTagPickerOpen(false);
                  }}
                >
                  <View style={[s.chipDot, { backgroundColor: on ? '#111' : sc.color }]} />
                  <Text style={[s.pickerChipLabel, on && s.pickerChipLabelActive]}>{sc.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  row: {
    backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[2],
    gap: spacing[1], marginBottom: spacing[2],
  },
  rowDeposit: { opacity: 0.75 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: c.border.subtle },
  lineDot: { width: 7, height: 7, borderRadius: 4 },
  lineName: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  lineQty: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  lineDisc: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.accent.green, fontVariant: ['tabular-nums'] },
  linePrice: { minWidth: 52, textAlign: 'right', fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  rowExcluded: { opacity: 0.45 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  // Tło/obwódka jak `numInput` (2026-11-01, user: "nie mogę edytować poszczególnych
  // co złapało, jak kliknę chcę mieć edycję" — pole BYŁO już edytowalne, ale bez
  // żadnego tła/ramki wyglądało jak zwykły, statyczny tekst, nie coś klikalnego).
  nameInput: {
    flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary,
    backgroundColor: c.bg.card, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default,
    paddingHorizontal: spacing[2], paddingVertical: 4,
  },
  textMuted: { color: c.text.muted, textDecorationLine: 'line-through' },
  suggestionRow: { paddingLeft: spacing[5], paddingBottom: 2 },
  suggestionText: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  suggestionName: { fontFamily: 'Inter_900Black', color: c.text.bright },
  anomalyRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: spacing[5], paddingBottom: 2 },
  anomalyText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
  numLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingLeft: spacing[5] },
  numInput: {
    fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary,
    backgroundColor: c.bg.card, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 4,
    minWidth: 44, textAlign: 'center',
  },
  priceInput: { fontFamily: 'Inter_900Black', color: c.text.bright, minWidth: 56 },
  numSep: { fontSize: 12, color: c.text.muted },
  currency: { fontSize: 12, color: c.text.muted },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingLeft: spacing[5], flexWrap: 'wrap' },
  tagChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: c.bg.card, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 3,
  },
  tagChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  discChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%',
    backgroundColor: c.accent.green + '1F', borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 3,
  },
  discChipLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.accent.green },
  discWas: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, textDecorationLine: 'line-through' },
  discPromo: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.green },
  addDiscChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: c.border.default, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 2,
  },
  addDiscountLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  discountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  discHint: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  discountInput: {
    fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary,
    backgroundColor: c.bg.card, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 3, minWidth: 48,
  },
  picker: { marginTop: 4, gap: 6 },
  groupSeg: { flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, overflow: 'hidden' },
  groupItem: { flex: 1, alignItems: 'center', paddingVertical: 7 },
  groupOn: { backgroundColor: c.text.bright },
  groupLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  groupLabelOn: { color: c.bg.primary },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  pickerChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: c.bg.card, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 6,
  },
  pickerChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pickerChipLabelActive: { color: '#111' }, // na kolorze kategorii, w obu motywach
}));
