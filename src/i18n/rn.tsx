import { Children, cloneElement, createContext, createElement, Fragment, isValidElement, useContext, type ReactNode } from 'react';
import { Text as RNText, TextInput as RNTextInput, Alert as RNAlert, type AlertButton } from 'react-native';
import { isEn } from './lang';
import { tr } from './index';
import { trPieces } from './translate';

// `Text`, `TextInput`, `Alert` z tłumaczeniem (2026-12-16). Importy z 'react-native' w app/ i src/ są tu
// przekierowane wtyczką babel (babel-i18n-rn.js) — kod ekranów się nie zmienia. Po polsku = sama granica powiększania.
// `<>…</>` w środku `<Text>` tłumaczymy razem z nim (2026-12-27: karta auta pokazywała „na 100 km” po polsku).
const trNode = (c: ReactNode): ReactNode => (typeof c === 'string' ? tr(c)
  : isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment
    ? cloneElement(c, undefined, ...Children.toArray(c.props.children).map(trNode)) : c);
/** Etykieta czytnika ekranu — wtyczka babel owija nią każde `accessibilityLabel`. */
export const trLabel = <T,>(x: T): T => (isEn && typeof x === 'string' ? (trPieces(tr, x) as unknown as T) : x);

// Granica powiększania czcionki z ustawień telefonu (2026-12-26). Bez niej kafle o stałej wysokości ucinały tekst w
// połowie. Ekrany z kaflami (`Screen` w ui/layout.tsx) schodzą do 1,1, arkusze i listy 1,3. Jawny
// `maxFontSizeMultiplier` w miejscu użycia wygrywa.
export const SHEET_TEXT_SCALE = 1.3;
export const TILE_TEXT_SCALE = 1.1;
export const TextScaleCtx = createContext(SHEET_TEXT_SCALE);

function TextPl(props: any) {
  return createElement(RNText, { maxFontSizeMultiplier: useContext(TextScaleCtx), ...props });
}

/** Tekst, który JUŻ jest w dobrym języku (ciekawostki): słownik robił z „so” sobotę („sat”), a z „do not” „to not”. */
export const RawText = TextPl as unknown as typeof RNText;

function TextInputPl(props: any) {
  return createElement(RNTextInput, { maxFontSizeMultiplier: SHEET_TEXT_SCALE, ...props });
}

function TextEn(props: any) {
  const scale = useContext(TextScaleCtx);
  const { children, ...given } = props;
  const rest = { maxFontSizeMultiplier: scale, ...given };
  return Array.isArray(children)
    ? createElement(RNText, rest, ...children.map(trNode))
    : createElement(RNText, rest, trNode(children));
}

function TextInputEn(props: any) {
  return createElement(RNTextInput, { maxFontSizeMultiplier: SHEET_TEXT_SCALE, ...props, ...(props.placeholder ? { placeholder: tr(props.placeholder) } : null) });
}

const AlertEn = {
  ...RNAlert,
  alert: (title: string, message?: string, buttons?: AlertButton[], options?: any) =>
    RNAlert.alert(tr(title), message ? tr(message) : message, buttons?.map((b) => (b.text ? { ...b, text: tr(b.text) } : b)), options),
} as typeof RNAlert;

export const Text = (isEn ? TextEn : TextPl) as unknown as typeof RNText;
// `State` (które pole ma kursor) musi przejść z oryginału: bez niego Płatności z banku i formularz wydatku wysypywały się
// przy otwartej klawiaturze (2027-01-02, emulator). Rzutowanie typów ukrywało brak.
export const TextInput = Object.assign(isEn ? TextInputEn : TextInputPl, { State: RNTextInput.State }) as unknown as typeof RNTextInput;
export const Alert = isEn ? AlertEn : RNAlert;
