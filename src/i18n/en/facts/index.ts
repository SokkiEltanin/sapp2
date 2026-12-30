// Ciekawostki po angielsku (2026-12-17) — po id, bo treść z `**…**` dzieli się na kawałki i nie pasuje do słownika.
import type { FactEn } from './types';
import { FACTS_P1 } from './p1';
import { FACTS_P2 } from './p2';
import { FACTS_P3 } from './p3';
import { FACTS_P4 } from './p4';
import { FACTS_P5 } from './p5';
import { FACTS_P6 } from './p6';
import { FACTS_P7 } from './p7';
import { FACTS_P8 } from './p8';
import { FACTS_P9 } from './p9';
import { FACTS_P10 } from './p10';
import { FACTS_P11 } from './p11';
import { FACTS_P12 } from './p12';
import { FACTS_P13 } from './p13';
import { FACTS_P14 } from './p14';
import { FACTS_P15 } from './p15';
import { FACTS_P16 } from './p16';
import { FACTS_P17 } from './p17';
import { FACTS_P18 } from './p18';
import { FACTS_P19 } from './p19';

export const FACTS_EN: Record<string, FactEn> = { ...FACTS_P1, ...FACTS_P2, ...FACTS_P3, ...FACTS_P4, ...FACTS_P5, ...FACTS_P6, ...FACTS_P7, ...FACTS_P8, ...FACTS_P9, ...FACTS_P10, ...FACTS_P11, ...FACTS_P12, ...FACTS_P13, ...FACTS_P14, ...FACTS_P15, ...FACTS_P16, ...FACTS_P17, ...FACTS_P18, ...FACTS_P19 };
