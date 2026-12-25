import { sheetKeys, sheetOf, partAt, regionSpots, outlinePath, tapResult, wholePlace, marksFor, painIn, extraParts, layersOf } from '@/utils/body3d';
import HIT from '@/data/bodyHit.json';
import type { Pain } from '@/types/wellbeing';

const T = '2026-12-01T08:00:00.000Z';
const pain = (o: Partial<Pain>): Pain => ({ id: 'p', area: 'head', part: null, kinds: [], days: {}, endedAt: null, createdAt: T, updatedAt: T, ...o });
const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Środek części w klatce (px obrazu) — z tej samej mapy, którą czyta appka. */
function center(key: string, id: string, frame = 0): [number, number] {
  const sh = sheetOf(key)!;
  const ch = AL[sh.parts.indexOf(id)];
  let sx = 0, sy = 0, n = 0;
  sh.frames[frame].split('|').forEach((r, gy) => {
    let gx = 0;
    for (const m of r.matchAll(/([a-zA-Z.])(\d*)/g)) { const L = m[2] ? +m[2] : 1; if (m[1] === ch) for (let i = 0; i < L; i++) { sx += gx + i; sy += gy; n++; } gx += L; }
  });
  return [((sx / n) + 0.5) * sh.cell, ((sy / n) + 0.5) * sh.cell];
}

