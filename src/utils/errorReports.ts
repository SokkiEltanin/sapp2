import type { ErrorEntry } from './errorLog';

// Raporty błędów do chmury (2026-12-13, NEXT_STEPS pkt 11) — czysta logika wyboru, testowalna.
export const REPORT_DAY_CAP = 30; // max raportów na dzień z jednego telefonu
export const REPORT_BATCH = 10;   // max w jednej wysyłce

export type ReportState = { sentT: number; day: string; n: number };

/** Co wysłać: wpisy nowsze niż ostatnio wysłany, bez powtórek tego samego błędu, w limicie dnia. */
export function pickReports(entries: ErrorEntry[], st: ReportState, today: string): { send: ErrorEntry[]; next: ReportState } {
  const used = st.day === today ? st.n : 0;
  const room = Math.max(0, Math.min(REPORT_BATCH, REPORT_DAY_CAP - used));
  const fresh = entries.filter((e) => e.t > st.sentT).sort((a, b) => a.t - b.t);
  const seen = new Set<string>();
  const uniq = fresh.filter((e) => { const k = `${e.where}|${e.msg}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const send = uniq.slice(0, room);
  // Znacznik przesuwamy za wszystkie świeże wpisy (także pominięte powtórki i nadmiar ponad limit) — nie wracamy do nich.
  const sentT = fresh.length ? fresh[fresh.length - 1].t : st.sentT;
  return { send, next: { sentT, day: today, n: used + send.length } };
}
