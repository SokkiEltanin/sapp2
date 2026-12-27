import { isReadOnlyEvent } from '@/services/eventEditor';
import { useIsHighlightTag } from '@/store/tagPrefsStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Timer, Pencil, CalendarDays, Clock } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { Tag, splitTag } from '@/ui/layout';
import FitText from '@/ui/FitText';
import type { CalendarEvent } from '@/types/calendar';
import { eventEnd, countdownPhase, agoParts } from '@/utils/countdown';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Szczegóły wydarzenia (2026-11-30, user: "klikam w prawy górny [kafel] — lepszy ten ekran: odliczanie
// szczegółowe, albo jak trwa, ile do końca, notatki eventu z kalendarza itp., a teraz tylko tytuł i godzina").
// Jedno okno dla kafla "Najbliższe" i kafla "Odliczanie" (Dashboard, app/(tabs)/index.tsx):
//  - duże odliczanie dni / godz. / min do startu; w trakcie — do końca + pasek postępu; po końcu — ile temu;
//  - kiedy (dzień, godziny, ile trwa), notatka/opis z kalendarza;
//  - "Tego dnia": pozostałe wydarzenia z dnia (stuknięcie = pokaż to wydarzenie);
//  - akcje: Odliczaj do tego / Zmień odliczanie, Edytuj (formularz wydarzenia), W kalendarzu (Zadania).
// `now` z useMinuteClock rodzica; gdy okno otwarte — własny licznik co sekundę (jedna pogrubiona liczba z sekundami).

const startOf = (e: CalendarEvent): Date => {
  const d = new Date(`${(e.date || '').slice(0, 10)}T00:00:00`);
  if (e.startTime) { const [h, m] = e.startTime.split(':').map(Number); d.setHours(h || 0, m || 0, 0, 0); }
  return d;
};
const hm = (d: Date) => d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' });
const dur = (ms: number) => {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} godz.${m % 60 ? ` ${m % 60} min` : ''}`;
  const d = Math.round(m / 1440);
  return `${d} ${d === 1 ? 'dzień' : 'dni'}`;
};
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function EventDetailSheet({ visible, event, allEvents, now, isCountdown, onClose, onSetCountdown, onChangeCountdown, onEdit, onOpenCalendar }: {
  visible: boolean;
  event: CalendarEvent | null;
  allEvents: CalendarEvent[];
  now: Date;
  /** to wydarzenie jest wybrane w kaflu Odliczanie */
  isCountdown: (id: string) => boolean;
  onClose: () => void;
  onSetCountdown: (e: CalendarEvent) => void;
  onChangeCountdown: () => void;
  onEdit: (e: CalendarEvent) => void;
  onOpenCalendar: (e: CalendarEvent) => void;
}) {
  const isHl = useIsHighlightTag();
  const s = makeS();
  // Stuknięcie w "Tego dnia" przełącza okno na tamto wydarzenie (bez zamykania).
  const [shownId, setShownId] = useState<string | null>(null);
  useEffect(() => { if (visible) setShownId(null); }, [visible, event?.id]);
  const ev = (shownId ? allEvents.find((x) => x.id === shownId) : null) ?? event;
  // Akcja po zamknięciu (formularz / Zadania otwierają się dopiero, gdy okno zniknie — inaczej puste okno zostaje).
  const after = useRef<(() => void) | null>(null);
  const closeThen = (fn: () => void) => { haptic.tap(); after.current = fn; onClose(); };

  // Licznik z sekundami (2026-12-01, user: "po prostu bold liczba, nie rozdzielone, i dodaj sekundy"): co sekundę,
  // tylko gdy okno jest otwarte.
  const [tick, setTick] = useState(() => new Date());
  useEffect(() => {
    if (!visible) return;
    setTick(new Date());
    const id = setInterval(() => setTick(new Date()), 1000);
    return () => clearInterval(id);
  }, [visible]);
  const nowS = visible ? tick : now;

  const info = useMemo(() => {
    if (!ev) return null;
    const start = startOf(ev);
    const end = eventEnd(ev, start);
    const { phase, parts } = countdownPhase(start, end, nowS);
    const total = end.getTime() - start.getTime();
    const pct = phase === 'during' && total > 0 ? (nowS.getTime() - start.getTime()) / total : phase === 'after' ? 1 : 0;
    const multi = !!ev.endDate && ev.endDate.slice(0, 10) !== ev.date.slice(0, 10);
    const lastDay = new Date(`${(ev.endDate || ev.date).slice(0, 10)}T00:00:00`);
    const when = multi
      ? `${start.toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })} – ${lastDay.toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })}`
      : start.toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
    const hours = ev.startTime ? `${hm(start)}${ev.endTime ? `–${ev.endTime.slice(0, 5)}` : ''}` : 'cały dzień';
    const length = ev.startTime && ev.endTime ? dur(total) : multi ? dur(total) : null;
    return { start, end, phase, parts, pct, when, hours, length };
  }, [ev, nowS]);

  const sameDay = useMemo(() => {
    if (!ev) return [];
    const k = (ev.date || '').slice(0, 10);
    return allEvents.filter((x) => (x.date || '').slice(0, 10) === k)
      .map((x) => ({ x, start: startOf(x) }))
      .sort((a, b) => (a.x.startTime ? 1 : 0) - (b.x.startTime ? 1 : 0) || a.start.getTime() - b.start.getTime());
  }, [ev, allEvents]);

  const t = ev ? splitTag(ev.title ?? '') : null;
  const selected = !!ev && isCountdown(ev.id);
  const ago = info && info.phase === 'after' ? agoParts(info.end, nowS) : null;
  // Jedna liczba: "3 dni 04:12:09" / "04:12:09" / "12:09".
  const clock = (() => {
    if (!info) return { days: '', time: '' };
    const ms = Math.max(0, Math.abs(info.parts.totalMs));
    const sec = Math.floor(ms / 1000);
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    const p2 = (n: number) => String(n).padStart(2, '0');
    return { days: d > 0 ? `${d} ${d === 1 ? 'dzień' : 'dni'}` : '', time: d > 0 || h > 0 ? `${p2(h)}:${p2(m)}:${p2(ss)}` : `${p2(m)}:${p2(ss)}` };
  })();
  const todayKey = dayKey(now);

  return (
    <AppBottomSheet visible={visible && !!ev} onClose={onClose} onClosed={() => { const fn = after.current; after.current = null; fn?.(); }}>
      {ev && info && t && (
        <>
          <View style={s.titleRow}>
            {t.tag ? <Tag label={t.tag} kind={isHl(t.tag) ? 'ur' : 'default'} /> : null}
            <Text style={s.title} numberOfLines={3}>{t.title || ev.title}</Text>
          </View>
          <Text style={s.when}>{cap(info.when)} · {info.hours}{info.length ? ` · ${info.length}` : ''}</Text>

          {/* Odliczanie */}
          <View style={[s.cd, info.phase === 'during' && s.cdLive]}>
            <Text style={[s.cdLbl, info.phase === 'during' && { color: colors.accent.green }]}>
              {info.phase === 'before' ? 'do startu' : info.phase === 'during' ? 'trwa · do końca' : 'skończyło się'}
            </Text>
            {ago ? (
              <FitText style={s.clock}>{ago.big} {ago.unit}</FitText>
            ) : (
              <FitText style={s.clock}>
                {clock.days ? <Text style={s.clockDays}>{clock.days} </Text> : null}{clock.time}
              </FitText>
            )}
            {info.phase !== 'before' && (
              <>
                <View style={s.bar}><View style={[s.barFill, { width: `${Math.round(info.pct * 100)}%` }]} /></View>
                <View style={s.barLbls}>
                  <Text style={s.barLbl}>{ev.startTime ? hm(info.start) : 'start'}</Text>
                  {info.phase === 'during' && <Text style={[s.barLbl, { color: colors.text.primary }]}>{Math.round(info.pct * 100)}%</Text>}
                  <Text style={s.barLbl}>{ev.endTime ? ev.endTime.slice(0, 5) : 'koniec'}</Text>
                </View>
              </>
            )}
            {info.phase === 'before' && (
              <Text style={s.cdAt}>start {info.start.toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })}{ev.startTime ? ` o ${hm(info.start)}` : ''}</Text>
            )}
          </View>

          {/* Notatka z kalendarza */}
          <Text style={s.h}>Notatka</Text>
          {ev.description?.trim()
            ? <Text style={s.note} selectable>{ev.description.trim()}</Text>
            : <Text style={s.muted}>Brak notatki — dopiszesz ją w „Edytuj”.</Text>}

          {/* Tego dnia */}
          {sameDay.length > 1 && (
            <>
              <Text style={s.h}>{(ev.date || '').slice(0, 10) === todayKey ? 'Dziś' : 'Tego dnia'} · {sameDay.length}</Text>
              <View style={s.dayCard}>
                {sameDay.map(({ x, start }, i) => {
                  const on = x.id === ev.id;
                  const past = eventEnd(x, start).getTime() <= now.getTime();
                  const st2 = splitTag(x.title ?? '');
                  return (
                    <TouchableOpacity key={x.id} style={[s.dayRow, i > 0 && s.dayLine, on && s.dayOn]} activeOpacity={0.7}
                      onPress={() => { haptic.tap(); setShownId(x.id); }} accessibilityLabel={x.title}>
                      <Text style={[s.dayTime, past && s.dim]}>{x.startTime ? x.startTime.slice(0, 5) : 'cały\ndzień'}</Text>
                      <Text style={[s.dayTitle, past && s.dim, on && { color: colors.text.bright }]} numberOfLines={1}>{st2.title || x.title}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Akcje */}
          <View style={s.acts}>
            {selected ? (
              <TouchableOpacity style={s.act} onPress={() => closeThen(onChangeCountdown)} accessibilityLabel="Zmień odliczanie">
                <Timer size={14} color={colors.text.primary} /><Text style={s.actTxt}>Zmień odliczanie</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={s.act} onPress={() => { haptic.success(); onSetCountdown(ev); }} accessibilityLabel="Odliczaj do tego">
                <Timer size={14} color={colors.text.primary} /><Text style={s.actTxt}>Odliczaj do tego</Text>
              </TouchableOpacity>
            )}
            {!isReadOnlyEvent(ev) && <TouchableOpacity style={s.act} onPress={() => closeThen(() => onEdit(ev))} accessibilityLabel="Edytuj wydarzenie">
              <Pencil size={14} color={colors.text.primary} /><Text style={s.actTxt}>Edytuj</Text>
            </TouchableOpacity>}
            <TouchableOpacity style={s.act} onPress={() => closeThen(() => onOpenCalendar(ev))} accessibilityLabel="Pokaż w kalendarzu">
              <CalendarDays size={14} color={colors.text.primary} /><Text style={s.actTxt}>W kalendarzu</Text>
            </TouchableOpacity>
          </View>
          {selected && <View style={s.selRow}><Clock size={11} color={colors.text.muted} /><Text style={s.muted}>To wydarzenie jest w kaflu Odliczanie.</Text></View>}
        </>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' },
  title: { flexShrink: 1, fontSize: 18, lineHeight: 23, fontFamily: 'Inter_900Black', color: c.text.primary },
  when: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: 4 },
  cd: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.lg, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.ui.in },
  cdLive: { borderColor: c.accent.green },
  cdLbl: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  clock: { fontSize: 46, lineHeight: 54, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], letterSpacing: -1, textAlign: 'center', marginTop: spacing[1] },
  clockDays: { fontSize: 30, color: c.text.primary, letterSpacing: -0.5 },
  cdAt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2], textAlign: 'center' },
  bar: { height: 6, borderRadius: 3, backgroundColor: c.ui.in2, marginTop: spacing[3], overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: c.accent.green },
  barLbls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  barLbl: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  h: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing[4], marginBottom: 6 },
  note: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.text.primary },
  muted: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  dayCard: { borderRadius: radius.lg, backgroundColor: c.ui.in, overflow: 'hidden' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[3], paddingVertical: 9 },
  dayLine: { borderTopWidth: 1, borderTopColor: c.ui.in2 },
  dayOn: { backgroundColor: c.ui.in2 },
  dayTime: { width: 40, fontSize: 13, lineHeight: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  dayTitle: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  dim: { color: c.text.muted, opacity: 0.6 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[4] },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 9, borderRadius: radius.full, backgroundColor: c.ui.in },
  actTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  selRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing[2] },
}));
