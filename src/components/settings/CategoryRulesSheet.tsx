import { removeWithUndo } from '@/services/undo';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Plus, Trash2, ArrowRight, Search, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { SheetCard } from '@/components/design/SheetCard';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { useCategoriesStore } from '@/store/categoriesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { resolveCategories } from '@/utils/categoryRegistry';
import { applyRulesToAll, ruleImpact, normText, storeMatchOf } from '@/utils/categoryRules';
import type { CategoryRule, RuleField, RuleKind } from '@/types/categoryRules';
import { haptic } from '@/utils/haptics';
import { nWydatkow } from '@/utils/plural';

// Reguły kategoryzacji (2026-11-14): "jeśli sklep/opis albo pozycja zawiera X →
// kategoria Y". Działają przy każdym nowym wydatku i — przy dodaniu reguły — od razu
// uzupełniają historię. Tylko puste kategorie; ręcznie ustawione zostają.
// 2026-12-12 (user: „rozbuduj kreator — podział na zmienne, stałe, jedzenie”): krok 1 Gdy (sklep/pozycja + tekst,
// podgląd pasujących nazw albo podpowiedzi sklepów bez kategorii), krok 2 grupa → kategoria; lista wg grup.
// Reguła „przelew własny” (2026-11-18) — nie kategoria, tylko oznaczenie (fvOverride 'transfer').
const OWN_CAT = { tag: 'transfer', label: 'Przelew własny', color: '#9CA3AF' };

type Group = 'var' | 'fixed' | 'food' | 'own';
const GROUP_LABEL: Record<Group, string> = { var: 'Zmienne', fixed: 'Stałe', food: 'Jedzenie', own: 'Przelew własny' };
const GROUP_COLOR: Record<Group, string> = { var: '#60A5FA', fixed: '#F59E0B', food: '#34D399', own: '#9CA3AF' };
const GROUPS_FOR: Record<RuleField, Group[]> = { store: ['var', 'fixed', 'food', 'own'], item: ['food', 'var'] };