describe('ludzik 3D: mapy stukania', () => {
  it('każdy widok ma arkusz z klatkami i wiersze pełnej szerokości', () => {
    for (const k of Object.keys(HIT)) {
      const sh = sheetOf(k)!;
      const gw = Math.ceil(sh.w / sh.cell);
      for (const f of sh.frames) for (const r of f.split('|')) {
        const len = [...r.matchAll(/([a-zA-Z.])(\d*)/g)].reduce((a, m) => a + (m[2] ? +m[2] : 1), 0);
        expect(len).toBe(gw);
      }
    }
    for (const v of ['body', 'muscles', 'head', 'torso', 'organs', 'musclesTorso', 'armL', 'armR', 'legL', 'legR', 'handL', 'handR', 'footL', 'footR', 'teeth'] as const) for (const sex of ['f', 'm'] as const) for (const k of sheetKeys(v, sex)) expect(sheetOf(k)).toBeTruthy();
  });
  it('stuknięcie w środek części trafia tę część (przód)', () => {
    for (const [k, id] of [['body-f', 'head'], ['body-m', 'legL'], ['head', 'nose'], ['head', 'eyeL'], ['torso-f', 'navel'], ['handL-f', 'thumb'], ['handR-m', 'index'], ['footL-m', 'bigToe'], ['footR-f', 'instep'], ['teethU', '16'], ['teethL', '36']] as const) {
      const [x, y] = center(k, id);
      expect(partAt(k, 0, x, y)).toBe(id);
    }
    for (const id of ['cheekL', 'chin', 'mouth', 'forehead', 'throat']) { const [x, y] = center('head', id); expect(partAt('head', 0, x, y)).toBe(id); }
    const [sx, sy] = center('footR-f', 'sole', 8); expect(partAt('footR-f', 8, sx, sy)).toBe('sole'); // podeszwa: od tyłu, z dołu
    const [ex, ey] = center('head', 'earL', 4);
    expect(partAt('head', 4, ex, ey)).toBe('earL');
    expect(partAt('body-f', 0, 2, 2)).toBeNull();
    const [hs] = regionSpots('body-f', 0, ['head']); const [hx, hy] = center('body-f', 'head');
    expect(Math.abs(hs.cx - hx)).toBeLessThan(4); expect(Math.abs(hs.cy - hy)).toBeLessThan(4);
    expect(hs.rx).toBeGreaterThan(10);
    // ręka w pozie A leży skośnie — plama obrócona wzdłuż niej
    const [arm] = regionSpots('body-f', 0, ['armL']); expect(Math.abs(Math.abs(arm.deg) - 90)).toBeGreaterThan(5); expect(Math.abs(arm.deg) % 180).toBeGreaterThan(5);
  });
  it('obrys modelu: domknięta ścieżka w granicach klatki, blisko brzegu mapy; narządy biorą obrys tułowia', () => {
    for (const key of ['head', 'body-m', 'teethU', 'handL-f']) for (const f of [0, 5]) {
      const sh = sheetOf(key)!;
      if (!sh.frames[f]) continue;
      const d = outlinePath(key, f);
      expect(d).toMatch(/^M.*Z$/);
      const xs = d.split(/[MLZ]/).filter(Boolean).map((p) => p.split(' ').map(Number));
      expect(Math.min(...xs.flat())).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs.map((p) => p[0]))).toBeLessThanOrEqual(sh.w);
      expect(Math.max(...xs.map((p) => p[1]))).toBeLessThanOrEqual(sh.h);
      // skrajna prawa kratka mapy = skrajny punkt obrysu
      let right = 0;
      sh.frames[f].split('|').forEach((r) => { let x = 0; for (const m of r.matchAll(/([a-zA-Z.])(\d*)/g)) { x += m[2] ? Number(m[2]) : 1; if (m[1] !== '.') right = Math.max(right, x); } });
      expect(Math.abs(Math.max(...xs.map((p) => p[0])) - right * sh.cell)).toBeLessThanOrEqual(sh.cell * 1.5);
    }
    expect(outlinePath('organs-f', 3)).toBe(outlinePath('torso-f', 3));
    for (const [a, b] of [['organs-f', 'torso-f'], ['musclesTorso-m', 'torso-m'], ['muscles-f', 'body-f']]) expect([sheetOf(a)!.w, sheetOf(a)!.h]).toEqual([sheetOf(b)!.w, sheetOf(b)!.h]);
  });
  it('lewa strona ciała jest po prawej stronie obrazu z przodu, a z tyłu po lewej', () => {
    const sh = sheetOf('body-f')!;
    expect(center('body-f', 'armL', 0)[0]).toBeGreaterThan(sh.w / 2);
    expect(center('body-f', 'armL', 8)[0]).toBeLessThan(sh.w / 2);
  });
  it('zagłębianie: ciało → głowa → zęby, ręka → dłoń; reszta = miejsce bólu', () => {
    expect(tapResult({ view: 'body' }, 'head')).toEqual({ drill: { view: 'head', from: 'head' } });
    expect(tapResult({ view: 'body' }, 'belly')).toEqual({ drill: { view: 'torso', from: 'belly' } });
    expect(tapResult({ view: 'head', from: 'head' }, 'mouth')).toEqual({ drill: { view: 'teeth', from: 'head' } });
    expect(tapResult({ view: 'armL' }, 'hand')).toEqual({ drill: { view: 'handL' } });
    expect(tapResult({ view: 'legR' }, 'toes')).toEqual({ drill: { view: 'footR' } });
    expect(tapResult({ view: 'legL' }, 'knee')).toEqual({ place: { area: 'legL', part: 'knee' } });
    expect(tapResult({ view: 'footL' }, 'bigToe')).toEqual({ place: { area: 'legL', part: 'toes', detail: 'bigToe' } });
    expect(tapResult({ view: 'footR' }, 'sole')).toEqual({ place: { area: 'legR', part: 'foot', detail: 'sole' } });
    expect(tapResult({ view: 'footR' }, 'heel')).toEqual({ place: { area: 'legR', part: 'heel' } });
    expect(tapResult({ view: 'head', from: 'head' }, 'eyeL')).toEqual({ place: { area: 'head', part: 'eye', side: 'L' } });
    expect(tapResult({ view: 'head', from: 'head' }, 'cheekR')).toEqual({ place: { area: 'head', part: 'cheek', side: 'P' } });
    expect(tapResult({ view: 'head', from: 'head' }, 'chin')).toEqual({ place: { area: 'head', part: 'chin' } });
    expect(tapResult({ view: 'head', from: 'head' }, 'neckSideR')).toEqual({ place: { area: 'neck', part: 'neckSide', side: 'P' } });
    expect(tapResult({ view: 'torso', from: 'chest' }, 'kidneyL')).toEqual({ place: { area: 'lowerBack', part: 'kidney', side: 'L' } });
    expect(tapResult({ view: 'handR' }, 'thumb')).toEqual({ place: { area: 'armR', part: 'fingers', detail: 'thumb' } });
    expect(tapResult({ view: 'legR' }, 'knee')).toEqual({ place: { area: 'legR', part: 'knee' } });
    expect(wholePlace({ view: 'torso', from: 'glutes' })).toEqual({ area: 'glutes', part: null });
    expect(wholePlace({ view: 'body' })).toBeNull();
  });
  it('bóle zaznaczone w każdym poziomie', () => {
    const tooth = pain({ part: 'teeth', teeth: [16, 17] });
    expect(painIn({ view: 'body' }, 'head', tooth)).toBe(true);
    expect(painIn({ view: 'head', from: 'head' }, 'mouth', tooth)).toBe(true);
    expect(painIn({ view: 'teeth', from: 'head' }, '16', tooth)).toBe(true);
    expect(painIn({ view: 'teeth', from: 'head' }, '26', tooth)).toBe(false);
    const m = marksFor({ view: 'head', from: 'head' }, 'f', [{ p: pain({ part: 'ear', side: 'L' }), level: 3 }, { p: tooth, level: 5 }]);
    expect(m).toEqual({ earL: 3, mouth: 5 });
    const toe = pain({ area: 'legR', part: 'toes', detail: 'bigToe' });
    expect(painIn({ view: 'legR' }, 'toes', toe)).toBe(true);
    expect(painIn({ view: 'legR' }, 'foot', toe)).toBe(false);
    expect(marksFor({ view: 'footR' }, 'm', [{ p: toe, level: 4 }])).toEqual({ bigToe: 4 });
    const thumb = pain({ area: 'armL', part: 'fingers', detail: 'thumb' });
    expect(marksFor({ view: 'armL' }, 'f', [{ p: thumb, level: 2 }])).toEqual({ hand: 2 });
    expect(marksFor({ view: 'handL' }, 'f', [{ p: thumb, level: 2 }])).toEqual({ thumb: 2 });
  });
  it('narządy: przełącznik skóra/narządy, stuknięcie = to samo miejsce co na skórze', () => {
    for (const sex of ['f', 'm'] as const) for (const id of ['heart', 'liver', 'stomach', 'smallIntestine']) {
      const k = `organs-${sex}`; const [x, y] = center(k, id);
      expect(partAt(k, 0, x, y)).toBe(id);
    }
    const [kx, ky] = center('organs-m', 'kidneyL', 8);
    expect(partAt('organs-m', 8, kx, ky)).toBe('kidneyL');
    expect(tapResult({ view: 'organs', from: 'belly' }, 'liver')).toEqual({ place: { area: 'belly', part: 'liver' } });
    expect(tapResult({ view: 'organs', from: 'belly' }, 'kidneyR')).toEqual({ place: { area: 'lowerBack', part: 'kidney', side: 'P' } });
    expect(wholePlace({ view: 'organs', from: 'chest' })).toEqual({ area: 'chest', part: null });
    // ból żołądka ze skóry świeci na narządzie i odwrotnie
    const st = pain({ area: 'belly', part: 'stomach' });
    expect(marksFor({ view: 'organs', from: 'belly' }, 'f', [{ p: st, level: 4 }])).toEqual({ stomach: 4 });
    expect(marksFor({ view: 'organs', from: 'chest' }, 'm', [{ p: pain({ area: 'chest', part: 'lungs' }), level: 2 }])).toEqual({ lungL: 2, lungR: 2 });
    // narządy nie dublują się jako przyciski pod ludzikiem
    expect(extraParts({ view: 'torso', from: 'chest' }, 'f').map((x) => x.id)).not.toContain('heart');
    expect(extraParts({ view: 'organs', from: 'pelvis' }, 'f').map((x) => x.id)).toContain('period');
  });
  it('mięśnie: warstwy, miejsce, zaznaczenie na skórze', () => {
    expect(layersOf('body')).toEqual(['body', 'organs', 'muscles']);
    expect(layersOf('organs')).toEqual(['torso', 'organs', 'musclesTorso']);
    expect(layersOf('head')).toBeNull();
    for (const sex of ['f', 'm'] as const) for (const id of ['abs', 'quadsL', 'bicepsR']) {
      const k = `muscles-${sex}`; const [x, y] = center(k, id);
      expect(partAt(k, 0, x, y)).toBe(id);
    }
    for (const id of ['traps', 'glutesL', 'hamstringR', 'calfL']) { const [x, y] = center('muscles-f', id, 8); expect(partAt('muscles-f', 8, x, y)).toBe(id); }
    expect(tapResult({ view: 'muscles' }, 'bicepsL')).toEqual({ place: { area: 'armL', part: 'biceps' } });
    expect(tapResult({ view: 'muscles' }, 'pecR')).toEqual({ place: { area: 'chest', part: 'pec', side: 'P' } });
    expect(tapResult({ view: 'musclesTorso', from: 'glutes' }, 'glutesL')).toEqual({ place: { area: 'glutes', part: 'gluteus', side: 'L' } });
    expect(wholePlace({ view: 'muscles' })).toBeNull();
    const biceps = pain({ area: 'armL', part: 'biceps' });
    expect(marksFor({ view: 'muscles' }, 'f', [{ p: biceps, level: 3 }])).toEqual({ bicepsL: 3 });
    expect(painIn({ view: 'armL' }, 'upperArm', biceps)).toBe(true);
    expect(painIn({ view: 'body' }, 'armL', biceps)).toBe(true);
    expect(painIn({ view: 'torso', from: 'chest' }, 'breastL', pain({ area: 'chest', part: 'pec', side: 'L' }))).toBe(true);
    expect(extraParts({ view: 'musclesTorso', from: 'upperBack' }, 'm').map((x) => x.id)).not.toContain('traps');
  });
});

describe('cały obszar na widoku obszaru', () => {
  it('ból całej nogi świeci na kolanie i udzie, nie na mięśniach', () => {
    const { marksFor } = require('../src/utils/body3d');
    const pain = { id: 'x', area: 'legL', part: null, kinds: [], days: { '2026-12-21': 2 }, createdAt: '', updatedAt: '' };
    const m = marksFor({ view: 'legL' }, 'm', [{ p: pain, level: 2 }]);
    expect(Object.keys(m).length).toBeGreaterThan(2);
  });
});
