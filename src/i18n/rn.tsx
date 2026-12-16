import { createElement, type ReactNode } from 'react';
import { Text as RNText, TextInput as RNTextInput, Alert as RNAlert, type AlertButton } from 'react-native';
import { isEn } from './lang';
import { tr } from './index';

// `Text`, `TextInput`, `Alert` z tłumaczeniem (2026-12-16). Importy z 'react-native' w app/ i src/ są tu
// przekierowane wtyczką babel (babel-i18n-rn.js) — kod ekranów się nie zmienia. Po polsku = oryginały.
const trNode = (c: ReactNode): ReactNode => (typeof c === 'string' ? tr(c) : c);

function TextEn(props: any) {
  const { children, ...rest } = props;
  return Array.isArray(children)
    ? createElement(RNText, rest, ...children.map(trNode))
    : createElement(RNText, rest, trNode(children));
}

function TextInputEn(props: any) {
  return createElement(RNTextInput, props.placeholder ? { ...props, placeholder: tr(props.placeholder) } : props);
}

const AlertEn = {
  ...RNAlert,
  alert: (title: string, message?: string, buttons?: AlertButton[], options?: any) =>
    RNAlert.alert(tr(title), message ? tr(message) : message, buttons?.map((b) => (b.text ? { ...b, text: tr(b.text) } : b)), options),
} as typeof RNAlert;

export const Text = (isEn ? TextEn : RNText) as typeof RNText;
export const TextInput = (isEn ? TextInputEn : RNTextInput) as typeof RNTextInput;
export const Alert = isEn ? AlertEn : RNAlert;
