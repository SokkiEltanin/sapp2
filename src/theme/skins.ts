import type { Skin } from './mode';

// Motywy dodatkowe (2027-01-02, user: „galaktyczny, osobny od białego i czarnego… jak prawdziwy kosmos”, potem „tylko
// czarny biały, z kafelkami półprzezroczystymi”): ciemny motyw z przezroczystymi kartami nad obrazkiem, który leży pod
// wszystkimi ekranami (components/design/SkinBackdrop.tsx). Kolory, które coś znaczą (czerwony, zielony, pomarańczowy),
// zostają z ciemnego. Nowy motyw = wpis tutaj, w `SKINS` (theme/mode.ts), tło w SkinBackdrop i opcja w Ustawieniach.
export interface SkinTones {
  bg: string;
  /** Karta nad obrazkiem: ciemne szkło. `in`/`in2` = biel na szkle, więc działają też w nieprzezroczystym oknie. */
  card: string; in: string; in2: string; key: string; pressed: string;
  /** Okno i wszystko, co leży NA treści: nieprzezroczyste. */
  sheet: string;
  /** `in` i `in2` bez przezroczystości: wiersz zasłaniający kolorowy pasek, plakietka na jasnym kafelku, dymek. */
  solid: string; pop: string;
  line: string; dim: string; ghost: string;
  /** Trwający event i zmiana (w ciemnym zielone). */
  live: string;
  txt: string; sec: string; mut: string; hi: string; mid: string; low: string;
}
export const SKIN_TONES: Record<Skin, SkinTones> = {
  galaxy: {
    bg: '#000000', card: 'rgba(24,24,24,0.66)', in: 'rgba(255,255,255,0.06)', in2: 'rgba(255,255,255,0.08)', key: 'rgba(255,255,255,0.15)', pressed: 'rgba(54,54,54,0.7)',
    sheet: '#0E0E0E', solid: '#1E1E1E', pop: '#262626', line: 'rgba(255,255,255,0.09)', dim: '#424242', ghost: 'rgba(0,0,0,0.35)', live: '#FFFFFF',
    txt: '#DEDEDE', sec: '#BABABA', mut: '#A3A3A3', hi: '#F7F7F7', mid: '#7C7C7C', low: '#4A4A4A',
  },
};
