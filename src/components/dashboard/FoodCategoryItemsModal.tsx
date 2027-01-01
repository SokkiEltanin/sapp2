import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { X, ShoppingBasket } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { haptic } from '@/utils/haptics';
import type { FoodCategory } from './FoodBreakdownCard';
import { zl } from '@/utils/money';
import { DATE_LOCALE } from '@/i18n';

// Drill-down popup "co konkretnie się na to złożyło" (2026-11-01, user: "jak
// klikam w jedzenie nie mam tam zrobione na popupie jak w sap na dashboardzie") —
// stuknięcie w kategorię w `FoodBreakdownCard` (wewnątrz WydatkiModal) STACKUJE ten
// popup NA WIERZCHU, ten sam wzorzec co TransactionsModal→edycja (drugi popup nie
// zamyka pierwszego pod spodem). Lista pozycji jest już policzona razem z sumą
// kafla w `foodByCategory` (utils/foodStats.ts) — jedno przejście po wydatkach,
// zero szansy by suma i lista drill-down się rozjechały.
//
// Przebudowany na `AppBottomSheet` (2026-11-02, kontynuacja migracji z Faza 3.6).
//
// Wiersze TAPPABLE (2026-11-09, user: "nie moge edytowac tam i klikać co jest
// zmienna a co nie") — `onEditExpense(it.expenseId)` otwiera RODZICA (cały
// paragon) w AddExpenseModal, tę samą "Rozlicz jako" edycję co w Zmienne/Stałe
// (WydatkiModal.tsx bubbluje to do `onEditExpense` przekazanego z ekranu
// Dashboard/Finanse, ten sam mechanizm co "Ostatnie transakcje").
function fmtDate(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); // zakup z banku ma w dacie godzinę
  return new Date(y, m - 1, d).toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: 'short' });
}

export default function FoodCategoryItemsModal({
  visible,
  onClose,
  month,
  category,
  onEditExpense,
}: {
  visible: boolean;
  onClose: () => void;
  month: string;
  category: FoodCategory | null;
  onEditExpense: (expenseId: string) => void;
}) {
  const s = makeS();
  if (!category) return null;

  const header = (
    <>
      <View style={s.header}>
        <View style={s.headerLeft}>
          <View style={[s.dot, { backgroundColor: category.color }]} />
          <Text style={s.title}>{category.label}</Text>
        </View>
        <TouchableOpacity onPress={() => { haptic.tap(); onClose(); }} hitSlop={8} style={s.closeBtn} accessibilityLabel="Zamknij">
          <X size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>
      <Text style={s.subtitle}>{zl(category.amount)} · {month.toLowerCase()}</Text>
    </>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={header}>
      {category.items.length === 0 ? (
        <View style={s.empty}>
          <ShoppingBasket size={28} color={colors.text.muted} />
          <Text style={s.emptyText}>Brak pozycji w tym miesiącu.</Text>
        </View>
      ) : (
        category.items.map((it, i) => (
          <TouchableOpacity
            key={`${it.expenseId}_${i}`}
            style={s.row}
            activeOpacity={0.7}
            onPress={() => { haptic.tap(); onEditExpense(it.expenseId); }}
          >
            <View style={s.rowLeft}>
              <Text style={s.itemName} numberOfLines={1}>{it.name}</Text>
              <Text style={s.itemMeta}>
                {it.storeName ? `${it.storeName} · ` : ''}{fmtDate(it.date)}
                {it.quantity > 1 ? ` · ${it.quantity}×` : ''}
              </Text>
            </View>
            <Text style={s.itemPrice}>{zl(it.price)}</Text>
          </TouchableOpacity>
        ))
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 999 },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, flexShrink: 1 },
  subtitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 4, marginBottom: spacing[2] },
  closeBtn: {
    width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.bg.card, borderWidth: 1, borderColor: c.border.default,
  },
  empty: { alignItems: 'center', gap: spacing[3], paddingVertical: spacing[8] },
  emptyText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[3],
    backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default,
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], marginBottom: spacing[2],
  },
  rowLeft: { flex: 1, gap: 2 },
  itemName: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  itemMeta: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  itemPrice: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.secondary },
}));
