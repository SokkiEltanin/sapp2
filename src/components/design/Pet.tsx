import { Pix, type Palette, type Sprite } from './pixelAnim';
import { SKIN } from '@/theme/mode';

// Zwierzak motywu (2027-01-02, user: „zrobimy jakiś cute motyw”): wygląda zza dolnej krawędzi kafelka z eventem.
const ART: Record<string, { rows: Sprite; pal: Palette }> = {
  candy: {
    rows: [
      '...KKK.....KKK...', '..KWWWK...KWWWK..', '..KWPWK...KWPWK..', '..KWPWK...KWPWK..', '..KWPWK...KWPWK..', '..KWPWKKKKKWPWK..', '..KWWWWWWWWWWWK..',
      '.KWWWWWWWWWWWWWK.', 'KWWWWWWWWWWWWWWWK', 'KWWWEEWWWWWEEWWWK', 'KWWWEEWWWWWEEWWWK', 'KWWWEEWWNWWEEWWWK', 'KWWBBWWKWKWWBBWWK', 'KWWBBWWWWWWWBBWWK', 'KWWWWWWWWWWWWWWWK',
    ],
    pal: { K: '#8A4363', W: '#FFFFFF', P: '#FF9EC4', E: '#4A1A33', H: '#FFFFFF', B: '#FFB9D2', N: '#F0578F' },
  },
  kitty: {
    rows: [
      '..KK.........KK..', '.KOOK.......KOOK.', '.KOPOK.....KOPOK.', '.KOPPOKKKKKOPPOK.', '.KOOOOOODOOOOOOK.', 'KOOOOODODODOOOOOK', 'KOOOOOOOOOOOOOOOK',
      'KOOOEEOOOOOEEOOOK', 'KDOOEEOOOOOEEOODK', 'KOOOEEWWNWWEEOOOK', 'KDOBBWWKWKWWBBODK', 'KOOBBWWWWWWWBBOOK', 'KOOOOOWWWWWOOOOOK',
    ],
    pal: { K: '#5B3418', O: '#F4A259', D: '#D97B33', P: '#FFC2B0', E: '#2E1C0F', H: '#FFFFFF', B: '#FF9E8A', N: '#E0566B', W: '#FFF4E3' },
  },
  clouds: {
    rows: [
      '.......KKKKK........', '.....KKWWWWWKK......', '....KWWWWWWWWWKKK...', '..KKWWWWWWWWWWWWWK..', '.KWWWWWWWWWWWWWWWWK.', 'KWWWWEWWWWWWWWEWWWWK', 'KWWWEWEWWWWWWEWEWWWK',
      'KWWBBWWWWKKWWWWBBWWK', 'KSWBBWWWWWWWWWWBBWSK', '.KSSWWWWWWWWWWWWSSK.', '..KKKKKKKKKKKKKKKK..',
    ],
    pal: { K: '#5A458F', W: '#FFFFFF', S: '#DCCFFF', E: '#33245F', H: '#FFFFFF', B: '#FFB3D9' },
  },
};

/** Szerokość rysunku w pikselach; 0 = motyw bez zwierzaka. */
export const PET_COLS = (SKIN && ART[SKIN]?.rows[0].length) || 0;

export default function Pet({ px = 3 }: { px?: number }) {
  const a = SKIN ? ART[SKIN] : undefined;
  return a ? <Pix sprite={a.rows} palette={a.pal} px={px} /> : null;
}
