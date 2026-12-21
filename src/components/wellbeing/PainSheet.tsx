import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { Check, ChevronLeft, Plus, X } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Body3D from '@/components/wellbeing/Body3D';
import PainSlider from '@/components/wellbeing/PainSlider';
import { offerUndo } from '@/services/undo';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useProfileStore } from '@/store/profileStore';
import { moodColor } from '@/types/mood';
import { AREA_BY_ID, PAIN_KINDS, PAIN_LEVELS, customKindId, kindLabel, SYMPTOMS, FEEL_LABELS, SINCE_OPTS, type Side } from '@/types/wellbeing';
import { activePains, painLabel, painLevelNow, painSpanDays, wellDayId, shiftDate } from '@/utils/wellbeing';
import { tapResult, wholePlace, wholeLabel, levelTitle, marksFor, extraParts, layersOf, type Level, type Place, type ViewKey } from '@/utils/body3d';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Ciało (2026-12-21, user: „sen, humor i wszystko psychiczne w jednym miejscu, a fizyczne osobno”; „ludzik w 3D, zaznacza
// się na ludziku i idziesz głębiej: całe ciało → głowa → zęby → które bolą; pomyłka = wstecz albo gest cofania; potem
// rodzaj, nasilenie i od kiedy; ból ustaje, chyba że przy następnym wpisie potwierdzisz, że nadal boli”).
// Zapis od razu przy każdym wyborze (zgłoszenie bólu: „Dodaj ból” albo zamknięcie formularza). Zamknięcie dziś = niepotwierdzone bóle przeszły (store.closeUnconfirmed).
// `date` z historii = edycja tamtego dnia (wtedy bez zamykania bólów).
const LV = [1, 2, 3, 4, 5] as const;
const ROOT: Level = { view: 'body' };

export default function PainSheet({ visible, onClose, date: dateProp }: { visible: boolean; onClose: () => void; date?: string | null }) {
  const s = makeS();
  const date = dateProp ?? todayISO();
  const isToday = date === todayISO();
  const day = useWellbeingStore((st) => st.days.find((d) => d.id === wellDayId(date)) ?? null);
  const pains = useWellbeingStore((st) => st.pains);
  const setDay = useWellbeingStore((st) => st.setDay);
  const sex = useProfileStore((st) => st.sex) === 'f' ? 'f' : 'm';

  const [note, setNote] = useState(day?.note ?? '');
  useEffect(() => { if (visible) setNote(day?.note ?? ''); }, [visible, date]); // eslint-disable-line react-hooks/exhaustive-deps

  // Otwarte zgłoszenia (pytanie „nadal boli?”) + bóle z wpisem tego dnia.
  const ongoing = useMemo(() => {
    const act = activePains(pains, date).filter((p) => p.days[date] != null || Object.keys(p.days).some((d) => d < date));
    const that = pains.filter((p) => p.days[date] != null && !act.includes(p));
    return [...act, ...that];
  }, [pains, date]);

  const [stack, setStack] = useState<Level[]>([ROOT]);
  const level = stack[stack.length - 1];
  const [place, setPlace] = useState<Place | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [teethSel, setTeethSel] = useState<number[]>([]);
  const [side, setSide] = useState<Side | undefined>();
  const [kinds, setKinds] = useState<string[]>([]);
  const [lvl, setLvl] = useState(2);
  const [sinceDays, setSinceDays] = useState(0);
  const resetTicket = () => { setPlace(null); setPickedId(null); setSide(undefined); setKinds([]); setLvl(2); setSinceDays(0); };
  const resetAll = () => { resetTicket(); setStack([ROOT]); setTeethSel([]); };
  useEffect(() => { if (!visible) resetAll(); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const marks = useMemo(
    () => marksFor(level, sex, ongoing.map((p) => ({ p, level: p.days[date] ?? painLevelNow(p) }))),
    [level, sex, ongoing, date],
  );
  const selected = level.view === 'teeth' ? teethSel.map(String) : pickedId ? [pickedId] : [];

  const choose = (p: Place, id: string | null) => {
    haptic.select();
    setPlace(p); setPickedId(id); setSide(p.side);
  };
  const tap = (id: string) => {
    if (level.view === 'teeth') {
      haptic.select();
      const n = Number(id);
      setTeethSel((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
      setPlace(null);
      return;
    }
    const r = tapResult(level, id);
    if ('drill' in r) { haptic.tap(); resetTicket(); setStack((st) => [...st, r.drill]); return; }
    choose(r.place, id);
  };
  // Skóra / Narządy / Mięśnie: podmiana widoku na szczycie stosu (Wstecz wraca poziom wyżej, nie do innej warstwy).
  const switchView = (view: ViewKey) => {
    if (view === level.view) return;
    haptic.select(); resetTicket();
    setStack((st) => [...st.slice(0, -1), { ...st[st.length - 1], view }]);
  };
  const back = (): boolean => {
    if (place) { haptic.tap(); resetTicket(); return true; }
    if (stack.length > 1) { haptic.tap(); setStack((st) => st.slice(0, -1)); setTeethSel([]); return true; }
    return false;
  };

  const partDef = place?.part ? AREA_BY_ID[place.area]?.parts.find((x) => x.id === place.part) ?? null : null;
  const needSide = !!partDef?.sided && !place?.side;
  const canAdd = !!place && (!needSide || !!side);
  const addPain = (auto = false) => {
    if (!place || (!canAdd && !auto)) return;
    if (!auto) haptic.success();
    useWellbeingStore.getState().addPain({
      area: place.area, part: place.part ?? null, side: place.side ?? (needSide ? side : undefined), detail: place.detail, teeth: place.teeth,
      since: sinceDays > 0 ? shiftDate(date, -sinceDays) : undefined, kinds, note: undefined,
    }, date, lvl);
    resetAll();
  };

  const saveNote = () => { const t = note.trim(); if (t !== (day?.note ?? '')) setDay(date, { note: t || undefined }); };
  const close = () => {
    saveNote();
    // Rozpoczęte zgłoszenie zapisuje się też przy zamknięciu (2026-12-21, user: „jak zaznaczam, to czasami się nie
    // zapisuje”): „Dodaj ból” bywał schowany pod „Gotowe”, a zamknięcie gubiło wybrane miejsce, rodzaj i siłę.
    // Bez wybranej strony zapis bez strony — lepiej niż zgubić ból.
    if (place) addPain(true);
    if (isToday) useWellbeingStore.getState().closeUnconfirmed(date);
    onClose();
  };
  const toggleSym = (id: string) => {
    haptic.select();
    const cur = day?.symptoms ?? [];
    setDay(date, { symptoms: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  };

  const unconfirmed = isToday && ongoing.some((p) => p.days[date] == null);
  const whole = wholePlace(level);
  const layers = layersOf(level.view);
  const extras = extraParts(level, sex);
  const ticketLabel = place ? painLabel({ id: '', kinds: [], days: {}, createdAt: '', updatedAt: '', ...place, side: place.side ?? side }) : '';
  const dateLabel = isToday ? 'dziś' : new Date(`${date}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const header = (
    <View>
      <Text style={s.title}>Ciało</Text>
      <Text style={s.sub}>{dateLabel}</Text>
    </View>
  );
  const footer = (
    <TouchableOpacity style={s.done} onPress={() => { haptic.tap(); close(); }} accessibilityRole="button">
      <Check size={16} color={s.doneTxt.color} />
      <Text style={s.doneTxt}>{place ? 'Zapisz ból i zamknij' : 'Gotowe'}</Text>
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet visible={visible} onClose={close} onBack={back} header={header} footer={footer} maxHeightRatio={0.94}>
      <View style={s.body}>
        {ongoing.length > 0 && (
          <View style={s.section}>
            <Text style={s.cap}>{isToday ? 'Nadal boli?' : 'Bóle tego dnia'}</Text>
            {unconfirmed && <Text style={s.hint}>Bez potwierdzenia po zamknięciu uznam, że przeszło.</Text>}
            {ongoing.map((p) => {
              const lvlToday = p.days[date];
              const kindsTxt = p.kinds.map(kindLabel).filter(Boolean).join(', ');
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
          <View style={s.crumbs}>
            {stack.length > 1 ? (
              <TouchableOpacity style={s.backBtn} hitSlop={8} onPress={back} accessibilityRole="button" accessibilityLabel="Wstecz">
                <ChevronLeft size={16} color={s.backTxt.color} />
                <Text style={s.backTxt}>Wstecz</Text>
              </TouchableOpacity>
            ) : <Text style={s.cap}>Coś boli?</Text>}
            <Text style={s.crumbTxt} numberOfLines={1}>{stack.map(levelTitle).join(' › ')}</Text>
          </View>
          <Body3D level={level} sex={sex} height={level.view === 'teeth' ? 380 : 340} marks={marks} selected={selected} onTap={tap} />
          {layers && (
            <View style={[s.chips, { justifyContent: 'center' }]} accessibilityRole="tablist">
              {(['Skóra', 'Narządy', 'Mięśnie'] as const).map((l, i) => (
                <Chip key={l} on={level.view === layers[i]} label={l} onPress={() => switchView(layers[i])} />
              ))}
            </View>
          )}
          <Text style={[s.hint, { textAlign: 'center' }]}>
            {level.view === 'teeth' ? 'Stuknij zęby, które bolą (góra i dół)' : level.view === 'body' ? 'Obróć palcem, stuknij miejsce — potem dokładniej'
              : level.view === 'organs' || level.view === 'organsBody' ? 'Obróć palcem, stuknij narząd'
              : level.view === 'muscles' || level.view === 'musclesTorso' ? 'Obróć palcem, stuknij mięsień' : 'Obróć palcem, stuknij dokładne miejsce'}
          </Text>
          {level.view === 'head' && <Text style={[s.credit, { textAlign: 'center' }]}>model głowy: Lee Perry-Smith, Infinite Realities (CC BY 3.0)</Text>}
          {(level.view === 'organs' || level.view === 'organsBody') && <Text style={[s.credit, { textAlign: 'center' }]}>model narządów: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)</Text>}
          {(whole || level.view === 'teeth' || extras.length > 0) && !place && (
            <View style={[s.chips, { justifyContent: 'center' }]}>
              {level.view === 'teeth' && teethSel.length > 0 && (
                <Chip on label={`Dalej · ${teethSel.length} ${teethSel.length === 1 ? 'ząb' : teethSel.length < 5 ? 'zęby' : 'zębów'}`}
                  onPress={() => choose({ area: 'head', part: 'teeth', teeth: [...teethSel].sort((a, b) => a - b) }, null)} />
              )}
              {whole && <Chip on={false} label={wholeLabel(level)} onPress={() => choose(whole, null)} />}
              {extras.map((x) => <Chip key={x.id} on={false} label={x.label} onPress={() => choose({ area: x.area, part: x.id }, null)} />)}
            </View>
          )}

          {place && (
            <View style={s.card}>
              <View style={s.cardTop}>
                <Text style={[s.painName, { flex: 1 }]}>{ticketLabel}</Text>
                <TouchableOpacity hitSlop={8} onPress={() => { haptic.tap(); resetTicket(); }} accessibilityLabel="Anuluj">
                  <X size={16} color={s.painMeta.color} />
                </TouchableOpacity>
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
              <Text style={s.cap2}>Jaki to ból</Text>
              <KindRow kinds={kinds} setKinds={setKinds} />
              <Text style={s.cap2}>Jak mocno</Text>
              <PainSlider value={lvl} onChange={setLvl} />
              <Text style={s.cap2}>Od kiedy</Text>
              <View style={s.chips}>
                {SINCE_OPTS.map((o) => <Chip key={o.days} on={sinceDays === o.days} label={o.label} onPress={() => { haptic.select(); setSinceDays(o.days); }} />)}
              </View>
              <View style={s.row2}>
                <Btn label={canAdd ? 'Dodaj ból' : 'Wybierz stronę'} main disabled={!canAdd} onPress={() => addPain()} />
              </View>
            </View>
          )}
        </View>

        <Scale label="Jak się czuje ciało?" value={day?.feel} labels={FEEL_LABELS}
          onPick={(v) => setDay(date, { feel: day?.feel === v ? undefined : v })} />

        <View style={s.section}>
          <Text style={s.cap}>Objawy</Text>
          <View style={s.chips}>
            {SYMPTOMS.map((x) => <Chip key={x.id} on={(day?.symptoms ?? []).includes(x.id)} label={x.label} onPress={() => toggleSym(x.id)} />)}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.cap}>Notatka</Text>
          <TextInput value={note} onChangeText={setNote} onEndEditing={saveNote} onBlur={saveNote} multiline placeholder="np. wziąłem tabletkę, byłem u dentysty"
            placeholderTextColor={s.hint.color} style={s.input} />
        </View>
      </View>
    </AppBottomSheet>
  );
}

export function Scale({ label, hint, value, labels, onPick }: { label: string; hint?: string; value?: number; labels: Record<number, string>; onPick: (v: number) => void }) {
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

/** Rodzaje bólu: przewijany poziomo pasek (2026-12-21, user: „pozioma lista z możliwością dodania/usuwania własnego”).
 *  Własne mają krzyżyk (usuwa z listy; stare wpisy zachowują nazwę — id `c:<etykieta>`), na końcu „+ własny”. */
function KindRow({ kinds, setKinds }: { kinds: string[]; setKinds: (f: (cur: string[]) => string[]) => void }) {
  const s = makeS();
  const custom = useWellbeingStore((x) => x.customKinds);
  const [adding, setAdding] = useState(false);
  const [txt, setTxt] = useState('');
  const toggle = (id: string) => { haptic.select(); setKinds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])); };
  const submit = () => {
    const id = useWellbeingStore.getState().addKind(txt);
    if (id) setKinds((cur) => (cur.includes(id) ? cur : [...cur, id]));
    setTxt(''); setAdding(false);
  };
  const remove = (label: string) => {
    haptic.tap();
    const id = customKindId(label);
    const idx = useWellbeingStore.getState().customKinds.indexOf(label);
    useWellbeingStore.getState().removeKind(label);
    setKinds((cur) => cur.filter((x) => x !== id));
    offerUndo(`Usunięto rodzaj: ${label}`, () => useWellbeingStore.setState((st) => {
      if (st.customKinds.includes(label)) return {};
      const next = [...st.customKinds]; next.splice(Math.max(0, idx), 0, label);
      return { customKinds: next };
    }));
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.kindRow} style={s.kindScroll}>
      {PAIN_KINDS.map((k) => <Chip key={k.id} on={kinds.includes(k.id)} label={k.label} onPress={() => toggle(k.id)} />)}
      {custom.map((l) => {
        const id = customKindId(l), on = kinds.includes(id);
        return (
          <View key={id} style={[s.chip, s.chipX, on && s.chipOn]}>
            <TouchableOpacity onPress={() => toggle(id)} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.chipTxt, on && s.chipTxtOn]}>{kindLabel(id)}</Text>
            </TouchableOpacity>
            <TouchableOpacity hitSlop={10} onPress={() => remove(l)} accessibilityRole="button" accessibilityLabel={`Usuń rodzaj ${l}`}>
              <X size={12} color={(on ? s.chipTxtOn.color : s.chipTxt.color) as string} />
            </TouchableOpacity>
          </View>
        );
      })}
      {adding ? (
        <TextInput value={txt} onChangeText={setTxt} autoFocus placeholder="np. ćmiący" placeholderTextColor={s.hint.color}
          onSubmitEditing={submit} onBlur={() => (txt.trim() ? submit() : setAdding(false))} returnKeyType="done" maxLength={30}
          style={[s.chip, s.kindInput]} />
      ) : (
        <TouchableOpacity style={[s.chip, s.chipX]} onPress={() => { haptic.tap(); setAdding(true); }} accessibilityRole="button" accessibilityLabel="Dodaj własny rodzaj bólu">
          <Plus size={12} color={s.chipTxt.color as string} />
          <Text style={s.chipTxt}>własny</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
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
  credit: { fontSize: 9.5, fontFamily: 'Inter_500Medium', color: c.text.muted, opacity: 0.7, marginTop: -4 },
  crumbs: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 28 },
  crumbTxt: { flex: 1, textAlign: 'right', fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 6, paddingRight: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.ui.in },
  backTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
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
  chipX: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kindScroll: { marginHorizontal: -spacing[3] },
  kindRow: { gap: 6, paddingHorizontal: spacing[3] },
  kindInput: { minWidth: 120, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.primary, paddingVertical: 5 },
  chipTxt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary, fontFamily: 'Inter_700Bold' },
  row2: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[1] },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  btnMain: { backgroundColor: c.text.primary },
  btnTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  btnTxtMain: { color: c.bg.primary },
  input: {
    fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary, backgroundColor: c.ui.in, borderRadius: radius.md,
    padding: spacing[3], minHeight: 70, textAlignVertical: 'top',
  },
  done: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  doneTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