export default function CategoryRulesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const rules = useCategoryRulesStore((st) => st.rules);
  const prefs = useCategoriesStore((st) => st.prefs);
  const expenses = useExpensesStore((st) => st.expenses);
  const [field, setField] = useState<RuleField>('store');
  const [match, setMatch] = useState('');
  const [group, setGroup] = useState<Group>('var');
  const [target, setTarget] = useState<{ kind: RuleKind; tag: string } | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => { if (visible) { setMatch(''); setTarget(null); setInfo(null); setField('store'); setGroup('var'); } }, [visible]);

  const cats = useMemo(() => ({
    food: resolveCategories(prefs, 'food').filter((c) => !c.hidden),
    var: resolveCategories(prefs, 'var').filter((c) => !c.hidden),
    fixed: resolveCategories(prefs, 'fixed').filter((c) => !c.hidden),
  }), [prefs]);
  const labelOf = (r: Pick<CategoryRule, 'kind' | 'tag'>) =>
    r.kind === 'own' ? OWN_CAT : cats[r.kind].find((c) => c.tag === r.tag) ?? { label: r.tag, color: colors.text.muted };

  const draft: CategoryRule | null = match.trim().length >= 2 && target
    ? { id: 'draft', field, match: match.trim(), kind: target.kind, tag: target.tag, createdAt: '', updatedAt: '' } : null;
  const impact = useMemo(() => (draft ? ruleImpact(expenses, draft) : 0), [expenses, draft?.field, draft?.match, draft?.kind, draft?.tag]);

  // Podgląd na żywo: jakie nazwy z historii zawierają wpisany tekst (do 3 różnych) i ile ich jest.
  const preview = useMemo(() => {
    const q = normText(match);
    if (q.length < 2) return null;
    const names = new Map<string, number>();
    for (const e of expenses) {
      const list = field === 'store' ? [e.storeName || e.note || ''] : (e.receiptItems ?? []).map((it) => it.name);
      for (const n of list) if (n && normText(n).includes(q)) names.set(n.trim(), (names.get(n.trim()) ?? 0) + 1);
    }
    const total = [...names.values()].reduce((a, b) => a + b, 0);
    return { total, top: [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n) };
  }, [expenses, match, field]);

  // Podpowiedzi, gdy pole puste: najczęstsze sklepy bez kategorii i bez reguły.
  const suggestions = useMemo(() => {
    if (field !== 'store') return [];
    const ruled = rules.filter((r) => r.field === 'store').map((r) => normText(r.match));
    const counts = new Map<string, number>();
    for (const e of expenses) {
      if (e.type !== 'expense' || e.expenseCategory || e.fvOverride || e.receiptItems?.length) continue;
      const m = storeMatchOf(e);
      if (m.length < 3 || ruled.some((r) => normText(m).includes(r))) continue;
      counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    return [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [expenses, rules, field]);

  const addRule = () => {
    if (!draft) return;
    haptic.success();
    const rule = useCategoryRulesStore.getState().add({ field, match: draft.match, kind: draft.kind, tag: draft.tag });
    const { expenses: next, changed } = applyRulesToAll(useExpensesStore.getState().expenses, [rule], new Date().toISOString());
    if (changed) useExpensesStore.setState({ expenses: next });
    setInfo(changed ? `Dodano „${rule.match}” · uzupełniono ${nWydatkow(changed)}.` : `Dodano „${rule.match}” · zadziała przy kolejnych wydatkach.`);
    setMatch(''); setTarget(null);
  };

  const pickField = (f: RuleField) => {
    haptic.tap(); setField(f); setTarget(null);
    setGroup(GROUPS_FOR[f][0]);
  };
  const pickGroup = (g: Group) => {
    haptic.tap(); setGroup(g);
    setTarget(g === 'own' ? { kind: 'own', tag: OWN_CAT.tag } : null);
  };

  const groupCats = group === 'own' ? [] : cats[group];
  const tc = target ? labelOf(target) : null;
  const sorted = useMemo(() => [...rules].sort((a, b) => a.match.localeCompare(b.match)), [rules]);
  const byGroup = (['var', 'fixed', 'food', 'own'] as Group[]).map((g) => ({ g, list: sorted.filter((r) => r.kind === g) })).filter((x) => x.list.length > 0);

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92} header={<Text style={s.title}>Reguły kategorii</Text>}>
      <Text style={s.intro}>Gdy nazwa zawiera tekst, appka sama przypisze kategorię. Twoje ręczne wybory zawsze wygrywają.</Text>

      <SheetCard title="Nowa reguła">
        <Text style={s.step}>1 · Gdy</Text>
        <View style={s.seg}>
          {([['store', 'Sklep / opis'], ['item', 'Pozycja paragonu']] as const).map(([k, label]) => (
            <TouchableOpacity key={k} style={[s.segItem, field === k && s.segOn]} onPress={() => pickField(k)}>
              <Text style={[s.segLabel, field === k && s.segLabelOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={s.inputWrap}>
          <Search size={15} color={colors.text.muted} />
          <TextInput value={match} onChangeText={(t) => { setMatch(t); setInfo(null); }} style={s.input} autoCapitalize="none"
            placeholder={field === 'store' ? 'zawiera… np. orlen, pge, rossmann' : 'zawiera… np. kabel, czekolada'} placeholderTextColor={colors.text.muted} />
          {match ? <TouchableOpacity hitSlop={8} onPress={() => setMatch('')} accessibilityLabel="Wyczyść"><X size={15} color={colors.text.muted} /></TouchableOpacity> : null}
        </View>
        {preview ? (
          <Text style={s.preview} numberOfLines={2}>
            {preview.total === 0 ? 'Nic w historii jeszcze nie pasuje — zadziała na nowych.'
              : `Pasuje ${preview.total}× · ${preview.top.join(', ')}`}
          </Text>
        ) : suggestions.length > 0 ? (
          <>
            <Text style={s.hint}>Często bez kategorii — stuknij, żeby wpisać</Text>
            <View style={s.wrap}>
              {suggestions.map(([m, n]) => (
                <TouchableOpacity key={m} style={s.sugg} onPress={() => { haptic.tap(); setMatch(m); }}>
                  <Text style={s.suggTxt}>{m}</Text><Text style={s.suggN}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}

        <Text style={[s.step, { marginTop: spacing[4] }]}>2 · Przypisz do</Text>
        <View style={s.groups}>
          {GROUPS_FOR[field].map((g) => {
            const on = group === g;
            return (
              <TouchableOpacity key={g} style={[s.groupBtn, on && { borderColor: GROUP_COLOR[g], backgroundColor: GROUP_COLOR[g] + '1F' }]} onPress={() => pickGroup(g)}>
                <View style={[s.groupDot, { backgroundColor: GROUP_COLOR[g] }]} />
                <Text style={[s.groupTxt, on && s.groupTxtOn]}>{GROUP_LABEL[g]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {group === 'own' ? (
          <Text style={s.hint}>Przelew między Twoimi kontami — nie liczy się do wydatków ani przychodów.</Text>
        ) : (
          <View style={[s.wrap, { marginTop: spacing[2] }]}>
            {groupCats.map((c) => {
              const on = target?.kind === group && target.tag === c.tag;
              return (
                <TouchableOpacity key={c.tag} style={[s.chip, on && { borderColor: c.color, backgroundColor: c.color + '22' }]} onPress={() => { haptic.tap(); setTarget(on ? null : { kind: group, tag: c.tag }); }}>
                  <View style={[s.dot, { backgroundColor: c.color }]} />
                  <Text style={[s.chipLabel, on && s.chipLabelOn]}>{c.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {field === 'store' && (group === 'fixed' || group === 'food') && (
          <Text style={s.hint}>Dla wydatków bez paragonu z pozycjami — paragon ma własny podział.</Text>
        )}

        {draft && tc ? (
          <View style={s.summary}>
            <Text style={s.sumMatch} numberOfLines={1}>„{draft.match}”</Text>
            <ArrowRight size={14} color={colors.text.muted} />
            <View style={[s.dot, { backgroundColor: tc.color }]} />
            <Text style={s.sumTarget} numberOfLines={1}>{draft.kind === 'own' ? tc.label : `${GROUP_LABEL[draft.kind as Group]} · ${tc.label}`}</Text>
          </View>
        ) : null}
        <TouchableOpacity style={[s.addBtn, !draft && s.addOff]} disabled={!draft} onPress={addRule}>
          <Plus size={15} color={colors.bg.primary} />
          <Text style={s.addLabel}>{!draft ? (match.trim().length < 2 ? 'Wpisz tekst' : 'Wybierz kategorię') : impact > 0 ? `Dodaj · uzupełni ${impact}` : 'Dodaj regułę'}</Text>
        </TouchableOpacity>
        {info && <Text style={s.info}>{info}</Text>}
      </SheetCard>

      <SheetCard title={`Twoje reguły · ${rules.length}`}>
        {rules.length === 0 ? <Text style={s.empty}>Brak — dodaj pierwszą wyżej.</Text> : byGroup.map(({ g, list }) => (
          <View key={g} style={s.ruleGroup}>
            <View style={s.ruleHead}>
              <View style={[s.groupDot, { backgroundColor: GROUP_COLOR[g] }]} />
              <Text style={s.ruleHeadTxt}>{GROUP_LABEL[g]}</Text>
              <Text style={s.ruleHeadN}>{list.length}</Text>
            </View>
            {list.map((r, i) => {
              const c = labelOf(r);
              return (
                <View key={r.id} style={[s.row, i === list.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.match} numberOfLines={1}>„{r.match}”</Text>
                    <Text style={s.field}>{r.field === 'store' ? 'sklep / opis' : 'pozycja paragonu'}</Text>
                  </View>
                  {g !== 'own' && (
                    <View style={[s.pill, { backgroundColor: c.color + '1F' }]}>
                      <View style={[s.dot, { backgroundColor: c.color }]} />
                      <Text style={s.pillTxt} numberOfLines={1}>{c.label}</Text>
                    </View>
                  )}
                  <TouchableOpacity style={s.del} hitSlop={8} accessibilityLabel="Usuń regułę" onPress={() => { haptic.tap(); removeWithUndo(useCategoryRulesStore, 'rules', r, `Usunięto regułę „${r.match}”`); }}>
                    <Trash2 size={14} color={colors.text.muted} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        ))}
        {rules.length > 0 && <Text style={s.note}>Usunięcie reguły nie zmienia już uzupełnionych wydatków.</Text>}
      </SheetCard>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  intro: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18 },
  step: { fontSize: 10.5, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  seg: { flexDirection: 'row', borderRadius: radius.md, backgroundColor: c.ui.in, padding: 3, marginBottom: spacing[2] },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md - 3 },
  segOn: { backgroundColor: c.text.bright },
  segLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  segLabelOn: { color: c.bg.primary },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.md, backgroundColor: c.ui.in, paddingHorizontal: spacing[3] },
  input: { flex: 1, minWidth: 0, paddingVertical: 10, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  preview: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 8, lineHeight: 16 },
  hint: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 8, lineHeight: 15 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  sugg: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  suggTxt: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  suggN: { fontSize: 10, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  groupBtn: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 9, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  groupDot: { width: 8, height: 8, borderRadius: 4 },
  groupTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  groupTxtOn: { color: c.text.primary },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default },
  chipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.text.primary },
  dot: { width: 9, height: 9, borderRadius: 5 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[4], paddingHorizontal: spacing[3], paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in },
  sumMatch: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  sumTarget: { flexShrink: 1, fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: spacing[2], paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.text.bright },
  addOff: { opacity: 0.35 },
  addLabel: { fontSize: 12.5, fontFamily: 'Inter_900Black', color: c.bg.primary },
  info: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.accent.green, marginTop: spacing[2], textAlign: 'center' },
  empty: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  ruleGroup: { marginBottom: spacing[3] },
  ruleHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  ruleHeadTxt: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  ruleHeadN: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.ui.line },
  field: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  match: { fontSize: 13.5, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '48%', paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full },
  pillTxt: { flexShrink: 1, fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  del: { padding: 4 },
  note: { fontSize: 10.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: spacing[1] },
}));
