import { goBack } from '@/services/nav';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Plus, Search, Zap } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useBankQueue } from '@/store/bankQueueStore';
import { loadMerchantMemory, type MerchantMemory } from '@/utils/merchantMemory';
import MerchantTemplateSheet, { type TemplateTarget } from '@/components/finances/MerchantTemplateSheet';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { useWorkStore } from '@/store/workStore';
import PayEmployerSheet from '@/components/work/PayEmployerSheet';
import { assignPaySender, paySenderEmployer } from '@/services/paySender';
import { senderKey } from '@/utils/etat';

// Szablony płatności (2026-12-08, user: „w ustawieniach finanse szablony — tworzyć szablony i żebym mógł
// wybrać z wcześniej złapanych powiadomień”). Szablon = sklep na automacie w merchantMemory (ten sam co
// „Stwórz szablon” w Historii/Przeglądzie, `MerchantTemplateSheet`): kolejna płatność z tym sklepem
// księguje się sama z tymi tagami. „Nowy szablon” = wybór sklepu ze złapanych powiadomień (historia
// banku, bez już-szablonów) albo wpisanie nazwy ręcznie (klucz = pierwsze słowo, jak w parserze).
const keyOf = (store: string) => (store.trim().split(/\s+/)[0] ?? '').toLowerCase();

