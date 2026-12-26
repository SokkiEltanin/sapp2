import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, useWindowDimensions } from 'react-native';
import { Check, ChevronLeft, Dumbbell, HeartPulse, PersonStanding, Plus, X } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Body3D, { SOFT } from '@/components/wellbeing/Body3D';
import PainSlider, { painColor } from '@/components/wellbeing/PainSlider';
import { offerUndo } from '@/services/undo';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useProfileStore } from '@/store/profileStore';
import { moodColor } from '@/types/mood';
import { AREA_BY_ID, PAIN_KINDS, KINDS_AS_SENSE, SENSES, SENSE_BY_ID, customKindId, kindLabel, levelLabels, senseOf, isRealPain, SYMPTOMS, FEEL_LABELS, SINCE_OPTS, type Pain, type Sense, type Side } from '@/types/wellbeing';
import { activePains, painLabel, painLast, painLevelNow, painSpanDays, wellDayId, shiftDate } from '@/utils/wellbeing';
import { tapResult, wholePlace, wholeLabel, levelTitle, marksFor, extraParts, layersOf, type Level, type Place, type ViewKey } from '@/utils/body3d';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Ciało (2026-12-21, user: „sen, humor i wszystko psychiczne w jednym miejscu, a fizyczne osobno”; „ludzik w 3D, zaznacza
// się na ludziku i idziesz głębiej: całe ciało → głowa → zęby → które bolą; pomyłka = wstecz albo gest cofania; potem
// rodzaj, nasilenie i od kiedy; ból ustaje, chyba że przy następnym wpisie potwierdzisz, że nadal boli”).
// Zapis od razu przy każdym wyborze (zgłoszenie bólu: „Dodaj ból” albo zamknięcie formularza). Zamknięcie dziś = niepotwierdzone bóle przeszły (store.closeUnconfirmed).
// `date` z historii = edycja tamtego dnia (wtedy bez zamykania bólów).
// Układ (2026-12-21, user: „model ma być głównym, jak najbardziej dostępny; przełączniki jako pływające przyciski po
// prawej; samopoczucie na samym dole; po wskazaniu miejsca otwiera się dodatkowy formularz — i że coś swędzi, nie tylko
// boli; »nadal boli« brzydko zrobione”): duży ludzik z warstwami po prawej → trwające (zwarte wiersze) → ciało, objawy,
// notatka. Stuknięte miejsce otwiera PlaceSheet (odczucie, rodzaj bólu, siła, od kiedy); wiersz trwającego — ten sam
// arkusz w trybie edycji.
const LV = [1, 2, 3, 4, 5] as const;
const LAYER_UI = [['Skóra', PersonStanding], ['Narządy', HeartPulse], ['Mięśnie', Dumbbell]] as const;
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
  const [sense, setSense] = useState<Sense>('pain');
  const [editId, setEditId] = useState<string | null>(null);
  const { height: winH } = useWindowDimensions();
  const resetTicket = () => { setPlace(null); setPickedId(null); setSide(undefined); setKinds([]); setLvl(2); setSinceDays(0); setSense('pain'); };
  const resetAll = () => { resetTicket(); setEditId(null); setStack([ROOT]); setTeethSel([]); };
  useEffect(() => { if (!visible) resetAll(); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // ból na czerwono, swędzenie/drętwienie… neutralnie (kolor tylko, gdy znaczy „boli”)
  const [marks, softMarks] = useMemo(() => {
    const lv = (xs: Pain[]) => xs.map((p) => ({ p, level: p.days[date] ?? painLevelNow(p) }));
    return [marksFor(level, sex, lv(ongoing.filter(isRealPain))), marksFor(level, sex, lv(ongoing.filter((p) => !isRealPain(p))))];
  }, [level, sex, ongoing, date]);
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
    // narządy z całego ciała: przybliżenie na brzuch (nowy poziom — Wstecz wraca do całego ciała)
    if (view === 'organs' && (level.view === 'body' || level.view === 'muscles')) { setStack((st) => [...st, { view: 'organs', from: 'belly' }]); return; }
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
    const st = useWellbeingStore.getState();
    // „Cofnij” po zapisie — niechcący zaznaczone miejsce (2026-12-21, user: „jak niechcący coś zaznaczę, mogę to odznaczyć”)
    st.withUndo(`Zapisano: ${ticketLabel}`, () => st.addPain({
      area: place.area, part: place.part ?? null, side: place.side ?? (needSide ? side : undefined), detail: place.detail, teeth: place.teeth,
      since: sinceDays > 0 ? shiftDate(date, -sinceDays) : undefined, kinds: sense === 'pain' ? kinds : [], note: undefined, sense,
    }, date, lvl));
    resetTicket(); setTeethSel([]);
  };

  const saveNote = () => { const t = note.trim(); if (t !== (day?.note ?? '')) setDay(date, { note: t || undefined }); };
  const close = () => {
    saveNote();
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
      <Text style={s.doneTxt}>Gotowe</Text>
    </TouchableOpacity>
  );

  const figH = level.view === 'teeth' ? 380 : Math.round(Math.min(560, Math.max(380, winH * 0.52)));
  const editPain = editId ? pains.find((p) => p.id === editId) ?? null : null;
  const closePlace = (save: boolean) => {
    // zamknięcie gestem/tłem zapisuje (2026-12-21, user: „jak zaznaczam, to czasami się nie zapisuje”); „Anuluj” nie
    if (editId) { setEditId(null); return; }
    if (save && place) addPain(true); else resetTicket();
  };

  return (
    <>
    <AppBottomSheet visible={visible} onClose={close} onBack={back} header={header} footer={footer} maxHeightRatio={0.94}>
      <View style={s.body}>
        <View style={s.section}>
          <View style={s.crumbs}>
            {stack.length > 1 ? (
              <TouchableOpacity style={s.backBtn} hitSlop={8} onPress={back} accessibilityRole="button" accessibilityLabel="Wstecz">
                <ChevronLeft size={16} color={s.backTxt.color} />
                <Text style={s.backTxt}>Wstecz</Text>
              </TouchableOpacity>
            ) : <Text style={s.cap}>Coś dokucza?</Text>}
            <Text style={s.crumbTxt} numberOfLines={1}>{stack.map(levelTitle).join(' › ')}</Text>
          </View>
          <View>
            <Body3D level={level} sex={sex} height={figH} marks={marks} softMarks={softMarks} selected={selected} onTap={tap} />
            {layers && (
              <View style={[s.fabs, { top: figH / 2 - 92 }]} accessibilityRole="tablist">
                {LAYER_UI.map(([l, Icon], i) => {
                  const on = level.view === layers[i];
                  return (
                    <TouchableOpacity key={l} style={[s.fab, on && s.fabOn]} onPress={() => switchView(layers[i])} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l}>
                      <Icon size={18} color={(on ? s.fabTxtOn.color : s.fabTxt.color) as string} />
                      <Text style={[s.fabTxt, on && s.fabTxtOn]}>{l}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
          <Text style={[s.hint, { textAlign: 'center' }]}>
            {level.view === 'teeth' ? 'Stuknij zęby, które bolą (góra i dół)' : level.view === 'body' ? 'Obróć palcem, stuknij miejsce — potem dokładniej'
              : level.view === 'organs' ? 'Obróć palcem, stuknij narząd'
              : level.view === 'muscles' || level.view === 'musclesTorso' ? 'Obróć palcem, stuknij mięsień' : 'Obróć palcem, stuknij dokładne miejsce'}
          </Text>
          {level.view === 'head' && <Text style={[s.credit, { textAlign: 'center' }]}>model głowy: Lee Perry-Smith, Infinite Realities (CC BY 3.0)</Text>}
          {(level.view === 'organs') && <Text style={[s.credit, { textAlign: 'center' }]}>model narządów: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)</Text>}
          {(whole || level.view === 'teeth' || extras.length > 0) && (
            <View style={[s.chips, { justifyContent: 'center' }]}>
              {level.view === 'teeth' && teethSel.length > 0 && (
                <Chip on label={`Dalej · ${teethSel.length} ${teethSel.length === 1 ? 'ząb' : teethSel.length < 5 ? 'zęby' : 'zębów'}`}
                  onPress={() => choose({ area: 'head', part: 'teeth', teeth: [...teethSel].sort((a, b) => a - b) }, null)} />
              )}
              {whole && <Chip on={false} label={wholeLabel(level)} onPress={() => choose(whole, null)} />}
              {extras.map((x) => <Chip key={x.id} on={false} label={x.label} onPress={() => choose({ area: x.area, part: x.id }, null)} />)}
            </View>
          )}
        </View>

        {ongoing.length > 0 && (
          <View style={s.section}>
            <View style={s.capRow}>
              <Text style={s.cap}>{isToday ? 'Trwa nadal?' : 'Tego dnia'}</Text>
              {unconfirmed && <Text style={s.hint}>bez potwierdzenia = przeszło</Text>}
            </View>
            <View style={s.list}>
              {ongoing.map((p, i) => <OngoingRow key={p.id} p={p} date={date} isToday={isToday} first={i === 0} onOpen={() => { haptic.tap(); setEditId(p.id); }} />)}
            </View>
          </View>
        )}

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
    <PlaceSheet visible={visible && (!!place || !!editPain)} onClose={closePlace}
      title={editPain ? painLabel(editPain) : ticketLabel} edit={editPain} date={date} isToday={isToday}
      needSide={needSide} side={side} setSide={setSide} sense={sense} setSense={setSense} kinds={kinds} setKinds={setKinds}
      lvl={lvl} setLvl={setLvl} sinceDays={sinceDays} setSinceDays={setSinceDays} canAdd={canAdd} onSave={() => addPain()} />
    </>
  );
}

/** Trwające: zwarty wiersz (2026-12-21, user: „nadal boli brzydko zrobione”) — kropka siły, miejsce, co i ile dni;
 *  „Nadal” / „Przeszło” obok, stuknięcie w wiersz = PlaceSheet w trybie edycji (siła, rodzaj, usuń wpis dnia). */
function OngoingRow({ p, date, isToday, first, onOpen }: { p: Pain; date: string; isToday: boolean; first: boolean; onOpen: () => void }) {
  const s = makeS();
  const l = p.days[date];
  const sn = senseOf(p);
  const span = painSpanDays(p);
  const st = useWellbeingStore.getState();
  const name = painLabel(p);
  const onlyThisDay = l != null && Object.keys(p.days).length === 1;
  const meta = [SENSE_BY_ID[sn].verb, l != null ? levelLabels(sn)[l] : null, ...(sn === 'pain' ? p.kinds.map(kindLabel).filter(Boolean) : []), span > 1 ? `${span} dni` : null, p.endedAt ? 'przeszło' : null].filter(Boolean).join(' · ');
  return (
    <View style={[s.oRow, !first && s.oRowLine]}>
      <TouchableOpacity style={s.oMain} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${painLabel(p)}, ${meta}`}>
        <View style={[s.oDot, { backgroundColor: l != null ? (isRealPain(p) ? painColor(l) : SOFT) : 'transparent', borderColor: isRealPain(p) ? painColor(painLevelNow(p)) : SOFT }]} />
        <View style={{ flex: 1 }}>
          <Text style={s.painName} numberOfLines={1}>{painLabel(p)}</Text>
          <Text style={s.painMeta} numberOfLines={1}>{meta}</Text>
        </View>
      </TouchableOpacity>
      {l == null && (
        <TouchableOpacity style={[s.oBtn, s.btnMain]} onPress={() => { haptic.success(); st.withUndo(`Nadal: ${name}`, () => st.stillHurts(p.id, date)); }} accessibilityRole="button">
          <Text style={[s.oBtnTxt, s.btnTxtMain]}>Nadal</Text>
        </TouchableOpacity>
      )}
      {/* zapisane tylko tego dnia (np. przed chwilą, niechcący) — „Usuń”, nie „Przeszło” */}
      {onlyThisDay ? (
        <TouchableOpacity style={s.oBtn} onPress={() => { haptic.tap(); st.withUndo(`Usunięto: ${name}`, () => st.clearPainDay(p.id, date)); }} accessibilityRole="button" accessibilityLabel={`Usuń: ${name}`}>
          <Text style={s.oBtnTxt}>Usuń</Text>
        </TouchableOpacity>
      ) : painLast(p) <= date && (l == null || (!p.endedAt && isToday)) && (
        <TouchableOpacity style={s.oBtn} onPress={() => { haptic.tap(); st.withUndo(`Przeszło: ${name}`, () => st.painGone(p.id, date)); }} accessibilityRole="button">
          <Text style={s.oBtnTxt}>Przeszło</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Formularz miejsca (2026-12-21, user: „dopiero po wskazaniu miejsca otwiera się dodatkowy formularz, i tam że coś
 *  swędzi, nie tylko boli”). Nowe: strona, co czujesz, rodzaj (tylko ból), siła, od kiedy; zamknięcie gestem zapisuje,
 *  „Anuluj” nie. Edycja trwającego: siła tego dnia, rodzaj, przeszło, usuń wpis dnia. */
function PlaceSheet(props: {
  visible: boolean; onClose: (save: boolean) => void; title: string; edit: Pain | null; date: string; isToday: boolean;
  needSide: boolean; side?: Side; setSide: (v: Side) => void; sense: Sense; setSense: (v: Sense) => void;
  kinds: string[]; setKinds: (f: (cur: string[]) => string[]) => void; lvl: number; setLvl: (v: number) => void;
  sinceDays: number; setSinceDays: (v: number) => void; canAdd: boolean; onSave: () => void;
}) {
  const s = makeS();
  const { edit, date } = props;
  const st = useWellbeingStore.getState;
  const sense = edit ? senseOf(edit) : props.sense;
  const lvl = edit ? edit.days[date] ?? painLevelNow(edit) : props.lvl;
  const kinds = edit ? edit.kinds : props.kinds;
  const setKinds = edit
    ? (f: (cur: string[]) => string[]) => st().updatePain(edit.id, { kinds: f(edit.kinds) })
    : props.setKinds;
  const header = (
    <View style={s.capRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.title} numberOfLines={2}>{props.title}</Text>
        <Text style={s.sub}>{edit ? [SENSE_BY_ID[sense].label, painSpanDays(edit) > 1 ? `${painSpanDays(edit)} dni` : null].filter(Boolean).join(' · ') : 'co czujesz w tym miejscu?'}</Text>
      </View>
      {!edit && (
        <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); props.onClose(false); }} accessibilityRole="button" accessibilityLabel="Anuluj">
          <Text style={s.cancel}>Anuluj</Text>
        </TouchableOpacity>
      )}
    </View>
  );
  const footer = edit ? (
    <TouchableOpacity style={s.done} onPress={() => { haptic.tap(); props.onClose(true); }} accessibilityRole="button">
      <Check size={16} color={s.doneTxt.color} />
      <Text style={s.doneTxt}>Gotowe</Text>
    </TouchableOpacity>
  ) : (
    <TouchableOpacity style={[s.done, !props.canAdd && { opacity: 0.45 }]} disabled={!props.canAdd} onPress={props.onSave} accessibilityRole="button">
      <Check size={16} color={s.doneTxt.color} />
      <Text style={s.doneTxt}>{props.canAdd ? 'Zapisz' : 'Wybierz stronę'}</Text>
    </TouchableOpacity>
  );
  return (
    <AppBottomSheet visible={props.visible} onClose={() => props.onClose(true)} header={header} footer={footer} maxHeightRatio={0.85}>
      <View style={[s.body, { gap: spacing[3] }]}>
        {!edit && props.needSide && (
          <View style={s.section}>
            <Text style={s.cap2}>Strona</Text>
            <View style={s.chips}>
              {([['L', 'lewa'], ['P', 'prawa'], ['LP', 'obie']] as [Side, string][]).map(([k, l]) => (
                <Chip key={k} on={props.side === k} label={l} onPress={() => { haptic.select(); props.setSide(k); }} />
              ))}
            </View>
          </View>
        )}
        {!edit && (
          <View style={s.section}>
            <Text style={s.cap2}>Co czujesz</Text>
            <View style={s.chips}>
              {SENSES.map((x) => <Chip key={x.id} on={props.sense === x.id} label={x.label} onPress={() => { haptic.select(); props.setSense(x.id); }} />)}
            </View>
          </View>
        )}
        {sense === 'pain' && (
          <View style={s.section}>
            <Text style={s.cap2}>Jaki to ból</Text>
            <KindRow kinds={kinds} setKinds={setKinds} />
          </View>
        )}
        <View style={s.section}>
          <Text style={s.cap2}>{edit && !props.isToday ? 'Jak mocno tego dnia' : 'Jak mocno'}</Text>
          <PainSlider value={lvl} labels={levelLabels(sense)} onChange={(v) => (edit ? st().stillHurts(edit.id, date, v) : props.setLvl(v))} />
        </View>
        {!edit && (
          <View style={s.section}>
            <Text style={s.cap2}>Od kiedy</Text>
            <View style={s.chips}>
              {SINCE_OPTS.map((o) => <Chip key={o.days} on={props.sinceDays === o.days} label={o.label} onPress={() => { haptic.select(); props.setSinceDays(o.days); }} />)}
            </View>
          </View>
        )}
        {edit && (
          <View style={s.row2}>
            {edit.days[date] == null && <Btn label={`Nadal ${SENSE_BY_ID[sense].verb}`} main onPress={() => { haptic.success(); st().withUndo(`Nadal: ${props.title}`, () => st().stillHurts(edit.id, date)); props.onClose(true); }} />}
            {!edit.endedAt && painLast(edit) <= date && <Btn label="Przeszło" onPress={() => { haptic.tap(); st().withUndo(`Przeszło: ${props.title}`, () => st().painGone(edit.id, date)); props.onClose(true); }} />}
            {edit.days[date] != null && <Btn label="Usuń wpis z tego dnia" onPress={() => { haptic.tap(); st().withUndo(`Usunięto: ${props.title}`, () => st().clearPainDay(edit.id, date)); props.onClose(true); }} />}
          </View>
        )}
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
      {PAIN_KINDS.filter((k) => !KINDS_AS_SENSE.has(k.id) || kinds.includes(k.id)).map((k) => <Chip key={k.id} on={kinds.includes(k.id)} label={k.label} onPress={() => toggle(k.id)} />)}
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
  fabs: { position: 'absolute', right: 0, gap: 8 },
  fab: { width: 58, alignItems: 'center', gap: 3, paddingVertical: 9, borderRadius: 14, backgroundColor: c.ui.in },
  fabOn: { backgroundColor: c.text.primary },
  fabTxt: { fontSize: 9.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  fabTxtOn: { color: c.bg.primary },
  list: { backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3] },
  oRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 10 },
  oRowLine: { borderTopWidth: 1, borderTopColor: c.ui.in2 },
  oMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  oDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  oBtn: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  oBtnTxt: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  cancel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, paddingTop: 4 },
  done: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  doneTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
