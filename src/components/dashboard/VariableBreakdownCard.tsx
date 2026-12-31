import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Pencil } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { BreakdownCard, BreakdownRow } from './Breakdown';
import AmountCol from '@/components/finances/AmountCol';
import { haptic } from '@/utils/haptics';
import type { FvTransaction } from '@/utils/fixedVariable';
import { fmtTxAmount } from '@/utils/fixedVariable';
import type { FoodCategoryItem } from '@/utils/foodStats';
import { zl } from '@/utils/money';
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
const FIRST = 8;

export default function VariableBreakdownCard({
  total, changePercent, previousTotal, transactions, onSelectTransaction,
  nonFoodCategories, expenseCategories, onSelectCategory,
}: {
  total: string;
  changePercent: number | null;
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
  // Długa lista spychała wykres i tabelę daleko w dół — najpierw kilka ostatnich, reszta na stuknięcie (2026-12-29).
  const [all, setAll] = useState(false);
  const maxCategory = Math.max(1, ...nonFoodCategories.map((c) => c.amount));
  const maxExpenseCategory = Math.max(1, ...expenseCategories.map((c) => c.amount));

  return (
    <BreakdownCard title="Zmienne" total={total} changePercent={changePercent} previousTotal={previousTotal}>
      {transactions.length === 0 && <Text style={s.empty}>Brak zmiennych wydatków w tym miesiącu.</Text>}

      {nonFoodCategories.length > 0 && (
        <>
          <Text style={s.hint}>Kategorie</Text>
          <View style={s.items}>
            {nonFoodCategories.map((c) => (
              <BreakdownRow key={c.label} label={c.label} amount={zl(c.amount)} pct={c.amount / maxCategory} color={c.color} onPress={() => onSelectCategory(c)} />
            ))}
          </View>
        </>
      )}

      {expenseCategories.length > 0 && (
        <>
          <Text style={s.hint}>Inne kategorie</Text>
          <View style={s.items}>
            {expenseCategories.map((c) => (
              <BreakdownRow key={c.label} label={c.label} amount={zl(c.amount)} pct={c.amount / maxExpenseCategory} color={c.color} onPress={() => onSelectCategory(c)} />
            ))}
          </View>
        </>
      )}

      {transactions.length > 0 && (
        <>
          <Text style={s.hint}>Transakcje · stuknij, żeby zmienić</Text>
          <View style={s.txList}>
            {(all ? transactions : transactions.slice(0, FIRST)).map((tx) => (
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
          {transactions.length > FIRST && (
            <TouchableOpacity style={s.more} onPress={() => { haptic.tap(); setAll((v) => !v); }} activeOpacity={0.7}>
              <Text style={s.moreTxt}>{all ? 'Zwiń' : `Pokaż wszystkie (${transactions.length})`}</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </BreakdownCard>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  hint: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: spacing[4], marginBottom: 2 },
  empty: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, paddingVertical: spacing[3] },

  items: {},
  more: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in2, marginTop: spacing[2] },
  moreTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  txList: {},
  txRow: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    borderTopWidth: 1, borderTopColor: c.ui.line,
  },
  txDate: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  txLabel: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  txPencil: { marginRight: 2 },
}));
