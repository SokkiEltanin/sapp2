import { MODE, SKIN } from './mode';

// Motywy dodatkowe (2027-01-02, user: „galaktyczny, osobny od białego i czarnego… jak prawdziwy kosmos”, potem „tylko
// czarny biały, z kafelkami półprzezroczystymi”): ciemny motyw z przezroczystymi kartami nad obrazkiem, który leży pod
// wszystkimi ekranami (components/design/SkinBackdrop.tsx). Motywy cute (królik, kotek, chmurka): gradient `hot`
// zamiast szkła, okrągła czcionka (app/_layout.tsx) i zwierzak na kafelku eventu (components/design/Pet.tsx). Kolory, które coś znaczą (czerwony, zielony, pomarańczowy),
// zostają z ciemnego. Nowy motyw = wpis tutaj (klucz
// „motyw-wariant”), w `SKINS` (theme/mode.ts), tło w SkinBackdrop i opcja w Ustawieniach.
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
export type SkinKey = 'galaxy-dark' | 'candy-light' | 'candy-dark' | 'kitty-light' | 'kitty-dark' | 'clouds-light' | 'clouds-dark';
const INK = { redTxt: '#FFA3A3', green: '#4ADE80', orange: '#FDAA62' };
const PINK: [string, string] = ['#FF9DC3', '#FFC2A6'], HONEY: [string, string] = ['#FAD08A', '#F3AE74'], LILAC: [string, string] = ['#BBA4FF', '#FFB3D9'];
export const SKIN_TONES: Record<SkinKey, SkinTones> = {
  'galaxy-dark': {
    bg: '#000000', card: 'rgba(24,24,24,0.66)', in: 'rgba(255,255,255,0.06)', in2: 'rgba(255,255,255,0.08)', key: 'rgba(255,255,255,0.15)', pressed: 'rgba(54,54,54,0.7)',
    sheet: '#0E0E0E', solid: '#1E1E1E', pop: '#262626', line: 'rgba(255,255,255,0.09)', dim: '#424242', ghost: 'rgba(0,0,0,0.35)', live: '#FFFFFF',
    txt: '#DEDEDE', sec: '#BABABA', mut: '#A3A3A3', hi: '#F7F7F7', mid: '#7C7C7C', low: '#4A4A4A',
  },
  'candy-light': {
    bg: '#FFE6EE', card: 'rgba(255,255,255,0.82)', in: 'rgba(255,205,224,0.38)', in2: 'rgba(255,190,214,0.36)', key: '#FFFFFF', pressed: 'rgba(255,240,246,0.92)',
    sheet: '#FFF8FB', solid: '#FFE9F1', pop: '#FFE2EC', line: 'rgba(200,80,130,0.16)', dim: '#E8B3CA', ghost: 'rgba(255,255,255,0.5)', live: '#C22B6E',
    txt: '#5E2143', sec: '#74385A', mut: '#84476A', hi: '#7A1F4E', mid: '#D58BAC', low: '#F0C3D6', ramp: ['#C2427E', '#F3B9D0'], hot: PINK, hotTxt: '#430F2A', hotMut: '#6B2A49',
  },
  'kitty-light': {
    bg: '#FBEFDC', card: 'rgba(255,253,248,0.82)', in: 'rgba(238,211,170,0.34)', in2: 'rgba(232,199,152,0.32)', key: '#FFFFFF', pressed: 'rgba(250,240,224,0.92)',
    sheet: '#FFFBF3', solid: '#F8EBD5', pop: '#F5E6CE', line: 'rgba(150,95,40,0.16)', dim: '#D9BC93', ghost: 'rgba(255,255,255,0.5)', live: '#A8480C',
    txt: '#4D331F', sec: '#654A33', mut: '#70523A', hi: '#5A3415', mid: '#C79C68', low: '#E7D0AC', ramp: ['#A9642A', '#EBCB9C'], hot: HONEY, hotTxt: '#331D0C', hotMut: '#5F3D20',
  },
  'clouds-dark': {
    bg: '#1B1638', card: 'rgba(54,44,96,0.84)', in: 'rgba(205,190,255,0.06)', in2: 'rgba(205,190,255,0.08)', key: 'rgba(205,190,255,0.18)', pressed: 'rgba(74,62,126,0.88)',
    sheet: '#251E48', solid: '#352C62', pop: '#3E3470', line: 'rgba(205,190,255,0.13)', dim: '#5B4F8C', ghost: 'rgba(0,0,0,0.2)', live: '#FFB3D9',
    txt: '#E9E2FF', sec: '#CDC2EF', mut: '#BBAFE0', hi: '#FFFFFF', mid: '#8F80C4', low: '#4E4380', ink: INK,
    ramp: ['#CDB9FF', '#594C90'], hot: LILAC, hotTxt: '#25163F', hotMut: '#4A3670',
  },
  'candy-dark': {
    bg: '#24101C', card: 'rgba(72,34,56,0.84)', in: 'rgba(255,190,218,0.07)', in2: 'rgba(255,190,218,0.09)', key: 'rgba(255,190,218,0.18)', pressed: 'rgba(96,48,76,0.88)',
    sheet: '#331827', solid: '#472437', pop: '#522B41', line: 'rgba(255,190,218,0.14)', dim: '#7E4A66', ghost: 'rgba(0,0,0,0.2)', live: '#FF9DC3',
    txt: '#FFE6F0', sec: '#F0C8DA', mut: '#DDB0C5', hi: '#FFFFFF', mid: '#B97797', low: '#5E3249', ink: INK,
    ramp: ['#FF9DC3', '#7A3F5C'], hot: PINK, hotTxt: '#430F2A', hotMut: '#6B2A49',
  },
  'kitty-dark': {
    bg: '#1D130B', card: 'rgba(66,46,30,0.84)', in: 'rgba(255,214,160,0.06)', in2: 'rgba(255,214,160,0.08)', key: 'rgba(255,214,160,0.18)', pressed: 'rgba(88,62,42,0.88)',
    sheet: '#2A1D12', solid: '#3C2A1B', pop: '#463221', line: 'rgba(255,214,160,0.13)', dim: '#7A5B3C', ghost: 'rgba(0,0,0,0.2)', live: '#FAD08A',
    txt: '#FBEBD8', sec: '#E6CFB2', mut: '#CFB392', hi: '#FFFFFF', mid: '#A98356', low: '#54402C', ink: INK,
    ramp: ['#FAC27E', '#6E4F31'], hot: HONEY, hotTxt: '#331D0C', hotMut: '#5F3D20',
  },
  'clouds-light': {
    bg: '#EAE5FF', card: 'rgba(255,255,255,0.82)', in: 'rgba(205,192,255,0.24)', in2: 'rgba(196,181,253,0.25)', key: '#FFFFFF', pressed: 'rgba(246,243,255,0.92)',
    sheet: '#FAF8FF', solid: '#EFEAFF', pop: '#EBE6FF', line: 'rgba(100,70,190,0.15)', dim: '#BFB2EA', ghost: 'rgba(255,255,255,0.5)', live: '#7A3FC0',
    txt: '#33265E', sec: '#483A78', mut: '#574A86', hi: '#3F2A86', mid: '#9A89D8', low: '#D5CBF6', ramp: ['#7459C9', '#CFC3F5'], hot: LILAC, hotTxt: '#25163F', hotMut: '#4A3670',
  },
};
/** Odcienie i obrazek tej sesji; null = zwykły ciemny albo jasny. */
export const SKIN_KEY: SkinKey | null = SKIN ? (`${SKIN}-${MODE}` as SkinKey) : null;
export const TONES: SkinTones | null = SKIN_KEY ? SKIN_TONES[SKIN_KEY] : null;
