import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Switch, Platform } from 'react-native';
import { openPicker } from '@/services/picker';
import FitText from '@/ui/FitText';
import { CalendarDays, Clock, AlignLeft, Trash2, Palette } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import FormFooter from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Segmented from '@/components/design/Segmented';
import { NEW_KINDS } from '@/components/tasks/newKinds';
import { useTaskDraftStore } from '@/store/taskDraftStore';
import { useFormDraftStore, draftTime, type FormDraft } from '@/store/formDraftStore';
import { useEventEditor, closeEventEditor } from '@/services/eventEditor';
import { useCalendarStore } from '@/store/calendarStore';
import { googleCalendarService } from '@/services/googleCalendarService';
import { refreshGoogleCalendarNow } from '@/hooks/useGoogleCalendarSync';
import { GCAL_COLORS, dayDiff, seriesDayMoved, seriesTimeMoved, eventRangeOk, moveDate, moveEnd, moveStart, nextHourSpan, type EventInput } from '@/utils/googleCalendarMap';
import { ymd } from '@/utils/date';
import { addDaysISO } from '@/utils/etat';
import { haptic } from '@/utils/haptics';
import { useConfirmTap } from '@/hooks/useConfirmTap';
import type { CalendarEvent } from '@/types/calendar';

// Formularz wydarzenia w stylu Samsunga (2026-11-15, user: "edycja eventów kalendarza
// Google... formularz super jak na samsungu"): tytuł, "Cały dzień", początek i koniec
// (data + godzina z systemowych okienek), wiele dni, kolor, opis; Zapisz / Usuń.
// Wydarzenie Google → zapis w Kalendarzu Google (googleCalendarService.saveEvent), od
// razu też lokalnie (bez czekania na pobranie). Lokalne → calendarStore (synchronizacja).
// Komputer: wydarzeń Google nie da się tam zapisać (brak logowania z Androida).
const SERIES = [{ key: 'one', label: 'Tylko to' }, { key: 'next', label: 'To i następne' }, { key: 'all', label: 'Cała seria' }];
const SPLIT_ERR = {
  fail: 'Nie udało się w Kalendarzu Google (sieć albo logowanie). Nic się nie zmieniło.',
  foreign: 'Tej serii nie da się podzielić: prowadzi ją ktoś inny albo ma nietypowe powtarzanie.',
  rule: 'Tej serii nie da się przesunąć na inny dzień, bo powtarza się w kilka dni albo według dnia miesiąca. Zmień ją w Kalendarzu Google.',
};
const COLORS = Object.values(GCAL_COLORS);
const DAYS = ['niedz', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob'];
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const dateLabel = (d: string) => { const x = new Date(`${d}T00:00:00`); return `${DAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}${x.getFullYear() !== new Date().getFullYear() ? ` ${x.getFullYear()}` : ''}`; };
const pad = (n: number) => String(n).padStart(2, '0');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, TIME_RE = /^\d{2}:\d{2}$/;

export default function EventEditSheet() {
  const s = makeS();
  const req = useEventEditor((st) => st.req);
  const editing = req && 'event' in req ? req.event : null;
  const task = req && 'newOn' in req ? req.task : undefined;
  // Fokus na tytule nowego wydarzenia przez `initialFocusRef` (2026-12-20, audyt UX): goły `autoFocus` w `Modal`u na Androidzie nie otwierał klawiatury.
  const titleRef = useRef<TextInput>(null);
  const isGcal = !!editing?.id.startsWith('gcal-');
  const [f, setF] = useState<EventInput>({ title: '', date: ymd(new Date()), allDay: false });
  // Powtarzające się wydarzenie Google (2026-12-28): zapis i usunięcie jednego dnia albo całej serii.
  const [scope, setScope] = useState<'one' | 'next' | 'all'>('one');
  const nextOnes = scope === 'next' && !!editing?.seriesId;
  const all = scope === 'all' && !!editing?.seriesId;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, tapDel] = useConfirmTap();

  useEffect(() => {
    if (!req) return;
    setErr(null); setBusy(false); setScope('one');
    if ('event' in req) {
      const e = req.event;
      setF({ title: e.title, description: e.description ?? '', date: e.date.slice(0, 10), endDate: e.endDate, startTime: e.startTime, endTime: e.endTime, allDay: e.allDay || !e.startTime, color: e.color });
    } else {
      // Kopia robocza nowego wydarzenia (2026-12-15): zamknięcie bez „Dodaj” jej nie kasuje.
      const d = useFormDraftStore.getState().drafts.event as FormDraft<EventInput> | undefined;
      if (req.draft) { setF({ title: req.draft.title, description: '', date: req.newOn, allDay: true, color: GCAL_COLORS['7'] }); setDraftAt(null); return; }
      if (req.task) {
        const x: EventInput = { title: req.task.title || d?.data.title || '', description: d?.data.description ?? '', ...(req.task.time ? { date: req.newOn, startTime: '09:00', endTime: '10:00' } : nextHourSpan(req.newOn)), allDay: false, color: d?.data.color ?? GCAL_COLORS['7'] };
        setF(req.task.time ? { ...x, ...moveStart(x, req.task.time) } : x);
        setDraftAt(null);
        return;
      }
      // Dzień zawsze ze stuknięcia (2026-12-26) — szkic z innego dnia otwierał formularz z cudzą datą.
      if (d) { setF({ ...d.data, ...moveDate(d.data, req.newOn) }); setDraftAt(d.savedAt); return; }
      fillNew(req.newOn);
    }
    setDraftAt(null);
  }, [req]);
  const [draftAt, setDraftAt] = useState<string | null>(null);
  function fillNew(day: string) {
    setF({ title: '', description: '', ...nextHourSpan(day), allDay: false, color: GCAL_COLORS['7'] });
  }
  useEffect(() => {
    if (!req || 'event' in req || req.draft) return; // gotowy tytuł nie nadpisuje szkicu
    const st = useFormDraftStore.getState();
    if (!f.title.trim() && !f.description?.trim()) st.clear('event');
    else st.save('event', f);
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const discardDraft = () => {
    haptic.tap(); useFormDraftStore.getState().clear('event'); setDraftAt(null);
    if (req && 'newOn' in req) fillNew(req.newOn);
  };

  const set = (p: Partial<EventInput>) => setF((x) => ({ ...x, ...p }));
  const webGcal = Platform.OS === 'web' && isGcal;
  // „To i następne” może zmienić dzień, ale nie „cały dzień” (reguła ma inny zapis końca).
  const kindMoved = nextOnes && !!f.allDay !== (editing!.allDay || !editing!.startTime);
  const dayMoved = (all && seriesDayMoved(editing!, f)) || kindMoved;
  const ok = !dayMoved && f.title.trim().length > 0 && eventRangeOk(f) && DATE_RE.test(f.date) && (f.allDay || (TIME_RE.test(f.startTime ?? '') && TIME_RE.test(f.endTime ?? '')));

  const pickDate = (which: 'date' | 'endDate') => {
    const cur = (which === 'date' ? f.date : f.endDate || f.date);
    openPicker({
      value: new Date(`${cur}T12:00:00`), mode: 'date',
      onChange: (ev, d) => {
        if (ev.type !== 'set' || !d) return;
        const v = ymd(d);
        if (which === 'date') set(moveDate(f, v)); // koniec przesuwa się o tyle samo (jak w Samsungu)
        else set({ endDate: v > f.date ? v : undefined });
      },
    });
  };
  const pickTime = (which: 'startTime' | 'endTime') => {
    const [h, m] = (f[which] ?? '09:00').split(':').map(Number);
    const base = new Date(); base.setHours(h, m, 0, 0);
    openPicker({
      value: base, mode: 'time', is24Hour: true,
      onChange: (ev, d) => {
        if (ev.type !== 'set' || !d) return;
        const v = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        set(which === 'startTime' ? moveStart(f, v) : moveEnd(f, v));
      },
    });
  };

  const save = async () => {
    if (!ok || busy) return;
    haptic.tap();
    setBusy(true); setErr(null);
    const st = useCalendarStore.getState();
    const local: Partial<CalendarEvent> = {
      title: f.title.trim(), description: f.description?.trim() || undefined, date: f.date,
      endDate: f.endDate && f.endDate > f.date ? f.endDate : undefined,
      startTime: f.allDay ? undefined : f.startTime, endTime: f.allDay ? undefined : f.endTime,
      allDay: f.allDay, color: f.color,
    };
    try {
      if (editing && !isGcal) {
        st.updateEvent(editing.id, local);
      } else if (editing && all) {
        const prev = st.gcalEvents;
        const { title, description, color, startTime, endTime } = local;
        const time = seriesTimeMoved(editing, f);
        // Od razu w całej appce; dokładny stan (dni zmienione osobno) przyniesie pobranie zaraz po zapisie.
        st.setGcalEvents(prev.map((e) => (e.seriesId !== editing.seriesId ? e : {
          ...e, ...(title !== editing.title ? { title: title! } : {}), ...(description !== (editing.description || undefined) ? { description } : {}),
          ...(color !== editing.color ? { color } : {}), ...(time ? { startTime, endTime } : {}),
        })));
        if (!(await googleCalendarService.saveSeries(editing, f))) { st.setGcalEvents(prev); throw new Error('Nie udało się zapisać serii w Kalendarzu Google (sieć albo logowanie). Zmiana cofnięta.'); }
      } else if (editing && nextOnes) {
        const prev = st.gcalEvents, by = dayDiff(editing.date.slice(0, 10), f.date), from = editing.date.slice(0, 10);
        const { title, description, color, startTime, endTime } = local;
        const time = by !== 0 || seriesTimeMoved(editing, f);
        st.setGcalEvents(prev.map((e) => (e.seriesId !== editing.seriesId || e.date.slice(0, 10) < from ? e : {
          ...e, ...(title !== editing.title ? { title: title! } : {}), ...(description !== (editing.description || undefined) ? { description } : {}),
          ...(color !== editing.color ? { color } : {}), ...(time && !f.allDay ? { startTime, endTime } : {}),
          ...(by ? { date: addDaysISO(e.date.slice(0, 10), by), ...(e.endDate ? { endDate: addDaysISO(e.endDate, by) } : {}) } : {}),
        })));
        const res = await googleCalendarService.saveFollowing(editing, f).catch(() => 'fail' as const);
        if (res !== 'ok') { st.setGcalEvents(prev); throw new Error(SPLIT_ERR[res]); }
      } else if (editing) {
        const prev = st.gcalEvents; // cała lista: `updateEvent(stare)` zostawiało pola, których stare wydarzenie nie miało
        st.updateEvent(editing.id, local);
        const res = await googleCalendarService.saveEvent({
          ...f, color: f.color === editing.color ? undefined : f.color,
          description: (f.description ?? '') === (editing.description ?? '') ? undefined : f.description ?? '',
        }, editing.id);
        if (!res) { st.setGcalEvents(prev); throw new Error('Nie udało się zapisać w Kalendarzu Google (sieć albo logowanie). Zmiana cofnięta.'); }
      } else if (Platform.OS !== 'web') {
        const gid = await googleCalendarService.saveEvent(f);
        if (!gid) throw new Error('Nie udało się dodać do Kalendarza Google (sieć albo logowanie).');
        st.setGcalEvents([...useCalendarStore.getState().gcalEvents, { id: `gcal-${gid}`, priority: 'normal', createdAt: new Date().toISOString(), ...local } as CalendarEvent]);
      } else {
        st.addEvent({ id: `local_${Date.now().toString(36)}`, priority: 'normal', createdAt: new Date().toISOString(), ...local } as CalendarEvent);
      }
      haptic.success();
      if (!editing) useFormDraftStore.getState().clear('event');
      if (task) useTaskDraftStore.getState().clear('new'); // z zadania zrobiło się wydarzenie
      if (isGcal || (!editing && Platform.OS !== 'web')) refreshGoogleCalendarNow();
      closeEventEditor();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing || busy) return;
    setBusy(true); setErr(null);
    const st = useCalendarStore.getState();
    if (isGcal) {
      if (nextOnes) {
        const res = await googleCalendarService.deleteFollowing(editing).catch(() => 'fail' as const);
        if (res !== 'ok') { setBusy(false); setErr(SPLIT_ERR[res]); return; }
      }
      const okDel = nextOnes || await googleCalendarService.deleteEvent(all ? editing.seriesId! : editing.id);
      if (!okDel) { setBusy(false); setErr('Nie udało się usunąć z Kalendarza Google.'); return; }
    }
    if (all || nextOnes) st.deleteEvents(useCalendarStore.getState().gcalEvents.filter((e) => e.seriesId === editing.seriesId && (all || e.date.slice(0, 10) >= editing.date.slice(0, 10))).map((e) => e.id));
    else st.deleteEvent(editing.id);
    if (isGcal) refreshGoogleCalendarNow();
    haptic.success();
    setBusy(false);
    closeEventEditor();
  };

  const dateField = (which: 'date' | 'endDate') => {
    const v = which === 'date' ? f.date : f.endDate || f.date;
    return (
      <TouchableOpacity style={s.chip} onPress={() => { haptic.tap(); pickDate(which); }}>
        <FitText style={s.chipText} minimumFontScale={0.75}>{dateLabel(v)}</FitText>
      </TouchableOpacity>
    );
  };
  const timeField = (which: 'startTime' | 'endTime') => {
    return (
      <TouchableOpacity style={[s.chip, s.timeChip]} onPress={() => { haptic.tap(); pickTime(which); }}>
        <Text style={s.chipTextBig}>{f[which] ?? '--:--'}</Text>
      </TouchableOpacity>
    );
  };

  const footer = (
    <FormFooter ok={ok && !webGcal} miss={dayMoved ? 'Tylko jeden dzień' : f.title.trim() ? null : 'Wpisz tytuł'} busy={busy} onSave={save}
      onCancel={() => { if (!editing && !(req && 'draft' in req && req.draft)) useFormDraftStore.getState().clear('event'); if (task) useTaskDraftStore.getState().clear('new'); closeEventEditor(); }}
      left={editing && (
        <TouchableOpacity style={[s.delBtn, confirmDel && s.delOn]} onPress={() => { if (!confirmDel) haptic.warn(); tapDel(remove); }} disabled={busy || webGcal} accessibilityLabel="Usuń wydarzenie">
          <Trash2 size={16} color={confirmDel ? colors.bg.primary : colors.text.secondary} />
          {confirmDel && <Text style={s.delLabel}>{all ? 'Całą serię?' : nextOnes ? 'I następne?' : 'Na pewno?'}</Text>}
        </TouchableOpacity>
      )} />
  );

  const toTask = () => {
    if (!task || !req || !('newOn' in req)) return;
    useFormDraftStore.getState().clear('event');
    closeEventEditor();
    task.back(f.title.trim(), f.date !== req.newOn ? f.date : undefined);
  };

  return (
    <AppBottomSheet visible={!!req} onClose={closeEventEditor} maxHeightRatio={0.92} footer={footer} guard={editing ? f : undefined} initialFocusRef={!editing ? titleRef : undefined}
      header={<Text style={s.sheetTitle}>{editing ? 'Wydarzenie' : 'Nowe wydarzenie'}{isGcal || (!editing && Platform.OS !== 'web') ? ' · Google' : ''}</Text>}>
      {task && <View style={s.kind}><Segmented options={NEW_KINDS} activeKey="event" onChange={(k) => { if (k === 'task') toTask(); }} /></View>}
      {!!editing?.seriesId && !webGcal && (
        <View style={s.kind}>
          <View style={s.series}>
            <View style={s.kindRow}><Segmented options={SERIES} activeKey={scope} onChange={(k) => setScope(k as 'one' | 'next' | 'all')} /></View>
            {nextOnes && (
              <Text style={[s.info, kindMoved && s.warn]}>{kindMoved ? '„Cały dzień” zmienisz tylko w jednym wydarzeniu.'
                : 'Minione wydarzenia zostaną bez zmian. Późniejsze dni zmienione albo usunięte osobno wrócą do planu serii.'}</Text>
            )}
            {all && (
              <Text style={[s.info, dayMoved && s.warn]}>{dayMoved ? 'Dzień można przesunąć tylko w jednym wydarzeniu. W całej serii zmienisz tytuł, godzinę, kolor i opis.'
                : seriesTimeMoved(editing, f) ? 'Zmieni też minione wydarzenia. Zmiana godziny może przywrócić dni wcześniej usunięte albo przesunięte.'
                : 'Zapis i usunięcie obejmą też minione wydarzenia z serii.'}</Text>
            )}
          </View>
        </View>
      )}
      {draftAt && !editing && (
        <View style={s.draftRow}>
          <Text style={s.draftTxt} numberOfLines={1}>Przywrócono szkic z {draftTime(draftAt)}</Text>
          <TouchableOpacity onPress={discardDraft} hitSlop={8}><Text style={s.draftBtn}>Wyczyść</Text></TouchableOpacity>
        </View>
      )}
      <TextInput ref={titleRef} value={f.title} onChangeText={(t) => set({ title: t })} placeholder="Tytuł" placeholderTextColor={colors.text.muted}
        style={[s.title, { borderLeftColor: f.color ?? colors.text.secondary }]} />

      <View style={s.card}>
        <View style={s.rowLine}>
          <Clock size={16} color={colors.text.secondary} />
          <Text style={s.rowLabel}>Cały dzień</Text>
          <Switch value={f.allDay} onValueChange={(v) => { haptic.tap(); if (v) { set({ allDay: true }); return; } const nh = nextHourSpan(f.date); set(f.startTime && f.endTime ? { allDay: false } : f.endDate ? { allDay: false, startTime: nh.startTime, endTime: nh.endTime } : { allDay: false, ...nh }); }}
            trackColor={{ true: colors.text.bright, false: colors.ui.in2 }} thumbColor={f.allDay ? colors.bg.primary : colors.text.secondary} />
        </View>
        <View style={s.sep} />
        <View style={s.rangeRow}>
          <Text style={s.rangeTag}>Początek</Text>
          {dateField('date')}
          {!f.allDay && timeField('startTime')}
        </View>
        <View style={s.rangeRow}>
          <Text style={s.rangeTag}>Koniec</Text>
          {dateField('endDate')}
          {!f.allDay && timeField('endTime')}
        </View>
        {!eventRangeOk(f) && <Text style={s.err}>Koniec musi być po początku.</Text>}
      </View>

      <View style={s.card}>
        <View style={s.rowLine}>
          <Palette size={16} color={colors.text.secondary} />
          <Text style={s.rowLabel}>Kolor</Text>
        </View>
        <View style={s.colors}>
          {COLORS.map((c) => (
            <TouchableOpacity key={c} onPress={() => { haptic.tap(); set({ color: c }); }} style={[s.color, { backgroundColor: c }, f.color?.toLowerCase() === c.toLowerCase() && s.colorOn]} accessibilityLabel={`Kolor ${c}`} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} />
          ))}
        </View>
      </View>

      <View style={s.card}>
        <View style={[s.rowLine, { alignItems: 'flex-start' }]}>
          <AlignLeft size={16} color={colors.text.secondary} />
          <TextInput value={f.description ?? ''} onChangeText={(t) => set({ description: t })} placeholder="Notatka" placeholderTextColor={colors.text.muted}
            style={s.desc} multiline />
        </View>
      </View>

      {webGcal && <Text style={s.info}><CalendarDays size={11} color={colors.text.muted} /> Wydarzenia Google zapisujesz na telefonie — tu tylko podgląd.</Text>}
      {err && <Text style={s.err}>{err}</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in2, marginBottom: spacing[2] },
  draftTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  draftBtn: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  kind: { flexDirection: 'row', marginBottom: spacing[3] },
  series: { flex: 1, gap: spacing[2] },
  kindRow: { flexDirection: 'row' },
  warn: { color: c.accent.redTxt },
  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  title: { fontSize: 20, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, borderLeftWidth: 4, paddingLeft: spacing[3], paddingVertical: spacing[2], marginBottom: spacing[3] },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[3], gap: spacing[2] },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  rowLabel: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sep: { height: 1, backgroundColor: c.ui.line },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  rangeTag: { width: 56, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  chip: { flex: 1, flexBasis: 0, minWidth: 0, height: 42, borderRadius: radius.md, backgroundColor: c.ui.in2, justifyContent: 'center', paddingHorizontal: spacing[3] },
  timeChip: { flex: 0, flexBasis: 70, width: 70, paddingHorizontal: 0, alignItems: 'center', textAlign: 'center' } as any,
  chipText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  chipTextBig: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  color: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  colorOn: { borderColor: c.text.bright, transform: [{ scale: 1.12 }] },
  desc: { flex: 1, minHeight: 60, fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text.primary, textAlignVertical: 'top' },
  info: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginBottom: spacing[2] },
  err: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
  delBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: spacing[3], borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  delOn: { backgroundColor: c.accent.red, borderColor: c.accent.red },
  delLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
}));
