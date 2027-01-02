import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import NumberInput from '@/components/design/NumberInput';
import { haptic } from '@/utils/haptics';
import { money, zl } from '@/utils/money';
import { DATE_LOCALE } from '@/i18n';
import { savePackSize, unskipPack } from '@/utils/productMemory';
import {
  fmtSize, groupPrices, missingSizes, namesToSize, perLabel, priceMoves, sizeOptions, storePrices,
  type PricedProduct, type PriceUnit, type SizeOption,
} from '@/utils/productPrices';

// Ceny produktów w Produktach (2027-01-01): zakładka „ceny” (czego wagi brakuje, co podrożało) i lista wariantów w rozwiniętym
// produkcie. Liczenie: utils/productPrices.ts. Zakup bez rozmiaru nigdy nie jest porównywany.

const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
const same = (a: SizeOption | null | undefined, b: SizeOption) => !!a && a.unit === b.unit && Math.abs(a.size - b.size) < 0.0005;
const UNITS: PriceUnit[] = ['g', 'ml', 'szt'];

/** Ile tego jest w opakowaniu: podpowiedzi, własna wartość i „nie porównuj”. */
export function SizeEditor({ p, all, onSaved }: { p: PricedProduct; all: PricedProduct[]; onSaved: () => void }) {
  const s = makeS();
  const known: SizeOption | null = p.last?.size && p.unit && !p.weighed ? { size: p.last.size, unit: p.unit } : null;
  const [own, setOwn] = useState(false);
  const [val, setVal] = useState<number | undefined>(undefined);
  const [unit, setUnit] = useState<PriceUnit>(known?.unit ?? 'g');
  const [ask, setAsk] = useState<SizeOption | null>(null); // „zawsze tyle” czy „od ostatniego zakupu”
  const options = sizeOptions(p, all);
  if (known && !options.some((o) => same(known, o))) options.unshift(known);
  const lastBuy = p.buys[p.buys.length - 1].date;

  const save = async (o: SizeOption, fromLast = false) => {
    haptic.success();
    const before = known && known.unit !== 'szt' ? known.size : undefined;
    if (p.skipped) await unskipPack(p.names); // zero stoi przy wszystkich nazwach, sam rozmiar zdejmował je tylko z części
    await savePackSize(o.size ? namesToSize(p, p.buys[p.buys.length - 1].name) : p.names, o.unit === 'szt' ? { pcs: o.size } : { kg: o.size, ml: o.unit === 'ml' },
      fromLast && before ? { date: lastBuy, before } : undefined);
    setAsk(null); setOwn(false); onSaved();
  };
  const pick = (o: SizeOption) => {
    if (same(known, o)) return;
    // Inna waga niż dotąd: albo poprawka, albo producent zmienił opakowanie.
    if (known && known.unit !== 'szt' && o.unit === known.unit && p.buys.some((b) => b.date < lastBuy)) { haptic.tap(); setAsk(o); } else void save(o);
  };
  const typed: SizeOption | null = val && val > 0 && val <= (unit === 'szt' ? 999 : 50000) ? { size: unit === 'szt' ? Math.round(val) : Math.round(val) / 1000, unit } : null;

  return (
    <View style={s.editor}>
      <View style={s.chips}>
        {options.map((o) => {
          const on = same(known, o);
          return (
            <TouchableOpacity key={`${o.size}${o.unit}`} style={[s.chip, on && s.chipOn]} onPress={() => pick(o)} accessibilityState={{ selected: on }}>
              <Text style={[s.chipLabel, on && s.chipLabelOn]}>{o.unit === 'szt' && o.size === 1 ? 'na sztuki' : fmtSize(o.size, o.unit)}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity style={[s.chip, own && s.chipOn]} onPress={() => { haptic.tap(); setOwn((v) => !v); }}>
          <Text style={[s.chipLabel, own && s.chipLabelOn]}>inna waga</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.chip, p.skipped && s.chipOn]} onPress={() => (p.skipped ? void unskipPack(p.names).then(() => { haptic.success(); onSaved(); }) : void save({ size: 0, unit: 'szt' }))}>
          <Text style={[s.chipLabel, p.skipped && s.chipLabelOn]}>nie porównuj</Text>
        </TouchableOpacity>
      </View>
      {own && (
        <View style={s.ownRow}>
          <NumberInput value={val} onChangeValue={setVal} style={s.input} placeholder={unit === 'szt' ? '10' : '250'} placeholderTextColor={colors.text.muted} accessibilityLabel="Ile w opakowaniu" />
          {UNITS.map((u) => (
            <TouchableOpacity key={u} style={[s.chip, s.unit, unit === u && s.chipOn]} onPress={() => { haptic.select(); setUnit(u); }}>
              <Text style={[s.chipLabel, unit === u && s.chipLabelOn]}>{u === 'szt' ? 'szt.' : u}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={[s.save, !typed && { opacity: 0.4 }]} disabled={!typed} onPress={() => typed && pick(typed)}>
            <Text style={s.saveLabel}>Zapisz</Text>
          </TouchableOpacity>
        </View>
      )}
      {ask && (
        <View style={{ gap: 6 }}>
          <Text style={s.hint}>Od kiedy opakowanie ma {fmtSize(ask.size, ask.unit)}?</Text>
          <View style={s.chips}>
            <TouchableOpacity style={s.chip} onPress={() => void save(ask)}><Text style={s.chipLabel}>zawsze tyle</Text></TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={() => void save(ask, true)}><Text style={s.chipLabel}>{`od ${shortDay(lastBuy)}`}</Text></TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const pctText = (n: number) => (n > 0 ? `+${n}%` : `−${-n}%`);

/** Cena za 100 g przy kolejnych zakupach (ostatnie 12). */
function PriceLine({ p }: { p: PricedProduct }) {
  const s = makeS();
  const [w, setW] = useState(0);
  const pts = p.buys.filter((b) => b.per != null && b.unit === p.unit).slice(-12);
  if (pts.length < 2) return null;
  const H = 44, v = pts.map((b) => b.per!), lo = Math.min(...v), hi = Math.max(...v), pad = 5;
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (pts.length - 1);
  const y = (n: number) => (hi - lo < 0.005 ? H / 2 : pad + ((hi - n) / (hi - lo)) * (H - 2 * pad));
  return (
    <View>
      <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Path d={v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ')} stroke={colors.text.muted} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {v.map((n, i) => <Circle key={i} cx={x(i)} cy={y(n)} r={i === v.length - 1 ? 4.5 : 3} fill={i === v.length - 1 ? colors.text.bright : colors.text.secondary} />)}
          </Svg>
        )}
      </View>
      <View style={s.between}><Text style={s.sub}>{shortDay(pts[0].date)}</Text><Text style={s.sub}>{shortDay(pts[pts.length - 1].date)}</Text></View>
    </View>
  );
}

/** Warianty produktu („Masło Ekstra”, „Super Vita”) od najtańszego za 100 g. Stuknięcie: rozmiar, historia, sklepy. */
export function VariantList({ all, groupKey, onSaved }: { all: PricedProduct[]; groupKey: string; onSaved: () => void }) {
  const s = makeS();
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const list = groupPrices(all, groupKey);
  const cut = more ? list : list.slice(0, 6);
  return (
    <View style={{ gap: 6 }}>
      {cut.map((p) => {
        const on = open === p.key, b = p.last, stores = on ? storePrices(p) : [];
        return (
          <View key={p.key} style={s.variant}>
            <TouchableOpacity style={s.vRow} activeOpacity={0.7} onPress={() => { haptic.tap(); setOpen(on ? null : p.key); }} accessibilityState={{ expanded: on }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={2}>{p.label}</Text>
                <Text style={s.sub} numberOfLines={2}>
                  {b ? [p.weighed ? 'na wagę' : fmtSize(b.size!, b.unit!), b.store, shortDay(b.date)].filter(Boolean).join(' · ') : p.skipped ? 'bez porównania' : 'wpisz, ile waży'}
                </Text>
              </View>
              {b ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.val}>{zl(b.per!)}</Text>
                  <Text style={s.sub}>{perLabel(b.unit!)}</Text>
                </View>
              ) : null}
              {on ? <ChevronUp size={14} color={colors.text.muted} /> : <ChevronDown size={14} color={colors.text.muted} />}
            </TouchableOpacity>
            {on && (
              <View style={s.vBody}>
                <PriceLine p={p} />
                {p.change && Math.abs(p.change.pct) >= 1 ? <ChangeText p={p} /> : null}
                {stores.map((st) => (
                  <View key={st.store} style={s.between}><Text style={s.hint} numberOfLines={1}>{st.store}</Text><Text style={s.hintVal}>{zl(st.per)}</Text></View>
                ))}
                {p.weighed ? null : <SizeEditor p={p} all={all} onSaved={onSaved} />}
              </View>
            )}
          </View>
        );
      })}
      {list.length > cut.length && (
        <TouchableOpacity style={s.more} onPress={() => { haptic.tap(); setMore(true); }}><Text style={s.chipLabel}>Pokaż więcej ({list.length - cut.length})</Text></TouchableOpacity>
      )}
    </View>
  );
}

function ChangeText({ p }: { p: PricedProduct }) {
  const s = makeS(), c = p.change!;
  return (
    <>
      <Text style={s.hint}>{`zwykle ${money(c.usual)}, ostatnio ${zl(c.last)}`}</Text>
      {c.from && c.to ? <Text style={s.hint}>{`opakowanie ${fmtSize(c.from, p.unit!)} → ${fmtSize(c.to, p.unit!)}`}</Text> : null}
    </>
  );
}

/** Zakładka „ceny”. */
export function PricesTab({ all, query, ready, onSaved, onOpen }: {
  all: PricedProduct[]; query: string; ready: boolean; onSaved: () => void; onOpen: (p: PricedProduct) => void;
}) {
  const s = makeS();
  const [limit, setLimit] = useState(4);
  // Odpowiedziane zostają na liście do zamknięcia: widać, co wpisano, i da się od razu poprawić.
  const [asked, setAsked] = useState<string[]>([]);
  const q = query.trim().toLowerCase(), hit = (p: PricedProduct) => !q || p.label.toLowerCase().includes(q);
  const missing = missingSizes(all), left = new Set(missing.map((p) => p.key));
  const done = all.filter((p) => asked.includes(p.key) && !left.has(p.key));
  const rows = [...done, ...missing].filter(hit), moves = priceMoves(all).filter(hit);
  if (!ready) return null;
  return (
    <>
      {moves.length > 0 && (
        <View style={s.card}>
          <Text style={s.title}>Co się zmieniło</Text>
          <Text style={s.sub}>ostatni zakup wobec wcześniejszych, za tyle samo towaru</Text>
          {moves.slice(0, 20).map((p) => (
            <TouchableOpacity key={p.key} style={s.move} activeOpacity={0.7} onPress={() => { haptic.tap(); onOpen(p); }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={2}>{p.label}</Text>
                <ChangeText p={p} />
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[s.val, { color: p.change!.pct > 0 ? colors.accent.orange : colors.accent.green }]}>{pctText(p.change!.pct)}</Text>
                <Text style={s.sub}>{perLabel(p.unit!)}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {rows.length > 0 && (
        <View style={s.card}>
          <View style={s.between}><Text style={s.title}>Uzupełnij wagi</Text><Text style={s.sub}>{missing.length ? `zostało ${missing.length}` : 'gotowe'}</Text></View>
          <Text style={s.sub}>Sklep nie drukuje ich w nazwie. Wpisujesz raz na produkt.</Text>
          {rows.slice(0, limit + done.length).map((p) => (
            <View key={p.key} style={s.ask}>
              <View style={s.between}>
                <Text style={[s.name, { flex: 1 }]} numberOfLines={2}>{p.label}</Text>
                <Text style={s.sub}>{`${p.buys.length}× · ostatnio ${zl(p.buys[p.buys.length - 1].paid)}`}</Text>
              </View>
              <SizeEditor p={p} all={all} onSaved={() => { setAsked((a) => (a.includes(p.key) ? a : [...a, p.key])); onSaved(); }} />
            </View>
          ))}
          {rows.length > limit + done.length && (
            <TouchableOpacity style={s.more} onPress={() => { haptic.tap(); setLimit((n) => n + 10); }}><Text style={s.chipLabel}>Pokaż więcej ({rows.length - limit - done.length})</Text></TouchableOpacity>
          )}
        </View>
      )}
      {!moves.length && !rows.length && (
        <Text style={s.empty}>{q ? 'Nic nie znaleziono.' : 'Porównanie pojawi się, gdy kupisz ten sam produkt drugi raz po kilku tygodniach.'}</Text>
      )}
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[3], gap: 4 },
  title: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  hint: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  hintVal: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  val: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  move: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: c.ui.in2, borderRadius: radius.md, paddingVertical: spacing[2], paddingHorizontal: spacing[3], marginTop: 4 },
  ask: { backgroundColor: c.ui.in2, borderRadius: radius.md, padding: spacing[3], marginTop: 4, gap: spacing[2] },
  variant: { backgroundColor: c.ui.in2, borderRadius: radius.md },
  vRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[2], paddingHorizontal: spacing[3] },
  vBody: { paddingHorizontal: spacing[3], paddingBottom: spacing[3], gap: spacing[2] },
  editor: { gap: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 40, justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radius.sm, backgroundColor: c.ui.dim },
  unit: { paddingHorizontal: spacing[2], minWidth: 40, alignItems: 'center' },
  chipOn: { backgroundColor: c.text.bright },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  chipLabelOn: { color: c.bg.primary },
  ownRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { flexGrow: 1, flexBasis: 70, minWidth: 0, height: 40, borderRadius: radius.sm, paddingHorizontal: spacing[3], backgroundColor: c.ui.in, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  save: { height: 40, justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radius.sm, backgroundColor: c.text.bright },
  saveLabel: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.bg.primary },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in2, marginTop: 4 },
  empty: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6] },
}));
