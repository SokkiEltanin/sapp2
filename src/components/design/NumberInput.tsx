import { forwardRef, useEffect, useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { parseNumberInput, shouldSyncNumberText, formatNumberInput } from '@/utils/numberInput';
import { colors } from '@/theme/colors';

// Pole liczbowe, które nie gubi tego co user pisze (patrz utils/numberInput.ts).
// Surowy tekst lokalnie, wyżej tylko liczba (`undefined` = puste pole).
// 0 = puste pole z szarym „0” w podpowiedzi (2026-11-30, user: "klikam w 0, żeby wpisać cenę, a 0 nie znika i
// wpisuje się za nim") — od razu piszesz cenę bez kasowania zera. Ułamki z przecinkiem (15,19), jak na paragonie.
type Props = Omit<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> & {
  value: number | undefined;
  onChangeValue: (value: number | undefined) => void;
};

const show = (v: number | undefined) => (v === 0 ? '' : formatNumberInput(v).replace('.', ','));

const NumberInput = forwardRef<TextInput, Props>(function NumberInput({ value, onChangeValue, placeholder, placeholderTextColor, ...rest }, ref) {
  const [text, setText] = useState(() => show(value));

  useEffect(() => {
    setText((current) => (shouldSyncNumberText(current, value) ? show(value) : current));
  }, [value]);

  return (
    <TextInput
      ref={ref}
      {...rest}
      value={text}
      placeholder={placeholder ?? '0'}
      placeholderTextColor={placeholderTextColor ?? colors.text.muted}
      keyboardType="decimal-pad"
      onChangeText={(t) => { setText(t); onChangeValue(parseNumberInput(t)); }}
    />
  );
});

export default NumberInput;
