import { byDayStart } from '@/utils/calChip';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { clearParams } from '@/services/nav';
import { spot } from '@/services/spots';
import { offerUndo } from '@/services/undo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LazyMount from '@/components/design/LazyMount';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, type TextInput } from 'react-native';
import { CheckCheck, Flame, History, SlidersHorizontal, X } from 'lucide-react-native';
import TaskHistorySheet from '@/components/tasks/TaskHistorySheet';
import TaskSearchSheet from '@/components/tasks/TaskSearchSheet';
import { spacing, radius, themedStyles } from '@/theme';
import { colors } from '@/theme/colors';
import { Screen, Row, Tile, FitList } from '@/ui/layout';
import { C } from '@/ui/theme';
import { haptic } from '@/utils/haptics';
import TaskFilterSheet from '@/components/tasks/TaskFilterSheet';
import GlassAddButton from '@/ui/GlassAddButton';
import { filterTasks, taskFilterCount, EMPTY_TASK_FILTER, type TaskFilter } from '@/utils/taskFilter';
import { useCalendarStore } from '@/store/calendarStore';
import { useToday } from '@/hooks/useMinuteClock';
import { eventCoversDay, type Task } from '@/types/calendar';
import { useGoogleCalendarSync } from '@/hooks/useGoogleCalendarSync';
import WeekMonthCalendar from '@/components/tasks/WeekMonthCalendar';
import TaskRow from '@/components/tasks/TaskRow';
import { groupTasks } from '@/utils/taskGroups';
import { tagColorMap } from '@/utils/taskTags';
import TaskDetailSheet from '@/components/tasks/TaskDetailSheet';
import { useTaskDraftStore } from '@/store/taskDraftStore';
import { doneStats, cheer } from '@/utils/taskProgress';
import { deadlineHasTime, deadlineLabel } from '@/utils/taskDeadline';
import { futureDues, nextId } from '@/utils/taskRepeat';
import { openNewEvent } from '@/services/eventEditor';
import AddTaskCard, { type TaskSaveInput, type TaskFormHandle } from '@/components/tasks/AddTaskCard';
import { useQuickAdd, takeQuickAdd } from '@/services/quickAdd';
import DayDetailModal from '@/components/tasks/DayDetailModal';
import { useHolidayEvents } from '@/hooks/useHolidayEvents';
import FormFooter from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';

// Faza 3.10 (design/rn kit) — Zadania przebudowane na kitu's `src/ui/layout.tsx`
// prymitywy (Screen/Row/Tile/FitList), ten sam powód co pozostałe 3 ekrany
// (ARCHITECTURE.md §"Faza 3.10"). Układ: WeekStrip(4, padding 6) → lista
// zadań(4, fill) + Segmented + "+" inline (NIE floating FAB — spec pokazuje
// przycisk PRZY segmencie, w tej samej karcie co lista).
//
// Kafel "agenda wybranego dnia" (glance max 3 wydarzeń pod WeekStrip, był w
// design/app-design.html's `#tasks` jako środkowy rząd) USUNIĘTY na wyraźną
// prośbę usera (2026-11-02, "wywal kafelek wydarzeń pod kalendarzem") —
// dublował `DayDetailModal` (tap na dzień w WeekStrip wciąż go otwiera, pełna
// lista wydarzeń tego dnia) bez dodawania niczego nowego. Odstępstwo od
// mockupu świadome, na wyraźne życzenie, nie przeoczenie.
//
// Nagłówek: od 2026-11-16 licznik zrobionych dziś + seria dni zamiast zakresu tygodnia.
//
// `WeekMonthCalendar.tsx`/`TaskRow.tsx` BEZ ZMIAN — już matchują spec koncepcyjnie
// (patrz komentarz w WeekMonthCalendar.tsx), tylko nowy `Tile`/`FitList` dookoła.

