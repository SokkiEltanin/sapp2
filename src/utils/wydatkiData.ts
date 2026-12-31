import type { Expense } from '@/types/finances';
import { fixedVariableMonths, fixedBreakdown, fixedDeviations } from './fixedVariable';
import { foodByCategory, foodByWeekOfMonth, foodByDayOfMonth, foodByMonth, MONTH_FULL, type FoodWeekBar, type FoodCategoryBar } from './foodStats';
import type { FixedItem, FixedDeviation } from './fixedVariable';
import { round2, zl } from './money';

// Dane dla popupu "Wydatki" (WydatkiModal), WSPÓLNE dla Dashboardu (rząd 4,
// domyślnie zakładka Jedzenie) i Finansów (Faza 2.4, domyślnie zakładka Stałe) —
// 2026-11-01, user: "dawaj" na plan Fazy 2.4. JEDNO miejsce liczące "ten
// miesiąc"/"poprzedni miesiąc"/zmianę % dla wszystkich trzech kubłów, żeby oba
// ekrany nie rozjeżdżały się w definicji miesiąca. `food.total` liczony z sumy
// `foodByCategory` (NIE z `fixedVariableMonths.food`) — identycznie jak już
// wdrożone i przetestowane na urządzeniu dla widgetu Dashboardu, celowo bez zmiany
// tamtego zachowania teraz. Stałe/Zmienne NIE mają takiej rozbieżności (bills i
// zmienne pozycje liczone są całym wydatkiem, nie pozycjami paragonu), więc tam
// `fixedVariableMonths` jest jedynym, spójnym źródłem sumy.
export function monthKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function pctChange(cur: number, prev: number): number {
  if (prev > 0) return Math.round(((cur - prev) / prev) * 100);
  return cur > 0 ? 100 : 0;
}

/** Podpis pod sumą: procent tylko przy sensownej bazie („+2022%” i „0% (0,00 zł)” nic nie mówiły, 2026-12-26). */
export function vsPrevText(changePercent: number | null, previousTotal: string): string {
  const zero = /^0+(,0+)?\s*(zł)?$/.test(previousTotal.trim());
  if (zero) return 'miesiąc temu nic';
  // −100% = w tym miesiącu jeszcze nic (1. dnia tak wyglądało wszystko, 2027-01) — sama kwota wystarczy.
  // null = miesiąc jeszcze trwa: kilka dni wobec całego poprzedniego to nie oszczędność
  if (changePercent == null || Math.abs(changePercent) > 200 || changePercent <= -100) return `miesiąc temu ${previousTotal}`;
  return `${changePercent > 0 ? '+' : ''}${changePercent}% vs miesiąc temu (${previousTotal})`;
}

export interface WydatkiBucketTotals {
  total: string;
  /** null w trwającym miesiącu. */
  changePercent: number | null;
  previousTotal: string;
}

export interface WydatkiData {
  month: string;
  food: WydatkiBucketTotals & { weeks: FoodWeekBar[]; days: FoodWeekBar[]; months: FoodWeekBar[]; categories: FoodCategoryBar[] };
  fixed: WydatkiBucketTotals & { items: FixedItem[]; deviations: FixedDeviation[] };
  variable: WydatkiBucketTotals;
}

export function computeWydatkiData(expenses: Expense[], today: Date, now: Date = new Date()): WydatkiData {
  const thisKey = monthKeyOf(today);
  const pct = (cur: number, prev: number) => (thisKey === monthKeyOf(now) ? null : pctChange(cur, prev));
  const prevDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevKey = monthKeyOf(prevDate);
  const [prevMonth, thisMonth] = fixedVariableMonths(expenses, 2, today);

  const categories = foodByCategory(expenses, thisKey);
  const foodTotal = round2(thisMonth.food);
  const prevFoodTotal = round2(foodByCategory(expenses, prevKey).reduce((a, c) => a + c.amount, 0));

  return {
    month: MONTH_FULL[today.getMonth()],
    food: {
      total: zl(foodTotal),
      changePercent: pct(foodTotal, prevFoodTotal),
      previousTotal: zl(prevFoodTotal),
      weeks: foodByWeekOfMonth(expenses, today),
      days: foodByDayOfMonth(expenses, today),
      // Ostatnie 6 miesięcy KOŃCZĄC na oglądanym (strzałki w popupie przesuwają okno).
      months: foodByMonth(expenses, 6, today).map((m) => ({ label: m.label, value: m.value })),
      categories,
    },
    fixed: {
      total: zl(thisMonth.fixed),
      changePercent: pct(thisMonth.fixed, prevMonth.fixed),
      previousTotal: zl(prevMonth.fixed),
      items: fixedBreakdown(expenses, thisKey),
      deviations: fixedDeviations(expenses, thisKey),
    },
    variable: {
      total: zl(thisMonth.variable),
      changePercent: pct(thisMonth.variable, prevMonth.variable),
      previousTotal: zl(prevMonth.variable),
    },
  };
}
