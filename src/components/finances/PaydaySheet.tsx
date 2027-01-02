import { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { CalendarDays, Pencil, Plus, Trash2, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import NumPadSheet from '@/components/design/NumPadSheet';
import Segmented from '@/components/design/Segmented';
import Toggle from '@/components/design/Toggle';
import { usePaydayStore } from '@/store/paydayStore';
import type { PaydayView } from '@/hooks/usePaydayPlan';
import type { PaydayRow } from '@/utils/payday';
import { openPicker } from '@/services/picker';
import { DATE_LOCALE } from '@/i18n';
import { ymdLocal } from '@/utils/dateMath';
import { haptic } from '@/utils/haptics';
import { money, zl } from '@/utils/money';
import { plural } from '@/utils/plural';

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
export const paydayDays = (n: number) => `${n} ${plural(n, 'dzień', 'dni', 'dni')}`;

/** Duża liczba (`short` = podpis na przycisku w kaflu salda): dziennie, a gdy wypłata jest dziś, spóźniona albo brakuje, to cała kwota. */
export function paydayHead(v: PaydayView): { big: string; unit: string; short: string; sub: string; bad: boolean } {
  const end = v.payday.source === 'month' ? 'do końca miesiąca' : 'do wypłaty';
  if (v.left < 0) return { big: `−${money(-v.left)}`, unit: 'zł', short: 'brakuje', sub: `brakuje ${end}`, bad: true };
  if (v.days <= 1) return { big: money(v.left), unit: 'zł', short: 'zostało', sub: v.payday.source === 'month' ? 'do końca miesiąca' : v.days === 1 ? 'wypłata jutro' : v.payday.late ? 'wypłata się spóźnia' : 'wypłata dziś', bad: false };
  return { big: money(v.perDay), unit: 'zł dziennie', short: 'zł/dzień', sub: `${money(v.left)} na ${paydayDays(v.days)}`, bad: false };
}

type Edit = { row?: PaydayRow; own?: boolean };

/** Co się liczy w „do wypłaty” (2027-01-01): każdy wiersz ma przełącznik, a stuknięcie zmienia jego kwotę. */
export default function PaydaySheet({ visible, onClose, view, onBalance }: { visible: boolean; onClose: () => void; view: PaydayView; onBalance: () => void }) {
  const s = makeS();
  const st = usePaydayStore();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [name, setName] = useState('');
  const [plus, setPlus] = useState(false);
  const [once, setOnce] = useState(false);
  const head = paydayHead(view);

  const openRow = (row: PaydayRow) => {
    haptic.tap();
    if (row.kind === 'own') { setName(row.name); setPlus(!!row.plus); setOnce(!!row.once); setEdit({ row, own: true }); } else setEdit({ row });
  };
  const addOwn = () => { haptic.tap(); setName(''); setPlus(false); setOnce(false); setEdit({ own: true }); };
  const save = (v: number) => {
    const row = edit?.row;
    haptic.success();
    if (edit?.own) st.saveOwn({ id: row?.key, name: name.trim() || (plus ? 'Dodatkowe pieniądze' : 'Własna pozycja'), amount: v, plus, ...(once ? { until: view.payday.date } : {}) });
    else if (row?.kind === 'keep') st.setKeep(v);
    else if (row) st.setAmount(row.amountKey, Math.abs(v - row.auto) < 0.005 ? null : v);
    setEdit(null);
  };
  const pickDay = () => {
    haptic.tap();
    openPicker({
      value: new Date(`${view.payday.date}T12:00:00`), mode: 'date', minimumDate: new Date(Date.now() + 86400000),
      onChange: (ev, d) => { if (ev.type === 'set' && d) st.setDate(ymdLocal(d)); },
    });
  };
  const sub = (r: PaydayRow) => {
    if (r.kind === 'bill') return `${day(r.due!)}${r.times! > 1 ? ` · ${r.times}×` : ''}`;
    if (r.kind === 'fuel') return `średnio na ${paydayDays(view.days)}`;
    if (r.kind === 'bank') return 'jeszcze niezatwierdzone';
    if (r.kind === 'keep') return 'tego nie ruszasz';
    return r.once ? 'tylko do tej wypłaty' : 'przy każdej wypłacie';
  };

  const header = (
    <View>
      <View style={s.head}>
        <Text style={s.title}>Do wypłaty</Text>
        <TouchableOpacity onPress={() => { haptic.tap(); onClose(); }} hitSlop={8} style={s.close} accessibilityLabel="Zamknij"><X size={18} color={colors.text.secondary} /></TouchableOpacity>
      </View>
      <Text style={[s.big, head.bad && { color: colors.accent.redTxt }]} numberOfLines={1} adjustsFontSizeToFit>{head.big} <Text style={s.unit}>{head.unit}</Text></Text>
      <Text style={s.sub}>{head.sub}</Text>
    </View>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={header}>
      <View style={{ gap: 6, paddingTop: spacing[2] }}>
        <TouchableOpacity style={s.row} onPress={pickDay} activeOpacity={0.7}>
          <View style={s.rowText}>
            <Text style={s.name}>{view.payday.source === 'month' ? 'Koniec okresu' : 'Dzień wypłaty'}</Text>
            <Text style={s.sub}>{view.payday.source === 'manual' ? 'ustawiony ręcznie' : view.payday.source === 'work' ? 'z poprzednich wypłat' : 'brak wypłat w Pracy, liczę do końca miesiąca'}</Text>
          </View>
          <Text style={s.val}>{day(view.payday.date)}</Text>
          <CalendarDays size={16} color={colors.text.muted} />
        </TouchableOpacity>
        {view.payday.source === 'manual' && (
          <TouchableOpacity style={s.auto} onPress={() => { haptic.tap(); st.setDate(undefined); }}><Text style={s.autoTxt}>Licz dzień z Pracy</Text></TouchableOpacity>
        )}
        <TouchableOpacity style={s.row} onPress={onBalance} activeOpacity={0.7}>
          <View style={s.rowText}><Text style={s.name}>Saldo</Text><Text style={s.sub}>teraz na koncie</Text></View>
          <Text style={s.val}>{zl(view.balance)}</Text>
          <Pencil size={15} color={colors.text.muted} />
        </TouchableOpacity>

        <Text style={s.cap}>Co się liczy</Text>
        {view.rows.map((r) => {
          const empty = r.kind === 'keep' && !(r.amount > 0), changed = r.kind !== 'own' && r.kind !== 'keep' && Math.abs(r.amount - r.auto) >= 0.005;
          return (
            <View key={r.key} style={s.row}>
              <TouchableOpacity style={s.rowTap} activeOpacity={0.7} onPress={() => openRow(r)} accessibilityLabel={`${r.name}, zmień kwotę`}>
                <View style={s.rowText}>
                  <Text style={[s.name, !r.on && s.dim]} numberOfLines={2}>{r.name}</Text>
                  <Text style={s.sub}>{sub(r)}</Text>
                  {changed ? <Text style={s.sub}>{`zamiast ${zl(r.auto)}`}</Text> : null}
                </View>
                <Text style={[s.val, !r.on && s.dim]}>{empty ? 'ustaw' : `${r.plus ? '+' : '−'}${zl(r.amount)}`}</Text>
              </TouchableOpacity>
              {empty ? null : <Toggle value={r.on} onValueChange={() => st.toggle(r.key)} label={r.name} />}
            </View>
          );
        })}
        <TouchableOpacity style={s.add} onPress={addOwn} activeOpacity={0.7}>
          <Plus size={16} color={colors.text.primary} /><Text style={s.addTxt}>Własna pozycja</Text>
        </TouchableOpacity>
      </View>

      <NumPadSheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.own ? (edit.row ? 'Własna pozycja' : 'Nowa pozycja') : edit?.row?.name ?? ''}
        hint={edit?.own ? undefined : edit?.row?.kind === 'keep' ? 'Ta kwota zostaje na koncie i nie wchodzi do wydania.' : edit?.row?.kind === 'bill' ? 'Zmiana dotyczy tylko tego terminu. Sama opłata zostaje bez zmian.' : 'Wpisz tyle, ile appka ma odjąć.'}
        label="Kwota" unit="zł" decimals={2} maxInt={6} initial={edit?.row?.amount || null} onSave={save}>
        {edit?.own ? (
          <View style={{ gap: spacing[2], marginTop: spacing[3] }}>
            <TextInput value={name} onChangeText={setName} placeholder="Nazwa, np. jedzenie" placeholderTextColor={colors.text.muted} style={s.input} maxLength={40} accessibilityLabel="Nazwa" />
            <Segmented options={[{ key: 'minus', label: 'odejmij' }, { key: 'plus', label: 'dolicz' }]} activeKey={plus ? 'plus' : 'minus'} onChange={(k) => setPlus(k === 'plus')} />
            <Segmented options={[{ key: 'each', label: 'każda wypłata' }, { key: 'once', label: 'tylko ta' }]} activeKey={once ? 'once' : 'each'} onChange={(k) => setOnce(k === 'once')} />
            {edit.row ? (
              <TouchableOpacity style={s.auto} onPress={() => { haptic.tap(); st.removeOwn(edit.row!.key); setEdit(null); }}><Trash2 size={15} color={colors.accent.redTxt} /><Text style={[s.autoTxt, { color: colors.accent.redTxt }]}>Usuń pozycję</Text></TouchableOpacity>
            ) : null}
          </View>
        ) : edit?.row && edit.row.kind !== 'keep' && Math.abs(edit.row.amount - edit.row.auto) >= 0.005 ? (
          <TouchableOpacity style={[s.auto, { marginTop: spacing[2] }]} onPress={() => { haptic.tap(); st.setAmount(edit.row!.amountKey, null); setEdit(null); }}><Text style={s.autoTxt}>{`Przywróć ${zl(edit.row.auto)}`}</Text></TouchableOpacity>
        ) : null}
      </NumPadSheet>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  close: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  big: { fontSize: 34, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], marginTop: spacing[1] },
  unit: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.muted },
  cap: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: spacing[2] },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.ui.in, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  rowTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  val: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  dim: { color: c.text.muted },
  add: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in2 },
  addTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  auto: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in },
  autoTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  input: { height: 46, borderRadius: radius.md, paddingHorizontal: spacing[3], backgroundColor: c.ui.in, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
}));
