import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, TextInput, type TextInputProps } from 'react-native';

// Pole formularza zapisywanego na bieżąco (2026-12-27): litery żyją lokalnie, do store'a idą po 400 ms przerwy albo
// po wyjściu z pola. Zapis przy każdym klawiszu przeliczał wydatki auta / pracy (20–80 ms na literę) i to dla
// niedokończonego tagu. Zamykanie arkusza musi najpierw wołać `flushDrafts()`.
const pending = new Set<() => void>();
export const flushDrafts = () => [...pending].forEach((f) => f());
// Appka schowana albo karta zamknięta w trakcie pisania: zapis od razu, zanim ruszy wysyłka.
AppState.addEventListener('change', (st) => { if (st !== 'active') flushDrafts(); });
if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('pagehide', flushDrafts);

const DraftInput = forwardRef<TextInput, Omit<TextInputProps, 'value' | 'onChangeText'> & { value: string; onCommit: (t: string) => void }>(
  function DraftInput({ value, onCommit, onBlur, onFocus, ...rest }, ref) {
    const [text, setText] = useState(value);
    const focused = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const next = useRef<string | null>(null);
    const commit = useRef(onCommit);
    // Zaległy zapis trzyma funkcję z chwili pisania — po przełączeniu na inne auto nie trafi do niego.
    if (next.current == null) commit.current = onCommit;
    const flush = useCallback(() => {
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      pending.delete(flush);
      const t = next.current;
      next.current = null;
      if (t != null) commit.current(t);
    }, []);
    const latest = useRef(value);
    latest.current = value;
    useEffect(() => { if (!focused.current && next.current == null) setText(value); }, [value]);
    useEffect(() => flush, [flush]);
    return (
      <TextInput {...rest} ref={ref} value={text}
        onChangeText={(t) => {
          setText(t);
          next.current = t;
          pending.add(flush);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 400);
        }}
        onFocus={(e) => { focused.current = true; onFocus?.(e); }}
        onBlur={(e) => { focused.current = false; flush(); setTimeout(() => { if (!focused.current && next.current == null) setText(latest.current); }, 0); onBlur?.(e); }}
      />
    );
  });
export default DraftInput;
