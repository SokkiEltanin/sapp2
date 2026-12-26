import { Platform } from 'react-native';
import { isLight } from '@/theme/mode';

// Wersja na komputer (2026-11-15, user: "żeby nie były surowe takie elementy jak
// kalendarze, paski te po prawej"): elementy rysowane przez przeglądarkę (paski
// przewijania, pola daty/godziny, zaznaczenie, obwódka aktywnego pola) w ciemnym,
// cienkim stylu appki zamiast jasnych domyślnych. Raz, przy starcie (app/_layout.tsx).
// Jasny motyw (2026-12-26): kursor i paski były białe na białym.
const W = isLight
  ? { scheme: 'light', bar: '#C9C9CE', thumb: '#CFCFD4', hover: '#A8A8AE', sel: 'rgba(0, 0, 0, 0.14)', caret: '#1A1A1A', inv: '0' }
  : { scheme: 'dark', bar: '#343434', thumb: '#2E2E2E', hover: '#464646', sel: 'rgba(242, 242, 242, 0.22)', caret: '#F2F2F2', inv: '0.75' };
const CSS = `
:root { color-scheme: ${W.scheme}; }
* { scrollbar-width: thin; scrollbar-color: ${W.bar} transparent; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: ${W.thumb}; border-radius: 8px; border: 2px solid transparent; background-clip: padding-box; }
::-webkit-scrollbar-thumb:hover { background: ${W.hover}; background-clip: padding-box; border: 2px solid transparent; }
::-webkit-scrollbar-button, ::-webkit-scrollbar-corner { display: none; background: transparent; }
::selection { background: ${W.sel}; }
input, textarea { caret-color: ${W.caret}; }
input:focus, textarea:focus, select:focus { outline: none; }
input[type="date"]::-webkit-calendar-picker-indicator, input[type="time"]::-webkit-calendar-picker-indicator { filter: invert(${W.inv}); cursor: pointer; }
`;

let done = false;
export function installWebStyles(): void {
  if (done || Platform.OS !== 'web' || typeof document === 'undefined') return;
  done = true;
  const el = document.createElement('style');
  el.setAttribute('data-sapp2', 'web-styles');
  el.textContent = CSS;
  document.head.appendChild(el);
}
