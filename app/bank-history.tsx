import { goBack } from '@/services/nav';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { filterBankHistory, BANK_HIST_STATUSES, type BankHistStatus } from '@/utils/bankHistoryFilter';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Undo2, BookmarkPlus, Trash2, Landmark, AlertTriangle, Zap, ChevronDown, ChevronRight, ChevronUp, Search, Copy } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import EmptyState from '@/components/design/EmptyState';
import { isLight } from '@/theme/mode';
import ScreenHeader, { HeaderButton } from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useBankQueue, type BankIngestHistoryEntry } from '@/store/bankQueueStore';
import { undoBankHistoryEntry } from '@/services/bankCommit';
import { learnableKey, loadMerchantMemory, merchantFor, type MerchantMemory } from '@/utils/merchantMemory';
import MerchantTemplateSheet, { type TemplateTarget } from '@/components/finances/MerchantTemplateSheet';
import { haptic } from '@/utils/haptics';
import { money } from '@/utils/money';
import { DATE_LOCALE, tr } from '@/i18n';

const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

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
  const { history } = useBankQueue();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  // Rozwinięta pozycja: uwaga, treść powiadomienia (zamaskowana już przy złapaniu, bankMissed.ts maskNotif), Cofnij i Szablon.
  const [openId, setOpenId] = useState<string | null>(null);
  // Szablony = sklepy na automacie w merchantMemory (patrz MerchantTemplateSheet).
  // Stan z PAMIĘCI, nie z lokalnego Seta sesji — po powrocie na ekran widać
  // które już są szablonami.
  const [mem, setMem] = useState<MerchantMemory>({});
  const reloadMem = useCallback(() => { loadMerchantMemory().then(setMem).catch(() => {}); }, []);
  useEffect(() => { reloadMem(); }, [reloadMem]);
  const [templateTarget, setTemplateTarget] = useState<TemplateTarget | null>(null);
  const autoCount = useMemo(() => Object.values(mem).filter((v) => v.auto).length, [mem]);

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
  // Dniami (2026-12-29), jak transakcje w Finansach.
  const days = useMemo(() => {
    const out: { key: string; at: number; rows: BankIngestHistoryEntry[] }[] = [];
    for (const h of rows) {
      const key = dayKey(new Date(h.at)), last = out[out.length - 1];
      if (last?.key === key) last.rows.push(h); else out.push({ key, at: h.at, rows: [h] });
    }
    return out;
  }, [rows]);
  const dayName = (key: string, at: number) => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    if (key === dayKey()) return tr('Dziś');
    if (key === dayKey(y)) return tr('Wczoraj');
    return new Date(at).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Historia" onBack={goBack}>
        <HeaderButton onPress={clearAll} label="Wyczyść historię" disabled={history.length === 0}>
          <Trash2 size={18} color={history.length === 0 ? colors.text.muted : colors.text.secondary} />
        </HeaderButton>
      </ScreenHeader>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {history.length > 0 && (
          <View style={s.filterBox}>
            <View style={s.searchRow}>
              <Search size={14} color={colors.text.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder="Sklep, tag albo kwota…" placeholderTextColor={colors.text.muted} style={s.searchInput} autoCorrect={false} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.fChips} keyboardShouldPersistTaps="handled">
              {BANK_HIST_STATUSES.map(([k, label]) => (
                <TouchableOpacity key={k} style={[s.fChip, status === k && s.fChipOn]} onPress={() => { haptic.tap(); setStatus(k); }} accessibilityRole="button" accessibilityState={{ selected: status === k }}>
                  <Text style={[s.fChipLabel, status === k && s.fChipLabelOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {rows.length > 0 && rows.length < history.length && <Text style={s.fCount}>{rows.length} z {history.length}</Text>}
          </View>
        )}

        {history.length > 0 && rows.length === 0 && <Text style={s.fCount}>Nic nie pasuje.</Text>}

        {history.length === 0 && (bankOn ? (
          <EmptyState compact icon={Landmark} title="Historia jest pusta" text="Kolejne płatności z banku pojawią się tutaj." />
        ) : (
          <EmptyState compact icon={Landmark} title="Nic jeszcze nie złapano" text="Appka czyta powiadomienia z aplikacji banku. Włącz „Powiadomienia z banku” w Ustawieniach → Finanse, a każda płatność kartą i przelew trafią tutaj."
            secondary={{ label: 'Otwórz ustawienia banku ›', onPress: () => router.push({ pathname: '/settings', params: { section: 'finanse' } } as any) }} />
        ))}

        {days.map((g) => (
          <View key={`${g.key}_${g.rows[0].id}`}>
            <Text style={s.day}>{dayName(g.key, g.at)}</Text>
            <View style={s.card}>
              {g.rows.map((h, i) => {
                const isIn = h.direction === 'in';
                const canUndo = !!h.expenseId && !h.undone;
                const isTemplated = !!merchantFor(h.storeKey, mem)?.auto;
                const canTemplate = !h.undone && !isIn && learnableKey(h.storeKey ?? '');
                const open = openId === h.id;
                const canOpen = !!h.flagReason || !!h.notifText || canUndo || canTemplate;
                const sub = [
                  new Date(h.at).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' }),
                  h.undone ? tr('cofnięte') : h.auto ? tr('automat') : '', ...h.tags,
                ].filter(Boolean).join(' · ');
                return (
                  <View key={h.id} style={i > 0 && s.sep}>
                    <TouchableOpacity style={s.row} activeOpacity={0.7} disabled={!canOpen} onPress={() => { haptic.tap(); setOpenId(open ? null : h.id); }}
                      accessibilityRole="button" accessibilityState={{ expanded: open }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[s.store, h.undone && s.undone]} numberOfLines={1}>{h.store || (isIn ? 'Przychód' : 'Płatność')}</Text>
                        <View style={s.subRow}>
                          {!!h.flagReason && <AlertTriangle size={12} color={WARN} />}
                          <Text style={s.time} numberOfLines={1}>{sub}</Text>
                        </View>
                      </View>
                      <Text style={[s.amount, isIn && s.amountIncome, h.undone && s.undone]}>{money(h.amount)} {curLabel(h.currency)}</Text>
                      {canOpen && (open ? <ChevronUp size={16} color={colors.text.muted} /> : <ChevronDown size={16} color={colors.text.muted} />)}
                    </TouchableOpacity>
                    {open && (
                      <View style={s.more}>
                        {!!h.flagReason && <Text style={s.flagText}>{h.flagReason}</Text>}
                        {!!h.notifText && (
                          <View style={s.notif}>
                            <Text style={s.notifTxt} selectable>{h.notifText}</Text>
                            <TouchableOpacity style={s.notifCopy} onPress={() => { haptic.tap(); Clipboard.setStringAsync(h.notifText ?? '').catch(() => {}); }} hitSlop={12}>
                              <Copy size={13} color={colors.text.secondary} />
                              <Text style={s.notifCopyTxt}>Kopiuj</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {(canUndo || canTemplate) && (
                          <View style={s.actions}>
                            {canUndo && (
                              <TouchableOpacity style={s.actBtn} onPress={() => undo(h)} activeOpacity={0.8} disabled={busyIds.has(h.id)}>
                                <Undo2 size={15} color={colors.text.primary} />
                                <Text style={s.actText}>Cofnij</Text>
                              </TouchableOpacity>
                            )}
                            {canTemplate && (
                              <TouchableOpacity style={s.actBtn} onPress={() => openTemplate(h)} activeOpacity={0.8}>
                                <BookmarkPlus size={15} color={isTemplated ? colors.accent.green : colors.text.primary} />
                                <Text style={s.actText}>{isTemplated ? 'Edytuj szablon' : 'Szablon'}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}
        <TouchableOpacity style={s.tplLink} onPress={() => { haptic.tap(); router.push('/bank-templates' as any); }} activeOpacity={0.7} accessibilityRole="button">
          <Zap size={16} color={autoCount ? colors.accent.green : colors.text.muted} />
          <View style={{ flex: 1 }}>
            <Text style={s.tplTitle}>Szablony płatności</Text>
            <Text style={s.tplSub}>{autoCount ? `sklepy, które zapisują się same: ${autoCount}` : 'sklepy, które mają zapisywać się same'}</Text>
          </View>
          <ChevronRight size={16} color={colors.text.muted} />
        </TouchableOpacity>
        <View style={{ height: 40 }} />
      </ScrollView>
      <MerchantTemplateSheet target={templateTarget} onClose={() => setTemplateTarget(null)} onSaved={reloadMem} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  scroll: { padding: spacing[4], paddingTop: spacing[2] },

  filterBox: { gap: spacing[2], marginBottom: spacing[1] },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], height: 46, borderRadius: radius.lg, paddingHorizontal: spacing[3], backgroundColor: c.bg.card },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  fChips: { gap: 6 },
  fChip: { height: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.bg.card },
  fChipOn: { backgroundColor: c.text.bright },
  fChipLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  fChipLabelOn: { color: c.bg.primary },
  fCount: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },

  day: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: spacing[3], marginBottom: spacing[2], marginLeft: spacing[1] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, paddingHorizontal: spacing[4] },
  sep: { borderTopWidth: 1, borderTopColor: c.ui.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 60, paddingVertical: spacing[2] },
  store: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  time: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  amount: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary },
  amountIncome: { color: c.accent.green },
  undone: { color: c.text.muted, textDecorationLine: 'line-through' },

  more: { gap: spacing[2], paddingBottom: spacing[3] },
  flagText: { fontSize: 13, lineHeight: 17, fontFamily: 'Inter_700Bold', color: WARN },
  notif: { backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3], gap: spacing[2] },
  notifTxt: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 17 },
  notifCopy: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-end' },
  notifCopyTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  actions: { flexDirection: 'row', gap: spacing[2] },
  actBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: radius.md, backgroundColor: c.ui.in },
  actText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },

  tplLink: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 60, marginTop: spacing[4], paddingHorizontal: spacing[4], borderRadius: radius.lg, backgroundColor: c.bg.card },
  tplTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  tplSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: 1 },
}));

export { ErrorBoundary } from '@/components/ScreenError';
