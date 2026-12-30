import { useEffect, useMemo, useState, type RefObject } from 'react';
import { removeTaskTag } from '@/services/taskTags';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { openPicker } from '@/services/picker';
import { X, Check, ChevronDown, ChevronUp, Trash2, CalendarClock, CalendarDays, Minus, Plus } from 'lucide-react-native';
import StepsEditor from './StepsEditor';
import { newStep } from '@/utils/taskProgress';
import ColorPicker from '@/components/notes/ColorPicker';
import { useTaskDraftStore } from '@/store/taskDraftStore';
import Segmented from '@/components/design/Segmented';
import { NEW_KINDS } from './newKinds';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { ymd, todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { deadlineHasTime, parseDeadline } from '@/utils/taskDeadline';
import { parseTaskWhen, taskWhenDeadline } from '@/utils/taskWhen';
import { firstDue, nextDue, repeatLabel, weekdayOf, WEEKDAY_CHIPS } from '@/utils/taskRepeat';
import type { Task, Subtask, TaskAlarm, TaskRepeat } from '@/types/calendar';
import { DATE_LOCALE, tr } from '@/i18n';
import { plural } from '@/utils/plural';

// Dodawanie zadania (2026-10-30, user: "może od razu z... działające zadania"). Jedno
// pole terminu napędza kategoryzację na TERAZ/TERMINOWE/BEZTERMINOWE w tasks.tsx
// (deadline <= dziś → TERAZ, deadline w przyszłości → TERMINOWE, brak → BEZTERMINOWE)
// — stąd szybki wybór "Dziś/Jutro/Za tydzień/Bez terminu" zamiast pełnego date-pickera
// (brak zainstalowanej biblioteki do tego, a te trzy opcje pokrywają realny use-case
// bez nowej zależności). Tag — jedno pole tekstowe, nie lista: `Task.tags` to string[],
// ale UI dla wielu tagów naraz to rozbudowa na później, jeśli user tego zażąda.
//
// KONTROLOWANY przez rodzica (`onClose`), nie własny stan otwarcia (2026-10-30,
// user: "zależy nam na przestrzeni... chcę mieć zamiast tam przycisk w prawym nad
// navbarem") — wcześniej ten komponent sam renderował pełnoszerokościowy
// przycisk-wyzwalacz zajmujący stały wiersz w scrollu; teraz wyzwalacz to pływający
// FAB w tasks.tsx (nad navbarem, nie zajmuje miejsca na liście), ten komponent
// renderuje WYŁĄCZNIE formularz.
//
// Przebudowany na `AppBottomSheet` (2026-11-02, kontynuacja migracji z Faza 3.6) —
// `visible`/`return null` USUNIĘTE (martwy kod: jedyny caller, `tasks.tsx`, już
// wołał `visible` jako literał `true`, bo faktyczną widoczność kontrolował
// otaczający `Modal`; teraz kontroluje ją `AppBottomSheet` w `tasks.tsx`). Własny
// `card` (tło/border/radius/padding) ZDJĘTY — sheet sam daje to tło, drugie "pudełko
// w pudełku" dublowałoby chrome. Tytuł "Nowe zadanie" dodany na górze — odpowiednik
// spec's `taskAdd` popupu (`.st`/`.sh`), bez redundantnej drugiej linii "Dodaj",
// której mockup używa jako generycznego szablonu wszystkich popupów formularzy.
//
// `editingTask` + "Dokładny termin" (2026-11-08, user: "edycja zadan, mozliwosc
// ustawienia przy dodawaniu terminu dokładnego w stylu samsunga scroll plus
// klikalny kalendarz" + "dodac edycje... taskow") — dwie osobne prośby, ten sam
// plik. Edycja: ten sam formularz co dodawanie (jak `AddExpenseModal`'s
// `editingExpense`), wstępnie wypełniony z `editingTask`, `onSave` zamiast `onAdd`
// (parent w `tasks.tsx` decyduje `addTask` vs `updateTask` po tym czy
// `editingTask` było ustawione przy otwarciu). Dokładny termin: PIĄTY chip
// otwiera naTYWny `DateTimePickerAndroid` (data → potem godzina, połączone w
// jedno) — to DOKŁADNIE ten sam, już sprawdzony wzorzec co w `AddExpenseModal`
// (`openDatePicker`), świadomie NIE własny UI kalendarza/scrolla do budowania —
// na Samsungu z One UI to WŁAŚNIE jest "styl Samsunga" (systemowy dialog, nie
// jego imitacja).
const DEADLINE_OPTIONS = [
  { key: 'none', label: 'Brak' }, // krótko (2026-12-30), żeby wszystkie terminy mieściły się w jednym rzędzie
  { key: 'today', label: 'Dziś' },
  { key: 'tomorrow', label: 'Jutro' },
  { key: 'week', label: 'Za tydzień' },
] as const;
type DeadlineChoice = (typeof DEADLINE_OPTIONS)[number]['key'] | 'custom';

// Godzina także przy Dziś/Jutro/Za tydzień (2026-11-25, user: "jak klikam dzisiaj, żeby godzina była
// do wybrania — teraz tylko dokładny termin ma datę i godzinę, bez sensu, jak chcę zaplanować coś
// na dziś na 15"). Bez godziny = cały dzień (jak dotąd). Z godziną → wybór przypomnienia.
type HM = { h: number; m: number };
const hm2 = (n: number) => String(n).padStart(2, '0');
const fmtHM = (t: HM) => `${hm2(t.h)}:${hm2(t.m)}`;
const ALARM_OPTIONS: { key: TaskAlarm; label: string }[] = [
  { key: 'notify', label: 'Powiadomienie' },
  { key: 'alarm', label: 'Alarm' },
  { key: 'off', label: 'Bez' },
];

function formatCustomLabel(d: Date, hasTime: boolean): string {
  const day = d.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
  if (!hasTime) return day;
  const time = d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}

export interface TaskSaveInput {
  title: string; tags: string[]; deadline?: string; subtasks?: Subtask[]; alarm?: TaskAlarm; repeat?: TaskRepeat;
  textColor?: string; edgeColor?: string; edgeGlow?: boolean;
}
// Kolory zadania (2026-12-06): mniejszy zestaw niż w notatkach + "Moja paleta" i kreator z ColorPicker.
const TASK_COLORS = ['#F87171', '#FB923C', '#FBBF24', '#A3E635', '#4ADE80', '#2DD4BF', '#38BDF8', '#60A5FA', '#A78BFA', '#F472B6'];

const REPEAT_OPTIONS: { unit: TaskRepeat['unit'] | null; label: string }[] = [
  { unit: null, label: 'Nie' }, { unit: 'day', label: 'Co dzień' }, { unit: 'week', label: 'Co tydzień' }, { unit: 'month', label: 'Co miesiąc' },
];
const dayLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });

