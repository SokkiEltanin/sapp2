import { useMemo, useRef, useState, useEffect } from 'react';
import { todayISO } from '@/utils/date';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import TransactionsModal from '@/components/finances/TransactionsModal';
import MonthShareCard, { SHARE_W, shareHeight } from './MonthShareCard';
import { MonthAlbum, MonthDetailView, MonthFooter, MonthNav, monthTitle, useMonthDetail, useYouTiles } from './MonthCards';
import { monthDays } from '@/utils/monthDetail';
import { shareSvg } from '@/services/shareImage';
import { logError } from '@/services/errorLog';
import Segmented from '@/components/design/Segmented';
import LazyMount from '@/components/design/LazyMount';
import { useToday } from '@/hooks/useMinuteClock';
import { FLOW_COLOR, txDetail, txColor, txFlow } from '@/utils/txGroup';
import type { Expense } from '@/types/finances';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Check, Pencil, X, CalendarDays, Footprints, Moon, ListChecks, Candy, PiggyBank, TrendingDown, ArrowDownLeft, Receipt } from 'lucide-react-native';
import FitText from '@/ui/FitText';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useMoodStore } from '@/store/moodStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { buildYearCard, yearCardYears, type YearCard } from '@/utils/yearCard';
import { storyYear } from '@/utils/yearStory';
import { useCollectionStore } from '@/store/collectionStore';
import { buildMonthCards, monthLabel } from '@/utils/monthCards';
import { computeRecords, bestRecord, recordSig, RECORD_DEFS, type RecordDef, type RecordKey, type Rec } from '@/utils/records';
import { plural } from '@/utils/plural';
import { fmtDur } from '@/utils/sleepStats';
import { openPicker } from '@/services/picker';
import { haptic } from '@/utils/haptics';
import { zl, money } from '@/utils/money';

// Kolekcja (2026-11-17, album od 2026-12-27): Karty miesięcy (MonthCards.tsx, utils/monthCards.ts + monthDetail.ts) i Rekordy (utils/records.ts).
// Otwierana z kafla "Miesiąc" w Daily (przycisk "karty") i SAMA 1. dnia miesiąca, gdy
// jest nowa karta (`highlight` = od razu otwarty ten miesiąc).
const otherDates = (log: Record<string, unknown>, tasks: { completedAt?: string }[], moods: { date: string }[]) => [...Object.keys(log), ...tasks.map((t) => t.completedAt ?? ''), ...moods.map((m) => m.date)];
export function useCollectionData() {
  const expenses = useExpensesStore((st) => st.expenses);
  const tasks = useCalendarStore((st) => st.tasks);
  const log = useCollectionStore((st) => st.healthLog);
  // Album pokazuje też bieżący miesiąc („trwa”); rekordy i lata liczą się tylko z zakończonych. Sam wpływ to nie karta.
  const today = useToday();
  const all = useMemo(() => buildMonthCards(expenses, log, new Date(), true), [expenses, log, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards = useMemo(() => all.filter((c) => !c.running), [all]);
  const album = useMemo(() => all.filter((c) => c.spent > 0), [all]);
  const records = useMemo(() => computeRecords(expenses, log, tasks, cards), [expenses, log, tasks, cards]);
  const moods = useMoodStore((st) => st.entries);
  const vehicles = useVehiclesStore((st) => st.vehicles);
  // Karty roku (utils/yearCard.ts) — od 31.12 danego roku, najnowsza pierwsza.
  const years = useMemo(() => yearCardYears(expenses, new Date(), otherDates(log, tasks, moods))
    .map((y) => buildYearCard(y, { expenses, log, tasks, moods, vehicles, cards }))
    .filter((y): y is YearCard => !!y), [expenses, log, tasks, moods, vehicles, cards]);
  // Trwający rok („na razie”) tylko, gdy jest już co pokazać (2026-12-31: pusty ekran z samym „Gotowe”).
  const running = storyYear();
  const runningReady = useMemo(() => running != null && !!buildYearCard(running, { expenses, log, tasks, moods, vehicles, cards }), [running, expenses, log, tasks, moods, vehicles, cards]);
  return { album, records, years, runningReady };
}

/** Daily: tylko „czy jest nowa karta” (2026-12-26). Pełne rekordy i karty lat liczy dopiero otwarty arkusz — na Daily
 *  liczyły się przy każdym starcie i każdej zmianie wydatków. Liczone po pierwszej klatce. */
export function useNewCards(popupYear: number | null): { latest: string | null; count: number | null; yearReady: boolean } {
  const today = useToday(); // karta zakończonego miesiąca też przy appce otwartej przez północ (2026-12-29)
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 600); return () => clearTimeout(t); }, []);
  const expenses = useExpensesStore((st) => st.expenses);
  const log = useCollectionStore((st) => st.healthLog);
  return useMemo(() => {
    if (!on) return { latest: null, count: null, yearReady: false };
    const cards = buildMonthCards(expenses, log);
    const y = popupYear != null && yearCardYears(expenses, new Date(), otherDates(log, useCalendarStore.getState().tasks, useMoodStore.getState().entries)).includes(popupYear)
      ? buildYearCard(popupYear, { expenses, log, tasks: useCalendarStore.getState().tasks, moods: useMoodStore.getState().entries, vehicles: useVehiclesStore.getState().vehicles, cards })
      : null;
    return { latest: cards[0]?.key ?? null, count: cards.length, yearReady: !!y };
  }, [on, expenses, log, popupYear, today]); // eslint-disable-line react-hooks/exhaustive-deps
}

