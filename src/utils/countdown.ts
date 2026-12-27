// NOWE (2026-11-09, user: "zamiast tego kafelka po prawej [Najbliższa opłata,
// stub] zróbmy odliczanie i tam będzie pokazywać ile dni do eventu, że wybieram
// event kalendarza i pokazuje dni ile potem godzin a potem minut") — zamiana
// martwego stuba (appka nie ma store'a "bills") na realną funkcję: user wybiera
// JEDEN konkretny event z kalendarza (nie "najbliższy" jak Dashboard's kafelek
// "Teraz" — to świadomy, ręczny wybór, patrz src/store/countdownStore.ts), kafel
// liczy do niego w dół.
export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  totalMs: number;
  past: boolean;
}

export function countdownParts(target: Date, now: Date = new Date()): CountdownParts {
  const totalMs = target.getTime() - now.getTime();
  const past = totalMs <= 0;
  // Dni liczone po kalendarzu — przez zmianę czasu sobota 10:00 → niedziela 10:00 dawało „23h” albo „1 dzień 1h”.
  const from = past ? target : now, to = past ? now : target;
  const plus = (n: number) => { const x = new Date(from); x.setDate(x.getDate() + n); return x.getTime(); };
  let days = Math.max(0, Math.floor(Math.abs(totalMs) / 86400000));
  if (plus(days + 1) <= to.getTime()) days++;
  else if (days > 0 && plus(days) > to.getTime()) days--;
  const left = Math.max(0, to.getTime() - plus(days));
  const hours = Math.floor(left / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  return { days, hours, minutes, totalMs, past };
}

// "Dni ile, potem godzin, a potem minut" — coraz drobniejsza jednostka w miarę
// zbliżania się (nie liczy sekund — appka świadomie unika żywych, sekundowych
// tickerów, patrz src/types/work.ts/useWorkEarnings-owy lag w historii sapp).
export function formatCountdown(p: CountdownParts): string {
  if (p.past) return 'już się zaczęło';
  if (p.days > 0) return `${p.days} ${plDays(p.days)} ${p.hours}h`;
  if (p.hours > 0) return `${p.hours}h ${p.minutes}m`;
  return `${p.minutes} min`;
}

function plDays(n: number): string {
  return n === 1 ? 'dzień' : 'dni';
}

// Koniec wydarzenia (2026-11-29, user: "odliczanie skończyło się w sobotę po pracy, a nadal pokazuje 'teraz' —
// powinno pokazać, ile dni temu było, dopóki nie zmienię"). Koniec = ostatni dzień (endDate albo date) + endTime;
// bez godziny końca (całodniowy) = północ po ostatnim dniu; endTime wcześniejsze niż start w tym samym dniu =
// zmiana przez północ (koniec następnego dnia).
export function eventEnd(e: { date: string; endDate?: string; startTime?: string; endTime?: string }, start: Date): Date {
  const lastDay = (e.endDate || e.date || '').slice(0, 10);
  const end = new Date(`${lastDay}T00:00:00`);
  if (e.endTime && /^\d{1,2}:\d{2}/.test(e.endTime)) {
    const [h, m] = e.endTime.split(':').map(Number);
    end.setHours(h || 0, m || 0, 0, 0);
    if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
  } else {
    end.setDate(end.getDate() + 1);
  }
  return end.getTime() > start.getTime() ? end : start;
}

export type CountdownPhase = 'before' | 'during' | 'after';
/** before = do startu, during = do końca, after = od końca (ile temu). */
export function countdownPhase(start: Date, end: Date, now: Date = new Date()): { phase: CountdownPhase; parts: CountdownParts } {
  if (now.getTime() < start.getTime()) return { phase: 'before', parts: countdownParts(start, now) };
  if (now.getTime() < end.getTime()) return { phase: 'during', parts: countdownParts(end, now) };
  return { phase: 'after', parts: countdownParts(end, now) };
}

/** "Ile temu" po końcu: liczone w dniach KALENDARZOWYCH (sob 21:00 → pn rano = "2 dni temu", nd = "1 dzień
 * temu", jak mówi człowiek), a w dniu końca w godzinach/minutach. `end` o północy (całodniowe) liczy się jako poprzedni dzień. */
export function agoParts(end: Date, now: Date = new Date()): { big: string; unit: string } {
  const endDay = new Date(end.getTime() - 1); endDay.setHours(0, 0, 0, 0);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - endDay.getTime()) / 86400000);
  if (days >= 2) return { big: String(days), unit: 'dni temu' };
  if (days === 1) return { big: '1', unit: 'dzień temu' };
  const ms = Math.max(0, now.getTime() - end.getTime());
  const h = Math.floor(ms / 3600000);
  if (h > 0) return { big: String(h), unit: 'godz. temu' };
  return { big: String(Math.max(1, Math.floor(ms / 60000))), unit: 'min temu' };
}
