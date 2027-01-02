import type { Skin } from './mode';

// Motywy dodatkowe (2027-01-02, user: „galaktyczny, osobny od białego i czarnego… jak prawdziwy kosmos”): ciemny motyw
// z innymi odcieniami kart i szarości oraz tłem pod wszystkimi ekranami (components/design/SkinBackdrop.tsx). Kolory,
// które coś znaczą (czerwony, zielony, pomarańczowy), zostają z ciemnego. Nowy motyw = wpis tutaj, w `SKINS`
// (theme/mode.ts), tło w SkinBackdrop i opcja w Ustawieniach.
export interface SkinTones {
  bg: string; card: string; in: string; in2: string; key: string; line: string; dim: string; ghost: string; pressed: string;
  txt: string; sec: string; mut: string; hi: string; mid: string; low: string;
}
export const SKIN_TONES: Record<Skin, SkinTones> = {
  galaxy: {
    bg: '#020206', card: '#0B0B13', in: '#14141F', in2: '#1C1C2A', key: '#2B2B3E', line: '#1A1A28', dim: '#37374F', ghost: '#07070D', pressed: '#11111B',
    txt: '#D9D9E6', sec: '#B0B0C4', mut: '#8D8DA6', hi: '#F4F4FB', mid: '#767690', low: '#43435C',
  },
};
