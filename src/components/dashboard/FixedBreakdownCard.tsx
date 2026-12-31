import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { TrendingUp, TrendingDown, Pencil } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { BreakdownCard, BreakdownRow } from './Breakdown';
import AmountCol from '@/components/finances/AmountCol';
import { haptic } from '@/utils/haptics';
import type { FixedItem, FixedDeviation, FvTransaction } from '@/utils/fixedVariable';
import { fmtTxAmount } from '@/utils/fixedVariable';
import { zl } from '@/utils/money';
import { DATE_LOCALE } from '@/i18n';

function fmtTxDate(ymd: string): string {
  const [y, m, d] = (ymd || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: 'short' });
}

// Zakładka "Stałe" w popupie Wydatki (Faza 2.4, 2026-11-01) — bliźniak
// `FoodBreakdownCard.tsx`, ten sam układ karty (nagłówek+suma, porównanie do
// poprzedniego miesiąca, lista pozycji z paskiem). Bez tygodniowego wykresu —
// rachunki stałe to już miesięczne kwoty, nie ma sensownego podziału na tygodnie
// (w odróżnieniu od Jedzenia). Odznaka odchylenia (`fixedDeviations`, już
// przetestowane w `fixedVariable.ts`) pokazuje się TYLKO przy pozycji z
// rozpoznanym, nietypowym skokiem względem jej własnej historii — reszta pozycji
// bez odznaki, nie "0%" wszędzie.
//
// Paski KLIKALNE, osobna lista "Wszystkie transakcje" USUNIĘTA (2026-11-11, user
// zrzutem: "te z paskami zrób klikalne i odnoszące do płatności, bo teraz się
// powiela... wywalamy listę z dołu żeby się nie dublować"). Pasek = suma
// transakcji o tej samej etykiecie (`fixedBreakdown` i `bucketTransactions`
// liczą etykietę tym samym `labelFor`, zbiór transakcji identyczny — nic nie
// ginie). Jedna płatność → tap otwiera jej edycję ("Rozlicz jako" itd.); kilka →
// pasek rozwija się i pokazuje je pod sobą. Ołówek = któraś ręcznie
// przeklasyfikowana.
export default function FixedBreakdownCard({
  total, changePercent, previousTotal, items, deviations, transactions, onSelectTransaction,
}: {
  total: string;
  changePercent: number | null;
  previousTotal: string;
  items: FixedItem[];
  deviations: FixedDeviation[];
  transactions: FvTransaction[];
  onSelectTransaction: (id: string) => void;
}) {
  const s = makeS();
  const maxAmount = Math.max(1, ...items.map((i) => i.amount));
  const deviationByLabel = new Map(deviations.map((d) => [d.label, d]));
  const txByLabel = new Map<string, FvTransaction[]>();
  for (const tx of transactions) txByLabel.set(tx.label, [...(txByLabel.get(tx.label) ?? []), tx]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const onItemPress = (label: string) => {
    const txs = txByLabel.get(label) ?? [];
    haptic.tap();
    if (txs.length === 1) onSelectTransaction(txs[0].id);
    else if (txs.length > 1) setExpanded((cur) => (cur === label ? null : label));
  };

  return (
    <BreakdownCard title="Stałe" total={total} changePercent={changePercent} previousTotal={previousTotal}>
      {items.length === 0 ? (
        <Text style={s.empty}>Brak rozpoznanych rachunków stałych w tym miesiącu.</Text>
      ) : (
        <View style={s.items}>
          {items.map((it) => {
            const dev = deviationByLabel.get(it.label);
            const txs = txByLabel.get(it.label) ?? [];
            const isOpen = expanded === it.label;
            return (
              <View key={it.label}>
              <BreakdownRow
                label={it.label}
                sub={txs.length === 1 ? fmtTxDate(txs[0].date) : `${txs.length} płatności`}
                amount={zl(it.amount)}
                pct={it.amount / maxAmount}
                open={isOpen}
                onPress={txs.length > 0 ? () => onItemPress(it.label) : undefined}
                extra={(
                  <>
                    {dev && (
                      <View style={[s.deviationBadge, dev.deltaPct > 0 ? s.deviationUp : s.deviationDown]}>
                        {dev.deltaPct > 0 ? <TrendingUp size={11} color={colors.accent.redTxt} /> : <TrendingDown size={11} color={colors.accent.green} />}
                        <Text style={[s.deviationLabel, dev.deltaPct > 0 ? s.deviationLabelUp : s.deviationLabelDown]}>
                          {dev.deltaPct > 0 ? '+' : ''}{Math.round(dev.deltaPct * 100)}%
                        </Text>
                      </View>
                    )}
                    {txs.some((t) => t.overridden) ? <Pencil size={12} color={colors.text.muted} /> : null}
                  </>
                )}
              />
              {isOpen && (
                <View style={s.txList}>
                  {txs.map((tx) => (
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
              )}
              </View>
            );
          })}
        </View>
      )}
      {items.length > 0 && <Text style={s.footHint}>Stuknij rachunek, żeby go zmienić albo przenieść do innej grupy.</Text>}
    </BreakdownCard>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  empty: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, paddingVertical: spacing[3] },

  items: { marginTop: spacing[2] },
  footHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },

  deviationBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 2,
    paddingHorizontal: 5, paddingVertical: 2, borderRadius: radius.full,
  },
  deviationUp: { backgroundColor: `${colors.accent.red}1A` },
  deviationDown: { backgroundColor: `${colors.accent.green}1A` },
  deviationLabel: { fontSize: 11, fontFamily: 'Inter_700Bold' },
  deviationLabelUp: { color: colors.accent.redTxt },
  deviationLabelDown: { color: colors.accent.green },

  txList: { gap: spacing[1], marginTop: spacing[1], paddingLeft: spacing[3] },
  txRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    paddingVertical: spacing[2], borderTopWidth: 1, borderTopColor: c.border.default,
  },
  txDate: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  txLabel: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  txPencil: { marginRight: 2 },
}));
