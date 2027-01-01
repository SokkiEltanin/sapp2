import { useMemo } from 'react';
import { useMoodStore } from '@/store/moodStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useWorkStore } from '@/store/workStore';
import { useScreenTimeStore } from '@/store/screenTimeStore';
import { useAppCategoryStore } from '@/store/appCategoryStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { painByDate, painUnsure, bodyFeatsByDate } from '@/utils/wellbeing';
import { incomeCategoryOf } from '@/utils/incomeCategory';
import { dailyMood } from '@/utils/moodStats';
import { fvSplitOf } from '@/utils/fixedVariable';
import { foodSplitOf } from '@/utils/foodStats';
import { shiftMinutes, shiftSpan } from '@/utils/workEvents';
import { jobCalendar } from '@/utils/workLeave';
import { funMinutes, nightMinutes, dayStarts, ymd, catOf } from '@/utils/screenTime';
import { buildDays, computeInsights, coverage, type FeatInput } from '@/utils/insights';
import { todayISO } from '@/utils/date';
import { useModulesStore, type ModuleKey } from '@/store/modulesStore';

// Wzorce zachowań (2026-11-22) — dane z całej appki → utils/insights.ts. Ostatnie 90 dni bez
// dzisiejszego (niepełny dzień zaniżałby wydatki/pracę/telefon).
const NONE = { insights: [] as ReturnType<typeof computeInsights>, coverage: coverage([]), days: 0 };

export function useInsights() {
  const mood = useMoodStore((st) => st.entries);
  const healthLog = useCollectionStore((st) => st.healthLog);
  const expenses = useExpensesStore((st) => st.expenses);
  const events = useCalendarStore((st) => st.events);
  const gcal = useCalendarStore((st) => st.gcalEvents);
  const employers = useWorkStore((st) => st.employers);
  const screenDays = useScreenTimeStore((st) => st.days);
  const cats = useAppCategoryStore((st) => st.cats);
  const fun = useAppCategoryStore((st) => st.fun);
  const good = useGoodThingsStore((st) => st.items);
  const wellDays = useWellbeingStore((st) => st.days);
  const allPains = useWellbeingStore((st) => st.pains);
  const today = todayISO();
  const mods = useModulesStore((st) => st.on); // wyłączony moduł: bez liczenia, a jego dane nie wchodzą do wzorców (2026-12-31)

  return useMemo(() => {
    if (mods.insights === false) return NONE;
    const off = (k: ModuleKey) => mods[k] === false;
    const now = new Date(`${today}T12:00:00`);
    const days = dayStarts(now, 91).slice(0, -1).map((s) => ymd(new Date(s)));

    const spendBy = new Map<string, { total: number; sweets: number; fastfood: number; shop: number; dairy: number; ready: number }>();
    let spendFrom: string | null = null;
    for (const e of expenses) {
      if (e.type !== 'expense' || !e.date) continue;
      const d = e.date.slice(0, 10);
      if (d < days[0] && spendFrom && spendFrom < days[0]) continue; // starsze mówią tylko, od kiedy są dane
      const fv = fvSplitOf(e);
      if (fv.food + fv.variable <= 0) continue;
      if (!spendFrom || d < spendFrom) spendFrom = d;
      const f = foodSplitOf(e);
      const a = spendBy.get(d) ?? { total: 0, sweets: 0, fastfood: 0, shop: 0, dairy: 0, ready: 0 };
      a.total += fv.food + fv.variable;
      a.sweets += (f.get('słodycze') ?? 0) + (f.get('przekąski') ?? 0);
      a.fastfood += f.get('fast food') ?? 0;
      a.dairy += f.get('nabiał') ?? 0;
      a.ready += f.get('dania gotowe') ?? 0;
      a.shop += fv.variable;
      spendBy.set(d, a);
    }

    const workBy = new Map<string, number>();
    const shiftBy = new Map<string, { start: number; end: number }>();
    let workFrom: string | null = null;
    const emps = (off('work') ? [] : employers).filter((x) => !x.hidden && x.workMode !== 'manual' && (x.workColor || x.workPrefix));
    if (emps.length) {
      const all = [...events, ...gcal]; // dzień urlopu to nie dzień pracy (utils/workLeave.ts)
      const work = new Map(emps.flatMap((emp) => jobCalendar(all, emp).work.filter((e) => !e.leave && !emp.shiftEdits?.[e.id]?.off).map((e) => [e.id, e] as const)));
      for (const ev of work.values()) {
        if (!ev.date) continue;
        const d = ev.date.slice(0, 10);
        if (!workFrom || d < workFrom) workFrom = d;
        workBy.set(d, (workBy.get(d) ?? 0) + shiftMinutes(ev));
        const sp = shiftSpan(ev);
        if (sp) {
          const cur = shiftBy.get(d);
          shiftBy.set(d, cur ? { start: Math.min(cur.start, sp.start), end: Math.max(cur.end, sp.end) } : sp);
        }
      }
    }

    const prefs = { cats, fun };
    const screen: FeatInput['screen'] = {};
    const screenCats: FeatInput['screenCats'] = {};
    for (const [d, x] of Object.entries(off('screenTime') ? {} : screenDays)) {
      screen[d] = { total: x.total, fun: funMinutes(x, prefs), unlocks: x.unlocks, night: nightMinutes(x) };
      const cat = { lateEve: (x.hours[22] ?? 0) + (x.hours[23] ?? 0), social: 0, video: 0, games: 0, chat: 0 };
      for (const a of x.apps) { const k = catOf(a, prefs); if (k === 'social' || k === 'video' || k === 'games' || k === 'chat') cat[k] += a.m; }
      screenCats[d] = cat;
    }
    // Samopoczucie (2026-12-21): sen i samopoczucie z kafla, ból z epizodów (0 od pierwszego wpisu).
    const pains = off('body') ? [] : allPains;
    const wellBy = new Map(wellDays.map((w) => [w.date, { sleepQ: off('mood') ? undefined : w.sleepQ, feel: off('body') ? undefined : w.feel }]));
    const pain = painByDate(pains);
    // od pierwszego wpisu (też samego swędzenia — inaczej dni ze swędzeniem bez bólu nie miałyby „od kiedy”)
    const wellFrom = [...wellDays.map((w) => w.date), ...pains.flatMap((p) => Object.keys(p.days))].sort()[0] ?? null;
    const paydays = expenses.filter((e) => e.type === 'income' && e.date && incomeCategoryOf(e) === 'pensja').map((e) => e.date.slice(0, 10));

    const goodDates = new Set(good.filter((g) => g.text.trim()).map((g) => g.date));
    const goodFrom = [...goodDates].sort()[0] ?? null;

    const feats = buildDays({
      days,
      mood: off('mood') ? undefined : dailyMood(mood),
      health: off('watch') ? undefined : healthLog,
      spend: { from: spendFrom, byDay: spendBy },
      workMin: { from: workFrom, byDay: workBy },
      workShift: shiftBy,
      screen,
      good: { from: goodFrom, dates: goodDates },
      well: { from: wellFrom, byDay: wellBy, pain, body: bodyFeatsByDate(pains), unsure: painUnsure(pains) },
      screenCats,
      paydays,
    });
    return { insights: computeInsights(feats), coverage: coverage(feats), days: feats.length };
  }, [mood, healthLog, expenses, events, gcal, employers, screenDays, cats, fun, good, wellDays, allPains, today, mods]);
}
