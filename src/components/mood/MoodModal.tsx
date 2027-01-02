import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { X, Trash2, BookOpen, SquarePen } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { type MoodEntry, MOOD_COLORS, MOOD_LABELS, ENERGY_LABELS, roundLevel } from '@/types/mood';
import { removeWithUndo } from '@/services/undo';
import { useMoodStore } from '@/store/moodStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { goodExample, goodMemory } from '@/utils/goodThings';
import { PRESET_TAGS, sortMoodTags, levelSignal } from '@/utils/moodTags';
import MoodPad from '@/components/design/MoodPad';
import FormFooter from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { Scale } from '@/components/wellbeing/PainSheet';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useHealthStore } from '@/store/healthStore';
import { SLEEP_LABELS } from '@/types/wellbeing';
import { isMorning, wellDayId } from '@/utils/wellbeing';
import { fmtMin } from '@/utils/insights';
import { DATE_LOCALE } from '@/i18n';

const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

// Port z sapp (MoodCheckInModal.tsx) + NOWA sekcja "Pamiętnik" w JEDNYM modalu (user,
// 2026-10-31: "humor... z taką siatką jak w sapp i opcjonalnym tekstem, zapisywanym tym
// razem w formie pamiętnika DZIEŃ DATA"). Zamiast dwóch osobnych modali (check-in +
// historia), jeden "Humor" surface z przełącznikiem widoku w headerze.
//
// Przebudowa na `AppBottomSheet` (2026-11-02, user: "animacje jak blur wylatuje...
// wyglądało 1do1 jak tam" — mockup ma KAŻDĄ interakcję jako bottom sheet z blur
// backdropem, nie pełnoekranowy `Modal` ze slide'm, którym to było dotąd).
// `AppBottomSheet` od Fazy 3.15 (2026-11-04) jest WŁASNYM `Modal`-em, nie
// `@gorhom/bottom-sheet` — zwykły `TextInput`/`ScrollView` z 'react-native',
// bez specjalnych `BottomSheet*` wariantów (ten sheet nie ma gestu
// przeciągania, więc nie ma już z czym konkurować o dotyk/fokus).
//
// Model danych: BEZ nowego pola na "dziennik dnia" — `MoodEntry.note` jest już
// per-wpisem notatką; widok "Pamiętnik" grupuje wpisy po `date` pod nagłówkiem
// "DZIEŃ · {data}" i renderuje notatki jak akapity dziennika. "Dopisać więcej o dniu"
// = zrobić kolejny check-in tego dnia z własną notatką — nie osobny rekord do pilnowania.
export default function MoodModal({ visible, onClose, date }: { visible: boolean; onClose: () => void; /** inny dzień niż dziś (z powiadomienia) */ date?: string | null }) {
  const s = makeS();
  const entries = useMoodStore((st) => st.entries);
  const addEntry = useMoodStore((st) => st.addEntry);
  const updateEntry = useMoodStore((st) => st.updateEntry);

  const [view, setView] = useState<'checkin' | 'diary'>('checkin');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mood, setMood] = useState<number | undefined>();
  const [energy, setEnergy] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  // Jedna dobra rzecz z dnia (2026-11-22) — osobny store (jedna na dzień), tu tylko wygodne pole.
  const goodItems = useGoodThingsStore((st) => st.items);
  const setGoodFor = useGoodThingsStore((st) => st.setForDate);
  const [good, setGood] = useState('');

  // Dzień z chwili otwarcia: zapis o 00:01 należy do wieczoru, w którym zaczęto (2027-01-02).
  const openedOn = useMemo(() => todayISO(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayStr = date ?? openedOn;
  const sleepDate = (editingId ? entries.find((e) => e.id === editingId)?.date : null) ?? todayStr;
  const sleepQ = useWellbeingStore((st) => st.days.find((d) => d.id === wellDayId(sleepDate))?.sleepQ ?? null);
  const sleepMin = useHealthStore((st) => st.history[sleepDate]?.sleepMinutes ?? null);
  const todayCount = useMemo(() => entries.filter((e) => e.date === todayStr).length, [entries, todayStr]);
  const editingEntry = editingId ? entries.find((e) => e.id === editingId) ?? null : null;
  const ordinal = editingEntry ? null : todayCount + 1;

  // Zależność na `levelSignal` (bucket -1/0/1), NIE na surowym continuous
  // `mood`/`energy` (2026-11-08) — od Fazy 3.16 te wartości zmieniają się przy
  // KAŻDYM throttlowanym kroku przeciągania (setki razy na jeden gest), a
  // `sortMoodTags` i tak patrzy tylko na te 3 kubełki wewnątrz, więc
  // przeliczanie przy każdej mikro-zmianie było czystym, kosztownym
  // (56 tagów × historia wpisów) marnotrawstwem współtworzącym lag przy
  // przeciąganiu — tagi i tak nie mogły wizualnie zmienić kolejności między
  // tymi mikro-krokami.
  const sortedPresetTags = useMemo(
    () => sortMoodTags(mood, energy, entries),
    [levelSignal(mood), levelSignal(energy), entries],
  );
  const allDisplayTags = [...tags.filter((t) => !PRESET_TAGS.includes(t)), ...sortedPresetTags];
  // Zawinięte zamiast paska w bok (2026-12-29): 8 najbardziej pasujących + zaznaczone, reszta pod „więcej”.
  const [allTags, setAllTags] = useState(false);
  const [shownDays, setShownDays] = useState(30); // cały pamiętnik naraz blokował ekran na sekundę (2026-12-31)
  const goodBy = useMemo(() => new Map(goodItems.map((g) => [g.date, g.text])), [goodItems]);
  const shortTags = allDisplayTags.filter((t, i) => i < 8 || tags.includes(t));

  const resetForm = () => {
    setEditingId(null); setSleepTouched(false); setMood(undefined); setEnergy(undefined); setNote(''); setTags([]); setCustomTag(''); setGood('');
  };

  useEffect(() => {
    if (!visible) { resetForm(); setView('checkin'); }
    else setGood(useGoodThingsStore.getState().items.find((g) => g.date === todayStr)?.text ?? '');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dobra rzecz zapisuje się też przy zamknięciu bez „Zapisz” (2026-12-26: wpisany tekst przepadał, gdy nie było nastroju).
  const keepGood = () => {
    const date = editingEntry?.date ?? todayStr;
    const old = goodItems.find((g) => g.date === date)?.text ?? '';
    if (good.trim() && good.trim() !== old) setGoodFor(date, good);
  };
  const handleClose = () => { haptic.tap(); keepGood(); resetForm(); onClose(); };

  const openForEdit = (entry: MoodEntry) => {
    haptic.tap();
    keepGood();
    setEditingId(entry.id);
    setMood(entry.mood); setEnergy(entry.energy); setNote(entry.note ?? ''); setTags(entry.tags);
    setGood(goodItems.find((g) => g.date === entry.date)?.text ?? '');
    setView('checkin');
  };

  const addCustomTag = () => {
    const t = customTag.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t]);
    setCustomTag('');
  };
  const toggleTag = (tag: string) => { haptic.toggle(!tags.includes(tag)); setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag])); };

  const canSave = !!mood && !!energy;
  const memory = mood != null && mood < 2.6 && !good.trim() ? goodMemory(goodItems, todayStr) : null;
  // Sama dobra rzecz, bez nastroju, też da się zapisać.
  const goodChanged = !!good.trim() && good.trim() !== (goodItems.find((g) => g.date === (editingEntry?.date ?? todayStr))?.text ?? '');
  // Sam sen też (2026-12-31): rano kafel prosi o sen, a formularz kazał zaznaczyć nastrój.
  const [sleepTouched, setSleepTouched] = useState(false);
  const sleepFirst = !date && !editingEntry && todayCount === 0 && isMorning();
  const handleSave = () => {
    if (!canSave) { if (goodChanged || (sleepTouched && sleepQ != null)) handleClose(); return; }
    haptic.success();
    const now = new Date().toISOString();
    // Własny tag bez Entera też się liczy (2027-01-02: znikał bez słowa).
    const extra = customTag.trim().toLowerCase();
    const allTagged = extra && !tags.includes(extra) ? [...tags, extra] : tags;
    const goodDate = editingEntry?.date ?? todayStr;
    if (good.trim() || goodItems.some((g) => g.date === goodDate)) setGoodFor(goodDate, good);
    if (editingEntry) {
      updateEntry(editingEntry.id, { mood, energy, note: note.trim() || undefined, tags: allTagged, updatedAt: now });
    } else {
      addEntry({ id: genId(), date: todayStr, mood: mood!, energy: energy!, note: note.trim() || undefined, tags: allTagged, createdAt: now, updatedAt: now });
    }
    resetForm();
    onClose();
  };

  // Usunięcie wpisu (2026-12-27; dotąd dało się go tylko poprawić). „Cofnij” jak wszędzie; dobra rzecz dnia zostaje.
  const handleDelete = () => {
    if (!editingEntry) return;
    haptic.medium();
    removeWithUndo(useMoodStore, 'entries', editingEntry, `Usunięto humor: ${ddmm(editingEntry.date)}`);
    resetForm();
    setView('diary');
  };

  // Kropki historii (DESIGN.md §Komponenty "MoodPad – ... kropki historii 7 dni")
  // — `MoodPad` już UMIAŁ to renderować (`history` prop, `histDot` styl), tylko
  // nikt tu go nie podawał. Jeden punkt na dzień (ostatni check-in tego dnia,
  // jeśli było kilka), ostatnie 7 dni z wpisem, posortowane rosnąco. Edytowany
  // wpis wyłączony (inaczej duplikowałby się z żywą kropką poniżej). Żywa,
  // przeciągana wartość dopisana jako OSTATNI element — `MoodPad` celowo
  // wyklucza ostatni element z przygaszonych kropek (`history.slice(0, -1)`),
  // bo on i tak jest już pokazany jako jasna, animowana kropka.
  const recentHistory = useMemo(() => {
    const byDate = new Map<string, MoodEntry>();
    for (const e of entries) {
      if (editingEntry && e.id === editingEntry.id) continue;
      const prev = byDate.get(e.date);
      if (!prev || e.createdAt > prev.createdAt) byDate.set(e.date, e);
    }
    return [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((e) => ({ mood: e.mood, energy: e.energy }));
  }, [entries, editingEntry]);
  const padHistory = useMemo(
    () => [...recentHistory, { mood: mood ?? 3, energy: energy ?? 3 }] as { mood: number; energy: number }[],
    [recentHistory, mood, energy],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, MoodEntry[]>();
    for (const e of entries) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, list]) => [date, list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))] as const);
  }, [entries]);

  const chipColor = mood ? MOOD_COLORS[roundLevel(mood)] : undefined;

  const header = (
    <View style={s.header}>
      <View style={s.flex1}>
        <Text style={s.title}>
          {view === 'diary' ? 'Pamiętnik' : editingEntry ? 'Edytuj wpis' : date ? `Humor: ${ddmm(date)}` : ordinal === 1 ? 'Jak się czujesz?' : `Humor ${ordinal}. raz dziś`}
        </Text>
        {view === 'checkin' && (
          <Text style={s.subtitle}>
            {(date ? new Date(`${date}T12:00:00`) : new Date()).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}
            {!editingEntry && todayCount > 0 ? ` · masz już ${todayCount} ${date ? 'tego dnia' : 'dziś'}` : ''}
          </Text>
        )}
      </View>
      <TouchableOpacity
        onPress={() => { haptic.tap(); setView((v) => (v === 'checkin' ? 'diary' : 'checkin')); }}
        style={s.iconBtn}
        hitSlop={8}
        accessibilityLabel={view === 'checkin' ? 'Dziennik' : 'Nowy wpis'}
      >
        {view === 'checkin' ? <BookOpen size={17} color={colors.text.secondary} /> : <SquarePen size={17} color={colors.text.secondary} />}
      </TouchableOpacity>
      {view === 'diary' && (
        <TouchableOpacity onPress={handleClose} style={s.iconBtn} hitSlop={8} accessibilityLabel="Zamknij">
          <X size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      )}
    </View>
  );

  // Sen w tym samym miejscu co humor (2026-12-21, user: „sen, humor i wszystko psychiczne w jednym miejscu”); rano na samej górze.
  const sleepScale = (
    <Scale label="Jak się spało?" hint={sleepMin ? `zegarek: ${fmtMin(sleepMin)}` : undefined} value={sleepQ ?? undefined} labels={SLEEP_LABELS}
      onPick={(v) => { setSleepTouched(true); useWellbeingStore.getState().setDay(sleepDate, { sleepQ: sleepQ === v ? undefined : v }); }} />
  );
  const footer = view === 'checkin' ? (
    <FormFooter onCancel={() => { resetForm(); onClose(); }} onSave={handleSave} ok={canSave || goodChanged || (sleepTouched && sleepQ != null)} miss="Zaznacz nastrój"
      left={editingEntry && (
        <TouchableOpacity style={s.delBtn} onPress={handleDelete} activeOpacity={0.8} accessibilityLabel="Usuń wpis"><Trash2 size={16} color={colors.accent.redTxt} /></TouchableOpacity>
      )} />
  ) : undefined;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={handleClose}
      header={header}
      footer={footer}
      // 2026-11-08, user: "jak klikam dodaj humor to nie widac całej siatki
      // jakby bo nie wysuwa sie wystarczająco wysoko" — ten sheet ma więcej
      // treści nad siatką (tagi + notatka) niż inne popupy, domyślne 78%
      // wysokości ekranu je ucinało. Reszta appki zostaje przy domyślnym.
      maxHeightRatio={0.92}
      // Zaczęty wpis nie znika od stuknięcia obok; „wstecz” w pamiętniku wraca do wpisu (2027-01-02).
      guard={[mood, energy, note, tags, customTag]}
      guardKey={editingId ?? 'new'}
      onBack={() => { if (view !== 'diary') return false; setView('checkin'); return true; }}
    >
      {view === 'checkin' ? (
        <View style={s.checkinBody}>
          {sleepFirst && sleepScale}
          {/* Siatka pierwsza (2026-12-27, wybór usera): jedyne wymagane pole było ostatnie i pod krawędzią ekranu. */}
          <View style={s.padSection}>
            <Text style={s.sectionLabel}>Nastrój i energia</Text>
            <Text style={s.hint}>Przeciągnij kółko albo stuknij w siatkę.</Text>
            <MoodPad mood={mood} energy={energy} onChange={(m, e) => { setMood(m); setEnergy(e); }} onClear={() => { setMood(undefined); setEnergy(undefined); }} big history={padHistory} />
          </View>

          <View style={s.section}>
            <Text style={s.sectionLabel}>Co czujesz?</Text>
            <View style={s.tagsRow}>
                {(allTags ? allDisplayTags : shortTags).map((tag) => {
                  const selected = tags.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      style={[s.tagChip, selected && { backgroundColor: chipColor ?? colors.text.bright }]}
                      onPress={() => toggleTag(tag)}
                      activeOpacity={0.7}
                    >
                      <Text style={[s.tagChipLabel, selected && s.tagChipLabelActive]}>{tag}</Text>
                    </TouchableOpacity>
                  );
                })}
              {allDisplayTags.length > shortTags.length && (
                <TouchableOpacity style={s.tagChip} onPress={() => { haptic.tap(); setAllTags((v) => !v); }} activeOpacity={0.7} accessibilityState={{ expanded: allTags }}>
                  <Text style={[s.tagChipLabel, { color: colors.text.primary }]}>{allTags ? 'mniej' : `więcej (${allDisplayTags.length - shortTags.length})`}</Text>
                </TouchableOpacity>
              )}
              <TextInput
                value={customTag}
                onChangeText={setCustomTag}
                placeholder="+ własny"
                placeholderTextColor={colors.text.muted}
                style={s.customTagInput}
                onSubmitEditing={addCustomTag}
                returnKeyType="done"
              />
            </View>
          </View>

          {!sleepFirst && sleepScale}

          {/* Jedna dobra rzecz dnia W MIEJSCU notatki (2026-11-22, user: "opcjonalna, w miejscu
              notatki"). Stare notatki wpisów zostają w pamiętniku. W gorszy dzień (humor < Tak sobie)
              pod polem "Pamiętasz?" ze starą dobrą rzeczą. */}
          <View style={s.section}>
            <Text style={s.sectionLabel}>Jedna dobra rzecz {date || (editingEntry && editingEntry.date !== todayStr) ? 'tego dnia' : 'dziś'} (opcjonalnie)</Text>
            <TextInput
              value={good}
              onChangeText={setGood}
              placeholder={`Co dziś było dobrego? np. ${goodExample(editingEntry?.date ?? todayStr)}`}
              placeholderTextColor={colors.text.muted}
              style={s.noteInput}
              maxLength={240}
              multiline
              textAlignVertical="top"
            />
            {memory && <Text style={s.memory}>Pamiętasz? {new Date(`${memory.date}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })}: {memory.text}</Text>}
          </View>
        </View>
      ) : (
        <View style={s.diaryBody}>
          {byDay.length === 0 ? (
            <Text style={s.empty}>Pamiętnik jest jeszcze pusty — zapisz pierwszy nastrój.</Text>
          ) : (
            byDay.slice(0, shownDays).map(([date, list]) => (
              <View key={date} style={s.daySection}>
                <Text style={s.dayHeader}>DZIEŃ · {formatDiaryDate(date)}</Text>
                {goodBy.get(date) ? <Text style={s.diaryGood}>✦ {goodBy.get(date)}</Text> : null}
                {list.map((e) => (
                  <TouchableOpacity key={e.id} style={s.entryCard} onPress={() => openForEdit(e)} activeOpacity={0.7}>
                    <View style={s.entryTopRow}>
                      <View style={s.entryMoodRow}>
                        <View style={[s.entryDot, { backgroundColor: MOOD_COLORS[roundLevel(e.mood)] }]} />
                        <Text style={s.entryMood}>{MOOD_LABELS[roundLevel(e.mood)]} · {ENERGY_LABELS[roundLevel(e.energy)]}</Text>
                      </View>
                      <Text style={s.entryTime}>{new Date(e.createdAt).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}</Text>
                    </View>
                    {e.tags.length > 0 && (
                      <View style={s.entryTags}>
                        {e.tags.map((t) => <Text key={t} style={s.entryTag}>#{t}</Text>)}
                      </View>
                    )}
                    {e.note && <Text style={s.entryNote}>{e.note}</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            ))
          )}
          {byDay.length > shownDays && (
            <TouchableOpacity style={s.more} onPress={() => setShownDays((n) => n + 30)}>
              <Text style={s.moreTxt}>Pokaż starsze</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

function genId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function formatDiaryDate(dateYmd: string): string {
  const d = new Date(`${dateYmd}T12:00:00`);
  const s = d.toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const makeS = themedStyles((c) => StyleSheet.create({
  flex1: { flex: 1 },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  moreTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  header: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2],
    paddingBottom: spacing[2],
  },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  subtitle: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  iconBtn: {
    width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in,
  },

  checkinBody: { paddingTop: spacing[1], gap: spacing[4] },
  diaryBody: { paddingTop: spacing[3] },
  section: { gap: spacing[2] },
  padSection: { gap: spacing[1] },
  sectionLabel: {
    fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary,
    textTransform: 'uppercase', letterSpacing: 0.5,
  },
  hint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginBottom: spacing[2] },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  customTagInput: {
    fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.primary,
    backgroundColor: c.ui.in, borderRadius: radius.full,
    paddingHorizontal: 14, height: 38, width: 96,
  },
  tagChip: {
    height: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.ui.in,
  },
  tagChipLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  tagChipLabelActive: { color: c.bg.primary },

  memory: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_700Bold', color: c.accent.orange },
  diaryGood: { fontSize: 13, lineHeight: 17, fontFamily: 'Inter_700Bold', color: c.accent.orange, marginBottom: spacing[1] },
  noteInput: {
    fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary,
    backgroundColor: c.ui.in, borderRadius: radius.md,
    padding: spacing[3], minHeight: 84,
  },

  delBtn: { width: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },

  empty: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6] },
  daySection: { marginBottom: spacing[5] },
  dayHeader: {
    fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.muted,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing[2],
  },
  entryCard: {
    backgroundColor: c.ui.in, borderRadius: radius.md,
    padding: spacing[3], marginBottom: spacing[2], gap: spacing[1],
  },
  entryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  entryMoodRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  entryDot: { width: 8, height: 8, borderRadius: 4 },
  entryMood: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  entryTime: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  entryTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  entryTag: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  entryNote: { fontSize: 13, fontFamily: 'Inter_400Regular', color: c.text.secondary, marginTop: 2, lineHeight: 18 },
}));
