// Niezłapane powiadomienia z banku (2026-12-13, user: „nie mam każdego banku, jak przetestować?”).
// Gdy parser nie rozpozna powiadomienia, które WYGLĄDA na transakcję (jest kwota), zapisujemy
// je lokalnie — user może je wysłać autorowi, a ten dopisze wzorzec + test parsera.
// Prywatność: kody (BLIK, SMS, hasła) pomijamy w całości, długie ciągi cyfr (konta, karty) maskujemy.

export interface MissedBankNotif { title: string; text: string; pkg: string | null; at: string }

export const MISSED_MAX = 20;

// Też bez groszy i w mniej typowych walutach (2026-12-27: „Płatność 200 zł w ROSSMANN” przepadała bez śladu).
const AMOUNT = /\d(?:[\d\s .]*[,.]\d{2})?\s*(zł|zl|pln|eur|usd|gbp|chf|czk|sek|nok|dkk|huf|uah|ron|bgn|try|€|\$|£)(?![a-ząęółśżźćń])|(zł|pln|eur|usd|gbp|chf|€|\$|£)\s*-?\d[\d\s .]*[,.]\d{2}/i;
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

// Treść złapanego powiadomienia do wglądu w Historii (2026-12-17, user: „żeby było widać tekst, który złapało —
// dane zablurowane, kody niewidoczne — żebyśmy znali strukturę i dopasowali parser”). Zostają: kwoty, daty,
// godziny, słowa (sklep/nadawca). Maskowane: e-maile, wszystko po „kod/hasło/PIN/OTP”, długie numery (konto,
// karta, ref.) do 4 ostatnich cyfr, samotne liczby 4–8 cyfr (kody BLIK/SMS) całkiem.
const KEEP = [ // kolejność ma znaczenie: data „17.12.2026” zanim kwota zje „17.12”
  /\b\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4}\b/g,                                         // daty
  /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,                                                  // godziny
  /\d{1,3}(?:[  .]\d{3})*[,.]\d{2}(?:\s*(?:zł|zl|pln|eur|usd|gbp|chf|€|\$))?/gi,   // kwoty z groszami
  /\d+\s?(?:zł|zl|pln|eur|usd|gbp|chf|€|\$)/gi,                                     // kwoty całe z walutą
];
export function maskNotif(title: string, text: string): string {
  const kept: string[] = [];
  let t = [title.trim(), text.trim()].filter(Boolean).join('\n');
  // Kod ze spacją albo kreską: „Kod: 482 913”, „Twój kod to 482-913” (2026-12-27: zostawała połowa).
  t = t.replace(/\b(kod|hasło|haslo|pin|otp|code)\b([^\d\n.]{0,20})\d{2,4}[ \-]\d{2,4}(?![\d.,]|\s*(?:zł|zl|pln|eur))/gi, (_m, a, b) => `${a}${b}••••`);
  t = t.replace(/\b(kod|hasło|haslo|pin|otp|code)(\s*(?:blik|sms)?\s*[:\-–]?\s*)([A-Za-z0-9-]{3,})/gi, (_m, a, b) => `${a}${b}••••`);
  for (const re of KEEP) t = t.replace(re, (m) => { kept.push(m); return `\u0001${kept.length - 1}\u0002`; });
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '•••@•••');
  t = maskDigits(t);
  t = t.replace(/(^|[^\d•\u0001])(\d{4,8})(?!\d|\u0002)/g, (_m, pre) => `${pre}••••`);
  return t.replace(/\u0001(\d+)\u0002/g, (_m, i) => kept[Number(i)]);
}
