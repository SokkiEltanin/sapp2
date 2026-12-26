// Podpis tygodnia w kalendarzu Zadań: blisko dziś słowami, dalej zakresem dat.
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

export function weekLabel(offset: number, first: Date, last: Date): string {
  if (offset === 0) return 'Ten tydzień';
  if (offset === 1) return 'Następny tydzień';
  if (offset === -1) return 'Poprzedni tydzień';
  const m1 = MONTHS[first.getMonth()], m2 = MONTHS[last.getMonth()];
  return m1 === m2 ? `${first.getDate()}–${last.getDate()} ${m2}` : `${first.getDate()} ${m1} – ${last.getDate()} ${m2}`;
}
