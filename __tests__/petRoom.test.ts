import { linesFor, petSize } from '@/utils/petRoom';

it('liczy linie po łamaniu na spacjach', () => {
  expect(linesFor('06:30-14:30', 140)).toBe(1);
  expect(linesFor('6:30-14:30 [8h]', 90)).toBe(2);
  expect(linesFor('bardzodlugiejednoslowobezspacji', 76)).toBe(Infinity);
  expect(linesFor('6:30-14:30 [8h]', 130, 1.3)).toBe(2);
});

it('wąski kafelek: zwierzak mniejszy i obok tekstu, przy długim tytule go nie ma', () => {
  expect(petSize('6:30-14:30 [8h]', 141, 17)).toBe(2);   // zgłoszenie: kotek na „14:30 [8h]”
  expect(petSize('6:30-14:30 [8h]', 141 - 40, 17)).toBe(0); // w trakcie obok stoi procent
  expect(petSize('Zebranie wspólnoty mieszkaniowej w sali', 141, 17)).toBe(0);
  expect(petSize('06:30-14:30', 312, 17)).toBe(3);        // kafelek na całą szerokość
  expect(petSize('Kot', 0, 17)).toBe(0);                  // szerokość jeszcze nieznana
});
