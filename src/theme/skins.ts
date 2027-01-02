import type { Skin } from './mode';

// Motywy dodatkowe (2027-01-02, user: „galaktyczny, osobny od białego i czarnego… jak prawdziwy kosmos”, potem „tylko
// czarny biały, z kafelkami półprzezroczystymi”): ciemny motyw z przezroczystymi kartami nad obrazkiem, który leży pod
// wszystkimi ekranami (components/design/SkinBackdrop.tsx). Motywy cute (królik, kotek, chmurka): gradient `hot`
// zamiast szkła, okrągła czcionka (app/_layout.tsx) i zwierzak na kafelku eventu (components/design/Pet.tsx). Kolory, które coś znaczą (czerwony, zielony, pomarańczowy),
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
  /** Najbliższy event, aktywna zakładka i „+”: gradient zamiast szkła. */
  /** Jaśniejsze napisy i ikony znaczące, gdy karta jest jaśniejsza niż w ciemnym. */
  ink?: { redTxt: string; green: string; orange: string };
  /** Paski podziału (wydatki) od najmocniejszego do najsłabszego; brak = szarości. */
  ramp?: [string, string];
  hot?: [string, string]; hotTxt?: string; hotMut?: string;
  txt: string; sec: string; mut: string; hi: string; mid: string; low: string;
}
export const SKIN_TONES: Record<Skin, SkinTones> = {
  galaxy: {
    bg: '#000000', card: 'rgba(24,24,24,0.66)', in: 'rgba(255,255,255,0.06)', in2: 'rgba(255,255,255,0.08)', key: 'rgba(255,255,255,0.15)', pressed: 'rgba(54,54,54,0.7)',
    sheet: '#0E0E0E', solid: '#1E1E1E', pop: '#262626', line: 'rgba(255,255,255,0.09)', dim: '#424242', ghost: 'rgba(0,0,0,0.35)', live: '#FFFFFF',
    txt: '#DEDEDE', sec: '#BABABA', mut: '#A3A3A3', hi: '#F7F7F7', mid: '#7C7C7C', low: '#4A4A4A',
  },
  candy: {
    bg: '#FFE6EE', card: 'rgba(255,255,255,0.82)', in: 'rgba(255,205,224,0.38)', in2: 'rgba(255,190,214,0.36)', key: '#FFFFFF', pressed: 'rgba(255,240,246,0.92)',
    sheet: '#FFF8FB', solid: '#FFE9F1', pop: '#FFE2EC', line: 'rgba(200,80,130,0.16)', dim: '#E8B3CA', ghost: 'rgba(255,255,255,0.5)', live: '#C22B6E',
    txt: '#5E2143', sec: '#74385A', mut: '#84476A', hi: '#7A1F4E', mid: '#D58BAC', low: '#F0C3D6', ramp: ['#C2427E', '#F3B9D0'], hot: ['#FF9DC3', '#FFC2A6'], hotTxt: '#430F2A', hotMut: '#6B2A49',
  },
  kitty: {
    bg: '#FBEFDC', card: 'rgba(255,253,248,0.82)', in: 'rgba(238,211,170,0.34)', in2: 'rgba(232,199,152,0.32)', key: '#FFFFFF', pressed: 'rgba(250,240,224,0.92)',
    sheet: '#FFFBF3', solid: '#F8EBD5', pop: '#F5E6CE', line: 'rgba(150,95,40,0.16)', dim: '#D9BC93', ghost: 'rgba(255,255,255,0.5)', live: '#A8480C',
    txt: '#4D331F', sec: '#654A33', mut: '#70523A', hi: '#5A3415', mid: '#C79C68', low: '#E7D0AC', ramp: ['#A9642A', '#EBCB9C'], hot: ['#FAD08A', '#F3AE74'], hotTxt: '#331D0C', hotMut: '#5F3D20',
  },
  clouds: {
    bg: '#1B1638', card: 'rgba(54,44,96,0.84)', in: 'rgba(205,190,255,0.06)', in2: 'rgba(205,190,255,0.08)', key: 'rgba(205,190,255,0.18)', pressed: 'rgba(74,62,126,0.88)',
    sheet: '#251E48', solid: '#352C62', pop: '#3E3470', line: 'rgba(205,190,255,0.13)', dim: '#5B4F8C', ghost: 'rgba(0,0,0,0.2)', live: '#FFB3D9',
    txt: '#E9E2FF', sec: '#CDC2EF', mut: '#BBAFE0', hi: '#FFFFFF', mid: '#8F80C4', low: '#4E4380', ink: { redTxt: '#FFA3A3', green: '#4ADE80', orange: '#FDAA62' },
    ramp: ['#CDB9FF', '#594C90'], hot: ['#BBA4FF', '#FFB3D9'], hotTxt: '#25163F', hotMut: '#4A3670',
  },
};
