// Niezłapane powiadomienia z banku (2026-12-13, user: „nie mam każdego banku, jak przetestować?”).
// Gdy parser nie rozpozna powiadomienia, które WYGLĄDA na transakcję (jest kwota), zapisujemy
// je lokalnie — user może je wysłać autorowi, a ten dopisze wzorzec + test parsera.
// Prywatność: kody (BLIK, SMS, hasła) pomijamy w całości, długie ciągi cyfr (konta, karty) maskujemy.

export interface MissedBankNotif { title: string; text: string; pkg: string | null; at: string }

export const MISSED_MAX = 20;

const AMOUNT = /\d[\d\s .]*[,.]\d{2}\s*(zł|zl|pln|eur|usd|gbp|chf|€|\$)|(zł|pln|eur|usd)\s*-?\d[\d\s .]*[,.]\d{2}/i;
const SECRET = /\b(kod|hasł|haslo|pin|otp|weryfikac|autoryzac|potwierdzenia logowania)/i;

/** Czy powiadomienie wygląda na transakcję i nadaje się do zapisania (ma kwotę, nie jest kodem). */
export function isMissedCandidate(title: string, text: string): boolean {
  const all = `${title} ${text}`;
  return AMOUNT.test(all) && !SECRET.test(all);
}

/** Maskuje długie ciągi cyfr (nr konta/karty, ref. przelewu): zostawia ostatnie 4 cyfry. */
export function maskDigits(s: string): string {
  return s.replace(/\d(?:[\d ]{4,}\d)(?!\d|[,.]\d{2})/g, (m) => {
    const digits = m.replace(/\s/g, '');
    if (digits.length < 6) return m;
    return '•'.repeat(Math.min(6, digits.length - 4)) + digits.slice(-4);
  });
}

/** Dopisuje (z deduplikacją po treści), najnowsze na początku, max MISSED_MAX. */
export function pushMissed(list: MissedBankNotif[], title: string, text: string, pkg: string | null, at = new Date().toISOString()): MissedBankNotif[] {
  const t = maskDigits(title.trim()), x = maskDigits(text.trim());
  if (list.some((m) => m.title === t && m.text === x)) return list;
  return [{ title: t, text: x, pkg, at }, ...list].slice(0, MISSED_MAX);
}

/** Tekst do wysłania autorowi. */
export function missedReport(list: MissedBankNotif[]): string {
  const lines = list.map((m) => `[${m.pkg ?? '?'}] ${m.title}\n${m.text}`);
  return `Sapp2 — niezłapane powiadomienia z banku (${list.length}):\n\n${lines.join('\n\n')}`;
}