export default function TasksScreen() {
  const s = makeS();
  const tasks = useCalendarStore((st) => st.tasks);
  const events = useCalendarStore((st) => st.events);
  const gcalEvents = useCalendarStore((st) => st.gcalEvents);
  const selectedDate = useCalendarStore((st) => st.selectedDate);
  const setSelectedDate = useCalendarStore((st) => st.setSelectedDate);
  const addTask = useCalendarStore((st) => st.addTask);
  const updateTask = useCalendarStore((st) => st.updateTask);

  const [composerOpen, setComposerOpen] = useState(false);
  // Skrót Z na komputerze (services/quickAdd.ts).
  const quickAdd = useQuickAdd((st) => st.pending);
  useEffect(() => { if (takeQuickAdd('task')) setComposerOpen(true); }, [quickAdd]);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  // Wynik wyszukiwania w całej appce → edycja tego zadania.
  // `day` (2026-12-20): wydarzenie z lupy → ten dzień z jego wydarzeniami (DayDetailModal).
  const { task: taskParam, day: dayParam, add: addParam } = useLocalSearchParams<{ task?: string; day?: string; add?: string }>();
  // `add=1` — „Dodaj zadanie” z pierwszego startu i pustego Dashboardu.
  useEffect(() => { if (addParam === '1') { setComposerOpen(true); clearParams('add'); } }, [addParam]);
  useEffect(() => {
    if (!dayParam || !/^\d{4}-\d{2}-\d{2}$/.test(dayParam)) return;
    setDetailDate(dayParam);
    clearParams('day');
  }, [dayParam]);
  useEffect(() => {
    if (!taskParam) return;
    // Widget przy zamkniętej appce: lista zadań może się jeszcze wczytywać — poczekaj na nią.
    const open = () => {
      const t = useCalendarStore.getState().tasks.find((x) => x.id === taskParam);
      if (t) setDetailId(t.id);
      clearParams('task');
    };
    if (useCalendarStore.persist.hasHydrated()) { open(); return; }
    return useCalendarStore.persist.onFinishHydration(open);
  }, [taskParam]);
  const [detailDate, setDetailDate] = useState<string | null>(null);
  const [rawFilter, setTaskFilter] = useState<TaskFilter>(EMPTY_TASK_FILTER);
  // Tag usunięty ze wszystkich zadań nie ma już chipa w filtrach — nie może dalej ukrywać listy.
  const taskFilter = useMemo(() => (rawFilter.tag && !tasks.some((t) => t.tags.includes(rawFilter.tag!)) ? { ...rawFilter, tag: null } : rawFilter), [rawFilter, tasks]);
  const [filterOpen, setFilterOpen] = useState(false);
  const titleRef = useRef<TextInput>(null);
  const formRef = useRef<TaskFormHandle | null>(null);
  const [canSave, setCanSave] = useState(false);
  const [newDay, setNewDay] = useState<string | null>(null); // „Dodaj zadanie” z okna dnia
  // Cofnięcie "ukończ" (2026-11-11) — stuknięcie w kółko od razu chowało
  // zadanie z listy BEZ żadnej drogi powrotu (ukończone nie są nigdzie
  // pokazywane), więc przypadkowe stuknięcie gubiło zadanie. Pasek "Cofnij"
  // przez kilka sekund.
  const [justDone, setJustDone] = useState<Task | null>(null);
  const [cheerText, setCheerText] = useState('');
  // Szczegóły zadania (2026-11-16): tap na kafelek / wynik szukania / widget.
  // Edycja i usuwanie z okna szczegółów otwierają się DOPIERO po jego zamknięciu
  // (dwa sheety naraz = puste okno, ten sam bug co 2026-11-11).
  const [detailId, setDetailId] = useState<string | null>(null);
  const cameFrom = useRef<string | null>(null); // 'search' albo dzień, z którego otwarto szczegóły zadania
  useFocusEffect(useCallback(() => () => { cameFrom.current = null; }, []));
  const afterDetail = useRef<{ kind: 'edit' | 'delete'; task: Task } | null>(null);
  const today = useToday();
  const stats = useMemo(() => doneStats(tasks), [tasks, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasDraft = useTaskDraftStore((st) => !!st.drafts.new);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Kosz starszy niż 30 dni → na stałe (raz przy wejściu).
  useEffect(() => { useCalendarStore.getState().purgeDeleted(); }, []);
  useEffect(() => {
    if (!justDone) return;
    const t = setTimeout(() => setJustDone(null), 5000);
    return () => clearTimeout(t);
  }, [justDone]);

  // Tagi posortowane po częstości użycia — szybki wybór w formularzu. Tylko z zadań w toku i zrobionych w
  // ostatnich 30 dniach (2026-11-29, user: "tagi naliczają się w nieskończoność") — stare same znikają z
  // podpowiedzi (zostają na zadaniach w historii); usuwanie ręczne: AddTaskCard "Usuń tagi".
  const knownTags = useMemo(() => {
    const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
    const counts = new Map<string, number>();
    for (const t of tasks) {
      if (t.status === 'deleted') continue;
      if (t.status === 'done' && (t.completedAt ?? t.updatedAt ?? '') < cutoff) continue;
      for (const tag of t.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
  }, [tasks]);

  // 2026-11-08: wydzielone do `useGoogleCalendarSync` (patrz tam) — Dashboard
  // teraz wola ten sam hook, więc "kalendarz nie ładuje się na dashbordzie"
  // (user) jest naprawione bez dublowania fetcha w dwóch miejscach.
  useGoogleCalendarSync();


  // Święta (2026-12-18, utils/holidays.ts) — tylko w kalendarzu Zadań, tryb w Ustawieniach → Kalendarz.
  const holidays = useHolidayEvents();
  const allEvents = useMemo(() => [...events, ...gcalEvents, ...holidays], [events, gcalEvents, holidays]);
  const tagColors = useMemo(() => tagColorMap(allEvents), [allEvents]);

  const detailDateEvents = useMemo(
    () => (detailDate
      ? allEvents
        .filter((e) => eventCoversDay(e, detailDate))
        .sort(byDayStart(detailDate))
      : []),
    [allEvents, detailDate],
  );

  const detailDateTasks = useMemo(
    () => (detailDate ? tasks.filter((t) => t.status === 'pending' && t.deadline?.slice(0, 10) === detailDate)
      .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')) : []),
    [tasks, detailDate],
  );

  // Kolejne powtórzenia (2026-12-28): w szczegółach dnia i jako kropka przy numerze dnia, razem ze zwykłymi terminami.
  const detailDateRepeats = useMemo(
    () => (detailDate ? tasks.filter((t) => futureDues(t, detailDate, detailDate, today).length > 0) : []),
    [tasks, detailDate, today],
  );
  const taskDaysIn = useCallback((from: string, to: string) => {
    const days = new Set<string>();
    for (const t of tasks) {
      if (t.status !== 'pending' || !t.deadline) continue;
      days.add(t.deadline.slice(0, 10));
      for (const d of futureDues(t, from, to, today)) days.add(d);
    }
    return days;
  }, [tasks, today]);

  // Filtry zamiast zakładek Wszystkie/Teraz/Bez terminu (2026-12-06, user: "wywalamy, zamiast tego przycisk
  // filtry jak w finansach — po tagu, dacie itd."): lista = zadania do zrobienia po `taskFilter`
  // (najbliższy termin pierwszy, potem bez terminu, najnowsze najpierw). "Teraz" = filtr terminu.
  const activeList = useMemo(() => filterTasks(tasks, { ...taskFilter, q: '', status: 'pending' }, today), [tasks, taskFilter, today]);
  const groups = groupTasks(activeList); // bez memo: godzina mija w trakcie dnia
  const nFilters = taskFilterCount(taskFilter);

  const handleSaveTask = (input: TaskSaveInput) => {
    const now = new Date().toISOString();
    if (editingTask) {
      // Zmieniony termin kasuje stare "Za godzinę" (reminderDate/Time miały pierwszeństwo nad nową godziną).
      const moved = (input.deadline ?? '') !== (editingTask.deadline ?? '');
      updateTask(editingTask.id, {
        title: input.title, tags: input.tags, deadline: input.deadline, subtasks: input.subtasks, alarm: input.alarm, repeat: input.repeat,
        textColor: input.textColor, edgeColor: input.edgeColor, edgeGlow: input.edgeGlow,
        ...(moved ? { reminderDate: undefined, reminderTime: undefined } : {}),
        updatedAt: now,
      });
    } else {
      addTask({
        id: genId(),
        title: input.title,
        tags: input.tags,
        deadline: input.deadline,
        subtasks: input.subtasks,
        alarm: input.alarm,
        repeat: input.repeat,
        textColor: input.textColor, edgeColor: input.edgeColor, edgeGlow: input.edgeGlow,
        status: 'pending',
        priority: 'normal',
        createdAt: now,
        updatedAt: now,
      });
    }
  };
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const closeComposer = () => { setComposerOpen(false); setEditingTask(null); setNewDay(null); setNewTitle(null); };
  // Zadanie ⇄ Wydarzenie w „+” (2026-12-26): tytuł, dzień i godzina przechodzą razem; szkic zadania zostaje, żeby powrót
  // nie zgubił kroków i tagu. Drugi arkusz dopiero po zamknięciu pierwszego (dwa naraz = puste okno).
  const toEvent = (title: string, deadline?: string) => {
    closeComposer();
    setTimeout(() => openNewEvent(deadline ? deadline.slice(0, 10) : today, {
      title,
      time: deadline && deadlineHasTime(deadline) ? deadline.slice(11, 16) : undefined,
      // '' = tytuł bez zmian: zostaje ten ze szkicu, razem z wpisanym w nim terminem („jutro 15:00”).
      back: (t, day) => { setNewTitle(t === title ? '' : t); setNewDay(day ?? null); setTimeout(() => setComposerOpen(true), 250); },
    }), 250);
  };

  const handleToggleDone = (id: string) => {
    const task = tasks.find((t) => t.id === id);
    updateTask(id, { status: 'done', updatedAt: new Date().toISOString() });
    if (task) { setJustDone(task); {
      const now = useCalendarStore.getState().tasks, nx = task.repeat ? now.find((t) => t.id === nextId(task)) : undefined;
      setCheerText(nx?.deadline ? `następne: ${deadlineLabel(nx.deadline).text}` : cheer(doneStats(now)));
    } }
  };
  const undoDone = () => {
    if (!justDone) return;
    haptic.tap();
    updateTask(justDone.id, { status: 'pending', updatedAt: new Date().toISOString() });
    setJustDone(null);
  };

  return (
    <Screen title="Zadania" right={
      // Motywacja (2026-11-16): ile dziś odhaczone + seria dni z rzędu.
      <View style={s.stats}>
        <TouchableOpacity ref={spot('task-history')} onPress={() => { haptic.tap(); setHistoryOpen(true); }} hitSlop={8} style={s.histBtn} accessibilityLabel="Historia zadań (zrobione i kosz)">
          <History size={15} color={C.txt} />
        </TouchableOpacity>
        <CheckCheck size={13} color={stats.today ? C.hi : C.mut} />
        <Text style={[s.statTxt, stats.today > 0 && { color: C.hi }]}>{stats.today} dziś</Text>
        {stats.streak > 1 && <>
          <Flame size={13} color={colors.accent.orange} />
          <Text style={[s.statTxt, { color: colors.accent.orange }]}>{stats.streak} dni</Text>
        </>}
      </View>
    }>
      <Row>
        <Tile span={4} style={s.weekTile} spot="task-week">
          <WeekMonthCalendar
            events={allEvents}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onOpenDay={setDetailDate}
            taskDaysIn={taskDaysIn}
          />
        </Tile>
      </Row>

      <Row flex={1}>
        <Tile span={4} style={s.listTile} spot="task-list">
          {activeList.length === 0 ? (
            <FitList data={[]} minRowH={62} maxRowH={66} renderItem={() => null}
              emptyText={nFilters > 0 ? 'Nic w tym filtrze' : 'Dodaj zadanie'}
              onEmptyPress={nFilters > 0 ? undefined : () => setComposerOpen(true)} />
          ) : (
            // Grupy po terminie (2026-12-29): czerwony jest nagłówek „Zaległe”, nie każdy wiersz; tytuł ma dwie linie.
            <ScrollView style={{ flex: 1 }} contentContainerStyle={s.groups} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {groups.map((g) => (
                <View key={g.key} style={s.group}>
                  <View style={s.groupHead}>
                    <Text style={[s.groupTitle, g.key === 'overdue' && { color: colors.accent.redTxt }]}>{g.title}</Text>
                    <Text style={s.groupCount}>{g.items.length}</Text>
                  </View>
                  {g.items.map((t) => (
                    <TaskRow key={t.id} task={t} group={g.key} tagColors={tagColors}
                      onToggleDone={handleToggleDone} onRequestDelete={setDeletingTask} onEdit={(x) => setDetailId(x.id)} />
                  ))}
                </View>
              ))}
            </ScrollView>
          )}
          {justDone && (
            <View style={s.undoBar}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.undoText} numberOfLines={1}>{`Zrobione: ${justDone.title}`}</Text>
                {!!cheerText && <Text style={s.undoSub} numberOfLines={1}>{cheerText}</Text>}
              </View>
              <TouchableOpacity onPress={undoDone} hitSlop={8} activeOpacity={0.7}>
                <Text style={s.undoBtn}>Cofnij</Text>
              </TouchableOpacity>
            </View>
          )}
          {/* Dół (2026-12-11, user): tylko minimalistyczne Filtry po lewej i szklany „+” po prawej;
              szukanie przeniesione do okna Filtrów. */}
          <View style={s.bottomRow}>
            <TouchableOpacity style={s.filterBtn} onPress={() => { haptic.tap(); setFilterOpen(true); }} activeOpacity={0.7} accessibilityLabel="Filtry i szukanie zadań">
              <SlidersHorizontal size={16} color={nFilters > 0 ? C.hi : C.mut} />
              <Text style={[s.filterTxt, nFilters > 0 && { color: C.hi }]} numberOfLines={1}>Filtry</Text>
              {nFilters > 0 ? (
                <View style={s.filterBadge}><Text style={s.filterBadgeTxt}>{nFilters}</Text></View>
              ) : (
                <Text style={s.filterCount}>{activeList.length}</Text>
              )}
            </TouchableOpacity>
            {nFilters > 0 && (
              <TouchableOpacity style={s.filterClear} hitSlop={6} onPress={() => { haptic.tap(); setTaskFilter(EMPTY_TASK_FILTER); }} accessibilityLabel="Wyczyść filtry">
                <X size={15} color={C.mut} />
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }} />
            <GlassAddButton spot="task-add" onPress={() => { haptic.tap(); setComposerOpen(true); }}
              accessibilityLabel={hasDraft ? 'Dokończ szkic zadania' : 'Nowe zadanie'}>
              {/* Niedokończony szkic (store/taskDraftStore.ts) — kropka na "+". */}
              {hasDraft && <View style={s.draftDot} />}
            </GlassAddButton>
          </View>
        </Tile>
      </Row>

      <LazyMount visible={filterOpen}>
        <TaskFilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)}
          onSearch={() => { setFilterOpen(false); setTimeout(() => setSearchOpen(true), 220); }} value={taskFilter} onChange={setTaskFilter} knownTags={knownTags} />
      </LazyMount>

      <LazyMount visible={searchOpen}>
        <TaskSearchSheet visible={searchOpen} onClose={() => { cameFrom.current = null; setSearchOpen(false); }} knownTags={knownTags}
          keep={cameFrom.current === 'search'} onEdit={(t) => { cameFrom.current = 'search'; setSearchOpen(false); setDetailId(t.id); }} />
      </LazyMount>

      <AppBottomSheet visible={composerOpen || !!editingTask} onClose={closeComposer} initialFocusRef={titleRef} maxHeightRatio={0.9}
        footer={
          <FormFooter onCancel={() => formRef.current?.cancel()} onSave={() => formRef.current?.save()} ok={canSave} miss="Wpisz zadanie" />
        }>
        <AddTaskCard
          editingTask={editingTask}
          onSave={handleSaveTask}
          onClose={closeComposer}
          titleRef={titleRef}
          knownTags={knownTags}
          formRef={formRef}
          onCanSave={setCanSave}
          newDay={newDay}
          newTitle={newTitle}
          onEvent={toEvent}
        />
      </AppBottomSheet>

      {/* Potwierdzenie usunięcia (2026-11-08, user: "dodac... potwierdzenie
          usunięcia taskow") — mały, nie-scrollowalny sheet zamiast natywnego
          `Alert.alert` (jedyny `Alert` w appce był tymczasową diagnostyką
          bottom-sheeta, usuniętą — appka konsekwentnie NIE używa natywnego
          chrome tam gdzie to widoczna, częsta interakcja, tylko tam gdzie
          oszczędza realną złożoność, jak natywny date/time picker wyżej). */}
      <AppBottomSheet visible={!!deletingTask} onClose={() => setDeletingTask(null)} scrollable={false}>
        {deletingTask && (
          <View style={s.confirmBody}>
            <Text style={s.confirmTitle}>Usunąć zadanie?</Text>
            <Text style={s.confirmText} numberOfLines={2}>{deletingTask.title}</Text>
            {!!deletingTask.repeat && deletingTask.status !== 'done' && <Text style={s.confirmText}>Nie pojawi się też następnym razem.</Text>}
            <View style={s.confirmActions}>
              <TouchableOpacity style={s.confirmCancel} onPress={() => { haptic.tap(); setDeletingTask(null); }} activeOpacity={0.7}>
                <Text style={s.confirmCancelLabel}>Anuluj</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.confirmDelete}
                onPress={() => {
                  // Do kosza, nie na zawsze (2026-11-16) — Historia zadań → Kosz → Przywróć.
                  haptic.warn();
                  const t = deletingTask;
                  updateTask(t.id, { status: 'deleted' });
                  offerUndo(`Do kosza: ${t.title}`, () => updateTask(t.id, { status: t.status === 'deleted' ? 'pending' : t.status }));
                  setDeletingTask(null);
                }}
                activeOpacity={0.7}
              >
                <Text style={s.confirmDeleteLabel}>Usuń</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </AppBottomSheet>

      <TaskDetailSheet
        taskId={detailId}
        tagColors={tagColors}
        onClose={() => setDetailId(null)}
        onClosed={() => {
          const a = afterDetail.current;
          afterDetail.current = null;
          if (a?.kind === 'edit') setEditingTask(a.task);
          else if (a?.kind === 'delete') setDeletingTask(a.task);
          // Zwykłe zamknięcie wraca tam, skąd otwarto: do dnia albo do szukania z tą samą frazą (2027-01-02).
          const back = cameFrom.current;
          if (a || !back) { cameFrom.current = null; return; }
          if (back === 'search') setSearchOpen(true); else { cameFrom.current = null; setDetailDate(back); }
        }}
        onEdit={(t) => { afterDetail.current = { kind: 'edit', task: t }; setDetailId(null); }}
        onDelete={(t) => { afterDetail.current = { kind: 'delete', task: t }; setDetailId(null); }}
      />

      <LazyMount visible={historyOpen}>
        <TaskHistorySheet visible={historyOpen} onClose={() => setHistoryOpen(false)} />
      </LazyMount>
      <LazyMount visible={!!detailDate}>
        <DayDetailModal
          visible={!!detailDate}
          dateYMD={detailDate ?? today}
          events={detailDateEvents}
          tasks={detailDateTasks}
          repeats={detailDateRepeats}
          tagColors={tagColors}
          onTask={(t) => { cameFrom.current = detailDate; setDetailDate(null); setTimeout(() => setDetailId(t.id), 250); }}
          onTaskDone={(id) => {
            const t = tasks.find((x) => x.id === id);
            updateTask(id, { status: 'done', updatedAt: new Date().toISOString() });
            if (t) offerUndo(`Zrobione: ${t.title}`, () => updateTask(id, { status: 'pending', updatedAt: new Date().toISOString() }));
          }}
          onTaskDelete={(t) => { setDetailDate(null); setTimeout(() => setDeletingTask(t), 250); }}
          onAddTask={(day) => { setDetailDate(null); setNewDay(day); setTimeout(() => setComposerOpen(true), 250); }}
          onClose={() => setDetailDate(null)}
        />
      </LazyMount>
    </Screen>
  );
}

function genId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const makeS = themedStyles((c) => StyleSheet.create({
  weekTile: { padding: 6 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  histBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.in2, marginRight: 6 },
  statTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: C.mut, marginRight: 4 },
  listTile: { gap: spacing[2] },
  groups: { gap: spacing[3], paddingBottom: spacing[1] },
  group: { gap: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  groupTitle: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: C.txt },
  groupCount: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  bottomRow: { flexDirection: 'row', gap: spacing[2], alignItems: 'center' },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 48, paddingHorizontal: 4 },
  filterTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: C.mut },
  filterCount: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: C.mut, opacity: 0.6 },
  filterBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' },
  filterBadgeTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: C.bg },
  filterClear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  undoBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[3],
    backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: spacing[2],
  },
  undoText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  undoSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: 1 },
  undoBtn: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.bright },
  draftDot: { position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent.orange, borderWidth: 1.5, borderColor: C.txt },
  confirmBody: { gap: spacing[2], paddingVertical: spacing[1] },
  confirmTitle: { fontSize: 18, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  confirmText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing[2], marginTop: spacing[2] },
  confirmCancel: { minHeight: 46, justifyContent: 'center', paddingHorizontal: spacing[4], borderRadius: radius.md, backgroundColor: c.ui.in },
  confirmCancelLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  confirmDelete: { minHeight: 46, justifyContent: 'center', paddingHorizontal: spacing[5], borderRadius: radius.md, backgroundColor: colors.accent.red },
  confirmDeleteLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: '#fff' },
}));

export { ErrorBoundary } from '@/components/ScreenError';
