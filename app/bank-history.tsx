import { goBack } from '@/services/nav';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { filterBankHistory, BANK_HIST_STATUSES, type BankHistStatus } from '@/utils/bankHistoryFilter';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ChevronLeft, Undo2, BookmarkPlus, Trash2, Landmark, AlertTriangle, Zap, ChevronRight, Search, MessageSquareText, Copy } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import EmptyState from '@/components/design/EmptyState';
import { isLight } from '@/theme/mode';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useBankQueue, type BankIngestHistoryEntry } from '@/store/bankQueueStore';
import { undoBankHistoryEntry } from '@/services/bankCommit';
import { loadMerchantMemory, merchantFor, type MerchantMemory } from '@/utils/merchantMemory';
import MerchantTemplateSheet, { type TemplateTarget } from '@/components/finances/MerchantTemplateSheet';
import { haptic } from '@/utils/haptics';
import { money } from '@/utils/money';
import { DATE_LOCALE } from '@/i18n';

const WARN = isLight ? '#B45309' : '#FBBF24'; // żółty na białym nieczytelny

// Ekran "Historia" (2026-11-01, user: "mam nadzieję że zrobiłeś w zatwierdzeniu
// historię żebym mógł cofnąć albo stworzyć szablon z wyłapanych") — `history` w
// bankQueueStore.ts już istniał (log do wglądu), ale NIGDZIE nie był wyświetlany;
// ten ekran to pierwszy realny konsument. Dwie akcje per wpis:
// - "Cofnij" (tylko gdy `expenseId` ustawione, patrz bankCommit.ts/undoBankHistoryEntry)
//   — usuwa dodany wydatek (albo tylko odpina `bankMatched`, jeśli wpis był scalony
//   z już istniejącym), oznacza wpis jako cofnięty (zostaje widoczny, wyszarzony).
// - "Stwórz szablon z tego" — identyczna akcja co w bank-review.tsx, tylko tutaj
//   działająca z pozycji PRZESZŁEJ (już zaksięgowanej), nie z aktywnej kolejki.
const curLabel = (cur?: string) => (!cur || cur === 'PLN') ? 'zł' : cur;

