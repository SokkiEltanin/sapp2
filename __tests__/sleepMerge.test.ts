import { unionMinutes, mergeStageSpans, stageMinutes } from '@/utils/sleepMerge';

const h = (x: number) => x * 3600_000;

describe('sen bez nakładek (Xiaomi zapisuje noc kilka razy)', () => {
  it('nakładające się sesje liczone raz, rozłączne sumowane', () => {
    expect(unionMinutes([[h(0), h(8)], [h(2), h(6)], [h(5), h(8)]])).toBe(480);
    expect(unionMinutes([[h(0), h(2)], [h(3), h(4)]])).toBe(180);
  });
  it('fazy tej samej sesji zdublowane → scalone', () => {
    const spans = [
      { stage: 'deep' as const, start: h(1), end: h(2) },
      { stage: 'deep' as const, start: h(1), end: h(2) },
      { stage: 'light' as const, start: h(2), end: h(4) },
      { stage: 'light' as const, start: h(3), end: h(5) },
    ];
    const m = mergeStageSpans(spans);
    expect(m).toHaveLength(2);
    expect(stageMinutes(m, 'deep')).toBe(60);
    expect(stageMinutes(m, 'light')).toBe(180);
  });
});