const fmtDate = (d: string) => (d.length === 7 ? monthLabel(d) : `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`);
function fmtValue(def: RecordDef, v: number): string {
  if (def.money) return zl(v);
  if (def.key === 'sleep') return fmtDur(v);
  if (def.key === 'tasksDay') return `${v} ${plural(v, 'zadanie', 'zadania', 'zadań')}`;
  if (def.key === 'noSweets') return `${v} ${plural(v, 'dzień', 'dni', 'dni')}`;
  return `${Math.round(v).toLocaleString('pl-PL')} ${def.unit}`;
}

export default function CollectionSheet({ visible, onClose, highlight, running, onYear }: {
  visible: boolean; onClose: () => void; highlight?: string | null;
  /** Rok do obejrzenia „na razie” (od 20.12) i otwarcie pełnoekranowego podsumowania (YearStory). */
  running?: number | null; onYear?: (year: number) => void;
}) {
  const s = makeS();
  const [tab, setTab] = useState<'cards' | 'records'>('cards');
  const [month, setMonth] = useState<string | null>(highlight ?? null); // null = album
  useEffect(() => { if (visible) { setMonth(highlight ?? null); if (highlight) setTab('cards'); } }, [visible, highlight]);
  const { album, records, years, runningReady } = useCollectionData();
  const detail = useMonthDetail(month, album);
  const tiles = useYouTiles(detail);
  const [txKey, setTxKey] = useState<string | null>(null);
  const [editExp, setEditExp] = useState<Expense | null>(null);
  const expenses = useExpensesStore((st) => st.expenses);

  // Obrazek powstaje dopiero po „Udostępnij”: ukryty SVG → PNG (services/shareImage.ts).
  const [sharing, setSharing] = useState(false);
  const [shareErr, setShareErr] = useState(false);
  const svg = useRef<any>(null);
  useEffect(() => {
    if (!sharing || !detail) return;
    const t = setTimeout(async () => {
      try {
        await shareSvg(svg.current, { w: SHARE_W, h: shareHeight(detail, tiles), name: `sapp-${detail.card.key}`, title: monthTitle(detail.card) });
      } catch (e) { logError('udostępnianie karty miesiąca', e); setShareErr(true); }
      setSharing(false);
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharing]);
  useEffect(() => { setShareErr(false); }, [month]);

  const yearRows = [
    ...(running != null && runningReady && !years.some((y) => y.year === running) ? [{ year: running, sub: 'na razie, całość 31 grudnia' }] : []),
    ...years.map((y) => ({ year: y.year, sub: `${zl(y.spent)} wydatków` })),
  ];

  return (
    <AppBottomSheet fixedHeight visible={visible} onClose={onClose} maxHeightRatio={0.92} scrollKey={detail ? month! : tab}
      onBack={() => { if (!detail || highlight) return false; setMonth(null); return true; }}
      footer={detail ? <MonthFooter busy={sharing} onAlbum={() => setMonth(null)} onTx={() => setTxKey(detail.card.key)} onShare={() => { setShareErr(false); setSharing(true); }} /> : undefined}
      header={detail ? <MonthNav cards={album} month={month!} onMonth={setMonth} fresh={month === highlight} /> : (
        <View style={{ paddingBottom: spacing[2] }}>
          <Text style={s.title}>Kolekcja</Text>
          <View style={{ marginTop: spacing[2] }}>
            <Segmented options={[{ key: 'cards', label: 'Karty' }, { key: 'records', label: 'Rekordy' }]} activeKey={tab} onChange={(k) => setTab(k as 'cards' | 'records')} />
          </View>
        </View>
      )}>
      {detail ? <>
        {shareErr && <Text style={s.shareErr}>Nie udało się zrobić obrazka. Spróbuj jeszcze raz.</Text>}
        <MonthDetailView m={detail} tiles={tiles} cards={album} onMonth={setMonth} onExpense={(id) => setEditExp(expenses.find((e) => e.id === id) ?? null)} />
        {sharing && <View style={s.offscreen} pointerEvents="none"><MonthShareCard ref={svg} m={detail} tiles={tiles} /></View>}
      </> : tab === 'records' ? <RecordsView data={records} />
        : album.length || yearRows.length ? (
          <View style={{ gap: spacing[4] }}>
            {onYear && yearRows.length > 0 && (
              <View style={{ gap: spacing[2] }}>
                {yearRows.map((y) => (
                  <TouchableOpacity key={y.year} style={s.story} activeOpacity={0.8} onPress={() => { haptic.tap(); onYear(y.year); }} accessibilityRole="button">
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.storyName}>{`Twój rok ${y.year}`}</Text>
                      <Text style={s.foot}>{y.sub}</Text>
                    </View>
                    <Text style={s.storyGo}>Obejrzyj</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <MonthAlbum cards={album} onOpen={setMonth} />
          </View>
        ) : <Text style={s.empty}>Pierwsza karta pojawi się po pierwszym wydatku.</Text>}

      <LazyMount visible={!!txKey}>
        <TransactionsModal key={txKey ?? ''} visible={!!txKey} onClose={() => setTxKey(null)} expenses={expenses} onSelect={setEditExp}
          range={txKey ? { from: `${txKey}-01`, to: `${txKey}-${monthDays(txKey)}` } : undefined} />
      </LazyMount>
      <LazyMount visible={!!editExp}>
        <AddExpenseModal visible={!!editExp} onClose={() => setEditExp(null)} editingExpense={editExp} />
      </LazyMount>
    </AppBottomSheet>
  );
}

// Rekordy jako kafelki (2026-11-18, user: "ogarnąłeś wizualnie lepiej rekordy?" — była długa,
// jednolita lista): dwie grupy (Ty / Pieniądze), siatka 2 kolumn, ikona w kolorze rekordu,
// duża wartość, data pod spodem. Stuknięcie kafla = edycja (edytowany kafel na całą szerokość),
// ptaszek w rogu = potwierdź.
const REC_UI: Record<RecordKey, { short: string; icon: typeof Check; color: string }> = {
  steps: { short: 'Kroki w dzień', icon: Footprints, color: '#4ADE80' },
  sleep: { short: 'Najdłuższy sen', icon: Moon, color: '#A78BFA' },
  tasksDay: { short: 'Zadania w dzień', icon: ListChecks, color: '#60A5FA' },
  noSweets: { short: 'Bez słodyczy', icon: Candy, color: '#FB7185' },
  saveMonth: { short: 'Odłożone w mies.', icon: PiggyBank, color: '#22C55E' },
  cheapMonth: { short: 'Najtańszy mies.', icon: TrendingDown, color: '#60A5FA' },
  income: { short: 'Największy wpływ', icon: ArrowDownLeft, color: '#22C55E' },
  bigExpense: { short: 'Największy wydatek', icon: Receipt, color: '#FBBF24' },
  daySpend: { short: 'Najdroższy dzień', icon: CalendarDays, color: '#FB923C' },
};
const REC_GROUPS: { title: string; keys: RecordKey[] }[] = [
  { title: 'Ty', keys: ['steps', 'sleep', 'tasksDay', 'noSweets'] },
  { title: 'Pieniądze', keys: ['saveMonth', 'cheapMonth', 'income', 'bigExpense', 'daySpend'] },
];

function RecordsView({ data }: { data: Partial<Record<RecordKey, Rec>> }) {
  const s = makeS();
  const manual = useCollectionStore((st) => st.manual);
  const confirmed = useCollectionStore((st) => st.confirmed);
  const setManual = useCollectionStore((st) => st.setManual);
  const confirm = useCollectionStore((st) => st.confirm);
  const expenses = useExpensesStore((st) => st.expenses);
  const byId = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const [open, setOpen] = useState<RecordKey | null>(null);   // szczegóły: skąd rekord
  const [edit, setEdit] = useState<RecordKey | null>(null);   // ręczny wpis
  const [editExp, setEditExp] = useState<Expense | null>(null);

  return (
    <View style={{ gap: spacing[3] }}>
      {REC_GROUPS.map((g) => (
        <View key={g.title} style={s.recBox}>
          <Text style={s.recGroup}>{g.title}</Text>
          <View style={s.recGrid}>
            {g.keys.map((k) => {
              const def = RECORD_DEFS.find((d) => d.key === k)!;
              const ui = REC_UI[k];
              const Icon = ui.icon;
              const best = bestRecord(def, data[k], manual[k]);
              const sig = best ? recordSig(best.rec) : null;
              const isConfirmed = !!sig && confirmed[k] === sig;
              const isNew = best?.source === 'data' && !isConfirmed && !!confirmed[k];
              const v = best ? fmtValue(def, best.rec.value) : '—';
              const m = k !== 'sleep' ? /^(.*\d)\s(\D+)$/.exec(v) : null;
              const value = (
                <FitText style={[s.recValue, !best && { color: colors.text.muted }]} numberOfLines={1}>
                  {m ? m[1] : v}{m ? <Text style={s.recUnit}>{` ${m[2]}`}</Text> : null}
                </FitText>
              );
              const head = (wide: boolean) => (
                <View style={s.recHead}>
                  <View style={[s.recIcon, { backgroundColor: ui.color + '22' }]}><Icon size={13} color={ui.color} /></View>
                  <Text style={s.recLabel} numberOfLines={2}>{wide ? def.label : ui.short}</Text>
                  {wide ? (
                    <TouchableOpacity hitSlop={10} accessibilityLabel="Zamknij" onPress={() => { haptic.tap(); setOpen(null); setEdit(null); }}>
                      <X size={15} color={colors.text.muted} />
                    </TouchableOpacity>
                  ) : best ? (
                    <TouchableOpacity hitSlop={10} accessibilityLabel="Potwierdź rekord" onPress={() => { haptic.tap(); confirm(k, isConfirmed ? null : sig); }}>
                      <Check size={14} color={isConfirmed ? colors.accent.green : colors.text.muted} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );

              if (edit === k) return (
                <View key={k} style={[s.recTile, s.recTileWide]}>
                  {head(true)}
                  <RecordEditor def={def} initial={manual[k] ?? best?.rec} hasManual={!!manual[k]}
                    onCancel={() => setEdit(null)}
                    onSave={(r) => { haptic.success(); setManual(k, r); confirm(k, r ? recordSig(r) : null); setEdit(null); }} />
                </View>
              );

              // Szczegóły (2026-11-18, user: "musi pisać datę i konkretny event, kiedy to wyłapało,
              // żebym mógł zobaczyć i edytować"): kiedy, skąd, powiązane transakcje (stuknij = edycja).
              if (open === k) {
                const linked = (best?.source === 'data' ? best.rec.ids ?? [] : []).map((id) => byId.get(id)).filter(Boolean) as Expense[];
                return (
                  <View key={k} style={[s.recTile, s.recTileWide]}>
                    {head(true)}
                    {value}
                    {best ? (
                      <>
                        <Text style={s.srcLine}>
                          {best.source === 'manual' ? 'Wpisane ręcznie' : 'Złapane z danych'} · {fmtDate(best.rec.date)}{best.rec.note ? ` · ${best.rec.note}` : ''}
                        </Text>
                        {best.source === 'data' && best.rec.detail ? <Text style={s.srcDetail}>{best.rec.detail}</Text> : null}
                        {best.source === 'manual' && data[k] ? <Text style={s.srcDetail}>{`Z danych: ${fmtValue(def, data[k]!.value)} (${fmtDate(data[k]!.date)}) — Twój wpis jest lepszy.`}</Text> : null}
                        {linked.map((e) => (
                          <TouchableOpacity key={e.id} style={s.srcTx} activeOpacity={0.75} onPress={() => { haptic.tap(); setEditExp(e); }} accessibilityLabel={`Edytuj ${e.storeName || e.note || 'transakcję'}`}>
                            <View style={[s.srcDot, { backgroundColor: txColor(e) }]} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={s.srcTxName} numberOfLines={1}>{e.storeName || e.note || (e.type === 'income' ? 'Przychód' : 'Wydatek')}</Text>
                              <Text style={s.srcTxSub} numberOfLines={1}>{[fmtDate(e.date.slice(0, 10)), txDetail(e)].filter(Boolean).join(' · ')}</Text>
                            </View>
                            <Text style={[s.srcTxAmt, { color: FLOW_COLOR[txFlow(e)] }]}>{money(e.amount)} zł</Text>
                            <Pencil size={12} color={colors.text.muted} />
                          </TouchableOpacity>
                        ))}
                        {best.source === 'data' && (best.rec.ids?.length ?? 0) > linked.length ? <Text style={s.srcDetail}>Część transakcji została usunięta.</Text> : null}
                      </>
                    ) : <Text style={s.srcDetail}>Brak danych — wpisz swój wynik ręcznie.</Text>}
                    <View style={s.srcBtns}>
                      {best && (
                        <TouchableOpacity style={[s.srcBtn, isConfirmed && s.srcBtnOn]} onPress={() => { haptic.tap(); confirm(k, isConfirmed ? null : sig); }}>
                          <Check size={13} color={isConfirmed ? colors.accent.green : colors.text.secondary} />
                          <Text style={[s.srcBtnTxt, isConfirmed && { color: colors.accent.green }]}>{isConfirmed ? 'Potwierdzone' : 'Potwierdź'}</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity style={s.srcBtn} onPress={() => { haptic.tap(); setEdit(k); }}>
                        <Pencil size={12} color={colors.text.secondary} />
                        <Text style={s.srcBtnTxt}>{manual[k] ? 'Zmień ręczny wpis' : 'Wpisz ręcznie'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }

              return (
                <TouchableOpacity key={k} style={s.recTile} activeOpacity={0.8} accessibilityLabel="Szczegóły rekordu"
                  onPress={() => { haptic.tap(); setEdit(null); setOpen(k); }}>
                  {head(false)}
                  {value}
                  <Text style={[s.recMeta, isNew && { color: '#D4B062' }]} numberOfLines={1}>
                    {isNew ? 'nowy rekord · ' : ''}{best ? `${fmtDate(best.rec.date)}${best.rec.note ? ` · ${best.rec.note}` : ''}${best.source === 'manual' ? ' · ręcznie' : ''}` : 'stuknij, by wpisać'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
      <Text style={s.note}>Liczone z Twoich danych (wydatki bez stałych opłat). Stuknij kafel: zobaczysz, skąd jest wynik i które transakcje go dały — możesz je poprawić albo wpisać własny lepszy wynik. Ptaszek = potwierdzony.</Text>
      <LazyMount visible={!!editExp}>
        <AddExpenseModal visible={!!editExp} onClose={() => setEditExp(null)} editingExpense={editExp} />
      </LazyMount>
    </View>
  );
}

function RecordEditor({ def, initial, hasManual, onSave, onCancel }: { def: RecordDef; initial?: Rec; hasManual: boolean; onSave: (r: Rec | null) => void; onCancel: () => void }) {
  const s = makeS();
  const isSleep = def.key === 'sleep';
  const monthly = def.key === 'cheapMonth' || def.key === 'saveMonth';
  const [val, setVal] = useState(initial ? String(isSleep ? +(initial.value / 60).toFixed(2) : initial.value).replace('.', ',') : '');
  const [date, setDate] = useState(initial?.date ?? todayISO().slice(0, monthly ? 7 : 10));
  const [note, setNote] = useState(initial?.note ?? '');
  const num = parseFloat(val.replace(/\s/g, '').replace(',', '.'));
  const pickDate = () => openPicker({
    value: new Date(`${date.length === 7 ? `${date}-01` : date}T12:00:00`), mode: 'date', maximumDate: new Date(),
    onChange: (ev, d) => { if (ev.type === 'set' && d) { const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; setDate(monthly ? iso.slice(0, 7) : iso); } },
  });
  return (
    <View style={s.editor}>
      <View style={s.edRow}>
        <TextInput value={val} onChangeText={setVal} keyboardType="decimal-pad" placeholder={isSleep ? 'godziny, np. 11,5' : def.unit}
          placeholderTextColor={colors.text.muted} style={[s.input, { flex: 1, minWidth: 0 }]} autoFocus />
        <Text style={s.edUnit}>{isSleep ? 'h' : def.unit}</Text>
      </View>
      <View style={s.edRow}>
        <TouchableOpacity style={s.dateBtn} onPress={() => { haptic.tap(); pickDate(); }}>
          <CalendarDays size={14} color={colors.text.secondary} />
          <Text style={s.dateTxt}>{fmtDate(date)}</Text>
        </TouchableOpacity>
      </View>
      <TextInput value={note} onChangeText={setNote} placeholder="notatka, np. Kraków pieszo" placeholderTextColor={colors.text.muted} style={[s.input, { minWidth: 0 }]} />
      <View style={s.edRow}>
        {hasManual && <TouchableOpacity onPress={() => { haptic.tap(); onSave(null); }}><Text style={s.edDel}>Usuń ręczny wpis</Text></TouchableOpacity>}
        <View style={{ flex: 1 }} />
        <TouchableOpacity style={s.icon} onPress={() => { haptic.tap(); onCancel?.(); }} hitSlop={6} accessibilityLabel="Anuluj"><X size={15} color={colors.text.secondary} /></TouchableOpacity>
        <TouchableOpacity style={[s.saveBtn, !(num > 0) && { opacity: 0.4 }]} disabled={!(num > 0)}
          onPress={() => { haptic.tap(); onSave({ value: isSleep ? Math.round(num * 60) : num, date, note: note.trim() || undefined }); }}>
          <Text style={s.saveTxt}>Zapisz</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  story: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[4] },
  storyName: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.bright },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  shareErr: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.accent.orange, marginBottom: spacing[2] },
  storyGo: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary, backgroundColor: c.text.primary, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.full, overflow: 'hidden' },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, marginBottom: spacing[2] },
  empty: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[5] },
  note: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.muted, marginBottom: spacing[2], marginTop: spacing[1] },

  foot: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_600SemiBold', color: c.text.muted },

  recBox: { backgroundColor: c.ui.in, borderRadius: 18, padding: spacing[3], gap: spacing[2] },
  recGroup: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, paddingHorizontal: 4 },
  recGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recTile: { flexGrow: 1, flexBasis: '45%', minWidth: 0, backgroundColor: c.ui.in2, borderRadius: 14, padding: 12, gap: 6 },
  recTileWide: { flexBasis: '100%' },
  recHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22 },
  recIcon: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  recLabel: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  recValue: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  srcLine: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  srcDetail: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.muted },
  srcTx: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8 },
  srcDot: { width: 8, height: 8, borderRadius: 4 },
  srcTxName: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  srcTxSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  srcTxAmt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  srcBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  srcBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7 },
  srcBtnOn: { borderColor: c.accent.green },
  srcBtnTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  recUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  recMeta: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  icon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  editor: { gap: spacing[2] },
  edRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  edUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  input: { borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 8, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 38, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  dateTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  edDel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
  saveBtn: { paddingHorizontal: spacing[4], height: 34, borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  saveTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