export interface TaskFormHandle { save: () => void; cancel: () => void }

export default function AddTaskCard({
  editingTask,
  onSave,
  onClose,
  titleRef,
  knownTags = [],
  formRef,
  onCanSave,
  newDay,
  newTitle,
  onEvent,
}: {
  editingTask?: Task | null;
  onSave: (input: TaskSaveInput) => void;
  onClose: () => void;
  // Fokus (i klawiatura) z rodzica przez `AppBottomSheet`'s `initialFocusRef`
  // (2026-11-11) — goły `autoFocus` w RN `Modal`u na Androidzie nie otwierał
  // klawiatury, patrz komentarz w AppBottomSheet.tsx.
  titleRef?: RefObject<TextInput | null>;
  // Tagi już użyte w innych zadaniach (2026-11-11) — szybki wybór jednym
  // stuknięciem zamiast przepisywać "UR" za każdym razem.
  knownTags?: string[];
  // Zapis i anulowanie z przyklejonej stopki arkusza (2026-12-26): przycisk „Dodaj” był na końcu przewijanej
  // treści i znikał pod klawiaturą albo po rozwinięciu koloru.
  formRef?: RefObject<TaskFormHandle | null>;
  onCanSave?: (ok: boolean) => void;
  // Dzień z kalendarza („Dodaj zadanie” w oknie dnia) — od razu ustawiony termin.
  newDay?: string | null;
  // Powrót z formularza wydarzenia: tytuł mógł się tam zmienić.
  newTitle?: string | null;
  // Przełącznik Zadanie | Wydarzenie (tylko nowe zadanie).
  onEvent?: (title: string, deadline?: string) => void;
}) {
  const s = makeS();
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('');
  const [deadlineChoice, setDeadlineChoice] = useState<DeadlineChoice>('none');
  const [customDeadline, setCustomDeadline] = useState<Date | null>(null);
  // Edytowany deadline date-only (z szybkich chipów) NIE ma godziny — bez tej
  // flagi edycja pokazywała i zapisywała sztuczne "00:00" (2026-11-11).
  const [customHasTime, setCustomHasTime] = useState(false);
  const [quickTime, setQuickTime] = useState<HM | null>(null);   // godzina dla Dziś/Jutro/Za tydzień
  const [alarm, setAlarm] = useState<TaskAlarm>('notify');
  // Powtarzanie (2026-12-27, utils/taskRepeat.ts): bez terminu startuje dziś; dni tygodnia bez wyboru = dzień terminu.
  const [repeat, setRepeat] = useState<TaskRepeat | undefined>(undefined);
  // Kroki / kamienie milowe (2026-11-16) — też edytowalne w szczegółach zadania.
  const [steps, setSteps] = useState<Subtask[]>([]);
  // Kolor tytułu / krawędzi kafelka (+ gradient od krawędzi). `colorFor` = która paleta jest otwarta.
  const [textColor, setTextColor] = useState<string | undefined>(undefined);
  const [edgeColor, setEdgeColor] = useState<string | undefined>(undefined);
  const [edgeGlow, setEdgeGlow] = useState(false);
  const [colorFor, setColorFor] = useState<'text' | 'edge' | null>(null);

  // Kopia robocza (2026-11-16, store/taskDraftStore.ts): klucz = id edytowanego
  // zadania albo 'new'. `ready` dopiero po wczytaniu szkicu — inaczej pierwszy zapis
  // pustego formularza skasowałby szkic, zanim wróci.
  const draftKey = editingTask?.id ?? 'new';
  const [hydrated, setHydrated] = useState(() => useTaskDraftStore.persist.hasHydrated());
  useEffect(() => useTaskDraftStore.persist.onFinishHydration(() => setHydrated(true)), []);
  const [ready, setReady] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);

  const pickDay = (day: string) => {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    if (day === todayISO()) { setDeadlineChoice('today'); return; }
    if (day === ymd(tomorrow)) { setDeadlineChoice('tomorrow'); return; }
    setDeadlineChoice('custom'); setCustomDeadline(new Date(`${day}T12:00:00`)); setCustomHasTime(false);
  };
  const fillFromTask = () => {
    setTitle(editingTask?.title ?? '');
    setTag(editingTask?.tags[0] ?? '');
    setSteps(editingTask?.subtasks ?? []);
    const dl = editingTask?.deadline;
    setCustomDeadline(null);
    setCustomHasTime(false);
    setQuickTime(null);
    setAlarm(editingTask?.alarm ?? 'notify');
    setRepeat(editingTask?.repeat);
    setTextColor(editingTask?.textColor); setEdgeColor(editingTask?.edgeColor); setEdgeGlow(!!editingTask?.edgeGlow); setColorFor(null);
    if (!dl) { if (!editingTask && newDay) pickDay(newDay); else setDeadlineChoice('none'); return; }
    // Dziś/jutro (z godziną albo bez) wraca na swój szybki chip, reszta = "Dokładny termin".
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const quick = dl.slice(0, 10) === todayISO() ? 'today' : dl.slice(0, 10) === ymd(tomorrow) ? 'tomorrow' : null;
    if (quick) {
      setDeadlineChoice(quick);
      if (deadlineHasTime(dl)) { const d = parseDeadline(dl); setQuickTime({ h: d.getHours(), m: d.getMinutes() }); }
      return;
    }
    setDeadlineChoice('custom');
    setCustomDeadline(parseDeadline(dl));
    setCustomHasTime(deadlineHasTime(dl));
  };

  useEffect(() => {
    fillFromTask();
    if (!hydrated) { setReady(false); return; }
    // Szkic starszy niż ostatnia zmiana zadania (np. z komputera) cofnąłby ją (2026-12-26).
    const raw = useTaskDraftStore.getState().drafts[draftKey];
    const stale = !!raw && !!editingTask?.updatedAt && raw.savedAt < editingTask.updatedAt;
    if (stale) useTaskDraftStore.getState().clear(draftKey);
    const d = stale ? undefined : raw;
    if (d) {
      setTitle(d.title);
      setTag(d.tag);
      setSteps(d.steps);
      setDeadlineChoice(d.deadlineChoice as DeadlineChoice);
      setCustomDeadline(d.custom ? new Date(d.custom) : null);
      setCustomHasTime(d.customHasTime);
      setQuickTime(d.quickTime ?? null);
      const quick = d.deadlineChoice === 'today' || d.deadlineChoice === 'tomorrow' || d.deadlineChoice === 'week';
      if (quick && d.deadline && ymd(new Date(d.savedAt)) !== todayISO()) {
        setDeadlineChoice('custom'); setCustomDeadline(parseDeadline(d.deadline)); setCustomHasTime(deadlineHasTime(d.deadline));
      }
      setAlarm(d.alarm ?? 'notify');
      setRepeat(d.repeat);
      setTextColor(d.textColor); setEdgeColor(d.edgeColor); setEdgeGlow(!!d.edgeGlow);
      setRestoredAt(d.savedAt);
      if (newDay && !editingTask) { setQuickTime(null); pickDay(newDay); }
    } else setRestoredAt(null);
    if (newTitle != null && !editingTask) { if (newTitle) setTitle(newTitle); setRestoredAt(null); }
    setReady(true);
  }, [editingTask, hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // Krok wpisany bez „+” liczy się przy zapisie i w szkicu (2026-12-27).
  const [pending, setPending] = useState('');
  const [stepsKey, setStepsKey] = useState(0);
  const allSteps = useMemo(() => (pending.trim() ? [...steps, newStep(pending.trim())] : steps), [steps, pending]);

  const computeDeadline = (): string | undefined => {
    if (deadlineChoice === 'custom' && customDeadline) {
      const hh = String(customDeadline.getHours()).padStart(2, '0');
      const mm = String(customDeadline.getMinutes()).padStart(2, '0');
      return customHasTime ? `${ymd(customDeadline)}T${hh}:${mm}:00` : ymd(customDeadline);
    }
    if (deadlineChoice === 'none' || deadlineChoice === 'custom') return undefined;
    const d = new Date();
    if (deadlineChoice === 'tomorrow') d.setDate(d.getDate() + 1);
    else if (deadlineChoice === 'week') d.setDate(d.getDate() + 7);
    const day = deadlineChoice === 'today' ? todayISO() : ymd(d);
    return quickTime ? `${day}T${fmtHM(quickTime)}:00` : day;
  };
  const isQuick = deadlineChoice === 'today' || deadlineChoice === 'tomorrow' || deadlineChoice === 'week';

  // Każda zmiana → szkic. Edycja bez zmian względem zadania = brak szkicu.
  useEffect(() => {
    if (!ready) return;
    const st = useTaskDraftStore.getState();
    if (editingTask) {
      const unchanged = title === editingTask.title && tag === (editingTask.tags[0] ?? '')
        && JSON.stringify(allSteps) === JSON.stringify(editingTask.subtasks ?? [])
        && (computeDeadline() ?? '') === (editingTask.deadline ?? '')
        && alarm === (editingTask.alarm ?? 'notify')
        && JSON.stringify(repeat ?? null) === JSON.stringify(editingTask.repeat ?? null)
        && textColor === editingTask.textColor && edgeColor === editingTask.edgeColor && edgeGlow === !!editingTask.edgeGlow;
      if (unchanged) { st.clear(draftKey); return; }
    }
    st.save(draftKey, { title, tag, deadlineChoice, custom: customDeadline ? customDeadline.toISOString() : null, customHasTime, quickTime, alarm, repeat, textColor, edgeColor, edgeGlow, steps: allSteps, deadline: computeDeadline() });
  }, [ready, title, tag, deadlineChoice, customDeadline, customHasTime, quickTime, alarm, repeat, textColor, edgeColor, edgeGlow, allSteps]); // eslint-disable-line react-hooks/exhaustive-deps

  const discardDraft = () => {
    haptic.tap();
    useTaskDraftStore.getState().clear(draftKey);
    setRestoredAt(null);
    fillFromTask();
  };

  // Termin z tytułu (2026-12-20, audyt UX, utils/taskWhen.ts): „Kupić mleko jutro 18:00” → przy zapisie tytuł
  // „Kupić mleko”, termin jutro 18:00. Tylko nowe zadanie bez wybranego terminu; podpowiedź pod tytułem, × = ignoruj.
  const [ignoreWhen, setIgnoreWhen] = useState(false);
  const when = useMemo(() => (!editingTask && deadlineChoice === 'none' && !ignoreWhen ? parseTaskWhen(title) : null),
    [editingTask, deadlineChoice, ignoreWhen, title]);
  // Też dla terminu wpisanego w tytule („jutro 15:00”) — wtedy da się wybrać alarm (2026-12-26).
  const timedDeadline = (() => { const dl = when ? taskWhenDeadline(when) : computeDeadline(); return dl && deadlineHasTime(dl) ? parseDeadline(dl) : null; })();
  const baseDeadline = when ? taskWhenDeadline(when) : computeDeadline();
  /** Termin i powtarzanie do zapisu: pierwszy pasujący dzień, dzień miesiąca zapamiętany (31. nie zjeżdża na 28.). */
  const plannedRepeat = repeat ?? when?.repeat; // wybór w formularzu wygrywa z „co wtorek” z tytułu
  const planned = (() => {
    const repeat = plannedRepeat;
    if (!repeat) return { deadline: baseDeadline, repeat: undefined };
    const base = baseDeadline ?? todayISO();
    // Edycja: przesunięty termin zadania „co wtorek” przestawia też dzień tygodnia, o ile user nie ruszył dni sam.
    const was = editingTask?.repeat;
    const follow = repeat.unit === 'week' && was?.days?.length === 1 && repeat.days?.length === 1 && was.days[0] === repeat.days[0] && base.slice(0, 10) !== editingTask?.deadline?.slice(0, 10);
    const days = follow ? undefined : repeat.days;
    const day = firstDue(base, { ...repeat, days });
    const dom = Number(day.slice(8, 10));
    // Edycja bez zmiany dnia zostawia zapamiętany dzień miesiąca (termin 28.02 z serii „31.”).
    const keep = repeat === when?.repeat && repeat.dom ? repeat.dom : editingTask?.repeat?.dom && editingTask.deadline?.slice(0, 10) === day ? editingTask.repeat.dom : dom;
    const { days: _d, dom: _m, ...rest } = repeat;
    const plan: TaskRepeat = repeat.unit === 'week' ? { ...rest, days: days?.length ? days : [weekdayOf(day)] } : repeat.unit === 'month' ? { ...rest, dom: keep } : rest;
    return { deadline: day + base.slice(10), repeat: plan };
  })();
  const pickRepeat = (unit: TaskRepeat['unit'] | null) => {
    haptic.select();
    const { series, seq } = repeat ?? editingTask?.repeat ?? {};
    if (unit && deadlineChoice === 'none' && !when) setDeadlineChoice('today'); // powtarzanie potrzebuje dnia
    if (!unit && when?.repeat) setIgnoreWhen(true); // „Nie” przy „co wtorek” w tytule = nie czytaj terminu z tytułu
    setRepeat(unit ? { unit, every: 1, ...(series ? { series, seq } : {}) } : undefined);
  };
  const stepRepeat = (d: number) => { haptic.tick(); setRepeat((x) => { const r = x ?? when?.repeat; return r ? { ...r, every: Math.min(99, Math.max(1, r.every + d)) } : r; }); };
  const toggleDay = (day: number) => {
    if (!planned.repeat) return;
    haptic.select();
    // Dopóki dni nie wybrano, zaznaczony jest dzień terminu: pierwsze stuknięcie go zastępuje („co czwartek” jednym ruchem).
    if (!plannedRepeat?.days?.length) { setRepeat((x) => { const r = x ?? when?.repeat; return r ? { ...r, days: [day] } : r; }); return; }
    const cur = planned.repeat.days ?? [];
    const days = cur.includes(day) ? cur.filter((x) => x !== day) : [...cur, day].sort((a, b) => a - b);
    if (days.length) setRepeat((x) => { const r = x ?? when?.repeat; return r ? { ...r, days } : r; });
  };
  const canSave = title.trim().length > 0;
  useEffect(() => { onCanSave?.(canSave); }, [canSave]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setIgnoreWhen(false);
    useTaskDraftStore.getState().clear(draftKey);
    setRestoredAt(null);
    setTitle('');
    setTag('');
    setDeadlineChoice('none');
    setCustomDeadline(null);
    setCustomHasTime(false);
    setQuickTime(null);
    setAlarm('notify');
    setRepeat(undefined);
    setTextColor(undefined); setEdgeColor(undefined); setEdgeGlow(false); setColorFor(null);
    setSteps([]); setPending(''); setStepsKey((k) => k + 1); setMore(false);
    onClose();
  };

  // Tryb usuwania tagów (2026-11-29, user: "móc usuwać tagi — naliczają się w nieskończoność"): widoczny przycisk
  // zamiast ukrytego przytrzymania; pokazuje wszystkie tagi z × (usuwa ze wszystkich zadań, z "Cofnij").
  const [tagEdit, setTagEdit] = useState(false);
  const [more, setMore] = useState(false);
  const extras = [
    planned.repeat ? repeatLabel(planned.repeat, planned.deadline) : '',
    allSteps.length ? `${allSteps.length} ${plural(allSteps.length, 'krok', 'kroki', 'kroków')}` : '',
    tag.trim() && !knownTags.slice(0, 6).includes(tag.trim()) ? `#${tag.trim()}` : '',
    textColor || edgeColor ? 'własny kolor' : '',
  ].filter(Boolean).map((x) => tr(x));

  const pickCustomDeadline = () => {
    haptic.tap();
    const base = customDeadline ?? new Date();
    openPicker({
      value: base,
      mode: 'date',
      onChange: (dateEvent, selectedDate) => {
        if (dateEvent.type !== 'set' || !selectedDate) return;
        // Sam dzień już się liczy; „Anuluj” na godzinie nie kasuje daty (2026-12-27).
        const day = new Date(selectedDate);
        const keep = deadlineChoice === 'custom' && customHasTime && customDeadline;
        if (keep) day.setHours(keep.getHours(), keep.getMinutes(), 0, 0); else day.setHours(0, 0, 0, 0);
        setCustomDeadline(day); setCustomHasTime(!!keep); setDeadlineChoice('custom');
        openPicker({
          value: selectedDate,
          mode: 'time',
          is24Hour: true,
          onChange: (timeEvent, selectedTime) => {
            if (timeEvent.type !== 'set' || !selectedTime) return;
            const combined = new Date(selectedDate);
            combined.setHours(selectedTime.getHours(), selectedTime.getMinutes(), 0, 0);
            setCustomDeadline(combined);
            setCustomHasTime(true);
            setDeadlineChoice('custom');
          },
        });
      },
    });
  };

  const pickQuickTime = () => {
    haptic.tap();
    const base = new Date();
    if (quickTime) base.setHours(quickTime.h, quickTime.m, 0, 0);
    else base.setHours(base.getHours() + 1, 0, 0, 0);
    openPicker({
      value: base,
      mode: 'time',
      is24Hour: true,
      onChange: (ev, picked) => {
        if (ev.type !== 'set' || !picked) return;
        setQuickTime({ h: picked.getHours(), m: picked.getMinutes() });
      },
    });
  };

  const handleSave = () => {
    const trimmedTitle = when ? when.cleaned : title.trim();
    if (!trimmedTitle) return;
    haptic.success();
    const deadline = planned.deadline;
    const trimmedTag = tag.trim();
    onSave({ title: trimmedTitle, tags: trimmedTag ? [trimmedTag] : [], deadline, repeat: planned.repeat, subtasks: allSteps.length ? allSteps : undefined, alarm: deadline && deadlineHasTime(deadline) ? alarm : undefined, textColor, edgeColor, edgeGlow: edgeColor ? edgeGlow : undefined });
    reset();
  };

  if (formRef) formRef.current = { save: handleSave, cancel: reset };

  return (
    <View style={s.card}>
      <Text style={s.title}>{editingTask ? 'Edytuj zadanie' : 'Nowe zadanie'}</Text>
      {!editingTask && onEvent && (
        <View style={s.kind}>
          <Segmented options={NEW_KINDS} activeKey="task" onChange={(k) => { if (k === 'event') onEvent(when ? when.cleaned : title.trim(), when ? taskWhenDeadline(when) : computeDeadline()); }} />
        </View>
      )}
      {restoredAt && (
        <View style={s.draftRow}>
          <Text style={s.draftTxt} numberOfLines={1}>Przywrócono szkic z {new Date(restoredAt).toLocaleString(DATE_LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
          <TouchableOpacity onPress={discardDraft} hitSlop={8}><Text style={s.draftBtn}>Wyczyść</Text></TouchableOpacity>
        </View>
      )}
      <TextInput
        ref={titleRef}
        value={title}
        onChangeText={setTitle}
        placeholder="Co trzeba zrobić?"
        placeholderTextColor={colors.text.muted}
        style={s.titleInput}
        returnKeyType="done"
        onSubmitEditing={handleSave}
        submitBehavior="blurAndSubmit"
      />
      {when && (
        <View style={s.whenRow}>
          <CalendarClock size={13} color={colors.text.secondary} />
          <Text style={s.whenTxt} numberOfLines={1}>{`termin z tytułu: ${when.label}`}</Text>
          <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); setIgnoreWhen(true); }} accessibilityLabel="Nie ustawiaj terminu z tytułu">
            <X size={14} color={colors.text.muted} />
          </TouchableOpacity>
        </View>
      )}
      <Text style={s.sectionLabel}>Termin</Text>
      <View style={[s.chips, s.dueRow]}>
        {DEADLINE_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.key}
            style={[s.chip, s.dueChip, !when && deadlineChoice === opt.key && s.chipActive]}
            onPress={() => { haptic.tap(); setDeadlineChoice(opt.key); if (opt.key === 'none') setRepeat(undefined); }}
            activeOpacity={0.7}
          >
            <Text style={[s.chipLabel, !when && deadlineChoice === opt.key && s.chipLabelActive]}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[s.chip, s.dueChip, s.chipDate, deadlineChoice === 'custom' && s.chipActive]}
          onPress={pickCustomDeadline}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Dokładny termin"
        >
          {/* Sam kalendarz; po wybraniu obok niego data. */}
          <CalendarDays size={18} color={deadlineChoice === 'custom' ? colors.bg.primary : colors.text.secondary} />
          {deadlineChoice === 'custom' && customDeadline && <Text style={[s.chipLabel, s.chipLabelActive]}>{formatCustomLabel(customDeadline, customHasTime)}</Text>}
        </TouchableOpacity>
      </View>
      {isQuick && (
        <View style={s.chips}>
          <TouchableOpacity style={[s.chip, !quickTime && s.chipActive]} onPress={() => { haptic.select(); setQuickTime(null); }} activeOpacity={0.7}>
            <Text style={[s.chipLabel, !quickTime && s.chipLabelActive]}>Cały dzień</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.chip, !!quickTime && s.chipActive]} onPress={pickQuickTime} activeOpacity={0.7} accessibilityLabel="Wybierz godzinę">
            <Text style={[s.chipLabel, !!quickTime && s.chipLabelActive]}>{quickTime ? `o ${fmtHM(quickTime)}` : 'O godzinie…'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {timedDeadline && (
        <>
          <Text style={s.sectionLabel}>Przypomnienie</Text>
          <View style={s.chips}>
            {ALARM_OPTIONS.map((o) => (
              <TouchableOpacity key={o.key} style={[s.chip, alarm === o.key && s.chipActive]} onPress={() => { haptic.select(); setAlarm(o.key); }} activeOpacity={0.7}>
                <Text style={[s.chipLabel, alarm === o.key && s.chipLabelActive]}>{o.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {timedDeadline.getTime() <= Date.now() && (
            <Text style={s.hint}>Ta godzina już minęła — przypomnienie się nie pokaże.</Text>
          )}
        </>
      )}
      {knownTags.length > 0 && (
        <>
          <Text style={s.sectionLabel}>Tag</Text>
          <View style={s.chips}>
            {knownTags.slice(0, 6).map((t) => (
              <TouchableOpacity key={t} style={[s.tagChip, tag.trim() === t && s.chipActive]} onPress={() => { haptic.tap(); setTag(tag.trim() === t ? '' : t); }}
                onLongPress={() => { haptic.longPress(); if (tag.trim() === t) setTag(''); removeTaskTag(t); }} delayLongPress={450} activeOpacity={0.7}
                accessibilityState={{ selected: tag.trim() === t }} accessibilityHint="Przytrzymaj, by usunąć tag ze wszystkich zadań">
                <Text style={[s.chipLabel, tag.trim() === t && s.chipLabelActive]}>#{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
      {/* „Więcej” (2026-12-29): nowy tag, powtarzanie, kolor i kroki; zamknięte mówi, co jest ustawione. */}
      <TouchableOpacity style={s.moreBtn} onPress={() => { haptic.tap(); setMore((x) => !x); }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: more }}>
        <View style={{ flex: 1 }}>
          <Text style={s.moreTitle}>{more ? 'Mniej' : 'Więcej'}</Text>
          {!more && <Text style={s.moreSub} numberOfLines={2}>{extras.length ? extras.join(' · ') : 'powtarzanie, kroki, kolor, nowy tag'}</Text>}
        </View>
        {more ? <ChevronUp size={18} color={colors.text.muted} /> : <ChevronDown size={18} color={colors.text.muted} />}
      </TouchableOpacity>
      {more && (
        <View style={s.moreBox}>
      <Text style={s.sectionLabel}>Powtarzanie</Text>
      <View style={s.repeatOpts}>
        {REPEAT_OPTIONS.map((o) => {
          const on = (plannedRepeat?.unit ?? null) === o.unit;
          return (
            <TouchableOpacity key={o.label} style={[s.chip, s.repeatOpt, on && s.chipActive]} onPress={() => pickRepeat(o.unit)} activeOpacity={0.7} accessibilityState={{ selected: on }}>
              <Text style={[s.chipLabel, on && s.chipLabelActive]} numberOfLines={1}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {planned.repeat && planned.deadline && (
        <View style={s.repeatBox}>
          <View style={s.repeatRow}>
            <Text style={s.repeatTxt}>{repeatLabel(planned.repeat, planned.deadline)}</Text>
            <TouchableOpacity style={s.stepBtn} onPress={() => stepRepeat(-1)} hitSlop={6} accessibilityLabel="Mniej"><Minus size={16} color={colors.text.primary} /></TouchableOpacity>
            <Text style={s.stepNum}>{planned.repeat.every}</Text>
            <TouchableOpacity style={s.stepBtn} onPress={() => stepRepeat(1)} hitSlop={6} accessibilityLabel="Więcej"><Plus size={16} color={colors.text.primary} /></TouchableOpacity>
          </View>
          {planned.repeat.unit === 'week' && (
            <View style={s.dayRow}>
              {WEEKDAY_CHIPS.map((d) => {
                const on = !!planned.repeat?.days?.includes(d.day);
                return (
                  <TouchableOpacity key={d.day} style={[s.dayChip, on && s.chipActive]} onPress={() => toggleDay(d.day)} activeOpacity={0.7} accessibilityState={{ selected: on }}>
                    <Text style={[s.chipLabel, on && s.chipLabelActive]}>{d.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          <Text style={s.hint}>{planned.repeat.unit === 'day' && planned.repeat.every > 1
            ? `Pierwsze ${dayLabel(planned.deadline)}. Kolejne liczę od dnia, w którym je zrobisz.`
            : `Pierwsze ${dayLabel(planned.deadline)}, potem ${dayLabel(nextDue(planned.deadline, planned.repeat, planned.deadline.slice(0, 10)))}. Nowe pojawia się po odhaczeniu.`}</Text>
        </View>
      )}
      <Text style={s.sectionLabel}>Kroki</Text>
      <StepsEditor key={stepsKey} steps={steps} onChange={setSteps} onPending={setPending} placeholder="Np. „Zebrać źródła”" />
      {/* Kolor zwinięty w jedną linię (2026-12-10, user: "zajmuje miejsce i chaos") —
          po prawej podgląd kropek; tap rozwija Tekst/Krawędź/Gradient + paletę. */}
      <TouchableOpacity style={s.colorRow} activeOpacity={0.7}
        onPress={() => { haptic.select(); setColorFor(colorFor ? null : 'text'); }}>
        <Text style={[s.sectionLabel, { marginTop: 0 }]}>Kolor</Text>
        <View style={s.colorPeek}>
          <View style={[s.colorDot, textColor ? { backgroundColor: textColor } : s.colorDotNone]} />
          <View style={[s.colorDot, edgeColor ? { backgroundColor: edgeColor } : s.colorDotNone]} />
          <Text style={s.colorPeekLabel}>{textColor || edgeColor ? 'zmień' : 'domyślny'} {colorFor ? '▴' : '▾'}</Text>
        </View>
      </TouchableOpacity>
      {colorFor && (
        <View style={s.chips}>
          {([['text', 'Tekst', textColor], ['edge', 'Krawędź', edgeColor]] as const).map(([k, l, col]) => (
            <TouchableOpacity key={k} style={[s.chip, s.colorChip, colorFor === k && s.chipActive]} activeOpacity={0.7}
              onPress={() => { haptic.select(); setColorFor(k); }}>
              <View style={[s.colorDot, col ? { backgroundColor: col } : s.colorDotNone]} />
              <Text style={[s.chipLabel, colorFor === k && s.chipLabelActive]}>{l}</Text>
            </TouchableOpacity>
          ))}
          {edgeColor && (
            <TouchableOpacity style={[s.chip, edgeGlow && s.chipActive]} activeOpacity={0.7} onPress={() => { haptic.select(); setEdgeGlow((x) => !x); }}>
              <Text style={[s.chipLabel, edgeGlow && s.chipLabelActive]}>Gradient</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {colorFor && (
        <View style={{ gap: spacing[2] }}>
          <ColorPicker base={TASK_COLORS} size={26} value={colorFor === 'text' ? textColor : edgeColor}
            onPick={(c) => (colorFor === 'text' ? setTextColor(c) : setEdgeColor(c))} />
          {(colorFor === 'text' ? textColor : edgeColor) && (
            <TouchableOpacity style={[s.chip, { alignSelf: 'flex-start' }]} activeOpacity={0.7}
              onPress={() => { haptic.tap(); if (colorFor === 'text') setTextColor(undefined); else { setEdgeColor(undefined); setEdgeGlow(false); } }}>
              <Text style={s.chipLabel}>{colorFor === 'text' ? 'Domyślny tekst' : 'Kolor z tagu'}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      <Text style={s.sectionLabel}>Nowy tag</Text>
      <TextInput
        value={tag}
        onChangeText={setTag}
        placeholder="Nowy tag, np. UR"
        placeholderTextColor={colors.text.muted}
        style={s.tagInput}
        autoCapitalize="characters"
        returnKeyType="done"
        onSubmitEditing={handleSave}
      />
      {knownTags.length > 0 && (
        <View style={s.chips}>
          <TouchableOpacity style={[s.tagChip, tagEdit && s.tagEditOn]} onPress={() => { haptic.tap(); setTagEdit((x) => !x); }} activeOpacity={0.7}>
            {tagEdit ? <Check size={12} color={colors.bg.primary} /> : <Trash2 size={12} color={colors.text.secondary} />}
            <Text style={[s.chipLabel, tagEdit && s.chipLabelActive]}>{tagEdit ? 'gotowe' : 'usuń tagi'}</Text>
          </TouchableOpacity>
          {tagEdit && knownTags.map((t) => (
            <TouchableOpacity key={t} style={s.tagChip} onPress={() => { if (tag.trim() === t) setTag(''); removeTaskTag(t); }} activeOpacity={0.7} accessibilityLabel={`Usuń tag ${t}`}>
              <Text style={s.chipLabel}>#{t}</Text>
              <X size={12} color={colors.accent.redTxt} />
            </TouchableOpacity>
          ))}
        </View>
      )}
        </View>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { gap: spacing[2] },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  whenTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  draftTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  draftBtn: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, marginBottom: spacing[1] },
  kind: { flexDirection: 'row' },
  titleInput: {
    fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary,
    backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 12,
  },
  tagInput: {
    fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary,
    backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 11,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  tagChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing[3], minHeight: 40, paddingVertical: 4, borderRadius: radius.md, backgroundColor: c.ui.in },
  tagEditOn: { backgroundColor: c.text.bright },
  moreBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 52, marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in },
  moreTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  moreSub: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: 1 },
  moreBox: { gap: spacing[2] },
  colorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[1], paddingVertical: 2 },
  colorPeek: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: c.ui.in },
  colorPeekLabel: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginLeft: 2 },
  sectionLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: spacing[1] },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  dueRow: { gap: 6 }, // pięć przycisków w jednym rzędzie także na wąskim telefonie
  dueChip: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 8 },
  chipDate: { flexDirection: 'row', gap: 6 },
  chipActive: { backgroundColor: c.text.bright },
  repeatOpts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  repeatOpt: { flexGrow: 1, flexShrink: 0, alignItems: 'center', paddingHorizontal: spacing[2] },
  repeatBox: { gap: spacing[2], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  repeatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  repeatTxt: { flex: 1, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  stepBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in2 },
  stepNum: { minWidth: 22, textAlign: 'center', fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  dayRow: { flexDirection: 'row', gap: 4 },
  dayChip: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in2 },
  colorChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  colorDot: { width: 10, height: 10, borderRadius: 5 },
  colorDotNone: { borderWidth: 1, borderColor: c.text.muted },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelActive: { color: c.bg.primary },
  hint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
}));
