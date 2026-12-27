import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Check, Plus, X, ChevronUp, ChevronDown } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { offerUndo } from '@/services/undo';
import { haptic } from '@/utils/haptics';
import { newStep } from '@/utils/taskProgress';
import type { Subtask } from '@/types/calendar';

// Kroki / kamienie milowe zadania (2026-11-16) — ten sam edytor w formularzu
// nowego zadania (AddTaskCard) i w szczegółach (TaskDetailSheet). Kółko = zrobione,
// × = usuń, pole na dole dodaje krok (Enter dodaje i zostawia klawiaturę).
// 2026-11-22, user: "edytować kamienie milowe albo zmieniać ich kolejność": stuknięcie w
// treść kroku = edycja tekstu + strzałki wyżej/niżej; ✓ albo Enter kończy (tekst zapisuje się
// też przy wyjściu z pola).
// 2026-11-22, user: "edycja kamieni milowych i X po lewej, a odznaczanie po prawej": × i
// przyciski edycji (✓ ↑ ↓) po lewej, kółko "zrobione" po prawej — pod kciukiem.
export default function StepsEditor({ steps, onChange, accent, onPending, placeholder = 'Dodaj krok, np. „Napisać wstęp”', editable = true }: {
  steps: Subtask[]; onChange: (steps: Subtask[]) => void; accent?: string; placeholder?: string; editable?: boolean;
  /** Tekst wpisany w pole, ale jeszcze niedodany — formularz dolicza go przy zapisie. Bez tego edytor sam dodaje go przy zamknięciu. */
  onPending?: (text: string) => void;
}) {
  const s = makeS();
  const latest = useRef(steps);
  latest.current = steps;
  const [text, setText] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const withDraft = (list: Subtask[]) => {
    const t = draft.trim();
    return editId && t ? list.map((x) => (x.id === editId && x.title !== t ? { ...x, title: t } : x)) : list;
  };
  const commit = () => { const next = withDraft(steps); if (next !== steps && next.some((x, i) => x !== steps[i])) onChange(next); };
  // Zamknięcie: razem z krokiem wpisanym bez „+” (2026-12-27 — ginął bez śladu).
  const flush = () => {
    const next = withDraft(steps), t = onPending ? '' : text.trim();
    if (t || next.some((x, i) => x !== steps[i])) onChange(t ? [...next, newStep(t)] : next);
  };
  const startEdit = (st: Subtask) => {
    if (!editable) return;
    haptic.tap();
    if (editId && editId !== st.id) commit();
    setEditId(st.id); setDraft(st.title);
  };
  const finish = () => { commit(); setEditId(null); };
  // 2026-12-08, user: „klikam Gotowe i nie zapisuje, muszę wyjść z okna albo Done na klawiaturze”.
  // Tekst kroku zapisuje się w trakcie pisania (po 300 ms przerwy) i przy zamknięciu edytora —
  // nie zależy już od blur/Enter.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => {
    if (!editId) return;
    const t = setTimeout(() => commitRef.current(), 300);
    return () => clearTimeout(t);
  }, [draft, editId]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  useEffect(() => { onPending?.(text); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (id: string, dir: -1 | 1) => {
    haptic.select();
    const list = withDraft(steps);
    const i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    haptic.tap();
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const input = useRef<TextInput>(null);
  const tint = accent ?? colors.text.bright;

  const add = () => {
    const t = text.trim();
    if (!t) return;
    haptic.tap();
    onChange([...steps, newStep(t)]);
    setText('');
    setTimeout(() => input.current?.focus(), 0);
  };
  const toggle = (id: string) => {
    const next = steps.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
    const nowAll = next.length > 0 && next.every((x) => x.done);
    if (nowAll) haptic.success(); else haptic.toggle(!!next.find((x) => x.id === id)?.done);
    onChange(next);
  };
  const remove = (id: string) => {
    haptic.tap();
    const at = steps.findIndex((x) => x.id === id), gone = steps[at];
    if (!gone) return;
    onChange(steps.filter((x) => x.id !== id));
    offerUndo(`Usunięto krok: ${gone.title}`, () => {
      // Tylko usunięty krok wraca na swoje miejsce — dodane w międzyczasie zostają.
      const cur = latest.current;
      if (!cur.some((x) => x.id === id)) onChange([...cur.slice(0, at), gone, ...cur.slice(at)]);
    });
  };
  const firstOpen = steps.find((x) => !x.done)?.id;

  return (
    <View style={s.wrap}>
      {steps.map((st, i) => (
        <View key={st.id} style={s.row}>
          {/* Linia łącząca kroki — oś "drogi do celu" (po prawej, pod kółkami). */}
          {i < steps.length - 1 && <View style={[s.line, st.done && { backgroundColor: tint }]} />}
          {editId === st.id ? (
            <>
              <TouchableOpacity onPress={finish} hitSlop={6} style={[s.miniBtn, s.miniOk]} accessibilityLabel="Zapisz krok">
                <Check size={15} color={colors.bg.primary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => move(st.id, -1)} disabled={i === 0} hitSlop={6} style={[s.miniBtn, i === 0 && s.miniOff]} accessibilityLabel="Krok wyżej">
                <ChevronUp size={16} color={colors.text.primary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => move(st.id, 1)} disabled={i === steps.length - 1} hitSlop={6} style={[s.miniBtn, i === steps.length - 1 && s.miniOff]} accessibilityLabel="Krok niżej">
                <ChevronDown size={16} color={colors.text.primary} />
              </TouchableOpacity>
              <TextInput value={draft} onChangeText={setDraft} autoFocus style={s.editInput} onBlur={commit}
                onSubmitEditing={finish} returnKeyType="done" submitBehavior="blurAndSubmit" multiline={false} />
            </>
          ) : (
            <>
              <TouchableOpacity onPress={() => remove(st.id)} hitSlop={8} style={s.del} accessibilityLabel={`Usuń krok ${st.title}`}>
                <X size={14} color={colors.text.muted} />
              </TouchableOpacity>
              <Text onPress={editable ? () => { haptic.tap(); startEdit(st); } : undefined} suppressHighlighting
                style={[s.title, st.done && s.titleDone, st.id === firstOpen && s.titleNext]}>{st.title}</Text>
            </>
          )}
          <TouchableOpacity onPress={() => toggle(st.id)} hitSlop={6} style={[s.dot, st.done && { backgroundColor: tint, borderColor: tint }, st.id === firstOpen && { borderColor: tint }]}
            accessibilityLabel={st.done ? `Odznacz: ${st.title}` : `Zrobione: ${st.title}`}>
            {st.done ? <Check size={13} color={colors.bg.primary} /> : <Text style={[s.num, st.id === firstOpen && { color: tint }]}>{i + 1}</Text>}
          </TouchableOpacity>
        </View>
      ))}
      <View style={s.addRow}>
        <TextInput ref={input} value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={colors.text.muted}
          style={s.input} returnKeyType="done" onSubmitEditing={add} submitBehavior="submit" />
        <TouchableOpacity onPress={add} disabled={!text.trim()} style={[s.addBtn, !text.trim() && { opacity: 0.35 }]} accessibilityLabel="Dodaj krok">
          <Plus size={16} color={colors.bg.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { gap: 2 },
  // Długi krok zawija się w całości (2026-12-07, user: "ucina kamień milowy — kolejna linijka pod spodem"): kółko i ×
  // przy pierwszej linijce, kreska osi od kółka do następnego kółka niezależnie od wysokości wiersza.
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], paddingVertical: 7, position: 'relative' },
  line: { position: 'absolute', right: 12, top: 33, bottom: -9, width: 2, backgroundColor: c.border.default, borderRadius: 1 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center' },
  num: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.muted },
  title: { flex: 1, fontSize: 14, lineHeight: 20, marginTop: 3, fontFamily: 'Inter_700Bold', color: c.text.primary },
  titleDone: { color: c.text.muted, textDecorationLine: 'line-through' },
  titleNext: { color: c.text.bright, fontFamily: 'Inter_800ExtraBold' },
  del: { width: 18, height: 26, alignItems: 'center', justifyContent: 'center' },
  editInput: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: c.text.secondary, borderRadius: radius.md, paddingHorizontal: spacing[2], paddingVertical: 6, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.bright },
  miniBtn: { width: 28, height: 30, marginRight: -4, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center' },
  miniOff: { opacity: 0.3 },
  miniOk: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  input: { flex: 1, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 9, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  addBtn: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text.bright },
}));
