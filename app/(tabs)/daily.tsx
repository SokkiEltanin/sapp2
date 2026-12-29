import { todayISO } from '@/utils/date';
import FitText from '@/ui/FitText';
import { useEffect, useMemo, useState } from 'react';
import LazyMount from '@/components/design/LazyMount';
import { View, Text, StyleSheet, Platform, TouchableOpacity, Pressable } from 'react-native';
import { Screen, Row, Tile, Cap, StackBar, FitList } from '@/ui/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { clearParams } from '@/services/nav';
import MonthPaceSheet, { MonthPaceRows, windowLabel } from '@/components/daily/MonthPace';
import { useExpensesStore } from '@/store/expensesStore';
import { FACT_BY_ID, CAT_LABEL } from '@/utils/facts';
import { FACT_LIST } from '@/utils/factsData';
import { useFactsStore } from '@/store/factsStore';
import FactSheet from '@/components/daily/FactSheet';
import FactIcon from '@/components/daily/FactIcon';
import { useFactTileStore } from '@/store/factTileStore';
import { useNotesStore } from '@/store/notesStore';
import NotePreview from '@/components/notes/NotePreview';
import NotePage from '@/components/notes/NotePage';
import { noteTitle } from '@/utils/notes';
import { openNote, openNewNote } from '@/services/notesNav';
import CollectionSheet, { useNewCards } from '@/components/daily/CollectionSheet';
import { useCollectionStore } from '@/store/collectionStore';
import { yearPopupFor } from '@/utils/yearCard';
import { haptic } from '@/utils/haptics';
import { Check, BarChart3, StickyNote, NotebookText } from 'lucide-react-native';
import { C, T, S, R } from '@/ui/theme';
import MoodModal from '@/components/mood/MoodModal';
import YearStory from '@/components/daily/YearStory';
import { usePopupStore } from '@/store/popupStore';
import { storyYear } from '@/utils/yearStory';
import MoodStatsSheet from '@/components/mood/MoodStatsSheet';
import GoodThingSheet from '@/components/mood/GoodThingSheet';
import BodyTile from '@/components/wellbeing/BodyTile';
import PainSheet from '@/components/wellbeing/PainSheet';
import WellbeingHistorySheet from '@/components/wellbeing/WellbeingHistorySheet';
import { isMorning, wellDayId } from '@/utils/wellbeing';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { SLEEP_LABELS } from '@/types/wellbeing';


import { useConfirmTap } from '@/hooks/useConfirmTap';
import SleepSheet from '@/components/health/SleepSheet';
import BodySheet from '@/components/health/BodySheet';
import WeightSheet from '@/components/health/WeightSheet';
import { moodColor, moodTextColor, energyGlow, MOOD_LABELS, ENERGY_LABELS, MOOD_COLORS, roundLevel } from '@/types/mood';
import { moodStreak } from '@/utils/moodReminder';
import { addQuickMood } from '@/services/moodReminders';
import { useToday } from '@/hooks/useMinuteClock';
import { useMoodStore } from '@/store/moodStore';
import { useModule } from '@/store/modulesStore';
import { useHealthStore } from '@/store/healthStore';
import { useHealthSync } from '@/hooks/useHealthSync';
import { useProfileStore } from '@/store/profileStore';
import { DEFAULT_STEPS_GOAL } from '@/utils/stepsStats';
import { sleepSummary, sleepWeek, vsAverage, fmtDur, PHASE_META, PHASE_COLOR, PHASE_ORDER } from '@/utils/sleepStats';
import { DATE_LOCALE } from '@/i18n';

// Daily (przebudowa 2026-11-13, user: "zostawiamy sen, humor, kroki; głównie
// patrzę ile spałem" + "plan lekcji / pracy na dzień z wybranymi tagami i
// zadaniami, pod spodem zapowiedź jutra"). Bez scrolla:
//   1. SEN — kompaktowo: czas, okno, wydajność, fazy. Tap → SleepSheet
//      (hipnogram, normy faz, 7 nocy, średnie godziny, dług snu).
//   2. CIEKAWOSTKA (flex, od 2026-11-16 zamiast planu dnia) + MIESIĄC DO DZIŚ.
//   3. KROKI (tap → BodySheet: StepsPanel z wykresami do stukania, waga, tętno, woda; zielony słupek = cel)
//      | HUMOR (kropki tygodnia).
// USUNIĘTE (user): wykres 7 dni humoru, trening/streaki, kafle Waga/Woda/Tętno,
// podsumowanie dnia i "zależności sen↔humor" (świadomie odrzucone).
const WD = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function energyText(e: number): string {
  const l = roundLevel(e);
  return l === 1 || l === 5 ? ENERGY_LABELS[l].toLowerCase() : `energia ${ENERGY_LABELS[l].toLowerCase()}`;
}

