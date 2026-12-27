import { makeTranslator } from '@/i18n/translate';
import { EN, EN_WORDS } from '@/i18n/en';

// Karta miesiąca po angielsku: zdania składane z kawałków, także zaczynające się od przecinka (2026-12-27: wywracało appkę).
const { tr } = makeTranslator(EN, EN_WORDS);
describe('karta miesiąca po angielsku', () => {
  it.each([
    [', 8% więcej niż zwykle.', ', 8% more than usual.'],
    [', coś nieznanego', ', coś nieznanego'],
    ['Autokomis to 69% miesiąca.', 'Autokomis is 69% of the month.'],
    ['Bez tego 3547,13 zł', 'Without it 3547,13 zł'],
    ['5% mniej niż zwykle', '5% less than usual'],
    ['Ty w listopadzie', 'You in November'],
    ['wobec października', 'vs October'],
    ['zrobione, było 14', 'done, was 14'],
    ['bez jednorazowego wydatku 1352,87 zł', 'without the one-off expense 1352,87 zł'],
    ['Miesiąc jeszcze trwa. Zwykle w całym wydajesz 3406,66 zł.', 'The month is still going. You usually spend 3406,66 zł in a whole one.'],
  ])('%s', (pl, en) => expect(tr(pl)).toBe(en));
});
