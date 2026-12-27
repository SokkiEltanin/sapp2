import { vsPrevText } from '@/utils/wydatkiData';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ShoppingCart, Pencil, ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AmountCol from '@/components/finances/AmountCol';
import { haptic } from '@/utils/haptics';
import type { FvTransaction } from '@/utils/fixedVariable';
import { fmtTxAmount } from '@/utils/fixedVariable';
import type { FoodCategoryItem } from '@/utils/foodStats';
import { zl, money } from '@/utils/money';
import { DATE_LOCALE } from '@/i18n';

function fmtTxDate(ymd: string): string {
  const [y, m, d] = (ymd || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: 'short' });
}

// Zakładka "Zmienne" w popupie Wydatki (Faza 2.4, 2026-11-01) — trzeci kubeł obok
// Stałe/Jedzenie, ten sam układ karty co `FixedBreakdownCard.tsx`. Sekcja "Co
// najbardziej przeważyło" USUNIĘTA 2026-11-15 (user: "nie potrzebne mi to bo na dole
// i tak tam mam wszystko") — kategorie + pełna lista transakcji wystarczają.
//
// "Wszystkie transakcje" DOŁĄCZONE 2026-11-09 (user: "nie moge edytowac tam i
// klikać co jest zmienna a co nie") — `bucketTransactions` (fixedVariable.ts)
// JUŻ ISTNIAŁA, w pełni przetestowana, ale nigdy nie była podpięta do żadnego
// ekranu — czysty "backend gotowy, UI zapomniane". Lista pojedynczych
// transakcji, tappable → `onSelectTransaction(id)` (WydatkiModal.tsx otwiera
// AddExpenseModal z jej "Rozlicz jako" — tam user faktycznie przełącza
// Stałe/Zmienne/Jedzenie/Transfer dla KONKRETNEGO wydatku). `overridden`
// (ręcznie ustawione przez usera, nie automatyczne rozpoznanie) dostaje małą
// ikonkę ołówka — widoczny ślad że ktoś już tu grzebał.
export default function VariableBreakdownCard({
  month, total, changePercent, previousTotal, transactions, onSelectTransaction,
  nonFoodCategories, expenseCategories, onSelectCategory,
}: {
  month: string;
  total: string;
  changePercent: number;
  previousTotal: string;
  transactions: FvTransaction[];
  onSelectTransaction: (id: string) => void;
  // Higiena/Chemia itp. (2026-11-10, user: "daj możliwość dodania... higiena...
  // zostają w Zmiennych, ale z własną etykietą/rozbiciem jak Jedzenie ma") —
  // ten sam kształt/wzorzec co Jedzenie's `categories` (`utils/nonFood.ts`'s
  // `nonFoodByCategory`, zwraca DOKŁADNIE kształt `FoodCategoryBar`), tap →
  // reużyty `FoodCategoryItemsModal` (WydatkiModal.tsx).
  nonFoodCategories: { label: string; amount: number; color: string; items: FoodCategoryItem[] }[];
  // Rozrywka/Transport/itp. (2026-11-10, user: "zróbmy to drugie... żeby były
  // na przykład rozrywka i tak dalej") — kategoria CAŁEGO wydatku (bez
  // rozbicia na pozycje paragonu), `utils/expenseCategory.ts`'s
  // `expenseCategoryByCategory`, ten sam kształt/wzorzec/reużycie co wyżej.
  expenseCategories: { label: string; amount: number; color: string; items: FoodCategoryItem[] }[];
  onSelectCategory: (category: { label: string; amount: number; color: string; items: FoodCategoryItem[] }) => void;
}) {
  const s = makeS();
  const maxCategory = Math.max(1, ...nonFoodCategories.map((c) => c.amount));
  const maxExpenseCategory = Math.max(1, ...expenseCategories.map((c) => c.amount));

  return (
    <View style={s.card}>
      <View style={s.headerRow}>
        <View style={s.headerLeft}>
          <ShoppingCart size={14} color={colors.text.secondary} />
          <Text style={s.headerLabel} numberOfLines={1}>ZMIENNE · {month.toUpperCase()}</Text>
        </View>
        <Text style={s.total} numberOfLines={1}>{total}</Text>
      </View>
      <Text style={s.compare}>
        {vsPrevText(changePercent, previousTotal)}
      </Text>

      {transactions.length === 0 && <Text style={s.empty}>Brak zmiennych wydatków w tym miesiącu.</Text>}

      {nonFoodCategories.length > 0 && (
        <>
          <Text style={s.hint}>Kategorie</Text>
          <View style={s.items}>
            {nonFoodCategories.map((c) => (
              <TouchableOpacity key={c.label} style={s.categoryRow} onPress={() => { haptic.tap(); onSelectCategory(c); }} activeOpacity={0.7}>
                <View style={[s.dot, { backgroundColor: c.color }]} />
                <Text style={s.itemLabel} numberOfLines={1}>{c.label}</Text>
                <View style={s.itemBarTrack}>
                  <View style={[s.itemBar, { width: `${Math.max(3, (c.amount / maxCategory) * 100)}%`, backgroundColor: c.color }]} />
                </View>
                <Text style={s.itemAmount}>{zl(c.amount)}</Text>
                <ChevronRight size={14} color={colors.text.muted} />
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {expenseCategories.length > 0 && (
        <>
          <Text style={s.hint}>Inne kategorie</Text>
          <View style={s.items}>
            {expenseCategories.map((c) => (
              <TouchableOpacity key={c.label} style={s.categoryRow} onPress={() => { haptic.tap(); onSelectCategory(c); }} activeOpacity={0.7}>
                <View style={[s.dot, { backgroundColor: c.color }]} />
                <Text style={s.itemLabel} numberOfLines={1}>{c.label}</Text>
                <View style={s.itemBarTrack}>
                  <View style={[s.itemBar, { width: `${Math.max(3, (c.amount / maxExpenseCategory) * 100)}%`, backgroundColor: c.color }]} />
                </View>
                <Text style={s.itemAmount}>{zl(c.amount)}</Text>
                <ChevronRight size={14} color={colors.text.muted} />
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {transactions.length > 0 && (
        <>
          <Text style={s.hint}>Wszystkie transakcje · stuknij, żeby przeklasyfikować</Text>
          <View style={s.txList}>
            {transactions.map((tx) => (
              <TouchableOpacity
                key={tx.id}
                style={s.txRow}
                activeOpacity={0.7}
                onPress={() => { haptic.tap(); onSelectTransaction(tx.id); }}
              >
                <AmountCol small text={fmtTxAmount(tx.amount)} />
                <Text style={s.txLabel} numberOfLines={1}>{tx.label}</Text>
                {tx.overridden ? <Pencil size={11} color={colors.text.muted} style={s.txPencil} /> : null}
                <Text style={s.txDate}>{fmtTxDate(tx.date)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: {
    backgroundColor: c.bg.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border.default,
    padding: spacing[4], marginBottom: spacing[4],
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexShrink: 1 },
  headerLabel: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, letterSpacing: 0.5 },
  total: { flexShrink: 0, fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.bright },
  compare: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 4 },

  hint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[4], marginBottom: spacing[2] },
  empty: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, paddingVertical: spacing[3] },

  items: { gap: spacing[3] },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  itemLabel: { width: 100, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  itemBarTrack: { flex: 1, height: 6, borderRadius: 999, backgroundColor: c.ui.in2, overflow: 'hidden' },
  itemBar: { height: '100%', borderRadius: 999, backgroundColor: c.text.bright },
  itemAmount: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, minWidth: 48, textAlign: 'right' },

  txList: { gap: spacing[1] },
  txRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    paddingVertical: spacing[2], borderTopWidth: 1, borderTopColor: c.border.default,
  },
  txDate: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  txLabel: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  txPencil: { marginRight: 2 },
}));
