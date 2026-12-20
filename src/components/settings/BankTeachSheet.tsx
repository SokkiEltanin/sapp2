import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useBankQueue } from '@/store/bankQueueStore';
import { tokenize, buildPattern, applyTemplate, guessAmount, type BankTemplate, type Range, type TemplateMethod } from '@/utils/bankTemplates';
import { retryMissedBankNotifications } from '@/services/bankIngest';
import { zl, money } from '@/utils/money';
import { haptic } from '@/utils/haptics';

// Ucz appkę formatu powiadomienia (2026-12-13, user: „podkreślić samemu co jest czym… żeby można było sprawdzić,
// czy dobrze złapało, i poprawić”). Stuknięcia w słowa = zaznaczenie kwoty/sklepu; podgląd na żywo pokazuje odczyt
// tego przykładu i innych niezłapanych, do których wzór też pasuje.
type Mode = 'amount' | 'store';
const METHODS: { k: TemplateMethod; l: string }[] = [{ k: 'card', l: 'Karta' }, { k: 'blik', l: 'BLIK' }, { k: 'transfer', l: 'Przelew' }];

// `guess` — zaznaczenia ze złapanego formatu (CaughtFormat): nauka startuje od tego, co odczytał parser.
export interface TeachInput { body: string; pkg: string | null; edit?: BankTemplate; guess?: Pick<BankTemplate, 'amount' | 'store' | 'direction' | 'method'> }

function tap(r: Range | null, i: number): Range | null {
  if (!r) return [i, i];
  if (r[0] === i && r[1] === i) return null;            // jedno zaznaczone słowo → odznacz
  if (i < r[0]) return [i, r[1]];                        // rozszerz w lewo
  if (i > r[1]) return [r[0], i];                        // rozszerz w prawo
  return [i, i];                                         // w środku → zacznij od tego słowa
}
const inR = (r: Range | null, i: number) => !!r && i >= r[0] && i <= r[1];