export default function BankTemplates() {
  const s = makeS();
  const history = useBankQueue((st) => st.history);
  const [mem, setMem] = useState<MerchantMemory>({});
  const reloadMem = useCallback(() => { loadMerchantMemory().then(setMem).catch(() => {}); }, []);
  useEffect(() => { reloadMem(); }, [reloadMem]);
  const [target, setTarget] = useState<TemplateTarget | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [q, setQ] = useState('');

  const templates = useMemo(
    () => Object.entries(mem).filter(([, v]) => v.auto).map(([k, v]) => ({ key: k, name: v.name || k, tags: v.tags ?? [] }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pl')),
    [mem],
  );

  // Złapane sklepy: jeden wiersz na storeKey (najnowsza nazwa/kwota/tagi), bez przychodów i już-szablonów.
  const captured = useMemo(() => {
    // 2026-12-08 (user: „pokazują się tylko niektóre”): też przychody (przelewy przychodzące) — dla nich
    // szablon = wypłata z wybranej pracy (`PayEmployerSheet`), klucz = nadawca (`senderKey`).
    type Cap = { key: string; store: string; tags: string[]; count: number; last: number; amount: number; currency: string; income: boolean };
    const by = new Map<string, Cap>();
    for (const h of history) {
      const income = h.direction === 'in';
      const key = income ? `in:${senderKey({ note: h.store })}` : h.storeKey;
      if (!key || key === 'in:' || (!income && mem[h.storeKey]?.auto)) continue;
      const cur = by.get(key);
      if (cur) { cur.count++; if (h.at > cur.last) Object.assign(cur, { store: h.store, tags: h.tags, last: h.at, amount: h.amount, currency: h.currency }); }
      else by.set(key, { key, store: h.store, tags: h.tags, count: 1, last: h.at, amount: h.amount, currency: h.currency, income });
    }
    const needle = q.trim().toLowerCase();
    return [...by.values()]
      .filter((x) => !needle || x.store.toLowerCase().includes(needle))
      .sort((a, b) => b.count - a.count || b.last - a.last);
  }, [history, mem, q]);

  const employers = useWorkStore((st) => st.employers);
  const payTemplates = useMemo(
    () => employers.flatMap((e) => (e.paySenders ?? []).map((k) => ({ key: k, emp: e }))),
    [employers],
  );
  const [paySender, setPaySender] = useState<string | null>(null);
  const manualKey = keyOf(q);
  const pick = (t: TemplateTarget) => { haptic.tap(); setPickOpen(false); setQ(''); setTarget(t); };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.backBtn} hitSlop={8}>
          <ChevronLeft size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={s.title}>Szablony płatności</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={s.lead}>Płatność ze sklepu z szablonem księguje się sama, z jego tagami. Przelew przychodzący z szablonem = wypłata wybranej pracy.</Text>

        <TouchableOpacity style={s.newBtn} activeOpacity={0.85} onPress={() => { haptic.tap(); setPickOpen(true); }}>
          <Plus size={16} color={colors.bg.primary} />
          <Text style={s.newTxt}>Nowy szablon</Text>
        </TouchableOpacity>

        <View style={s.card}>
          <View style={s.cardHead}>
            <Zap size={15} color={colors.accent.green} />
            <Text style={s.cardTitle}>Twoje szablony</Text>
            <Text style={s.count}>{templates.length || 'brak'}</Text>
          </View>
          {templates.length === 0 && <Text style={s.muted}>Jeszcze żadnego — stuknij „Nowy szablon”.</Text>}
          {templates.map((t) => (
            <TouchableOpacity key={t.key} style={s.row} activeOpacity={0.7}
              onPress={() => { haptic.tap(); setTarget({ storeKey: t.key, store: t.name, tags: t.tags, existing: true }); }}>
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{t.name}</Text>
                <Text style={s.sub} numberOfLines={1}>{t.tags.length ? t.tags.join(', ') : 'bez tagów'}</Text>
              </View>
              <ChevronRight size={16} color={colors.text.muted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Szablony wypłat = nadawcy przypisani do prac (`Employer.paySenders`). */}
        <View style={s.card}>
          <View style={s.cardHead}>
            <Zap size={15} color={colors.accent.green} />
            <Text style={s.cardTitle}>Wypłaty (przelewy od)</Text>
            <Text style={s.count}>{payTemplates.length || 'brak'}</Text>
          </View>
          {payTemplates.length === 0 && <Text style={s.muted}>„Nowy szablon” → wybierz przelew przychodzący → praca.</Text>}
          {payTemplates.map((t) => (
            <TouchableOpacity key={`${t.emp.id}_${t.key}`} style={s.row} activeOpacity={0.7} onPress={() => { haptic.tap(); setPaySender(t.key); }}>
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{t.key.toUpperCase()}</Text>
                <Text style={s.sub} numberOfLines={1}>wypłata · {t.emp.name}{t.emp.endDate ? ' (była)' : ''}</Text>
              </View>
              <ChevronRight size={16} color={colors.text.muted} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <AppBottomSheet visible={pickOpen} onClose={() => { setPickOpen(false); setQ(''); }} maxHeightRatio={0.85}>
        <Text style={s.sheetTitle}>Nowy szablon</Text>
        <Text style={s.muted}>Wybierz ze złapanych powiadomień (płatności i przelewy przychodzące) albo wpisz nazwę sklepu.</Text>
        <View style={s.searchRow}>
          <Search size={15} color={colors.text.muted} />
          <TextInput value={q} onChangeText={setQ} style={s.searchInput} placeholder="szukaj albo wpisz nazwę sklepu" placeholderTextColor={colors.text.muted} />
        </View>
        {!!manualKey && !captured.some((c) => c.key === manualKey) && (
          <TouchableOpacity style={s.row} activeOpacity={0.7}
            onPress={() => pick({ storeKey: manualKey, store: q.trim(), tags: mem[manualKey]?.tags ?? [], existing: !!mem[manualKey]?.auto })}>
            <Plus size={15} color={colors.accent.green} />
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>„{q.trim()}”</Text>
              <Text style={s.sub}>{mem[manualKey]?.auto ? 'już jest szablonem — edytuj' : 'nowy sklep, wpisany ręcznie'}</Text>
            </View>
          </TouchableOpacity>
        )}
        {captured.map((c) => (
          <TouchableOpacity key={c.key} style={s.row} activeOpacity={0.7}
            onPress={() => (c.income ? (haptic.tap(), setPickOpen(false), setQ(''), setPaySender(c.store)) : pick({ storeKey: c.key, store: c.store, tags: c.tags }))}>
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>{c.store}</Text>
              <Text style={s.sub} numberOfLines={1}>
                {c.income ? (() => { const id = paySenderEmployer(c.store); const e = employers.find((x) => x.id === id); return e ? `wypłata · ${e.name} · ` : 'przychód · '; })() : ''}{c.count}× · ostatnio {c.currency === 'PLN' ? zl(c.amount) : `${c.amount} ${c.currency}`}{c.tags.length ? ` · ${c.tags.join(', ')}` : ''}
              </Text>
            </View>
            <ChevronRight size={16} color={colors.text.muted} />
          </TouchableOpacity>
        ))}
        {captured.length === 0 && !manualKey && (
          <Text style={[s.muted, { marginTop: spacing[3] }]}>
            {history.length ? 'Wszystkie złapane sklepy mają już szablon.' : 'Nic jeszcze nie złapano — wpisz nazwę sklepu wyżej.'}
          </Text>
        )}
      </AppBottomSheet>

      <PayEmployerSheet sender={paySender} current={paySender ? paySenderEmployer(paySender) : null}
        onPick={(id) => paySender && assignPaySender(paySender, id)} onClose={() => setPaySender(null)} />
      <MerchantTemplateSheet target={target} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); reloadMem(); }} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  scroll: { padding: spacing[4], paddingTop: spacing[2], gap: spacing[3] },
  lead: { fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.text.muted },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.lg, paddingVertical: 12 },
  newTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], gap: spacing[2] },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  cardTitle: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary },
  count: { marginLeft: 'auto', fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  muted: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_500Medium', color: c.text.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[2] + 2, borderTopWidth: 1, borderTopColor: c.border.default },
  name: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, marginBottom: 4 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], marginVertical: spacing[3] },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10, fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
