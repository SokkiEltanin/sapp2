import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Trash2, Check, Plus, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import NumberInput from '@/components/design/NumberInput';
import { SheetCard } from '@/components/design/SheetCard';
import { useBudgetsStore } from '@/store/budgetsStore';
import { useExpensesStore } from '@/store/expensesStore';
import type { BudgetScope } from '@/types/budgets';
import { budgetStatuses, budgetHistory, suggestLimit, scopeLabel, scopeColor, type BudgetStatus } from '@/utils/budgets';
import { EXPENSE_CATEGORIES } from '@/utils/expenseCategory';
import { FOOD_SUBCATS } from '@/utils/food';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { haptic } from '@/utils/haptics';
import { zl, round2 } from '@/utils/money';

// Budżety (2026-11-13): każdy limit w osobnej karcie — wydane / limit, pasek z
// kreską "dziś" (ile miesiąca minęło), zostało i ile dziennie, prognoza, 6
// ostatnich miesięcy (zmieszczone / ponad). Limit zmieniany w miejscu. Na dole
// dodanie nowego: zakres + podpowiedź limitu ze średniej 3 miesięcy.
// 2026-11-15: + podkategorie jedzenia (user: "limity też na podkategorie np słodycze,
// przekąski, napoje"). Grupy liczone przy renderze — uwzględniają własne/ukryte
// kategorie z Ustawień (categoryRegistry mutuje listy).
function scopeGroups(): { title: string; scopes: BudgetScope[] }[] {
  return [
    { title: 'Ogólne', scopes: ['all', 'food', 'variable', 'fixed'] },
    { title: 'Jedzenie', scopes: FOOD_SUBCATS.map((c) => `food:${c.tag}` as BudgetScope) },
    { title: 'Zmienne', scopes: EXPENSE_CATEGORIES.map((c) => `cat:${c.tag}` as BudgetScope) },
  ];
}

export function levelColor(s: BudgetStatus): string {
  return s.level === 'over' ? colors.accent.red : s.level === 'warn' ? colors.accent.orange : s.level === 'pace' ? colors.accent.orange : colors.text.secondary;
}

// Pasek budżetu (2026-11-22, user: "130/50 nie wygląda ani na przekroczony, ani nijak"):
// w limicie — wypełnienie + kreska "dziś"; PONAD limit — pasek w skali wydanego: część do
// limitu szara, nadwyżka czerwona, biała kreska = gdzie był limit. Widać od razu "2,6× za dużo".
export function BudgetBar({ s, height = 6 }: { s: BudgetStatus; height?: number }) {
  const st = makeS();
  const r = height / 2;
  if (s.spent > s.budget.limit && s.budget.limit > 0) {
    const at = (s.budget.limit / s.spent) * 100;
    return (
      <View style={[st.track, { height, borderRadius: r }]}>
        <View style={[st.fill, { width: `${at}%`, backgroundColor: colors.text.secondary, borderTopLeftRadius: r, borderBottomLeftRadius: r }]} />
        <View style={[st.fill, { left: `${at}%`, right: 0, width: undefined, backgroundColor: colors.accent.red, borderTopRightRadius: r, borderBottomRightRadius: r }]} />
        <View style={[st.limitMark, { left: `${at}%` }]} />
      </View>
    );
  }
  return (
    <View style={[st.track, { height, borderRadius: r }]}>
      <View style={[st.fill, { width: `${Math.min(100, s.pct * 100)}%`, backgroundColor: levelColor(s), borderRadius: r }]} />
      <View style={[st.paceMark, { left: `${Math.min(100, s.pacePct * 100)}%` }]} />
    </View>
  );
}

/** Krótki stan: "2,6× limitu", "82%", "w normie". */
export function budgetBadge(s: BudgetStatus): string {
  if (s.level === 'over') return s.pct >= 1.95 ? `${(Math.round(s.pct * 10) / 10).toString().replace('.', ',')}× limitu` : `${Math.round(s.pct * 100)}%`;
  return `${Math.round(s.pct * 100)}%`;
}

