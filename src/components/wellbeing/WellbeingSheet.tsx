import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import BodyMap from '@/components/wellbeing/BodyMap';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useProfileStore } from '@/store/profileStore';
import { useHealthStore } from '@/store/healthStore';
import { moodColor } from '@/types/mood';
import {
  AREA_BY_ID, PAIN_KINDS, PAIN_LEVELS, SYMPTOMS, SLEEP_LABELS, FEEL_LABELS,
  type AreaId, type BodyView, type Side,
} from '@/types/wellbeing';
import { activePains, painLabel, painLevelNow, painSpanDays, painLast, wellDayId } from '@/utils/wellbeing';
import { todayISO } from '@/utils/date';
import { fmtMin } from '@/utils/insights';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Samopoczucie (2026-12-21, user: „rano jak ci się spało i samopoczucie; formularz z ludzikiem — najpierw obszar,
// potem konkretna część albo cały obszar; przedłużanie bólu, rodzaj bólu”). Zapis od razu przy każdym wyborze
// (nic nie ginie po zamknięciu); bóle to osobne epizody (store/wellbeingStore.ts), dzień = sen + samopoczucie
// + objawy + notatka. `date` z historii = edycja tamtego dnia.
const LV = [1, 2, 3, 4, 5] as const;

export default function WellbeingSheet({ visible, onClose, date: dateProp }: { visible: boolean; onClose: () => void; date?: string | null }) {
  const s = makeS();
  const date = dateProp ?? todayISO();
  const isToday = date === todayISO();
  const day = useWellbeingStore((st) => st.days.find((d) => d.id === wellDayId(date)) ?? null);
  const pains = useWellbeingStore((st) => st.pains);
  const setDay = useWellbeingStore((st) => st.setDay);
  const sex = useProfileStore((st) => st.sex) ?? 'm';
  const sleepMin = useHealthStore((st) => st.history[date]?.sleepMinutes ?? null);

  const [note, setNote] = useState(day?.note ?? '');
  useEffect(() => { if (visible) setNote(day?.note ?? ''); }, [visible, date]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bóle: trwające (pytanie „nadal boli?”) + te, które mają wpis tego dnia.
  const ongoing = useMemo(() => {
    const act = activePains(pains, date);
    const that = pains.filter((p) => p.days[date] != null && !act.includes(p));
    return [...act, ...that];
  }, [pains, date]);
  const heat = useMemo(() => {
    const h: Partial<Record<AreaId, number>> = {};
    for (const p of ongoing) { const l = p.days[date] ?? (painLast(p) < date ? painLevelNow(p) : 0); if (l) h[p.area] = Math.max(h[p.area] ?? 0, l); }
    return h;
  }, [ongoing, date]);

  const [view, setView] = useState<BodyView>('front');
  const [area, setArea] = useState<AreaId | null>(null);
  const [part, setPart] = useState<string | null | undefined>(undefined); // undefined = nie wybrano, null = cały obszar
  const [side, setSide] = useState<Side | undefined>();
  const [kinds, setKinds] = useState<string[]>([]);
  const [level, setLevel] = useState(2);
  const resetPick = () => { setArea(null); setPart(undefined); setSide(undefined); setKinds([]); setLevel(2); };
  useEffect(() => { if (!visible) resetPick(); }, [visible]);

  const areaDef = area ? AREA_BY_ID[area] : null;
  const partDef = areaDef && part ? areaDef.parts.find((x) => x.id === part) ?? null : null;
  const needSide = !!partDef?.sided;
  const canAdd = area != null && part !== undefined && (!needSide || !!side);

  const pickArea = (a: AreaId) => { haptic.select(); if (a === area) { resetPick(); return; } setArea(a); setPart(undefined); setSide(undefined); };
  const addPain = () => {
    if (!canAdd || !area) return;
    haptic.success();
    useWellbeingStore.getState().addPain({ area, part: part ?? null, side: needSide ? side : undefined, kinds, note: undefined }, date, level);
    resetPick();
  };
  const saveNote = () => { const t = note.trim(); if (t !== (day?.note ?? '')) setDay(date, { note: t || undefined }); };
  const close = () => { saveNote(); onClose(); };
  const toggleSym = (id: string) => {
    haptic.select();
    const cur = day?.symptoms ?? [];
    setDay(date, { symptoms: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  };

  const dateLabel = isToday ? 'dziś' : new Date(`${date}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const header = (
    <View>
      <Text style={s.title}>Samopoczucie</Text>
      <Text style={s.sub}>{dateLabel}</Text>
    </View>
  );
  const footer = (
    <TouchableOpacity style={s.done} onPress={() => { haptic.tap(); close(); }} accessibilityRole="button">
      <Check size={16} color={s.doneTxt.color} />
      <Text style={s.doneTxt}>Gotowe</Text>
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet visible={visible} onClose={close} header={header} footer={footer} maxHeightRatio={0.94}>
      <View style={s.body}>
        <Scale label="Jak się spało?" hint={sleepMin ? `zegarek: ${fmtMin(sleepMin)}` : undefined} value={day?.sleepQ} labels={SLEEP_LABELS}
          onPick={(v) => setDay(date, { sleepQ: day?.sleepQ === v ? undefined : v })} />
        <Scale label="Jak się czujesz?" value={day?.feel} labels={FEEL_LABELS}
          onPick={(v) => setDay(date, { feel: day?.feel === v ? undefined : v })} />

        {ongoing.length > 0 && (
          <View style={s.section}>
            <Text style={s.cap}>{isToday ? 'Nadal boli?' : 'Bóle tego dnia'}</Text>
            {ongoing.map((p) => {
              const lvlToday = p.days[date];
              const kindsTxt = p.kinds.map((k) => PAIN_KINDS.find((x) => x.id === k)?.label).filter(Boolean).join(', ');
              const span = painSpanDays(p);
              return (
                <View key={p.id} style={s.card}>
                  <View style={s.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.painName}>{painLabel(p)}</Text>
                      <Text style={s.painMeta}>{[kindsTxt, span > 1 ? `${span} dni` : null, p.endedAt ? 'przeszło' : null].filter(Boolean).join(' · ') || 'ból'}</Text>
                    </View>
                    {lvlToday != null && (
                      <TouchableOpacity hitSlop={8} onPress={() => { haptic.tap(); useWellbeingStore.getState().clearPainDay(p.id, date); }} accessibilityLabel="Usuń wpis z tego dnia">
                        <X size={16} color={s.painMeta.color} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={s.chips}>
                    {LV.map((l) => (
                      <Chip key={l} on={lvlToday === l} label={PAIN_LEVELS[l]} onPress={() => { haptic.select(); useWellbeingStore.getState().stillHurts(p.id, date, l); }} />
                    ))}
                  </View>
                  {lvlToday == null ? (
                    <View style={s.row2}>
                      <Btn label="Nadal boli" main onPress={() => { haptic.success(); useWellbeingStore.getState().stillHurts(p.id, date); }} />
                      <Btn label="Przeszło" onPress={() => { haptic.tap(); useWellbeingStore.getState().painGone(p.id, date); }} />
                    </View>
                  ) : !p.endedAt && isToday ? (
                    <View style={s.row2}><Btn label="Przeszło" onPress={() => { haptic.tap(); useWellbeingStore.getState().painGone(p.id, date); }} /></View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        <View style={s.section}>
          <Text style={s.cap}>Coś boli?</Text>
          <Text style={s.hint}>Stuknij obszar na ludziku, potem dokładne miejsce albo cały obszar.</Text>
          <View style={s.mapRow}>
            <BodyMap sex={sex} view={view} selected={area} heat={heat} onSelect={pickArea} height={300} />
          </View>
          <View style={[s.chips, { justifyContent: 'center' }]}>
            <Chip on={view === 'front'} label="Przód" onPress={() => { haptic.select(); setView('front'); }} />
            <Chip on={view === 'back'} label="Tył" onPress={() => { haptic.select(); setView('back'); }} />
          </View>

          {areaDef && (
            <View style={s.card}>
              <Text style={s.painName}>{areaDef.label}</Text>
              <View style={s.chips}>
                <Chip on={part === null} label="cały obszar" onPress={() => { haptic.select(); setPart(null); setSide(undefined); }} />
                {areaDef.parts.filter((x) => !x.sex || x.sex === sex).map((x) => (
                  <Chip key={x.id} on={part === x.id} label={x.label} onPress={() => { haptic.select(); setPart(x.id); setSide(x.sided ? side : undefined); }} />
                ))}
              </View>
              {needSide && (
                <>
                  <Text style={s.cap2}>Strona</Text>
                  <View style={s.chips}>
                    {([['L', 'lewa'], ['P', 'prawa'], ['LP', 'obie']] as [Side, string][]).map(([k, l]) => (
                      <Chip key={k} on={side === k} label={l} onPress={() => { haptic.select(); setSide(k); }} />
                    ))}
                  </View>
                </>
              )}
              {part !== undefined && (
                <>
                  <Text style={s.cap2}>Jaki to ból</Text>
                  <View style={s.chips}>
                    {PAIN_KINDS.map((k) => (
                      <Chip key={k.id} on={kinds.includes(k.id)} label={k.label}
                        onPress={() => { haptic.select(); setKinds((cur) => (cur.includes(k.id) ? cur.filter((x) => x !== k.id) : [...cur, k.id])); }} />
                    ))}
                  </View>
                  <Text style={s.cap2}>Jak mocno</Text>
                  <View style={s.chips}>
                    {LV.map((l) => <Chip key={l} on={level === l} label={PAIN_LEVELS[l]} onPress={() => { haptic.select(); setLevel(l); }} />)}
                  </View>
                </>
              )}
              <View style={s.row2}>
                <Btn label={canAdd ? 'Dodaj ból' : needSide ? 'Wybierz stronę' : 'Wybierz miejsce'} main disabled={!canAdd} onPress={addPain} />
                <Btn label="Anuluj" onPress={() => { haptic.tap(); resetPick(); }} />
              </View>
            </View>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.cap}>Objawy</Text>
          <View style={s.chips}>
            {SYMPTOMS.map((x) => <Chip key={x.id} on={(day?.symptoms ?? []).includes(x.id)} label={x.label} onPress={() => toggleSym(x.id)} />)}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.cap}>Notatka</Text>
          <TextInput value={note} onChangeText={setNote} onEndEditing={saveNote} onBlur={saveNote} multiline placeholder="np. obudziłem się w nocy, wziąłem tabletkę"
            placeholderTextColor={s.hint.color} style={s.input} />
        </View>
      </View>
    </AppBottomSheet>
  );
}

function Scale({ label, hint, value, labels, onPick }: { label: string; hint?: string; value?: number; labels: Record<number, string>; onPick: (v: number) => void }) {
  const s = makeS();
  return (
    <View style={s.section}>
      <View style={s.capRow}>
        <Text style={s.cap}>{label}</Text>
        {hint ? <Text style={s.hint}>{hint}</Text> : null}
      </View>
      <View style={s.scale}>
        {LV.map((l) => {
          const on = value === l;
          return (
            <TouchableOpacity key={l} style={[s.scaleBtn, on && { backgroundColor: moodColor(l) }]} onPress={() => { haptic.select(); onPick(l); }}
              accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label} ${labels[l]}`}>
              {!on && <View style={[s.scaleDot, { backgroundColor: moodColor(l) }]} />}
              <Text style={[s.scaleTxt, on && s.scaleTxtOn]} numberOfLines={1}>{labels[l]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.chip, on && s.chipOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Btn({ label, onPress, main, disabled }: { label: string; onPress: () => void; main?: boolean; disabled?: boolean }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.btn, main && s.btnMain, disabled && { opacity: 0.4 }]} disabled={disabled} onPress={onPress} accessibilityRole="button">
      <Text style={[s.btnTxt, main && s.btnTxtMain]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 19, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  body: { paddingTop: spacing[3], gap: spacing[5], paddingBottom: spacing[3] },
  section: { gap: spacing[2] },
  capRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cap: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  cap2: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[1] },
  hint: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted },
  scale: { flexDirection: 'row', gap: 6 },
  scaleBtn: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in },
  scaleDot: { width: 8, height: 8, borderRadius: 4 },
  scaleTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  scaleTxtOn: { color: '#111', marginTop: 13 },
  card: { backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3], gap: spacing[2] },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  painName: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  painMeta: { fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  chipOn: { backgroundColor: c.text.primary },
  chipTxt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary, fontFamily: 'Inter_700Bold' },
  row2: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[1] },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  btnMain: { backgroundColor: c.text.primary },
  btnTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  btnTxtMain: { color: c.bg.primary },
  mapRow: { alignItems: 'center', paddingVertical: spacing[2] },
  input: {
    fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary, backgroundColor: c.ui.in, borderRadius: radius.md,
    padding: spacing[3], minHeight: 70, textAlignVertical: 'top',
  },
  done: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  doneTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
