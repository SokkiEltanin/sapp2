import { pickReports, REPORT_DAY_CAP } from '@/utils/errorReports';
import type { ErrorEntry } from '@/utils/errorLog';

const e = (t: number, msg = 'x', where = 'w'): ErrorEntry => ({ t, where, msg });

test('tylko nowsze niż ostatnio wysłany, od najstarszego', () => {
  const { send, next } = pickReports([e(30, 'c'), e(20, 'b'), e(10, 'a')], { sentT: 10, day: 'd', n: 0 }, 'd');
  expect(send.map((x) => x.msg)).toEqual(['b', 'c']);
  expect(next).toEqual({ sentT: 30, day: 'd', n: 2 });
});

test('ten sam błąd raz na wysyłkę', () => {
  const { send, next } = pickReports([e(3), e(2), e(1)], { sentT: 0, day: 'd', n: 0 }, 'd');
  expect(send).toHaveLength(1);
  expect(next.sentT).toBe(3);
});

test('limit dzienny, nowy dzień zeruje licznik', () => {
  const list = Array.from({ length: 5 }, (_, i) => e(i + 1, `m${i}`));
  expect(pickReports(list, { sentT: 0, day: 'd', n: REPORT_DAY_CAP }, 'd').send).toHaveLength(0);
  expect(pickReports(list, { sentT: 0, day: 'd', n: REPORT_DAY_CAP }, 'e').send).toHaveLength(5);
});
