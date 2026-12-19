import { uniqueShifts } from '@/utils/workEvents';

describe('uniqueShifts', () => {
  const a = { id: 'a', title: '[P&W] 6:30-14:30', date: '2026-12-14', startTime: '06:30', endTime: '14:30' };
  it('ta sama zmiana dwa razy → raz', () => {
    expect(uniqueShifts([a, { ...a, id: 'gcal-x', title: ' [p&w]  6:30-14:30 ' }])).toHaveLength(1);
  });
  it('zostaje wpis z poprawką', () => {
    expect(uniqueShifts([a, { ...a, id: 'b' }], { b: { hours: 7 } }).map((e) => e.id)).toEqual(['b']);
  });
  it('inne godziny / dzień → obie', () => {
    expect(uniqueShifts([a, { ...a, id: 'c', date: '2026-12-15' }, { ...a, id: 'd', startTime: '14:30', endTime: '22:30' }])).toHaveLength(3);
  });
});
