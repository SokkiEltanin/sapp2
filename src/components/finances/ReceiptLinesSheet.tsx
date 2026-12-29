import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import FormFooter from '@/components/design/FormFooter';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { zl, money } from '@/utils/money';
import { agrees, itemsFromLines, readLines, setRole, sumOf, totalOf, type LineRole, type ReceiptLine } from '@/utils/receiptLines';
import type { ParsedReceipt } from '@/utils/receiptParser';

const ROLES: { role: LineRole; label: string }[] = [
  { role: 'item', label: 'Produkt' }, { role: 'discount', label: 'Rabat' }, { role: 'total', label: 'Suma' }, { role: 'skip', label: 'Pomiń' },
];
const TAG: Record<LineRole, string> = { item: 'produkt', discount: 'rabat', total: 'suma', skip: 'pominięte' };

/** „Popraw linie” (2026-12-29): odczytane linie paragonu; stuknięcie mówi, czym jest dana linia. Rachunek: utils/receiptLines.ts. */
export default function ReceiptLinesSheet({ visible, receipt, onClose, onApply }: {
  visible: boolean; receipt: ParsedReceipt | null; onClose: () => void; onApply: (lines: ReceiptLine[]) => void;
}) {
  const s = makeS();
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [rest, setRest] = useState(false);
  useEffect(() => { if (visible && receipt) { setLines(readLines(receipt)); setOpen(null); setRest(false); } }, [visible, receipt]);

  const items = useMemo(() => (receipt ? itemsFromLines(receipt.items, lines) : []), [receipt, lines]);
  const total = totalOf(lines), sum = sumOf(items), ok = agrees(items, total), diff = Math.round((total - sum) * 100) / 100;
  const changed = lines.some((l) => l.role !== l.was);
  const main = lines.map((l, i) => ({ l, i })).filter(({ l }) => !l.noise || l.role !== 'skip' || l.was !== 'skip');
  const other = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.noise && l.role === 'skip' && l.was === 'skip');

  const pick = (i: number, role: LineRole) => { haptic.select(); setLines((x) => setRole(x, i, role)); setOpen(null); };
  const row = ({ l, i }: { l: ReceiptLine; i: number }, k: number) => (
    <View key={i} style={k > 0 && s.sep}>
      <TouchableOpacity style={s.row} onPress={() => { haptic.tap(); setOpen(open === i ? null : i); }} activeOpacity={0.7}
        accessibilityRole="button" accessibilityLabel={`${l.name || l.text}, ${zl(l.amount)}, ${TAG[l.role]}`} accessibilityState={{ expanded: open === i }}>
        <View style={s.main}>
          <Text style={[s.name, l.role === 'skip' && s.off]} numberOfLines={1}>{l.name || l.text}</Text>
          {l.role !== 'item' && <Text style={s.tag}>{TAG[l.role]}</Text>}
        </View>
        <Text style={[s.amount, l.role === 'skip' && s.off]}>{l.role === 'discount' ? `−${money(Math.abs(l.amount))}` : money(l.amount)}</Text>
      </TouchableOpacity>
      {open === i && (
        <View style={s.chips}>
          {ROLES.map((x) => (
            <TouchableOpacity key={x.role} style={[s.chip, l.role === x.role && s.chipOn]} onPress={() => pick(i, x.role)} activeOpacity={0.7}
              accessibilityRole="button" accessibilityState={{ selected: l.role === x.role }}>
              <Text style={[s.chipTxt, l.role === x.role && s.chipTxtOn]} numberOfLines={1}>{x.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );

  const header = (
    <View style={s.head}>
      <Text style={s.title}>Popraw linie</Text>
      <Text style={s.state} accessibilityLiveRegion="polite">
        {total <= 0 ? `Produkty: ${zl(sum)}. Wskaż linię z sumą.`
          : ok ? `Zgadza się: ${zl(total)}`
            : diff > 0 ? `Na paragonie ${zl(total)}, brakuje ${zl(diff)}` : `Na paragonie ${zl(total)}, za dużo o ${zl(-diff)}`}
      </Text>
    </View>
  );
  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={header} maxHeightRatio={0.92}
      footer={<FormFooter onCancel={onClose} onSave={() => { haptic.success(); onApply(lines); onClose(); }} ok={changed} miss="Stuknij złą linię" label="Zastosuj" />}>
      {main.length > 0 ? <View style={s.card}>{main.map(row)}</View> : <Text style={s.none}>Nie widać linii z kwotą.</Text>}
      {total > 0 && diff > 0 && <Text style={s.hint}>Nie ma tu któregoś produktu? Dodaj go plusem w formularzu.</Text>}
      {other.length > 0 && !rest && (
        <TouchableOpacity style={s.more} onPress={() => { haptic.tap(); setRest(true); }} activeOpacity={0.7}>
          <Text style={s.moreTxt}>{`Pozostałe linie · ${other.length}`}</Text>
        </TouchableOpacity>
      )}
      {rest && other.length > 0 && <View style={[s.card, s.gap]}>{other.map(row)}</View>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { gap: 2, paddingBottom: spacing[2] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  state: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, overflow: 'hidden' },
  gap: { marginTop: spacing[2] },
  sep: { borderTopWidth: 1, borderTopColor: c.ui.in2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 50, paddingHorizontal: spacing[3], paddingVertical: 6 },
  main: { flex: 1 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  tag: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  amount: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.bright, fontVariant: ['tabular-nums'] },
  off: { color: c.text.muted },
  chips: { flexDirection: 'row', gap: 6, paddingHorizontal: spacing[3], paddingBottom: spacing[3] },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing[2] },
  moreTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: spacing[2], paddingHorizontal: spacing[1] },
  none: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[4] },
}));
