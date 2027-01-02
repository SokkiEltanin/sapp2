import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CalendarDays, Camera, ImageIcon, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import FormFooter from '@/components/design/FormFooter';
import NumberInput from '@/components/design/NumberInput';
import { openPicker } from '@/services/picker';
import { removeWithUndo } from '@/services/undo';
import { pickWarrantyPhoto, saveWarrantyPhoto, warrantyCameraAvailable, warrantyPhoto, warrantyPhotosAvailable } from '@/services/warrantyPhotos';
import { useExpensesStore } from '@/store/expensesStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { logError } from '@/services/errorLog';
import type { Warranty } from '@/types/warranty';
import { todayISO, ymd } from '@/utils/date';
import { toDisplayDate } from '@/utils/dateInput';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { monthsOf, plusDays, plusMonths, recentPicks, WARRANTY_MONTHS, type WarrantyPick } from '@/utils/warranty';

const PERIODS = [{ m: 12, label: '1 rok' }, { m: 24, label: '2 lata' }, { m: 36, label: '3 lata' }, { m: 60, label: '5 lat' }];
const RETURNS = [14, 30];
type Period = number | 'none' | 'other' | 'date';

function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: React.ReactNode }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.chip, on && s.chipOn]} onPress={() => { haptic.select(); onPress(); }} activeOpacity={0.8} accessibilityState={{ selected: on }}>
      {icon}
      <Text style={[s.chipLabel, on && s.chipLabelOn]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Pilnowanie gwarancji i zwrotu (2027-01-01). `picks` = pozycje wydatku, z którego otwarto formularz. */
export default function WarrantySheet({ visible, onClose, editing: given, picks }: {
  visible: boolean; onClose: () => void; editing?: Warranty | null; picks?: WarrantyPick[];
}) {
  const s = makeS();
  // Wpis z chwili otwarcia: po zapisie rodzic podaje już inny, a arkusz jeszcze się zamyka.
  const was = useRef(false), kept = useRef<Warranty | null>(null);
  if (visible && !was.current) kept.current = given ?? null;
  was.current = visible;
  const editing = kept.current;
  const [name, setName] = useState('');
  const [pick, setPick] = useState<WarrantyPick | null>(null);
  const [bought, setBought] = useState(todayISO());
  const [period, setPeriod] = useState<Period>(WARRANTY_MONTHS);
  const [months, setMonths] = useState<number | undefined>();
  const [until, setUntil] = useState('');      // tylko przy dacie wpisanej ręcznie
  const [back, setBack] = useState<number | 'none' | 'date'>('none');
  const [backDate, setBackDate] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoNew, setPhotoNew] = useState(false);
  const [big, setBig] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [error, setError] = useState('');
  const recent = useMemo(() => (visible && !editing && !picks ? recentPicks(useExpensesStore.getState().expenses, useWarrantyStore.getState().items, todayISO()) : []), [visible, editing, picks]);

  const choose = (p: WarrantyPick) => { setPick(p); setName(p.name); setBought(p.bought); };
  useEffect(() => {
    if (!visible) return;
    setConfirmDel(false); setError(''); setPhoto(null); setPhotoNew(false); setBig(false); setMonths(undefined); setUntil(''); setBackDate('');
    if (!editing) {
      setPeriod(WARRANTY_MONTHS); setBack('none');
      if (picks?.length) choose(picks[0]); else { setPick(null); setName(''); setBought(todayISO()); }
      return;
    }
    setName(editing.name); setPick(null); setBought(editing.bought);
    const m = monthsOf(editing.bought, editing.until);
    setPeriod(!editing.until ? 'none' : m == null ? 'date' : PERIODS.some((p) => p.m === m) ? m : 'other');
    if (m != null) setMonths(m);
    if (editing.until) setUntil(editing.until);
    const r = editing.returnUntil;
    setBack(!r ? 'none' : RETURNS.find((n) => plusDays(editing.bought, n) === r) ?? 'date');
    if (r) setBackDate(r);
    let live = true;
    void warrantyPhoto(editing.id).then((p) => { if (live) setPhoto(p); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const end = period === 'none' ? undefined : period === 'date' ? until || undefined : period === 'other' ? (months ? plusMonths(bought, months) : undefined) : plusMonths(bought, period);
  const backEnd = back === 'none' ? undefined : back === 'date' ? backDate || undefined : plusDays(bought, back);
  const miss = !name.trim() ? 'Wpisz nazwę' : period === 'other' && !months ? 'Wpisz, ile miesięcy' : !end && !backEnd ? 'Wybierz termin'
    : (end && end < bought) || (backEnd && backEnd < bought) ? 'Termin przed zakupem' : null;

  const askDate = (cur: string, set: (d: string) => void, title: string, limit: { minimumDate?: Date; maximumDate?: Date }) => openPicker({
    value: new Date(`${cur}T12:00:00`), mode: 'date', title, ...limit, onChange: (e, d) => { if (e.type === 'set' && d) set(ymd(d)); },
  });
  const from = new Date(`${bought}T12:00:00`);

  const addPhoto = async (src: 'camera' | 'gallery') => {
    haptic.tap(); setError('');
    try { const p = await pickWarrantyPhoto(src); if (p) { setPhoto(p); setPhotoNew(true); } } catch (e) { logError('zdjęcie gwarancji', e); setError('Nie udało się dodać zdjęcia.'); }
  };
  const busy = useRef(false); // zapis zdjęcia trwa chwilę, drugie stuknięcie dodawało drugą gwarancję
  const save = async () => {
    if (miss || busy.current) return;
    busy.current = true;
    haptic.success();
    const data = { name: name.trim(), bought, until: end, returnUntil: backEnd };
    const st = useWarrantyStore.getState();
    const id = editing ? editing.id : st.add({ ...data, price: pick?.price, store: pick?.store, expenseId: pick?.expenseId }).id;
    if (editing) st.update(id, data);
    if (photoNew) { try { await saveWarrantyPhoto(id, photo); } catch (e) { logError('zdjęcie gwarancji', e); } }
    busy.current = false;
    onClose();
  };

  const choices = picks && picks.length > 1 ? picks : recent;
  const footer = (
    <FormFooter onCancel={onClose} onSave={() => void save()} ok={!miss} miss={miss} left={editing && (
      <TouchableOpacity style={[s.del, confirmDel && s.delOn]} accessibilityLabel="Usuń" activeOpacity={0.8} onPress={() => {
        haptic.tap();
        if (!confirmDel) { setConfirmDel(true); return; }
        removeWithUndo(useWarrantyStore, 'items', editing, `Usunięto: ${editing.name}`); onClose();
      }}>
        <Trash2 size={15} color={confirmDel ? colors.bg.primary : colors.accent.redTxt} />
        {confirmDel && <Text style={s.delLabel}>Usuń</Text>}
      </TouchableOpacity>
    )} />
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} footer={footer} maxHeightRatio={0.92} guard={[name, bought, period, months, until, back, backDate, photo]}
      header={<Text style={s.title}>{editing ? 'Gwarancja i zwrot' : 'Pilnuj gwarancji'}</Text>}>
      <Text style={s.label}>Co kupione</Text>
      <TextInput value={name} onChangeText={setName} style={s.input} placeholder="np. Odkurzacz" placeholderTextColor={colors.text.muted} />
      {choices.length > 0 && (
        <View style={s.picks}>
          {choices.map((p, i) => {
            const on = !!pick && pick.name === p.name && pick.expenseId === p.expenseId;
            return (
              <TouchableOpacity key={`${p.expenseId}${i}`} style={[s.pick, on && s.pickOn]} activeOpacity={0.8} onPress={() => { haptic.select(); choose(p); }} accessibilityState={{ selected: on }}>
                <Text style={[s.pickName, on && s.chipLabelOn]} numberOfLines={1}>{p.name}</Text>
                <Text style={[s.pickVal, on && s.chipLabelOn]}>{zl(p.price)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={[s.label, s.gap]}>Kupione</Text>
      <TouchableOpacity style={s.date} activeOpacity={0.8} onPress={() => { haptic.tap(); askDate(bought, setBought, 'Kupione', { maximumDate: new Date() }); }}>
        <Text style={s.dateTxt}>{toDisplayDate(bought)}</Text>
        <CalendarDays size={16} color={colors.text.secondary} />
      </TouchableOpacity>

      <View style={[s.head, s.gap]}><Text style={s.label}>Gwarancja</Text>{end ? <Text style={s.end}>{`do ${toDisplayDate(end)}`}</Text> : null}</View>
      <View style={s.chips}>
        <Chip label="Brak" on={period === 'none'} onPress={() => setPeriod('none')} />
        {PERIODS.map((p) => <Chip key={p.m} label={p.label} on={period === p.m} onPress={() => setPeriod(p.m)} />)}
        <Chip label="inny okres" on={period === 'other'} onPress={() => setPeriod('other')} />
        <Chip label="data" on={period === 'date'} onPress={() => askDate(until || end || plusMonths(bought, WARRANTY_MONTHS), (d) => { setUntil(d); setPeriod('date'); }, 'Koniec gwarancji', { minimumDate: from })} />
      </View>
      {period === 'other' && (
        <View style={s.own}>
          <NumberInput value={months} onChangeValue={(v) => setMonths(v && v > 0 ? Math.min(600, Math.round(v)) : undefined)} style={[s.input, s.num]} placeholder="18" placeholderTextColor={colors.text.muted} accessibilityLabel="Ile miesięcy" />
          <Text style={s.hint}>miesięcy od zakupu</Text>
        </View>
      )}

      <View style={[s.head, s.gap]}><Text style={s.label}>Zwrot do sklepu</Text>{backEnd ? <Text style={s.end}>{`do ${toDisplayDate(backEnd)}`}</Text> : null}</View>
      <View style={s.chips}>
        <Chip label="Brak" on={back === 'none'} onPress={() => setBack('none')} />
        {RETURNS.map((n) => <Chip key={n} label={`${n} dni`} on={back === n} onPress={() => setBack(n)} />)}
        <Chip label="data" on={back === 'date'} onPress={() => askDate(backDate || backEnd || plusDays(bought, 14), (d) => { setBackDate(d); setBack('date'); }, 'Zwrot do', { minimumDate: from })} />
      </View>

      {warrantyPhotosAvailable && (
        <>
          <Text style={[s.label, s.gap]}>Zdjęcie paragonu</Text>
          {photo ? (
            <View style={s.photoRow}>
              <TouchableOpacity activeOpacity={0.8} onPress={() => { haptic.tap(); setBig(true); }} accessibilityLabel="Pokaż zdjęcie"><Image source={{ uri: photo }} style={s.thumb} /></TouchableOpacity>
              <Text style={[s.hint, { flex: 1 }]}>Tylko w tym telefonie. Nie trafia do chmury ani do kopii.</Text>
              <TouchableOpacity style={s.icon} onPress={() => { haptic.tap(); setPhoto(null); setPhotoNew(true); }} accessibilityLabel="Usuń zdjęcie"><Trash2 size={15} color={colors.text.secondary} /></TouchableOpacity>
            </View>
          ) : (
            <View style={s.chips}>
              {warrantyCameraAvailable && <Chip label="Zrób zdjęcie" on={false} onPress={() => void addPhoto('camera')} icon={<Camera size={14} color={colors.text.primary} />} />}
              <Chip label="Z galerii" on={false} onPress={() => void addPhoto('gallery')} icon={<ImageIcon size={14} color={colors.text.primary} />} />
            </View>
          )}
          {error ? <Text style={s.error}>{error}</Text> : null}
        </>
      )}
      <Modal visible={big && !!photo} transparent animationType="fade" onRequestClose={() => setBig(false)} statusBarTranslucent>
        <Pressable style={s.full} onPress={() => setBig(false)} accessibilityLabel="Zamknij">{photo ? <Image source={{ uri: photo }} style={s.fullImg} resizeMode="contain" /> : null}</Pressable>
      </Modal>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  label: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted },
  gap: { marginTop: spacing[4] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  end: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  input: { height: 46, marginTop: spacing[2], borderRadius: radius.md, paddingHorizontal: spacing[3], backgroundColor: c.ui.in, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  picks: { gap: 6, marginTop: spacing[2] },
  pick: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderRadius: radius.md, paddingHorizontal: spacing[3], backgroundColor: c.ui.in2 },
  pickOn: { backgroundColor: c.text.bright },
  pickName: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  pickVal: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  date: { height: 46, marginTop: spacing[2], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, paddingHorizontal: spacing[3], backgroundColor: c.ui.in },
  dateTxt: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  chip: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in2 },
  chipOn: { backgroundColor: c.text.bright },
  chipLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  chipLabelOn: { color: c.bg.primary },
  own: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  num: { width: 84, marginTop: 0, textAlign: 'center' },
  hint: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 16 },
  error: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, marginTop: spacing[1] },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[2] },
  thumb: { width: 56, height: 72, borderRadius: radius.sm, backgroundColor: c.ui.in },
  icon: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  full: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  fullImg: { width: '100%', height: '100%' },
  del: { minWidth: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  delOn: { backgroundColor: c.accent.red },
  delLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
