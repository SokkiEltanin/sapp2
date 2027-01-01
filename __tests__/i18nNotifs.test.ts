import { makeTranslator } from '@/i18n/translate';
import { EN, EN_WORDS } from '@/i18n/en';
import { mergeBillReminders, planBillReminders } from '@/utils/billReminders';
import { planTaskReminders } from '@/utils/taskReminders';
import { nudgeText, planTaskNudges } from '@/utils/taskNudge';
import { planMoodReminders, planSleepReminders } from '@/utils/moodReminder';
import { planReplaceReminders } from '@/utils/replaceReminders';
import { planWarrantyReminders } from '@/utils/warranty';
import { guardianText } from '@/utils/guardian';
import { newBudgetAlerts } from '@/utils/budgets';

// Teksty składane z kawałków tłumaczą się przy składaniu, więc appka ma tu „być po angielsku”.
jest.mock('@/i18n', () => {
  const d = jest.requireActual('@/i18n/en');
  return { ...jest.requireActual('@/i18n'), tr: jest.requireActual('@/i18n/translate').makeTranslator(d.EN, d.EN_WORDS).tr };
});

// Powiadomień nie widać przy klikaniu po appce, więc ich angielski sprawdzamy tu, na prawdziwych treściach (2027-01-01).
// Dane mają nazwy bez polskich liter; cokolwiek polskiego w wyniku = brakujący wpis w słowniku.
const { tr } = makeTranslator(EN, EN_WORDS);
const LEFT = /[ąćęłńóśźż]|(^|[^\p{L}])(za|na|od|do|nie|dni|krok|jutro|przy|zadanie|termin|seria|limit przekroczony|brak|kopia)(?=$|[^\p{L}])/iu;
const now = new Date(2027, 0, 4, 8, 0);
const clean = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x).flatMap((x) => x.split('\n'))
  .map((x) => [x, tr(x)]).filter(([, en]) => LEFT.test(en.replace(/zł/g, ''))).map(([pl, en]) => `${pl} => ${en}`);

test('powiadomienia po angielsku bez polskich resztek', () => {
  const sub = (id: string, due: string, n: number) => ({ id, name: `Plan ${id}`, amount: 20, currency: 'PLN', active: true, cycle: 'monthly', nextBillingDate: due, billingDay: 1, reminderDaysBefore: n }) as any;
  const one = planBillReminders([sub('a', '2027-01-20', 1), sub('b', '2027-01-20', 3)], now);
  const many = mergeBillReminders([...one.map((p) => ({ ...p, fireAt: 1 })), ...planBillReminders([sub('c', '2027-01-25', 2), sub('d', '2027-01-25', 2)], now).map((p) => ({ ...p, fireAt: 2 }))]);
  const task = (id: string, x: object) => ({ id, title: `Task ${id}`, status: 'pending', tags: [], createdAt: '2027-01-01T08:00:00Z', ...x }) as any;
  const tasks = [task('1', { subtasks: [{ id: 's', title: 'Buy it', done: false }] })];
  const alarm = planTaskReminders([task('2', { reminderDate: '2027-01-05', reminderTime: '14:30' })], now);
  const nudge = nudgeText(tasks, now);
  const item = (x: object) => ({ id: 'i', name: 'Filter', lastDate: '2026-01-20', dueDate: '2027-01-20', every: 1, unit: 'years', history: [], remindDaysBefore: 7, ...x }) as any;
  const replace = [item({}), item({ deadline: true }), item({ remindDaysBefore: 0 }), item({ remindDaysBefore: 1 }), item({ remindDaysBefore: 1, deadline: true })].flatMap((i) => planReplaceReminders([i], now));
  const war = [{ until: '2028-01-04' }, { until: '2027-01-05' }, { until: '2027-01-04' }, { returnUntil: '2027-01-20' }, { returnUntil: '2027-01-05' }, { returnUntil: '2027-01-04' }]
    .flatMap((x) => planWarrantyReminders([{ id: 'w', name: 'Kettle', bought: '2026-12-20', createdAt: '', updatedAt: '', ...x }], now));
  expect(war).toHaveLength(7);
  const status = (level: string, daysLeft: number) => ({ budget: { id: level + daysLeft, scope: 'all', limit: 100 }, level, spent: level === 'over' ? 120 : 85, left: level === 'over' ? -20 : 15, pct: level === 'over' ? 1.2 : 0.85, daysLeft, perDay: 3 }) as any;
  const budgets = [status('over', 5), status('warn', 5), status('warn', 1)].flatMap((s) => newBudgetAlerts([s], {}, now));
  const health = guardianText([
    { key: 'a', label: 'Kopia w chmurze', level: 'bad', detail: 'jeszcze nie było', fix: 'zrób kopię' },
    { key: 'b', label: 'Bank łapie płatności', level: 'warn', detail: 'nic od 5 dni', fix: 'sprawdź dostęp do powiadomień' },
    { key: 'c', label: 'Odświeżanie w tle', level: 'warn', detail: 'stoi od 3 dni', fix: 'Ustawienia Androida → Bateria → Sapp: bez ograniczeń' },
  ] as any);
  const mood = [...planMoodReminders([], now, { enabled: true, hour: 20, minute: 0 }), ...planSleepReminders([], now, { enabled: true, hour: 9, minute: 0 })];
  const all = [...one, ...many, ...alarm, ...(nudge ? [nudge] : []), ...planTaskNudges(tasks, now, { enabled: true, hour: 18, minute: 0 }), ...replace, ...war, ...budgets, health, ...mood] as { title?: string; body?: string }[];
  expect([one.length, many.length, alarm.length, replace.length, budgets.length, mood.length > 0, !!nudge]).toEqual([2, 2, 1, 5, 3, true, true]);
  expect(clean(all.flatMap((x) => [x.title, x.body]))).toEqual([]);
});