export function budgetLine(s: BudgetStatus): string {
  if (s.left < 0) return `${zl(-s.left)} ponad limit`;
  const base = `zostało ${zl(s.left)} · ${zl(s.perDay)}/dzień`;
  return s.level === 'pace' ? `${base} · tempo ~${zl(s.projected)}` : base;
}

export default function BudgetSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const budgets = useBudgetsStore((st) => st.budgets);
  const setBudget = useBudgetsStore((st) => st.setBudget);
  const remove = useBudgetsStore((st) => st.remove);
  const expenses = useExpensesStore((st) => st.expenses);
  const statuses = useMemo(() => budgetStatuses(budgets, expenses), [budgets, expenses]);
  const catVer = useCategoriesVersion();
  const groups = useMemo(() => scopeGroups()
    .map((g) => ({ ...g, scopes: g.scopes.filter((sc) => !budgets.some((b) => b.scope === sc)) }))
    .filter((g) => g.scopes.length > 0),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [budgets, catVer]);

  const [newScope, setNewScope] = useState<BudgetScope | null>(null);
  const [adding, setAdding] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const activeGroup = groups.find((g) => g.title === group) ?? groups[0];
  const [newLimit, setNewLimit] = useState<number | undefined>(undefined);
  const [edits, setEdits] = useState<Record<string, number | undefined>>({});
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const suggestion = useMemo(() => (newScope ? suggestLimit(expenses, newScope) : null), [newScope, expenses]);

  useEffect(() => { if (visible) { setNewScope(null); setNewLimit(undefined); setEdits({}); setConfirmDel(null); setAdding(budgets.length === 0); setGroup(null); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickScope = (sc: BudgetScope) => {
    haptic.tap();
    setNewScope(sc);
    setNewLimit(suggestLimit(expenses, sc) ?? undefined);
  };
  const addNew = () => {
    if (!newScope || !newLimit || newLimit <= 0) return;
    haptic.success();
    setBudget(newScope, round2(newLimit));
    setNewScope(null); setNewLimit(undefined); setAdding(false);
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.9} header={<Text style={s.title}>Budżety</Text>}>
      {statuses.length === 0 && <Text style={s.intro}>Miesięczny limit na jedzenie, zmienne, kategorię albo podkategorię jedzenia (np. słodycze) — appka pokaże, ile zostało na dzień, i ostrzeże przy 80% i 100%.</Text>}

      {statuses.map((st) => {
        const b = st.budget;
        const hist = budgetHistory(b, expenses, 6);
        const withinN = hist.filter((h) => h.spent > 0 && h.within).length;
        const knownN = hist.filter((h) => h.spent > 0).length;
        const maxH = Math.max(b.limit, ...hist.map((h) => h.spent), 1);
        const edit = edits[b.id];
        const dirty = edit != null && edit > 0 && round2(edit) !== b.limit;
        const dot = scopeColor(b.scope);
        return (
          <SheetCard key={b.id} style={statuses[0] === st ? { marginTop: 0 } : undefined}>
            <View style={s.headRow}>
              {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
              <Text style={s.name}>{scopeLabel(b.scope)}</Text>
              <View style={[s.badge, { backgroundColor: levelColor(st) + (st.level === 'ok' ? '22' : '2E') }]}>
                <Text style={[s.badgeTxt, { color: st.level === 'ok' ? colors.text.secondary : levelColor(st) }]}>{st.level === 'over' ? 'PRZEKROCZONY · ' : ''}{budgetBadge(st)}</Text>
              </View>
            </View>
            <View style={s.amountRow}>
              <Text style={[s.amount, st.level === 'over' && { color: colors.accent.red }]}>{zl(st.spent)}</Text>
              <Text style={s.of}>z {zl(b.limit)}</Text>
            </View>
            <BudgetBar s={st} height={10} />
            {st.level === 'over' && (
              <View style={s.scaleRow}>
                <Text style={[s.scaleTxt, { left: `${(b.limit / st.spent) * 100}%` }]}>↑ limit {zl(b.limit)}</Text>
              </View>
            )}
            <Text style={[s.line, st.left < 0 && { color: colors.accent.red }]}>{budgetLine(st)}</Text>

            {knownN > 0 && (
              <>
                <View style={s.hist}>
                  {hist.map((h) => (
                    <View key={h.key} style={s.histCol}>
                      {/* słupek = do limitu szary + nadwyżka czerwona; kwota nad słupkiem;
                          kreska limitu NA słupkach (wcześniej chowała się pod nimi) */}
                      <Text style={[s.histVal, !h.within && h.spent > 0 && { color: colors.accent.red }]} numberOfLines={1}>{h.spent > 0 ? Math.round(h.spent) : ''}</Text>
                      <View style={s.histBox}>
                        {h.spent > 0 ? (
                          <View style={[s.histBar, { height: `${(h.spent / maxH) * 100}%` }]}>
                            {/* flex jako ułamek (suma 1) — przy sumie < 1 zł słupek wypełniał się tylko częściowo */}
                            {!h.within && <View style={{ flex: (h.spent - b.limit) / h.spent, backgroundColor: colors.accent.red }} />}
                            <View style={{ flex: Math.min(h.spent, b.limit) / h.spent, backgroundColor: colors.text.secondary }} />
                          </View>
                        ) : <View style={s.histNone} />}
                        <View style={[s.histLimit, { bottom: `${(b.limit / maxH) * 100}%` }]} />
                      </View>
                      <Text style={s.histLabel}>{h.label}</Text>
                    </View>
                  ))}
                </View>
                <Text style={s.note}>W limicie {withinN} z {knownN} mies. · kreska = limit {zl(b.limit)}, czerwone = nadwyżka.</Text>
              </>
            )}

            <View style={s.editRow}>
              <Text style={s.editLabel}>Limit</Text>
              <NumberInput value={edit ?? b.limit} onChangeValue={(v) => setEdits((e) => ({ ...e, [b.id]: v }))} style={s.input} selectTextOnFocus />
              <Text style={s.editLabel}>zł</Text>
              {dirty && (
                <TouchableOpacity style={s.okBtn} onPress={() => { haptic.success(); setBudget(b.scope, round2(edit!)); setEdits((e) => ({ ...e, [b.id]: undefined })); }} accessibilityLabel="Zapisz limit">
                  <Check size={16} color={colors.bg.primary} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[s.delBtn, confirmDel === b.id && s.delBtnOn]}
                onPress={() => { haptic.tap(); if (confirmDel !== b.id) { setConfirmDel(b.id); return; } remove(b.id); setConfirmDel(null); }}
                accessibilityLabel="Usuń budżet"
              >
                <Trash2 size={14} color={confirmDel === b.id ? colors.bg.primary : colors.accent.red} />
              </TouchableOpacity>
            </View>
          </SheetCard>
        );
      })}

      {/* Nowy budżet (2026-11-16, user: "minimalistyczne... listy poziome scroll, a nie
          takie rozległe"): domyślnie sam przycisk; po stuknięciu grupa (Ogólne /
          Jedzenie / Zmienne) i JEDEN rząd zakresów przewijany w bok. */}
      {groups.length > 0 && !adding && (
        <TouchableOpacity style={s.newBtn} onPress={() => { haptic.tap(); setAdding(true); setGroup(groups[0].title); }} activeOpacity={0.8}>
          <Plus size={15} color={colors.text.primary} />
          <Text style={s.newBtnLabel}>Nowy budżet</Text>
        </TouchableOpacity>
      )}
      {groups.length > 0 && adding && (
        <SheetCard title="Nowy budżet" right={
          <TouchableOpacity onPress={() => { haptic.tap(); setAdding(false); setNewScope(null); setNewLimit(undefined); }} hitSlop={8} accessibilityLabel="Zamknij">
            <X size={16} color={colors.text.muted} />
          </TouchableOpacity>
        }>
          <View style={s.groupTabs}>
            {groups.map((g) => {
              const on = (activeGroup?.title ?? '') === g.title;
              return (
                <TouchableOpacity key={g.title} style={[s.groupTab, on && s.groupTabOn]} onPress={() => { haptic.tap(); setGroup(g.title); }} activeOpacity={0.8}>
                  <Text style={[s.groupTabLabel, on && s.chipLabelOn]}>{g.title}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow} keyboardShouldPersistTaps="handled">
            {(activeGroup?.scopes ?? []).map((sc) => {
              const on = newScope === sc;
              const dot = scopeColor(sc);
              return (
                <TouchableOpacity key={sc} style={[s.chip, on && s.chipOn]} onPress={() => pickScope(sc)} activeOpacity={0.8}>
                  {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
                  <Text style={[s.chipLabel, on && s.chipLabelOn]}>{scopeLabel(sc)}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {newScope && (
            <>
              <View style={[s.editRow, { marginTop: spacing[3] }]}>
                <Text style={s.editLabel}>Limit</Text>
                <NumberInput value={newLimit} onChangeValue={setNewLimit} style={s.input} placeholder="np. 1200" placeholderTextColor={colors.text.muted} />
                <Text style={s.editLabel}>zł / mies.</Text>
                <TouchableOpacity style={[s.addBtn, !(newLimit && newLimit > 0) && { opacity: 0.4 }]} onPress={addNew} disabled={!(newLimit && newLimit > 0)}>
                  <Text style={s.addLabel}>Dodaj</Text>
                </TouchableOpacity>
              </View>
              <Text style={s.note}>{suggestion ? `Średnio ${zl(suggestion)} w ostatnich miesiącach (zaokrąglone).` : 'Brak wydatków z ostatnich 3 miesięcy w tym zakresie.'}</Text>
            </>
          )}
        </SheetCard>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  intro: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, marginBottom: spacing[2] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  badgeTxt: { fontSize: 10.5, fontFamily: 'Inter_900Black', letterSpacing: 0.3, fontVariant: ['tabular-nums'] },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6, marginBottom: spacing[2] },
  limitMark: { position: 'absolute', top: -4, bottom: -4, width: 3, marginLeft: -1.5, backgroundColor: c.text.bright, borderRadius: 1.5 },
  scaleRow: { height: 14, marginTop: 3 },
  scaleTxt: { position: 'absolute', marginLeft: -4, fontSize: 10, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  histVal: { fontSize: 9.5, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 4, alignSelf: 'center' },
  name: { flex: 1, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  amount: { fontSize: 22, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  of: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  line: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: spacing[2] },
  track: { backgroundColor: c.bg.primary, overflow: 'visible', position: 'relative' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  paceMark: { position: 'absolute', top: -3, bottom: -3, width: 2, marginLeft: -1, backgroundColor: c.text.muted, borderRadius: 1 },
  hist: { flexDirection: 'row', gap: 6, height: 76, marginTop: spacing[3] },
  histCol: { flex: 1, alignItems: 'center', gap: 3 },
  histBox: { flex: 1, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  histLimit: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.text.bright, opacity: 0.8 },
  histBar: { width: '64%', borderRadius: 3, minHeight: 3, overflow: 'hidden' },
  histNone: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.border.default },
  histLabel: { fontSize: 9.5, fontFamily: 'Inter_700Bold', color: c.text.muted },
  note: { fontSize: 10.5, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[3] },
  editLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  input: { flex: 1, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 7, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  okBtn: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text.bright },
  delBtn: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.accent.red + '55' },
  delBtnOn: { backgroundColor: c.accent.red, borderColor: c.accent.red },
  addBtn: { paddingHorizontal: spacing[3], paddingVertical: 9, borderRadius: radius.md, backgroundColor: c.text.bright },
  addLabel: { fontSize: 12.5, fontFamily: 'Inter_900Black', color: c.bg.primary },
  groupLabel: { fontSize: 10.5, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing[2] },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[3], paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, borderStyle: 'dashed' },
  newBtnLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  groupTabs: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: radius.md, backgroundColor: c.bg.primary, marginBottom: spacing[3] },
  groupTab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: radius.sm },
  groupTabOn: { backgroundColor: c.text.bright },
  groupTabLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  chipRow: { flexDirection: 'row', gap: spacing[2], paddingRight: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default },
  chipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
}));
