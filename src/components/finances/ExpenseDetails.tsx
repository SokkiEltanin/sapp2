import { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { X, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_META } from '@/utils/expenseCategory';
import { FOOD_SUBCATS, FOOD_SUBCAT_META } from '@/utils/food';
import { categoryHabits, suggestCategories } from '@/utils/categorySuggest';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { haptic } from '@/utils/haptics';
import type { PaymentMethod, FvOverride } from '@/types/finances';

import { makeS } from './addExpenseStyles';
import { Pill, FV_CHOICES, PAYMENT_CHOICES, PAYMENT_LABEL, type Panel } from './addExpenseParts';
import PayerPicker from './PayerPicker';
import LinkPanel from './LinkPanel';
import { usePeopleStore } from '@/store/peopleStore';
import { payerLabel, isOthersMoney } from '@/utils/payer';

// Szczegóły wydatku: rząd pigułek + JEDEN otwarty panel pod spodem (wydzielone z AddExpenseModal,
// 2026-11-25, bez zmian działania). Stan trzyma formularz — tu tylko widok i przełączniki.
/** Cały wydatek na jedzenie to najczęściej jedzenie na mieście i gotowe dania, więc one pierwsze. */
const FOOD_ORDER = () => { const meal = (f: { tag: string }) => f.tag === 'fast food' || f.tag === 'dania gotowe'; return [...FOOD_SUBCATS.filter(meal), ...FOOD_SUBCATS.filter((f) => !meal(f))]; };

export type ExpenseDetailsProps = {
  visible: boolean;
  type: 'expense' | 'income';
  own: boolean;
  panel: Panel | null;
  setPanel: (p: Panel | null) => void;
  togglePanel: (p: Panel) => void;
  fvChoice: FvOverride | 'auto';
  setFvChoice: (v: FvOverride | 'auto') => void;
  autoGroup: string; // co wybrał automat: Stałe / Jedzenie / Zmienne
  foodWhole: boolean;
  foodSubcat: string | undefined;
  setFoodSubcat: (v: string | undefined) => void;
  mealGuess: string | null | undefined;
  expenseCategory: string | undefined;
  setExpenseCategory: (v: string | undefined) => void;
  tags: string[];
  removeTag: (t: string) => void;
  description: string;
  setDescription: (v: string) => void;
  // Zwrot pod wydatek (2026-12-20): tekst pigułki (null = bez pigułki) + panel wyboru (LinkPanel).
  linkPill: string | null;
  linkSet: boolean;
  linkSelf: { id?: string; type: 'expense' | 'income'; date: string };
  linkIds: string[];
  toggleLink: (id: string) => void;
  storeName: string;
  payer: string;
  setPayer: (v: string) => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (v: PaymentMethod) => void;
  ruleMatch: string;
  ruleSaved: string | null;
  setRuleSaved: (v: string | null) => void;
  tagInput: string;
  setTagInput: (v: string) => void;
  addTag: () => void;
  tagSuggestions: string[];
  addSuggestedTag: (t: string) => void;
  /** Gwarancja i zwrot tego zakupu (2027-01-01); brak = nie dotyczy (jedzenie, paliwo, nowy wpis). */
  warranty?: { text: string; set: boolean; open: () => void };
};

export default function ExpenseDetails(p: ExpenseDetailsProps) {
  const s = makeS();
  const people = usePeopleStore((st) => st.people);
  const { autoGroup, type, own, panel, setPanel, togglePanel, fvChoice, setFvChoice, foodWhole, foodSubcat, setFoodSubcat, mealGuess, expenseCategory, setExpenseCategory, tags, removeTag, description, setDescription, linkPill, linkSet, linkSelf, linkIds, toggleLink, storeName, payer, setPayer, paymentMethod, setPaymentMethod, ruleMatch, ruleSaved, setRuleSaved, tagInput, setTagInput, addTag, tagSuggestions, addSuggestedTag } = p;
  const spend = type === 'expense' && !own;
  const [more, setMore] = useState(false);
  const all = !spend || more; // przychód i przelew własny mają tylko 2–3 pigułki
  const [quick, setQuick] = useState(false); // kategoria wybrana z podpowiedzi → od razu pod spodem „Zawsze tak dla…”
  useEffect(() => { if (p.visible) { setMore(false); setQuick(false); } }, [p.visible]);
  const catPanel: Panel = foodWhole ? 'food' : 'cat';
  const chosen = foodWhole ? foodSubcat : expenseCategory;
  const expenses = useExpensesStore((st) => st.expenses);
  const habits = useMemo(() => categoryHabits(expenses, (e) => (foodWhole ? e.foodSubcat : e.expenseCategory)), [expenses, foodWhole]);
  const version = useCategoriesVersion();
  const hints = useMemo(() => suggestCategories(habits, storeName, (foodWhole ? FOOD_ORDER() : EXPENSE_CATEGORIES).map((x) => x.tag), chosen), [habits, storeName, foodWhole, chosen, version]);
  const ruleChip = expenseCategory && ruleMatch.length >= 2 ? (
    <TouchableOpacity
      style={[s.chip, s.ruleChip, ruleSaved === `${ruleMatch}|${expenseCategory}` && s.chipActive]}
      onPress={() => { haptic.tap();
        useCategoryRulesStore.getState().add({ field: 'store', match: ruleMatch, kind: 'var', tag: expenseCategory });
        setRuleSaved(`${ruleMatch}|${expenseCategory}`);
      }}
      activeOpacity={0.7}
    >
      <Text style={[s.chipLabel, ruleSaved === `${ruleMatch}|${expenseCategory}` && s.chipLabelActive]}>
        {ruleSaved === `${ruleMatch}|${expenseCategory}` ? `Zapamiętane: „${ruleMatch}” → ${EXPENSE_CATEGORY_META[expenseCategory]?.label ?? expenseCategory}` : `Zawsze tak dla „${ruleMatch}”`}
      </Text>
    </TouchableOpacity>
  ) : null;
  return (
    <>
      {/* Kategoria we własnym wierszu (2026-12-29): podpowiedzi na jedno stuknięcie, „Wszystkie” otwiera pełną listę. */}
      {spend && (
        <View style={s.catBox}>
          <Text style={s.label}>{foodWhole ? 'Rodzaj jedzenia' : 'Kategoria'}</Text>
          <View style={s.catRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.catScroll} contentContainerStyle={s.catChips}>
              {foodWhole && !foodSubcat && mealGuess && (
                <View style={[s.chip, s.catChip, s.chipActive]}><Text style={[s.chipLabel, s.chipLabelActive]}>{FOOD_SUBCAT_META[mealGuess]?.label} (auto)</Text></View>
              )}
              {hints.filter((t) => foodSubcat || t !== mealGuess).map((t) => {
                const on = t === chosen, meta = foodWhole ? FOOD_SUBCAT_META[t] : EXPENSE_CATEGORY_META[t];
                return (
                  <TouchableOpacity key={t} style={[s.chip, s.catChip, on && { backgroundColor: meta?.color, borderColor: meta?.color }]} activeOpacity={0.7} accessibilityState={{ selected: on }}
                    onPress={() => { haptic.tap(); if (foodWhole) setFoodSubcat(on ? undefined : t); else { setExpenseCategory(on ? undefined : t); setQuick(!on); } }}>
                    <Text style={[s.chipLabel, on && s.chipLabelActive]}>{meta?.label ?? t}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <Pill value="Wszystkie" on={panel === catPanel} onPress={() => togglePanel(catPanel)} />
          </View>
          {quick && panel !== 'cat' && !foodWhole && ruleChip}
        </View>
      )}

      {panel === 'food' && foodWhole && (
        <View style={[s.panel, s.chips]}>
          <TouchableOpacity style={[s.chip, !foodSubcat && s.chipActive]} onPress={() => { haptic.select(); setFoodSubcat(undefined); setPanel(null); }} activeOpacity={0.7}>
            <Text style={[s.chipLabel, !foodSubcat && s.chipLabelActive]}>{mealGuess ? 'Auto' : 'Inne'}</Text>
          </TouchableOpacity>
          {FOOD_ORDER().map((opt) => (
            <TouchableOpacity key={opt.tag} style={[s.chip, foodSubcat === opt.tag && { backgroundColor: opt.color }]} onPress={() => { haptic.tap(); setFoodSubcat(opt.tag); setPanel(null); }} activeOpacity={0.7}>
              <Text style={[s.chipLabel, foodSubcat === opt.tag && s.chipLabelActive]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {panel === 'cat' && type === 'expense' && !own && !foodWhole && (
        <View style={s.panel}>
          <View style={s.chips}>
            <TouchableOpacity style={[s.chip, !expenseCategory && s.chipActive]} onPress={() => { haptic.select(); setExpenseCategory(undefined); }} activeOpacity={0.7}>
              <Text style={[s.chipLabel, !expenseCategory && s.chipLabelActive]}>Brak</Text>
            </TouchableOpacity>
            {EXPENSE_CATEGORIES.map((opt) => (
              <TouchableOpacity key={opt.tag} style={[s.chip, expenseCategory === opt.tag && { backgroundColor: opt.color }]} onPress={() => { haptic.tap(); setExpenseCategory(opt.tag); }} activeOpacity={0.7}>
                <Text style={[s.chipLabel, expenseCategory === opt.tag && s.chipLabelActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {/* Reguła jednym tapem (2026-11-14): następne wydatki z tego sklepu dostaną
              tę kategorię same (utils/categoryRules.ts, Ustawienia → Reguły kategorii). */}
          {ruleChip}
        </View>
      )}

      {/* Reszta jako pigułki + JEDEN otwarty panel pod spodem (2026-11-23). Rzadsze są pod „Więcej”, ale wypełnione
          stoją na wierzchu, żeby było widać, co jest wpisane. */}
      <View style={s.pills}>
        {spend && (
          <Pill value={`${payerLabel(payer, people)} · ${PAYMENT_LABEL[paymentMethod]}`} set={payer !== 'me' || paymentMethod !== 'card'} on={panel === 'paid'} onPress={() => togglePanel('paid')} />
        )}
        {spend && (all || fvChoice !== 'auto') && (
          <Pill label="Grupa" value={fvChoice === 'auto' ? `${autoGroup} (auto)` : FV_CHOICES.find((o) => o.key === fvChoice)?.label ?? 'Auto'} set={fvChoice !== 'auto'} on={panel === 'fv'} onPress={() => togglePanel('fv')} />
        )}
        {linkPill && (all || linkSet) && <Pill value={linkPill} set={linkSet} on={panel === 'link'} onPress={() => togglePanel('link')} />}
        {/* Opis (2026-12-20, osobne pole `description` — `note` bywa surową nazwą z banku). */}
        {(all || !!description.trim()) && <Pill value={description.trim() ? `„${description.trim().replace(/\s+/g, ' ')}”` : '+ opis'} set={!!description.trim()} on={panel === 'note'} onPress={() => togglePanel('note')} />}
        {tags.map((t) => (
          <TouchableOpacity key={t} style={s.tagRemoveChip} onPress={() => { haptic.tap(); removeTag(t); }} activeOpacity={0.7} accessibilityLabel={`Usuń tag ${t}`}>
            <Text style={s.tagRemoveLabel}>{t}</Text>
            <X size={10} color={colors.bg.primary} />
          </TouchableOpacity>
        ))}
        {p.warranty && (all || p.warranty.set) && <Pill value={p.warranty.text} set={p.warranty.set} on={false} onPress={p.warranty.open} />}
        {all && <Pill value="+ tag" on={panel === 'tags'} onPress={() => togglePanel('tags')} />}
        {spend && (
          <Pill value={more ? 'Mniej' : 'Więcej'} onPress={() => { if (more && (panel === 'fv' || panel === 'link' || panel === 'note' || panel === 'tags')) setPanel(null); setMore(!more); }} />
        )}
      </View>

      {panel === 'fv' && (
        <View style={[s.panel, s.chips]}>
          {FV_CHOICES.map((opt) => (
            <TouchableOpacity key={opt.key} style={[s.chip, fvChoice === opt.key && s.chipActive]} onPress={() => { haptic.select(); setFvChoice(opt.key); setPanel(null); }} activeOpacity={0.7}>
              <Text style={[s.chipLabel, fvChoice === opt.key && s.chipLabelActive]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {panel === 'paid' && type === 'expense' && !own && (
        <View style={s.panel}>
          <Text style={s.subLabel}>Czym</Text>
          <View style={s.chips}>
            {PAYMENT_CHOICES.map((opt) => (
              <TouchableOpacity key={opt.key} style={[s.chip, paymentMethod === opt.key && s.chipActive]} onPress={() => { haptic.select(); setPaymentMethod(opt.key); }} activeOpacity={0.7}>
                <Text style={[s.chipLabel, paymentMethod === opt.key && s.chipLabelActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[s.subLabel, s.subLabelGap]}>Kto płacił</Text>
          {/* + Podarowane i własne osoby (2026-11-29) — nie liczą się do moich wydatków ani salda */}
          <PayerPicker value={payer} onChange={setPayer} />
          {isOthersMoney({ payer }) && <Text style={s.payerHint}>Zostaje w historii, ale nie liczy się do Twoich wydatków ani salda.</Text>}
        </View>
      )}

      {panel === 'note' && (
        <View style={s.panel}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Kto, co, jak — opcjonalnie"
            placeholderTextColor={colors.text.muted}
            style={[s.textInput, s.descInput]}
            autoFocus
            multiline
          />
        </View>
      )}

      {panel === 'link' && linkPill && (
        <View style={s.panel}>
          <LinkPanel self={linkSelf} selected={linkIds} onToggle={toggleLink} />
        </View>
      )}

      {panel === 'tags' && (
        <View style={s.panel}>
          <View style={s.tagInputRow}>
            <TextInput
              value={tagInput}
              onChangeText={setTagInput}
              placeholder="np. Wakacje, Prezent…"
              placeholderTextColor={colors.text.muted}
              style={s.tagInputField}
              onSubmitEditing={addTag}
              returnKeyType="done"
              autoFocus
            />
            <TouchableOpacity style={s.tagAddBtn} onPress={() => { haptic.tap(); addTag(); }} activeOpacity={0.7} accessibilityLabel="Dodaj tag">
              <Plus size={14} color={colors.bg.primary} />
            </TouchableOpacity>
          </View>
          {tagSuggestions.length > 0 && (
            <View style={s.chips}>
              {tagSuggestions.map((t) => (
                <TouchableOpacity key={t} style={s.chip} onPress={() => { haptic.tap(); addSuggestedTag(t); }} activeOpacity={0.7}>
                  <Text style={s.chipLabel}>+ {t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}
    </>
  );
}