export default function BankHistory() {
  const s = makeS();
  const { history, updateHistoryEntry } = useBankQueue();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  // Treść powiadomienia (2026-12-17): rozwijana per pozycja, zamaskowana już przy złapaniu (bankMissed.ts maskNotif).
  const [openText, setOpenText] = useState<string | null>(null);
  // Szablony = sklepy na automacie w merchantMemory (patrz MerchantTemplateSheet).
  // Stan z PAMIĘCI, nie z lokalnego Seta sesji — po powrocie na ekran widać
  // które już są szablonami.
  const [mem, setMem] = useState<MerchantMemory>({});
  const reloadMem = useCallback(() => { loadMerchantMemory().then(setMem).catch(() => {}); }, []);
  useEffect(() => { reloadMem(); }, [reloadMem]);
  const [templateTarget, setTemplateTarget] = useState<TemplateTarget | null>(null);
  const templates = useMemo(
    () => Object.entries(mem).filter(([, v]) => v.auto).map(([k, v]) => ({ key: k, name: v.name || k, tags: v.tags ?? [] })),
    [mem],
  );

  const setBusy = (id: string, v: boolean) => setBusyIds((prev) => {
    const next = new Set(prev);
    if (v) next.add(id); else next.delete(id);
    return next;
  });

  const undo = async (h: BankIngestHistoryEntry) => {
    if (busyIds.has(h.id)) return;
    haptic.tap();
    setBusy(h.id, true);
    try {
      await undoBankHistoryEntry(h);
    } finally {
      setBusy(h.id, false);
    }
  };

  const openTemplate = (h: BankIngestHistoryEntry) => {
    haptic.tap();
    const info = merchantFor(h.storeKey, mem);
    setTemplateTarget({ storeKey: h.storeKey, store: h.store, tags: info?.auto ? info.tags : h.tags, existing: !!info?.auto });
  };

  const bankOn = useBankQueue((st) => st.enabled);
  const clearAll = () => { haptic.tap(); useBankQueue.getState().clearHistory(); };

  // Szukanie i filtr (2026-11-14).
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<BankHistStatus>('all');
  const rows = useMemo(() => filterBankHistory(history, q, status), [history, q, status]);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.backBtn} hitSlop={8}>
          <ChevronLeft size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={s.title}>Historia</Text>
        <TouchableOpacity onPress={clearAll} style={s.backBtn} hitSlop={8} disabled={history.length === 0} accessibilityLabel="Wyczyść historię">
          <Trash2 size={18} color={history.length === 0 ? colors.text.muted : colors.text.secondary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.tplCard}>
          {/* Zasada 10 (2026-11-13): objaśnienie w 1 linii, lista na wierzchu. */}
          <View style={s.tplHead}>
            <Zap size={15} color={colors.accent.green} />
            <Text style={s.tplTitle}>Szablony sklepów</Text>
            <Text style={s.tplCount}>{templates.length || 'brak'}</Text>
          </View>
          <Text style={s.tplSub} numberOfLines={1}>
            {templates.length ? 'Dodawane same, bez pytania, z tagami.' : 'Dodasz przyciskiem „Szablon” przy pozycji niżej.'}
          </Text>
          {templates.map((t) => (
            <TouchableOpacity
              key={t.key}
              style={s.tplRow}
              activeOpacity={0.7}
              onPress={() => { haptic.tap(); setTemplateTarget({ storeKey: t.key, store: t.name, tags: t.tags, existing: true }); }}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.tplName} numberOfLines={1}>{t.name}</Text>
                <Text style={s.tplTags} numberOfLines={1}>{t.tags.length ? t.tags.join(', ') : 'bez tagów'}</Text>
              </View>
              <ChevronRight size={16} color={colors.text.muted} />
            </TouchableOpacity>
          ))}
        </View>

        {history.length > 0 && (
          <View style={s.filterBox}>
            <View style={s.searchRow}>
              <Search size={14} color={colors.text.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder="Sklep, tag albo kwota…" placeholderTextColor={colors.text.muted} style={s.searchInput} autoCorrect={false} />
            </View>
            <View style={s.fChips}>
              {BANK_HIST_STATUSES.map(([k, label]) => (
                <TouchableOpacity key={k} style={[s.fChip, status === k && s.fChipOn]} onPress={() => { haptic.tap(); setStatus(k); }}>
                  <Text style={[s.fChipLabel, status === k && s.fChipLabelOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.fCount}>{rows.length} z {history.length}</Text>
          </View>
        )}

        {history.length > 0 && rows.length === 0 && <Text style={s.fCount}>Nic nie pasuje.</Text>}

        {history.length === 0 && (bankOn ? (
          <EmptyState compact icon={Landmark} title="Historia jest pusta" text="Kolejne płatności z banku pojawią się tutaj." />
        ) : (
          <EmptyState compact icon={Landmark} title="Nic jeszcze nie złapano" text="Appka czyta powiadomienia z aplikacji banku. Włącz „Powiadomienia z banku” w Ustawieniach → Finanse, a każda płatność kartą i przelew trafią tutaj."
            secondary={{ label: 'Otwórz ustawienia banku ›', onPress: () => router.push({ pathname: '/settings', params: { section: 'finanse' } } as any) }} />
        ))}

        {rows.map((h) => {
          const d = new Date(h.at);
          const isIn = h.direction === 'in';
          const canUndo = !!h.expenseId && !h.undone;
          const isTemplated = !!merchantFor(h.storeKey, mem)?.auto;
          return (
            <View key={h.id} style={[s.card, h.undone && s.cardUndone]}>
              {h.flagReason && (
                <View style={s.flagRow}>
                  <AlertTriangle size={12} color={WARN} />
                  <Text style={s.flagText} numberOfLines={1}>{h.flagReason}</Text>
                </View>
              )}
              <View style={s.top}>
                <Text style={[s.amount, isIn && s.amountIncome]}>
                  {money(h.amount)} {curLabel(h.currency)}
                </Text>
                <Text style={s.store} numberOfLines={1}>{h.store || (isIn ? 'Przychód' : 'Płatność')}</Text>
              </View>
              <Text style={s.time}>
                {d.toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: 'short' })} · {d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}
                {h.auto ? ' · automat' : ''}
                {h.undone ? ' · cofnięte' : ''}
              </Text>
              {h.tags.length > 0 && (
                <View style={s.chips}>
                  {h.tags.map((t) => (
                    <View key={t} style={s.chip}><Text style={s.chipLabel}>{t}</Text></View>
                  ))}
                </View>
              )}

              {openText === h.id && !!h.notifText && (
                <View style={s.notif}>
                  <Text style={s.notifTxt} selectable>{h.notifText}</Text>
                  <TouchableOpacity style={s.notifCopy} onPress={() => { haptic.tap(); Clipboard.setStringAsync(h.notifText ?? '').catch(() => {}); }} hitSlop={8}>
                    <Copy size={12} color={colors.text.muted} />
                    <Text style={s.notifCopyTxt}>Kopiuj</Text>
                  </TouchableOpacity>
                </View>
              )}

              {(!h.undone || !!h.notifText) && (
                <View style={s.actions}>
                  {!!h.notifText && (
                    <TouchableOpacity style={s.actBtn} onPress={() => { haptic.tap(); setOpenText((v) => (v === h.id ? null : h.id)); }} activeOpacity={0.8}>
                      <MessageSquareText size={13} color={colors.text.secondary} />
                      <Text style={s.actText}>{openText === h.id ? 'Ukryj treść' : 'Treść'}</Text>
                    </TouchableOpacity>
                  )}
                  {canUndo && (
                    <TouchableOpacity style={s.actBtn} onPress={() => undo(h)} activeOpacity={0.8} disabled={busyIds.has(h.id)}>
                      <Undo2 size={13} color={colors.text.secondary} />
                      <Text style={s.actText}>Cofnij</Text>
                    </TouchableOpacity>
                  )}
                  {!h.undone && !isIn && h.storeKey && (
                    <TouchableOpacity style={s.actBtn} onPress={() => openTemplate(h)} activeOpacity={0.8}>
                      <BookmarkPlus size={13} color={isTemplated ? colors.accent.green : colors.text.secondary} />
                      <Text style={[s.actText, isTemplated && { color: colors.accent.green }]}>
                        {isTemplated ? 'Szablon · edytuj' : 'Szablon'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })}
        <View style={{ height: 40 }} />
      </ScrollView>
      <MerchantTemplateSheet target={templateTarget} onClose={() => setTemplateTarget(null)} onSaved={reloadMem} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  scroll: { padding: spacing[4], paddingTop: spacing[2] },

  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },
  cardUndone: { opacity: 0.55 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FBBF2414', borderRadius: radius.md, paddingHorizontal: 8, paddingVertical: 5, marginBottom: spacing[2] },
  flagText: { flex: 1, fontSize: 11, fontFamily: 'Inter_700Bold', color: WARN },

  top: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[3] },
  store: { flex: 1, fontSize: 14.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  amount: { fontSize: 16, fontFamily: 'Inter_900Black', color: c.accent.red },
  amountIncome: { color: c.accent.green },
  time: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 2 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  chip: { backgroundColor: c.bg.elevated, borderRadius: radius.full, paddingHorizontal: spacing[2], paddingVertical: 4, borderWidth: 1, borderColor: c.border.default },
  chipLabel: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },

  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  actBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: spacing[3],
    borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated,
  },
  tplCard: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[4], gap: spacing[2] },
  tplHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  tplCount: { marginLeft: 'auto', fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  tplTitle: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary },
  tplSub: { fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 16 },
  tplRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[2], borderTopWidth: 1, borderTopColor: c.border.default },
  tplName: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  tplTags: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  actText: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  notif: { marginTop: spacing[2], backgroundColor: c.bg.elevated, borderRadius: radius.md, padding: spacing[3], gap: spacing[2] },
  notifTxt: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 17 },
  notifCopy: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  notifCopyTxt: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  filterBox: { gap: spacing[2], marginBottom: spacing[3] },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3] },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 9, fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  fChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fChip: { paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default },
  fChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  fChipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  fChipLabelOn: { color: c.bg.primary },
  fCount: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));