export default function BankTeachSheet({ input, onClose, onSaved }: { input: TeachInput | null; onClose: () => void; onSaved?: (t: BankTemplate) => void }) {
  const s = makeS();
  const save = useBankQueue((st) => st.saveTemplate);
  const missed = useBankQueue((st) => st.missed ?? []);
  const tokens = useMemo(() => tokenize(input?.body ?? ''), [input]);
  const [mode, setMode] = useState<Mode>('amount');
  const [amount, setAmount] = useState<Range | null>(null);
  const [store, setStore] = useState<Range | null>(null);
  const [direction, setDirection] = useState<'out' | 'in'>('out');
  const [method, setMethod] = useState<TemplateMethod>('card');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!input) return;
    const e = input.edit ?? input.guess;
    setAmount(e?.amount ?? guessAmount(tokens));
    setStore(e?.store ?? null);
    setDirection(e?.direction ?? (/wp[łl]yw|wp[łl]yn|zasilen|otrzyma|uznanie/i.test(input.body) ? 'in' : 'out'));
    setMethod(e?.method ?? (/blik/i.test(input.body) ? 'blik' : /przelew/i.test(input.body) ? 'transfer' : 'card'));
    setMode(e?.amount || guessAmount(tokens) ? 'store' : 'amount');
    setDone(null);
  }, [input, tokens]);

  const built = useMemo(() => buildPattern(tokens, amount, store), [tokens, amount, store]);
  const tpl = built.ok ? { pattern: built.pattern, order: built.order, direction, method } : null;
  const preview = tpl && input ? applyTemplate(tpl, input.body, '') : null;
  const others = useMemo(() => (tpl ? missed.map((m) => ({ m, tx: applyTemplate(tpl, m.title, m.text) })).filter((x) => x.tx && `${x.m.title} ${x.m.text}`.replace(/\s+/g, ' ').trim() !== input?.body) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [built, direction, method, missed, input]);

  const onTap = (i: number) => {
    haptic.tap();
    if (mode === 'amount') { if (inR(store, i)) setStore(null); setAmount((r) => tap(r, i)); }
    else { if (inR(amount, i)) return; setStore((r) => tap(r, i)); }
  };
  const onSave = async () => {
    if (!built.ok || !input) return;
    haptic.success();
    const now = new Date().toISOString();
    const t: BankTemplate = {
      id: input.edit?.id ?? `bt_${Date.now().toString(36)}`, pkg: input.pkg, pattern: built.pattern, order: built.order,
      direction, method, example: input.body, amount: amount!, store, createdAt: input.edit?.createdAt ?? now, updatedAt: now,
    };
    save(t);
    onSaved?.(t);
    const n = await retryMissedBankNotifications().catch(() => 0);
    setDone(n > 0 ? `Zapisane. ${n} ${n === 1 ? 'płatność trafiła' : 'płatności trafiły'} do zatwierdzenia.` : 'Zapisane. Kolejne takie powiadomienia appka odczyta sama.');
  };

  const sign = direction === 'in' ? '+' : '−';
  return (
    <AppBottomSheet visible={!!input} onClose={onClose} header={<Text style={s.title}>{input?.guess ? 'Format powiadomienia' : 'Naucz appkę'}</Text>}>
      {done ? (
        <>
          <Text style={s.done}>{done}</Text>
          <TouchableOpacity onPress={onClose} style={s.btn}><Text style={s.btnTxt}>Gotowe</Text></TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={s.p}>Stuknij słowa, które są <Text style={{ color: colors.accent.green }}>kwotą</Text>, potem przełącz na <Text style={{ color: colors.accent.blue }}>sklep</Text> i stuknij jego nazwę. Stuknięcie dalej rozszerza zaznaczenie.</Text>
          <View style={s.modes}>
            {(['amount', 'store'] as Mode[]).map((k) => (
              <TouchableOpacity key={k} onPress={() => { haptic.tap(); setMode(k); }} style={[s.mode, mode === k && (k === 'amount' ? s.modeAmt : s.modeSt)]}>
                <Text style={[s.modeTxt, mode === k && s.modeTxtOn]}>{k === 'amount' ? 'Kwota' : 'Sklep / od kogo'}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.words}>
            {tokens.map((w, i) => (
              <Pressable key={i} onPress={() => onTap(i)} style={[s.word, inR(amount, i) && s.wAmt, inR(store, i) && s.wSt]}>
                <Text style={[s.wTxt, (inR(amount, i) || inR(store, i)) && s.wTxtOn]}>{w}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.row}>
            {(['out', 'in'] as const).map((d) => (
              <TouchableOpacity key={d} onPress={() => { haptic.tap(); setDirection(d); }} style={[s.chip, direction === d && s.chipOn]}>
                <Text style={[s.chipTxt, direction === d && s.chipTxtOn]}>{d === 'out' ? 'Wydatek' : 'Wpływ'}</Text>
              </TouchableOpacity>
            ))}
            <View style={{ width: spacing[2] }} />
            {METHODS.map((m) => (
              <TouchableOpacity key={m.k} onPress={() => { haptic.tap(); setMethod(m.k); }} style={[s.chip, method === m.k && s.chipOn]}>
                <Text style={[s.chipTxt, method === m.k && s.chipTxtOn]}>{m.l}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={s.cap}>Appka odczyta</Text>
          {built.ok && preview ? (
            <View style={s.prev}>
              <Text style={s.prevAmt}>{sign}{preview.currency === 'PLN' ? zl(preview.amount) : `${money(preview.amount)} ${preview.currency}`}</Text>
              <Text style={s.prevStore} numberOfLines={1}>{preview.store || 'bez nazwy sklepu'}</Text>
              <Text style={s.prevMeta}>{METHODS.find((m) => m.k === method)?.l} · {direction === 'in' ? 'wpływ' : 'wydatek'}</Text>
            </View>
          ) : (
            <Text style={s.err}>{built.ok ? 'Wzór nie pasuje do przykładu — zaznacz inaczej' : built.error}</Text>
          )}
          {others.length > 0 && (
            <>
              <Text style={s.cap}>Pasuje też do {others.length} z niezłapanych</Text>
              {others.slice(0, 3).map(({ m, tx }) => (
                <Text key={m.at} style={s.other} numberOfLines={1}>{sign}{money(tx!.amount)} {tx!.currency} · {tx!.store || '—'}</Text>
              ))}
            </>
          )}
          <TouchableOpacity onPress={onSave} disabled={!built.ok || !preview} style={[s.btn, (!built.ok || !preview) && { opacity: 0.4 }]} activeOpacity={0.8}>
            <Text style={s.btnTxt}>{input?.edit ? 'Zapisz zmiany' : 'Zapisz wzór'}</Text>
          </TouchableOpacity>
        </>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  p: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2], lineHeight: 18 },
  modes: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  mode: { flex: 1, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in, alignItems: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  modeAmt: { borderColor: c.accent.green },
  modeSt: { borderColor: c.accent.blue },
  modeTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  modeTxtOn: { color: c.text.primary },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  word: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 7 },
  wAmt: { backgroundColor: c.accent.green },
  wSt: { backgroundColor: c.accent.blue },
  wTxt: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  wTxtOn: { color: '#fff', fontFamily: 'Inter_800ExtraBold' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[3] },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.primary },
  chipTxt: { fontSize: 12.5, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  cap: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing[4] },
  prev: { marginTop: spacing[2], padding: spacing[3], borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  prevAmt: { fontSize: 22, fontFamily: 'Inter_900Black', color: c.text.primary },
  prevStore: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, marginTop: 2 },
  prevMeta: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  err: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.accent.orange, marginTop: spacing[2] },
  other: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 4 },
  done: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary, marginTop: spacing[3], lineHeight: 21 },
  btn: { marginTop: spacing[4], marginBottom: spacing[3], paddingVertical: 14, borderRadius: radius.btn, backgroundColor: c.text.primary, alignItems: 'center' },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
}));
