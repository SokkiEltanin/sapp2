import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Minus, Plus, Receipt, Search, X } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { itemKey, itemsCost, receiptItemCandidates, unitsOf, usedUnits } from '@/utils/vehicleItems';
import { zl } from '@/utils/money';
import { haptic } from '@/utils/haptics';
import type { MaintItem } from '@/types/vehicles';

// Części z paragonu przy wymianie (2026-12-22, user: „kupiłem oleje i filtry wcześniej — żeby nie naliczyło drugi raz;
// podpiąć cenę oleju jako jednostkowy produkt z paragonu”). Wybrane pozycje = koszt wpisu, bez nowego wydatku;
// ile sztuk (1 z 2 butelek) — reszta zostaje na następną wymianę. Logika: utils/vehicleItems.ts.
const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`;

export default function ReceiptItemsPicker({ value, onChange, entryId }: { value: MaintItem[]; onChange: (xs: MaintItem[]) => void; entryId?: string | null }) {
  const s = makeS();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const expenses = useExpensesStore((st) => st.expenses);
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const chosen = new Set(value.map(itemKey));
  const cands = useMemo(() => (open ? receiptItemCandidates(expenses, vehicles, { q, exceptEntryId: entryId }).filter((c) => !chosen.has(itemKey(c))) : []),
    [open, q, expenses, vehicles, entryId, value]); // eslint-disable-line react-hooks/exhaustive-deps
  // ile sztuk pozycji jest w ogóle (na paragonie) minus zużyte w innych wpisach
  const maxOf = (x: MaintItem) => {
    const it = expenses.find((e) => e.id === x.expenseId)?.receiptItems?.filter((r) => r.name === x.name); // dwa wiersze tej samej części = razem
    const units = it?.length ? it.reduce((n, r) => n + unitsOf(r).units, 0) : x.qty;
    return Math.max(x.qty, units - (usedUnits(vehicles, entryId).get(itemKey(x)) ?? 0));
  };
  const setQty = (k: string, qty: number) => onChange(value.map((x) => (itemKey(x) === k ? { ...x, qty } : x)));
  const storeOf = (id: string) => { const e = expenses.find((x) => x.id === id); return e ? `${e.storeName || 'paragon'} · ${ddmm(e.date)}` : 'paragon usunięty'; };

  return (
    <View style={s.wrap}>
      {value.map((x) => {
        const k = itemKey(x), max = maxOf(x);
        return (
          <View key={k} style={s.card}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={2}>{x.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{storeOf(x.expenseId)} · {zl(x.unitPrice)}/szt.</Text>
            </View>
            {max > 1 && (
              <View style={s.step}>
                <TouchableOpacity hitSlop={8} disabled={x.qty <= 1} onPress={() => { haptic.select(); setQty(k, x.qty - 1); }} accessibilityLabel="Mniej sztuk">
                  <Minus size={14} color={(x.qty <= 1 ? s.meta.color : s.name.color) as string} />
                </TouchableOpacity>
                <Text style={s.qty}>{x.qty}</Text>
                <TouchableOpacity hitSlop={8} disabled={x.qty >= max} onPress={() => { haptic.select(); setQty(k, x.qty + 1); }} accessibilityLabel="Więcej sztuk">
                  <Plus size={14} color={(x.qty >= max ? s.meta.color : s.name.color) as string} />
                </TouchableOpacity>
              </View>
            )}
            <Text style={s.price}>{zl(x.unitPrice * x.qty)}</Text>
            <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); onChange(value.filter((y) => itemKey(y) !== k)); }} accessibilityLabel={`Usuń ${x.name}`}>
              <X size={15} color={s.meta.color as string} />
            </TouchableOpacity>
          </View>
        );
      })}
      <TouchableOpacity style={s.add} onPress={() => { haptic.tap(); setQ(''); setOpen(true); }} accessibilityRole="button">
        <Receipt size={14} color={s.addTxt.color as string} />
        <Text style={s.addTxt}>{value.length ? 'Dodaj kolejną z paragonu' : 'Z paragonu — kupione wcześniej'}</Text>
      </TouchableOpacity>
      {value.length > 0 && <Text style={s.meta}>Koszt {zl(itemsCost(value))} z paragonu — bez drugiego wydatku</Text>}

      <AppBottomSheet visible={open} onClose={() => setOpen(false)} maxHeightRatio={0.85} header={<Text style={s.title}>Z paragonu</Text>}>
        <View style={s.field}>
          <Search size={15} color={s.meta.color as string} />
          <TextInput value={q} onChangeText={setQ} placeholder="Szukaj: olej, filtr, sklep" placeholderTextColor={s.meta.color as string} style={s.input} autoCorrect={false} />
        </View>
        <Text style={s.hint}>Pozycje z paragonów w Wydatkach (2 lata) · części do auta na górze</Text>
        {cands.length === 0 ? (
          <Text style={s.empty}>{q ? 'Nic nie pasuje.' : 'Brak pozycji. Dodaj paragon w Wydatkach z pozycjami (np. olej, filtr) i ich cenami.'}</Text>
        ) : cands.map((c) => (
          <TouchableOpacity key={itemKey(c)} style={s.row} activeOpacity={0.7}
            onPress={() => { haptic.success(); onChange([...value, { expenseId: c.expenseId, name: c.name, unitPrice: c.unitPrice, qty: 1 }]); setOpen(false); }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={1}>{c.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{c.store || 'paragon'} · {ddmm(c.date)}{c.units > 1 ? ` · zostało ${c.left} z ${c.units}` : ''}</Text>
            </View>
            <Text style={s.price}>{zl(c.unitPrice)}{c.units > 1 ? '/szt.' : ''}</Text>
          </TouchableOpacity>
        ))}
      </AppBottomSheet>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { gap: 6, marginTop: spacing[2] },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 9 },
  name: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  meta: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  price: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.ui.in2, borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 4 },
  qty: { minWidth: 14, textAlign: 'center', fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: c.ui.in, borderRadius: radius.full, paddingHorizontal: spacing[3], paddingVertical: 8 },
  addTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3] },
  input: { flex: 1, minWidth: 0, paddingVertical: 9, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: spacing[2], marginBottom: spacing[1] },
  empty: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.ui.in2 },
}));