/** Dzień z parametru „znacznik_RRRR-MM-DD”; dziś albo brak = null. */
const dayParam = (v: string): string | null => { const d = v.split('_')[1]; return d && /^\d{4}-\d\d-\d\d$/.test(d) && d !== todayISO() ? d : null; };

export default function DailyScreen() {
  const entries = useMoodStore((st) => st.entries);
  const health = useHealthStore((st) => st.today);
  const history = useHealthStore((st) => st.history);
  const connected = useHealthStore((st) => st.connected);
  useHealthSync();
  const [moodOpen, setMoodOpen] = useState(false);
  const [moodDate, setMoodDate] = useState<string | null>(null); // wczorajsze powiadomienie stuknięte dziś
  // Ile linijek zajawki zmieści się pod tematem (2026-12-13, mały telefon: tekst wychodził poza kafel).
  const [factBox, setFactBox] = useState({ body: 0, head: 0 });
  // 0 = nie mieści się ani jedna cała linijka — sam temat (2026-12-26: linijka wychodziła przycięta w pół).
  const factLines = factBox.body > 0 ? Math.max(0, Math.min(5, Math.floor((factBox.body - factBox.head - 10) / 22))) : 5;
  // Moduły (2026-12-12): kroki = Zegarek i zdrowie, humor = Humor; jeden wyłączony → drugi na cały rząd.
  const watchOn = useModule('watch');
  const moodOn = useModule('mood');
  // Stuknięcie w przypomnienie o humorze → Daily z otwartym wpisem (hooks/useNotifeeAlertLaunch.ts).
  const { mood: moodParam, good: goodParam } = useLocalSearchParams<{ mood?: string; good?: string }>();
  useEffect(() => { if (moodParam) { setMoodDate(dayParam(moodParam)); setMoodOpen(true); clearParams('mood'); } }, [moodParam]);
  // Jedna dobra rzecz z dnia (2026-11-22): wpis w MoodModal; `good` z wyszukiwarki / statystyk
  // humoru = edycja wpisu z tego dnia (GoodThingSheet).
  const [good, setGood] = useState<{ open: boolean; date: string | null }>({ open: false, date: null });
  useEffect(() => { if (goodParam) { setGood({ open: true, date: goodParam }); clearParams('good'); } }, [goodParam]);


  const [moodStatsOpen, setMoodStatsOpen] = useState(false);
  // Samopoczucie (2026-12-21): formularz (dziś albo dzień z historii) i historia.
  const [wb, setWb] = useState<{ open: boolean; date: string | null }>({ open: false, date: null });
  const [wbHistOpen, setWbHistOpen] = useState(false);
  const { wellbeing: wbParam } = useLocalSearchParams<{ wellbeing?: string }>();
  useEffect(() => { if (wbParam) { setWb({ open: true, date: dayParam(wbParam) }); clearParams('wellbeing'); } }, [wbParam]);
  // Wynik z wyszukiwarki (2026-12-26): `body=RRRR-MM-DD` → historia ciała na tym dniu, `moodDay` → statystyki humoru.
  const [histDay, setHistDay] = useState<string | null>(null);
  const [moodDay, setMoodDay] = useState<string | null>(null);
  const { body: bodyParam, moodDay: moodDayParam } = useLocalSearchParams<{ body?: string; moodDay?: string }>();
  useEffect(() => { if (bodyParam) { setHistDay(bodyParam); setWbHistOpen(true); clearParams('body'); } }, [bodyParam]);
  useEffect(() => { if (moodDayParam) { setMoodDay(moodDayParam); setMoodStatsOpen(true); clearParams('moodDay'); } }, [moodDayParam]);
  const [knowArmed, knowTap] = useConfirmTap();
  const [sleepOpen, setSleepOpen] = useState(false);
  const [paceOpen, setPaceOpen] = useState(false);
  const [factOpen, setFactOpen] = useState(false);
  // Kolekcja: karty miesięcy + rekordy (2026-11-17). Nowa karta (zakończony miesiąc)
  // otwiera się sama raz — 1. dnia albo przy pierwszym wejściu po końcu miesiąca.
  const [coll, setColl] = useState<{ open: boolean; highlight: string | null }>({ open: false, highlight: null });
  // Podsumowanie roku (2026-12-06): 31.12 (albo pierwsze wejście w styczniu) wyskakuje karta roku —
  // highlight = "YYYY"; zamknięcie oznacza widziany rok i najnowszą kartę miesiąca (są w tym samym oknie).
  // „Twój rok” (2026-12-26): zamiast karty w Kolekcji otwiera się pełnoekranowe YearStory; wyłącznik `popupStore`.
  const popupYear = yearPopupFor();
  const [story, setStory] = useState<number | null>(null);
  const { latest: latestCard, count: cardCount, yearReady } = useNewCards(popupYear);
  useEffect(() => {
    if (!latestCard && !yearReady) return;
    const go = () => {
      if (!usePopupStore.getState().summaries) return;
      const st = useCollectionStore.getState();
      if (yearReady && popupYear! > (st.yearSeen ?? 0)) setStory(popupYear);
      else if (latestCard && latestCard > (st.cardsSeen ?? '')) setColl({ open: true, highlight: latestCard });
    };
    if (useCollectionStore.persist.hasHydrated()) go();
    return useCollectionStore.persist.onFinishHydration(go);
  }, [latestCard, yearReady, popupYear]);
  const closeStory = () => {
    // Widziany dopiero rok zakończony (31.12 / styczeń) — podgląd „na razie” nie zabiera wyskakującego okna.
    if (story != null && story === popupYear) {
      const st = useCollectionStore.getState();
      st.markYearSeen(story); // karta grudnia wyskoczy osobno, przy następnym wejściu
    }
    setStory(null);
  };
  const closeColl = () => {
    const h = coll.highlight;
    if (h) {
      const st = useCollectionStore.getState();
      if (h.length === 4) { st.markYearSeen(Number(h)); if (latestCard) st.markSeen(latestCard); }
      else st.markSeen(h);
    }
    setColl({ open: false, highlight: null });
  };
  const fact = useFactsStore((st) => (st.cur ? FACT_BY_ID[st.cur.id] ?? null : null));
  const factSeen = useFactsStore((st) => st.seen.length);
  // Ciekawostka albo notatka na jednym kaflu (2026-11-29): po "Przeczytane" domyślnie notatka, aż przyjdzie
  // nowa ciekawostka; ręczny wybór (przełącznik) obowiązuje dla bieżącej ciekawostki.
  const pinnedNote = useNotesStore((st) => st.notes.find((n) => n.pinned) ?? null);
  const notesCount = useNotesStore((st) => st.notes.length);
  const readFactId = useFactTileStore((st) => st.readId);
  const [modeFor, setModeFor] = useState<{ id: string | null; mode: 'fact' | 'note' } | null>(null);
  const autoMode: 'fact' | 'note' = fact && readFactId === fact.id ? 'note' : 'fact';
  const tileMode = modeFor && modeFor.id === (fact?.id ?? null) ? modeFor.mode : autoMode;
  const onFactTilePress = () => {
    haptic.tap();
    if (tileMode === 'fact') setFactOpen(true);
    else if (pinnedNote) openNote(pinnedNote.id);
    else if (notesCount > 0) router.push('/notes' as any); // nic nieprzypięte: lista, nie kolejna pusta notatka
    else openNewNote('text', true);
  };
  const expenses = useExpensesStore((st) => st.expenses);
  const [bodyOpen, setBodyOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const today = useToday();
  // Okno "1–N" liczone raz na dzień (nie przy każdym renderze).
  const paceNow = useMemo(() => new Date(), [today]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ciekawostka dnia — dopiero po wczytaniu stanu z pamięci (inaczej wylosowałaby od zera).
  useEffect(() => {
    const go = () => useFactsStore.getState().ensureDay(today);
    if (useFactsStore.persist.hasHydrated()) go();
    return useFactsStore.persist.onFinishHydration(go);
  }, [today]);

  const dayLabel = new Date().toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  const sleep = useMemo(() => (health && health.date === today ? sleepSummary(health) : null), [health, today]);
  const week = useMemo(() => sleepWeek({ ...history, ...(health ? { [health.date]: health } : {}) }), [history, health, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const cmp = sleep ? vsAverage(sleep.total, week) : null;

  const stepsWeek = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
      const k = keyOf(d);
      const snap = k === health?.date ? health : history[k];
      return { key: k, label: WD[d.getDay()], steps: snap?.steps ?? null };
    });
  }, [history, health, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepsGoalRaw = useProfileStore((st) => st.stepsGoal);
  const stepsGoal = stepsGoalRaw && stepsGoalRaw > 0 ? stepsGoalRaw : DEFAULT_STEPS_GOAL;
  const maxSteps = Math.max(1, stepsGoal, ...stepsWeek.map((x) => x.steps ?? 0));
  const stepsToday = health?.date === today ? health.steps : null;

  // Tylko wpisy z liczbami (2026-11-25, user: "dodałem humor i kafel zrobił się pusty, szary"): jeden
  // wpis bez energii/nastroju (NaN) psuł na Androidzie układ CAŁEGO kafla (szerokość kropki = NaN).
  const okEntries = useMemo(() => entries.filter((e) => Number.isFinite(Number(e.mood))), [entries]);
  const todayEntries = useMemo(() => okEntries.filter((e) => e.date === today), [okEntries, today]);
  const lastToday = todayEntries[todayEntries.length - 1];
  const moodSeries = useMemo(() => moodStreak(entries), [entries, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // wieczorem bez wpisu kafel lekko się wyróżnia (2026-11-18)
  const moodEvening = !lastToday && new Date().getHours() >= 18;
  // Rano (do 12:00) kafel pyta najpierw o sen (2026-12-21, user: „humor od 12, rano sen”), ale stuknięcie zawsze
  // otwiera zapis — sen na górze, pod nim humor (2026-12-21, user: „cały kafel prowadzi do statystyk, a nie do zapisu”).
  const moodLocked = !lastToday && isMorning();
  // Sen rano w tym samym kaflu (2026-12-21, user: „sen, humor i wszystko psychiczne w jednym miejscu”).
  const sleepQ = useWellbeingStore((st) => st.days.find((d) => d.id === wellDayId(today))?.sleepQ ?? null);
  const addQuickSleep = (v: number) => useWellbeingStore.getState().setDay(today, { sleepQ: v });

  const moodWeek = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
      const k = keyOf(d);
      const day = okEntries.filter((e) => e.date === k);
      const avg = (f: (e: typeof day[number]) => number) => {
        const vs = day.map(f).map(Number).filter(Number.isFinite);
        return vs.length ? vs.reduce((a, v) => a + v, 0) / vs.length : null;
      };
      return { key: k, label: WD[d.getDay()], mood: avg((e) => e.mood), energy: avg((e) => e.energy) ?? 3 };
    });
  }, [okEntries, today]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen title="Daily" right={<Text style={T.small} numberOfLines={1}>{dayLabel}</Text>}>
      {/* SEN — kompaktowo (szczegóły, hipnogram i 7 nocy w SleepSheet). */}
      {watchOn && <Row>
        <Tile span={4} onPress={() => setSleepOpen(true)}>
          <Cap l="Sen" r={sleep ? (cmp ?? 'szczegóły') : undefined} />
          {sleep ? (
            <>
              <View style={st.sleepTop}>
                <Text style={[T.numXl, st.sleepBig]} numberOfLines={1}>{fmtDur(sleep.total)}</Text>
                <Text style={[T.small, st.sleepWhen]} numberOfLines={2}>{health!.sleepFrom} – {health!.sleepTo}{sleep.efficiency != null ? `\nwydajność ${sleep.efficiency}%` : ''}</Text>
              </View>
              {sleep.hasPhases && (
                <View style={{ marginTop: 8 }}>
                  <StackBar height={8} legend={false} parts={PHASE_ORDER.map((k) => ({ label: PHASE_META[k].label, value: Math.max(0.001, sleep.phases.find((p) => p.kind === k)!.min), color: PHASE_COLOR[k] }))} />
                  <View style={st.phaseLegend}>
                    {sleep.phases.map((p) => (
                      <View key={p.kind} style={st.phaseItem}>
                        <View style={[st.phaseDot, { backgroundColor: PHASE_COLOR[p.kind] }]} />
                        <Text style={T.small} numberOfLines={1}>{PHASE_META[p.kind].label} <Text style={st.phaseMin}>{fmtDur(p.min)}</Text></Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
              {!sleep.hasPhases && (
                <Text style={[T.small, { marginTop: 6 }]} numberOfLines={2}>
                  Bez faz snu — zegarek jeszcze ich nie przesłał do Health Connect{Platform.OS === 'web' ? ' (komputer pokazuje to, co telefon wysłał ostatnio)' : ''}.
                </Text>
              )}
            </>
          ) : (
            <View style={st.sleepTop}>
              <Text style={[T.numXl, st.sleepBig, { color: C.dim }]} numberOfLines={1}>—</Text>
              <Text style={[T.small, st.sleepWhen]} numberOfLines={2}>{connected ? 'Brak danych z dzisiejszej nocy' : 'Połącz zegarek w Ustawieniach'}</Text>
            </View>
          )}
        </Tile>
      </Row>}

      {/* CIEKAWOSTKA (2026-11-16; 2.0: "temat max 3 słowa, treść zachęcająca jako skrót,
          po kliknięciu rozszerzone info", "znam to", "każda tylko raz", ta sama na tel i komp).
          Jedna na dzień — utils/facts.ts + store/factsStore.ts; tap → FactSheet.
          Od 2026-11-29 ten sam kafel pokazuje też przypiętą notatkę (z Dashboardu przeszło tam auto):
          przełącznik w nagłówku; po "Przeczytane" w oknie ciekawostki domyślnie notatka, aż przyjdzie nowa. */}
      <Row flex={1}>
        <Tile spot="daily-fact" span={4} onPress={onFactTilePress} style={st.factTile}
          accessibilityLabel={tileMode === 'note' ? (pinnedNote ? `Notatka ${noteTitle(pinnedNote)}` : notesCount > 0 ? 'Notatki' : 'Nowa notatka') : 'Ciekawostka'}>
          <View style={st.factCap}>
            <Text style={[T.cap, { flex: 1 }]} numberOfLines={1}>
              {tileMode === 'note'
                ? (pinnedNote ? noteTitle(pinnedNote) : 'Notatka')
                : (fact ? `Ciekawostka · ${CAT_LABEL[fact.cat]}` : 'Ciekawostka')}
            </Text>
            <View style={st.modeSwitch}>
              {(['fact', 'note'] as const).map((m) => (
                <Pressable key={m} hitSlop={6} onPress={() => { haptic.tap(); setModeFor({ id: fact?.id ?? null, mode: m }); }}
                  style={[st.modeBtn, tileMode === m && st.modeBtnOn]} accessibilityLabel={m === 'fact' ? 'Pokaż ciekawostkę' : 'Pokaż notatkę'}>
                  <Text style={[st.modeTxt, tileMode === m && st.modeTxtOn]}>{m === 'fact' ? 'ciekawostka' : 'notatka'}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {tileMode === 'note' ? (
            pinnedNote ? (
              <View style={{ flex: 1, minHeight: 0, marginTop: 2, overflow: 'hidden' }}>
                {pinnedNote.kind === 'list'
                  ? <NotePreview note={pinnedNote} maxLines={9} compact onToggle={(itemId) => { haptic.select(); useNotesStore.getState().toggleItem(pinnedNote.id, itemId); }} />
                  : <NotePage note={pinnedNote} />}
              </View>
            ) : (
              <View style={st.noteEmpty}>
                <StickyNote size={18} color={C.dim} />
                <Text style={[T.small, { textAlign: 'center' }]}>{notesCount > 0 ? 'Żadna notatka nie jest przypięta.' : 'Stuknij, żeby napisać.'}{'\n'}Pinezka w notatce przypina ją tutaj.</Text>
              </View>
            )
          ) : (
            <View style={st.factBody} onLayout={(e) => { const h = e.nativeEvent.layout.height; setFactBox((b) => ({ ...b, body: h })); }}>
              <View style={st.factHead} onLayout={(e) => { const h = e.nativeEvent.layout.height; setFactBox((b) => ({ ...b, head: h })); }}>
                {fact && <FactIcon fact={fact} px={3} />}
                <FitText style={[st.factTopic, { flex: 1 }]} numberOfLines={2} minimumFontScale={0.7}>{fact ? fact.topic : 'Wszystko przeczytane'}</FitText>
              </View>
              {factLines > 0 && <Text style={st.factTeaser} numberOfLines={factLines}>{fact ? fact.teaser : 'Dotknij, żeby wybrać inne dziedziny albo zacząć od nowa.'}</Text>}
            </View>
          )}
          <View style={st.factFoot}>
            {tileMode === 'note' ? (
              <Pressable style={st.notesLink} hitSlop={8} onPress={() => { haptic.tap(); router.push('/notes' as any); }} accessibilityRole="button" accessibilityLabel="Wszystkie notatki">
                <NotebookText size={16} color={C.hi} />
                <Text style={st.notesLinkTxt} numberOfLines={1}>{notesCount > 0 ? `Wszystkie notatki (${notesCount})` : 'Notatki, listy i rysunki'}</Text>
              </Pressable>
            ) : (
              <Text style={[T.small, { flex: 1 }]} numberOfLines={1}>{fact ? `${factSeen}/${FACT_LIST.length} · dotknij, by czytać dalej` : `${factSeen}/${FACT_LIST.length}`}</Text>
            )}
            {tileMode === 'fact' && fact && (
              <TouchableOpacity onPress={() => { haptic.tap(); knowTap(() => useFactsStore.getState().knowIt(today)); }} style={[st.factKnow, knowArmed && st.factKnowArmed]} hitSlop={8} accessibilityLabel={knowArmed ? 'Na pewno? Stuknij jeszcze raz' : 'Znam to — pokaż następną'}>
                <Check size={13} color={knowArmed ? C.hi : C.mut} />
                <Text style={[st.factKnowTxt, knowArmed && { color: C.hi }]}>{knowArmed ? 'Na pewno? Stuknij' : 'Znam to'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </Tile>
      </Row>

      {/* MIESIĄC DO DZIŚ (2026-11-16, user: "duży kafelek podzielić... progress miesiąca,
          porównuje pierwsze dni ostatnich miesięcy do pierwszych dni tego... prąd").
          components/daily/MonthPace.tsx, logika utils/monthPace.ts. */}
      {/* Ciało wysokie obok zwężonego Miesiąca (2026-12-21, user: „Miesiąc skondensowany, bez pasków, procenty;
          Ciało rozszerzyć i zrobić podgląd, co boli, na szybko”). Bez Samopoczucia — stary układ. */}
      {moodOn ? (
        <Row>
          <View style={{ gap: S.gap }}>
        <Tile span={2.5} spot="daily-month" onPress={() => setPaceOpen(true)}>
          <Cap l={`Miesiąc · 1–${paceNow.getDate()}`} r={`karty${cardCount != null ? ` ${cardCount}` : ''} ›`} onR={() => { haptic.tap(); setColl({ open: true, highlight: null }); }} />
          <MonthPaceRows expenses={expenses} now={paceNow} compact />
        </Tile>
            <Row>
        {watchOn && <Tile span={1} onPress={() => setBodyOpen(true)}>
          <Cap l="Kroki" r={moodOn ? undefined : stepsToday != null ? `${Math.round((stepsToday / stepsGoal) * 100)}% celu` : 'więcej'} />
          <FitText style={[T.num, stepsToday == null && { color: C.dim }]} numberOfLines={1}>{stepsToday != null ? stepsToday.toLocaleString('pl-PL') : '—'}</FitText>
          <View style={st.stepsBars}>
            {stepsWeek.map((x, i) => (
              <View key={x.key} style={st.stepCol}>
                {x.steps != null
                  ? <View style={[st.stepBar, { height: `${Math.max(8, (x.steps / maxSteps) * 100)}%` }, i === 6 && { backgroundColor: C.hi }, x.steps >= stepsGoal && { backgroundColor: C.ok }]} />
                  : <View style={st.dotEmpty} />}
              </View>
            ))}
          </View>
        </Tile>}
        {/* Kafel znikał po szybkim wpisie wieczorem (2026-11-25 i 11-30): w jednej chwili znikała zielona ramka
            wieczoru i podmieniała się cała zawartość, a kafel ma natywną animację wciśnięcia — Android (Fabric)
            gubił wtedy zawartość. Ramka ma teraz zawsze ten sam kształt (zmienia się tylko kolor), a przejście
            "bez wpisu → z wpisem" buduje kafel od nowa (`key`). */}
        {moodOn && <Tile spot="daily-mood" key={lastToday ? 'mood-logged' : moodLocked ? (sleepQ != null ? 'mood-slept' : 'mood-locked') : 'mood-empty'} span={watchOn ? 1.5 : 2.5} onPress={() => setMoodOpen(true)} style={[st.moodFrame, (moodEvening || (moodLocked && sleepQ == null)) && st.moodEvening]}>
          {/* Mini przycisk → zakładka humoru (2026-11-18): średnia, rok w pikselach, zależności.
              Reszta kafla dalej = zapisz humor. */}
          <View style={st.moodCap}>
            <FitText style={[T.cap, { flexShrink: 1, letterSpacing: -0.2 }]} minimumFontScale={0.7}>Humor</FitText>
            <Pressable style={st.moodStatsBtn} hitSlop={10} onPress={() => { haptic.tap(); setMoodStatsOpen(true); }} accessibilityLabel="Statystyki samopoczucia">
              <BarChart3 size={13} color={C.txt} />
            </Pressable>
          </View>
          {lastToday ? (
            <>
              <Text style={[T.rowHi, { color: moodTextColor(Number(lastToday.mood)) }]} numberOfLines={1}>{MOOD_LABELS[roundLevel(Number(lastToday.mood))]}</Text>
              <Text style={T.small} numberOfLines={1}>{moodSeries.days >= 2 ? `seria ${moodSeries.days} dni` : energyText(Number.isFinite(Number(lastToday.energy)) ? Number(lastToday.energy) : 3)}</Text>
              <View style={st.moodDots}>
                {moodWeek.map((d, i) => (
                  <View key={d.key} style={st.moodDotCol}>
                    {d.mood != null && d.energy != null
                      ? <View style={[st.moodDot, { backgroundColor: moodColor(d.mood), width: 6 + energyGlow(d.energy) * 7, height: 6 + energyGlow(d.energy) * 7 }, i === 6 && st.moodDotToday]} />
                      : <View style={st.dotEmpty} />}
                  </View>
                ))}
              </View>
            </>
          ) : moodLocked && sleepQ == null ? (
            <>
              <FitText style={T.rowHi} minimumFontScale={0.7}>Jak się spało?</FitText>
              <Text style={T.small} numberOfLines={1}>stuknij kolor</Text>
              <View style={st.moodQuick}>
                {([1, 2, 3, 4, 5] as const).map((l) => (
                  <Pressable key={l} hitSlop={{ top: 14, bottom: 14, left: 6, right: 6 }} onPress={() => { haptic.success(); setTimeout(() => addQuickSleep(l), 120); }} accessibilityLabel={`Sen: ${SLEEP_LABELS[l]}`}
                    style={({ pressed }) => [st.moodQuickDot, { backgroundColor: MOOD_COLORS[l] }, pressed && { transform: [{ scale: 0.85 }] }]} />
                ))}
              </View>
            </>
          ) : moodLocked ? (
            <>
              <Text style={[T.rowHi, { color: moodTextColor(sleepQ!) }]} numberOfLines={1}>Sen: {SLEEP_LABELS[sleepQ!].toLowerCase()}</Text>
              <Text style={T.small} numberOfLines={1}>stuknij, by zapisać humor</Text>
              <View style={st.moodDots}>
                {moodWeek.map((d) => (
                  <View key={d.key} style={st.moodDotCol}>
                    {d.mood != null ? <View style={[st.moodDot, { backgroundColor: moodColor(d.mood), width: 6, height: 6 }]} /> : <View style={st.dotEmpty} />}
                  </View>
                ))}
              </View>
            </>
          ) : (
            // Brak wpisu (2026-11-18, user: "zachęcić do wpisu humoru"): 5 kolorów = jedno
            // stuknięcie zapisuje humor (energia średnia); szczegóły dalej po stuknięciu kafla.
            <>
              <FitText style={T.rowHi} minimumFontScale={0.7}>Jak minął dzień?</FitText>
              <Text style={T.small} numberOfLines={1}>{moodSeries.days >= 2 ? `seria ${moodSeries.days} dni` : 'stuknij kolor'}</Text>
              <View style={st.moodQuick}>
                {([1, 2, 3, 4, 5] as const).map((l) => (
                  <Pressable key={l} hitSlop={{ top: 14, bottom: 14, left: 6, right: 6 }} onPress={() => { haptic.success(); setTimeout(() => addQuickMood(l), 120); }} accessibilityLabel={`Humor: ${MOOD_LABELS[l]}`}
                    style={({ pressed }) => [st.moodQuickDot, { backgroundColor: MOOD_COLORS[l] }, pressed && { transform: [{ scale: 0.85 }] }]} />
                ))}
              </View>
            </>
          )}
        </Tile>}
            </Row>
          </View>
          <BodyTile tall span={1.5} today={today} onOpen={() => setWb({ open: true, date: null })} onHistory={() => setWbHistOpen(true)} />
        </Row>
      ) : (
        <>
      <Row>
        <Tile span={4} spot="daily-month" onPress={() => setPaceOpen(true)}>
          <Cap l={`Miesiąc · ${windowLabel(paceNow)}`} r={`karty${cardCount != null ? ` ${cardCount}` : ''} · rekordy ›`} onR={() => { haptic.tap(); setColl({ open: true, highlight: null }); }} />
          <MonthPaceRows expenses={expenses} now={paceNow} />
        </Tile>
      </Row>
          {watchOn && <Row>
        {watchOn && <Tile span={4} onPress={() => setBodyOpen(true)}>
          <Cap l="Kroki" r={moodOn ? undefined : stepsToday != null ? `${Math.round((stepsToday / stepsGoal) * 100)}% celu` : 'więcej'} />
          <FitText style={[T.num, stepsToday == null && { color: C.dim }]} numberOfLines={1}>{stepsToday != null ? stepsToday.toLocaleString('pl-PL') : '—'}</FitText>
          <View style={st.stepsBars}>
            {stepsWeek.map((x, i) => (
              <View key={x.key} style={st.stepCol}>
                {x.steps != null
                  ? <View style={[st.stepBar, { height: `${Math.max(8, (x.steps / maxSteps) * 100)}%` }, i === 6 && { backgroundColor: C.hi }, x.steps >= stepsGoal && { backgroundColor: C.ok }]} />
                  : <View style={st.dotEmpty} />}
              </View>
            ))}
          </View>
        </Tile>}
          </Row>}
        </>
      )}

      <LazyMount visible={good.open}>
        <GoodThingSheet visible={good.open} date={good.date} onClose={() => setGood({ open: false, date: null })} />
      </LazyMount>
      <LazyMount visible={coll.open}>
        <CollectionSheet visible={coll.open} onClose={closeColl} highlight={coll.highlight} running={storyYear()}
          onYear={(y) => { closeColl(); setTimeout(() => setStory(y), 280); }} />
      </LazyMount>
      <LazyMount visible={story != null}>
        <YearStory visible={story != null} year={story ?? popupYear ?? new Date().getFullYear()} onClose={closeStory} />
      </LazyMount>
      <LazyMount visible={factOpen}>
        <FactSheet visible={factOpen} onClose={() => setFactOpen(false)} />
      </LazyMount>
      <LazyMount visible={paceOpen}>
        <MonthPaceSheet visible={paceOpen} onClose={() => setPaceOpen(false)} expenses={expenses}
          onOpenCards={() => { setPaceOpen(false); setTimeout(() => setColl({ open: true, highlight: null }), 280); }} />
      </LazyMount>
      <LazyMount visible={sleepOpen}>
        <SleepSheet visible={sleepOpen} onClose={() => setSleepOpen(false)} />
      </LazyMount>
      <LazyMount visible={bodyOpen}>
        <BodySheet visible={bodyOpen} onClose={() => setBodyOpen(false)}
          onOpenWeight={() => { setBodyOpen(false); setTimeout(() => setWeightOpen(true), 280); }} />
      </LazyMount>
      {/* Waga (2026-12-02): z karty w "Kroki i ciało" — najpierw zamknięcie tamtego okna, potem to. */}
      <LazyMount visible={weightOpen}>
        <WeightSheet visible={weightOpen} onClose={() => setWeightOpen(false)} />
      </LazyMount>
      <LazyMount visible={moodStatsOpen}>
        <MoodStatsSheet visible={moodStatsOpen} onClose={() => { setMoodStatsOpen(false); setMoodDay(null); }} expenses={expenses} day={moodDay}
          onBody={(date) => { setMoodStatsOpen(false); setMoodDay(null); setHistDay(date); setTimeout(() => setWbHistOpen(true), 280); }}
          onAdd={() => { setMoodStatsOpen(false); setTimeout(() => setMoodOpen(true), 280); }}
          onGood={(date) => { setMoodStatsOpen(false); setTimeout(() => setGood({ open: true, date }), 280); }} />
      </LazyMount>
      <LazyMount visible={wb.open}>
        <PainSheet visible={wb.open} date={wb.date} onClose={() => setWb({ open: false, date: null })} />
      </LazyMount>
      <LazyMount visible={wbHistOpen}>
        <WellbeingHistorySheet visible={wbHistOpen} day={histDay} onClose={() => { setWbHistOpen(false); setHistDay(null); }}
          onEdit={(date) => { setWbHistOpen(false); setHistDay(null); setTimeout(() => setWb({ open: true, date }), 280); }} />
      </LazyMount>
      <LazyMount visible={moodOpen}>
        <MoodModal visible={moodOpen} date={moodDate} onClose={() => { setMoodOpen(false); setMoodDate(null); }} />
      </LazyMount>
    </Screen>
  );
}

const st = StyleSheet.create({
  factTile: { gap: 8 },
  factBody: { flex: 1, justifyContent: 'center', gap: 10, paddingHorizontal: 4, overflow: 'hidden' },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  factTopic: { fontSize: 30, lineHeight: 35, fontFamily: 'Inter_900Black', letterSpacing: -0.5, color: C.hi },
  factTeaser: { fontSize: 15, lineHeight: 22, fontFamily: 'Inter_600SemiBold', color: C.txt },
  factFoot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  factCap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -4 },
  modeSwitch: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: R.chip, backgroundColor: C.in2 },
  modeBtn: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: R.chip },
  modeBtnOn: { backgroundColor: C.tile },
  notesLink: { flex: 1, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: R.inner, backgroundColor: C.in2 },
  notesLinkTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: C.hi },
  modeTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  modeTxtOn: { color: C.hi },
  noteEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  factKnow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: R.chip, borderWidth: 1, borderColor: C.line },
  factKnowArmed: { borderColor: C.hi, backgroundColor: C.in2 },
  factKnowTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: C.mut },
  sleepTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  sleepWhen: { textAlign: 'right', marginBottom: 4, flexShrink: 1 },
  sleepBig: { flexShrink: 0 },
  phaseLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 8 },
  phaseItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  phaseDot: { width: 7, height: 7, borderRadius: 4 },
  phaseMin: { color: C.hi },
  dotEmpty: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.dim },
  stepsBars: { flexDirection: 'row', gap: 3, height: 26, marginTop: 6, alignItems: 'flex-end' },
  stepCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  stepBar: { width: '75%', borderRadius: 2, backgroundColor: C.mut },
  moodCap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, marginTop: -6 },
  moodStatsBtn: { width: 22, height: 22, borderRadius: 7, backgroundColor: C.in2, alignItems: 'center', justifyContent: 'center' },
  moodQuick: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, height: 24 },
  moodQuickDot: { width: 16, height: 16, borderRadius: 8 },
  moodFrame: { borderWidth: 1, borderColor: 'transparent' },
  moodEvening: { borderColor: 'rgba(163,230,53,0.45)', backgroundColor: 'rgba(163,230,53,0.06)' },
  moodDots: { flexDirection: 'row', marginTop: 8, height: 14, alignItems: 'center' },
  moodDotCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  moodDot: { borderRadius: 7 },
  moodDotToday: { borderWidth: 1.5, borderColor: C.hi },
});
