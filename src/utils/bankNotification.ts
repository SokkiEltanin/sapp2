// Port z sapp (src/utils/bankNotification.ts) 1:1, logika bez zmian — parsuje push
// z banku na strukturalną transakcję i dopasowuje ją do już dodanego wydatku (ta sama
// kwota, blisko w czasie, pasujący sklep), żeby nie zdublować. Dostrojony pod Bank
// Pekao S.A. (PeoPay/Pekao24) + PKO BP (IKO); od 2026-12-12 też typowe formaty mBank/ING/Santander/Millennium/
// Alior/Revolut (kwota z pominięciem salda, sprzedawca po kwocie albo w tytule, data z kropkami).
//
// Przykładowa treść Pekao:
//   "Zapłacono kwotę 10,18 PLN karta *8743 dnia 03-07-2026 godz. 06:37:30
//    w LIDL HETMANSKA LIDL HETMANSKA Rzeszow POL. Bank Pekao S.A."

import { localISO } from '@/utils/date';

export interface ParsedBankTx {
  amount: number;        // 10.18
  currency: string;      // 'PLN' | 'EUR' | 'USD' … (płatności kartą za granicą)
  dateISO: string;       // 2026-07-03T06:37:30 (lokalny czas)
  store: string;         // wychodzące: sprzedawca ("LIDL HETMANSKA"); przychodzące: nadawca/tytuł
  rawStore?: string;     // nazwa sprzedawcy prosto z powiadomienia (przed podmianą nauczoną nazwą) — klucz `nameFrom`
  storeKey: string;      // pierwsze słowo, małe litery — do fuzzy-matchingu / pamięci sprzedawcy
  method: 'card' | 'blik' | 'transfer' | 'cash';
  direction: 'out' | 'in'; // out = wydatek (płatność), in = przychód (przelew przychodzący)
  isSalary?: boolean;    // przychodzący wygląda jak wypłata (wynagrodzenie/wypłata)
  selfTransfer?: boolean; // wychodzący przelew na WŁASNE inne konto (Revolut/oszczędności)
  raw: string;
  notifText?: string;    // treść powiadomienia z zamaskowanymi danymi (bankMissed.ts maskNotif) — do Historii
}

// Pakiety apek bankowych, których powiadomień słuchamy. Pod sprzedaż (2026-12-12): poza Pekao/PKO też mBank, ING,
// Santander, Millennium, Alior, Revolut — natywny nasłuch łapie też inne banki po treści (looksLikeBankPayment).
// Zsynchronizowane z plugins/withBankNotificationListener.js.
export const BANK_PACKAGES = [
  'pl.pekao24.peopay', 'eu.eleader.mobilebanking.pekao', 'pl.pkobp.iko',
  'pl.mbank', 'pl.ing.mojeing', 'pl.bzwbk.bzwbk24', 'wit.android.bcpBankingApp.millenniumPL', 'pl.aliorbank.aib', 'com.revolut.revolut',
];

// Kwota: ostatni [.,] przed 2 cyframi = przecinek dziesiętny, reszta separatorów = tysiące
// („1 234,56”, Citi „1,111.11”, „1.234,56” — 2026-12-13).
export const num = (s: string) => {
  const t = s.replace(/[\s\u00a0]/g, '');
  const m = t.match(/^(.*)[.,](\d{2})$/);
  return m ? parseFloat(`${m[1].replace(/[.,]/g, '')}.${m[2]}`) : parseFloat(t.replace(',', '.'));
};

// Przelew własny po imieniu USUNIĘTY (2026-11-14, user: "jak robię sam odznaczę, ale
// stworzę szablon pod to") — zostaje rozpoznanie po słowach (Revolut, oszczędności…).
/**
 * Data + czas z treści: "dnia 03-07-2026 godz. 06:37:30". Bez daty = `at`, czyli kiedy powiadomienie PRZYSZŁO
 * (2026-12-26: było „teraz”, więc wypłata z 30.11 odczytana 1.12 lądowała w złym miesiącu). Sama data bez godziny
 * liczy się, gdy jest najwyżej tydzień przed powiadomieniem (dalsza to np. termin płatności). LOKALNIE, nie UTC.
 */
export function bankDateISO(body: string, at?: number): string {
  const dtM = body.match(/(\d{2})[-.](\d{2})[-.](\d{4}).*?(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (dtM) {
    const [, dd, mm, yyyy, hh, mi, ss] = dtM;
    return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss ?? '00'}`;
  }
  const came = at && at > 0 ? new Date(at) : new Date();
  const fallback = localISO(came);
  const dM = body.match(/(?<!\d)(\d{2})[-.](\d{2})[-.](\d{4})(?!\d)/);
  if (!dM) return fallback;
  const day = `${dM[3]}-${dM[2]}-${dM[1]}`;
  const ago = (new Date(`${fallback.slice(0, 10)}T12:00:00`).getTime() - new Date(`${day}T12:00:00`).getTime()) / 86400000;
  return ago > 0 && ago < 7.5 ? `${day}T12:00:00` : fallback;
}

/** Tylko prośba o potwierdzenie albo nieudana płatność: pieniądze nie wyszły (2026-12-26). */
export const isNotDone = (body: string) =>
  /odrzucon|odmow[aęyi]\b|odm[óo]wion|nieudan|nie\s+powiod|brak\s+(?:wystarczaj\S*\s+)?[śs]rodk[óo]w|declined/i.test(body)
  || (/\bautoryzuj|\bzatwierd[źz](?![a-ząęółśżźćń])|\bpotwierd[źz](?![a-ząęółśżźćń])/i.test(body) && !/zap[łl]acono|wykonano|obci[ąa][żz]on|wp[łl]yn[ęe]/i.test(body));
/** Komunikatory i poczta: „zrobiłam ci przelew 50,00 zł na konto” to rozmowa, nie bank. */
export const isChatApp = (pkg: string | null) =>
  !!pkg && /whatsapp|facebook|instagram|telegram|securesms|discord|viber|snapchat|\.gm$|android\.email|outlook|slack|teams/i.test(pkg);

/** SMS-y, poczta, przeglądarki i sklepy (2026-12-27): treść może udawać płatność („zapłacisz 1299 zł zamiast 1500 zł”),
 *  więc nigdy automatem — zawsze do zatwierdzenia. Nieznane appki zostają bez zmian (bank spoza listy). */
export const isLoosePkg = (pkg: string | null) =>
  !!pkg && !BANK_PACKAGES.includes(pkg) && /messaging|\.mms|\.sms|mail|poczta|chrome|firefox|browser|sbrowser|opera|allegro|aliexpress|temu|amazon|olx|vinted|shein|zalando/i.test(pkg);

export function parseBankNotification(title: string, text: string, at?: number): ParsedBankTx | null {
  const body = `${title ?? ''} ${text ?? ''}`.replace(/\s+/g, ' ').trim();
  if (!body || isNotDone(body)) return null;

  // Kwota + waluta: "kwotę 10,18 PLN" / "22,14 EUR" / "25,99 zł" / Revolut "€12.50". Pomija saldo/dostępne środki
  // (mBank/ING dopisują „Dostępne: 1 234,56 PLN” — 2026-12-12, inne banki).
  const CUR = 'PLN|zł|z\\u0142|EUR|USD|GBP|CHF|CZK|SEK|NOK|DKK|HUF';
  const SYM: Record<string, string> = { '€': 'EUR', '$': 'USD', '£': 'GBP' };
  const isBalance = (at: number) => /(saldo|dost[ęe]pn|available|balance|limit)[^\d]{0,20}$/i.test(body.slice(Math.max(0, at - 30), at));
  let amtM: { v: string; cur: string } | null = null;
  const kw = body.match(new RegExp(`kwot[ęey]\\s+([\\d\\s]+[.,]\\d{2})\\s*(${CUR})`, 'i'));
  if (kw) amtM = { v: kw[1], cur: kw[2] };
  if (!amtM) {
    // numer przed kwotą („ŻABKA 7 5,99 zł”, „kartą *1234 25,99 zł”) nie może się do niej dokleić
    const re = new RegExp(`([€$£])\\s?(\\d{1,3}(?:[\\s,.]\\d{3})+[.,]\\d{2}|\\d+[.,]\\d{2})|(?<![\\d*•])(\\d{1,3}(?:[\\s,.]\\d{3})+[.,]\\d{2}|\\d+[.,]\\d{2})\\s*(${CUR})`, 'gi');
    for (let m = re.exec(body); m; m = re.exec(body)) {
      if (isBalance(m.index)) continue;
      amtM = m[1] ? { v: m[2], cur: SYM[m[1]] } : { v: m[3], cur: m[4] };
      break;
    }
  }
  if (!amtM) return null;
  const amount = num(amtM.v);
  if (!(amount > 0)) return null;
  const currency = /z[łl]/i.test(amtM.cur) ? 'PLN' : amtM.cur.toUpperCase();
  const amtAt = body.indexOf(amtM.v);

  // Przychodzące (pieniądze WCHODZĄ) vs wychodzące (płatność kartą/zakup). Jeśli żadne
  // nie zostanie rozpoznane, pomiń push.
  const inTrig = /przelew\s+przychodz|uznanie\s+rachunku|wp[łl]y[wn]|wynagrodzen|zasilenie|otrzyma[łl]e[śs]|otrzymano|zaksi[ęe]gowano\s+wp[łl]at|\bwp[łl]ata\b|na\s+(?:konto|rachunek)|\bzwrot\b|\breceived\b|\brefund/i.test(body);
  // "Wykonano przelew … z konta … na konto …" to pieniądze, które WYSŁAŁEŚ — wychodzące.
  const paidOut = /zap[łl]acono|wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|przelew\s+z\s+konta|z\s+konta\s+\*?\d/i.test(body);
  const outTrig = /zap[łl]acono|transakcj|p[łl]atno[śs][cć]|platnosc|blik|zakup|wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|autoryzac|obci[ąa][żz]eni|operacj[aię]\s+kart|kart[ąa](?![a-ząęółśżźćń])|przelew\s+z\s+konta|\bpaid\b|\bspent\b|\bpayment\b/i.test(body);
  if (!inTrig && !outTrig) return null;
  const direction: 'in' | 'out' = (inTrig && !paidOut) ? 'in' : 'out';

  // Data + czas: "dnia 03-07-2026 godz. 06:37:30" (bez niej: kiedy powiadomienie przyszło).
  const dateISO = bankDateISO(body, at);

  // ── Przelew przychodzący → przychód ─────────────────────────────────────────
  if (direction === 'in') {
    const isSalary = /wynagrodzen|wyp[łl]at|pensj|sal(?:ary|ariu)/i.test(body);
    const senderM = body.match(/(?:nadawca:?|\bod\s+nadawcy:?|\bod:)\s*(.+?)(?:\s*(?:tytu[łl]|tyt\.?|kwot|dnia|nr\b|rachun|\.\s*Bank|$))/i)
      ?? body.match(/\bod\s+([A-ZŁŚŻĆŃÓĄĘ][^.,;]+?)(?:[,;]?\s*(?:tytu[łl]|tyt\.?|kwot|dnia|nr\b|rachun|\.\s*Bank|$)|[,;.])/);
    const titleM = body.match(/tytu[łl][:\s]+(.+?)(?:\s*(?:dnia|nr\b|kwot|rachun|\.\s*Bank|$))/i);
    let store = (senderM?.[1] ?? titleM?.[1] ?? (isSalary ? 'Wynagrodzenie' : 'Przelew')).replace(/\s+/g, ' ').trim();
    if (store.length > 40) store = store.slice(0, 40).trim();
    const storeKey = (store.split(/\s+/)[0] ?? 'przelew').toLowerCase();
    return { amount, currency, dateISO, store, storeKey, method: 'transfer', direction, isSalary, raw: body };
  }

  // ── Przelew WYCHODZĄCY (nie płatność kartą) → odbiorca + sprawdzenie self-transfer ──
  const isTransferOut = /wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|przelew\s+z\s+konta/i.test(body);
  if (isTransferOut) {
    const rcpM = body.match(/odbiorca:?\s*(.+?)(?:\s*(?:tytu[łl]|tyt\.?|nr\b|rachun|kwot|dnia|\.\s*Bank|$))/i)
      ?? body.match(new RegExp(`(?:${CUR})\\s+do\\s+(.+?)(?:\\s+(?:UL\\.|ul\\.|tytu[łl])|[,;]|\\.\\s|$)`, 'i'));
    let store = (rcpM?.[1] ?? 'Przelew wychodzący').replace(/\s+/g, ' ').trim();
    if (store.length > 40) store = store.slice(0, 40).trim();
    const selfTransfer = /revolut|oszcz[ęe]dno|w[łl]asne|savings|konto\s+oszcz/i.test(body);
    const storeKey = (store.split(/\s+/)[0] ?? 'przelew').toLowerCase();
    return { amount, currency, dateISO, store, storeKey, method: 'transfer', direction: 'out', selfTransfer, raw: body };
  }

  // ── Płatność kartą/BLIK wychodząca → wydatek ────────────────────────────────
  let store = '';
  const stM = body.replace(/\bS\.\s?A\./g, 'S.A').match(/\bw:?\s+(.+?)(?:\s+POL\b|\.\s*Bank|\.\s*$|\.\s|[,;]\s*(?:saldo|dost)|\s+(?:saldo|dost[ęe]pn)|$)/i);
  if (stM) {
    const seen = new Set<string>();
    store = stM[1].split(/\s+/)
      .filter((w) => { const k = w.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return w.length > 1; })
      .join(' ')
      .replace(/\s*(POL|POLSKA)\s*$/i, '')
      .replace(/[\s\-–—.,;:*]+$/, '')
      .replace(/^[\s\-–—.,;:*]+/, '')
      .trim();
  }
  // Inne banki (2026-12-12): sprzedawca zaraz po kwocie („Zakup kartą: -25,99 PLN, BIEDRONKA 123 WARSZAWA. Dostępne…”,
  // „Płatność kartą 25,99 PLN BIEDRONKA…”), a Revolut ma go w tytule powiadomienia („Biedronka” / „Paid 25.99 PLN”).
  if (!store && amtAt >= 0) {
    const after = body.slice(amtAt + amtM.v.length).replace(new RegExp(`^\\s*(?:${CUR})`, 'i'), '');
    const m = after.match(/^[\s,:;\-–—]*(?:w\s+|u\s+|at\s+)?(.+?)(?:\.\s|[,;]\s*(?:dost|saldo|karta|nr)|\s+(?:dost[ęe]pn|saldo|karta\s*\*|nr\s+karty|bank\b)|$)/i);
    const cand = (m?.[1] ?? '').replace(/\s*(POL|POLSKA|PL)\s*$/i, '').replace(/[\s\-–—.,;:*]+$/, '').trim();
    if (cand && /[a-ząęółśżźćń]{2}/i.test(cand) && !/^(dnia|godz|z\s+konta|kart)/i.test(cand)) store = cand.slice(0, 40).trim();
  }
  const t0 = (title ?? '').trim();
  if (!store && t0 && t0.length <= 40 && !/\d/.test(t0) && !/bank|powiadom|p[łl]atno|transakc|zakup|kart|mbank|\bing\b|pko|iko|revolut|pekao|santander|millennium|alior|blik|paid|payment/i.test(t0)) store = t0;
  const storeKey = (store.split(/\s+/)[0] ?? '').toLowerCase();

  const method: ParsedBankTx['method'] = /blik/i.test(body) ? 'blik'
    : /przelew/i.test(body) ? 'transfer'
    : /karta|kart[aąy]/i.test(body) ? 'card' : 'card';

  return { amount, currency, dateISO, store, storeKey, method, direction: 'out', raw: body };
}

// Dopasowuje przelew przychodzący do już zalogowanego przychodu (ta sama kwota, ten sam
// dzień) — żeby ręcznie wpisana wypłata nie zdublowała się przez auto-capture.
export function findMatchingIncome(tx: ParsedBankTx, expenses: MatchExpense[], windowMin = 1440): MatchExpense | null {
  const txTime = new Date(tx.dateISO).getTime();
  for (const e of expenses) {
    if (e.type !== 'income' || e.bankMatched || e.payroll) continue;
    if (!amountMatches(e, tx.amount)) continue;
    const et = new Date(e.date ?? '').getTime();
    if (!et) continue;
    if (sameLocalDay(et, txTime) || Math.abs(et - txTime) / 60000 <= windowMin) return e;
  }
  return null;
}

// ── Dopasowanie sparsowanej transakcji do już istniejącego wydatku ───────────
export interface MatchExpense { id: string; type?: string; amount: number; originalAmount?: number; date?: string; storeName?: string; note?: string; bankMatched?: boolean; payroll?: unknown; receiptItems?: { price: number }[]; bankAt?: string; paymentMethod?: string }

// Gdy `e.amount` jest skonwertowaną wartością PLN (`plnOverride` przy potwierdzaniu
// walutowej płatności), oryginalna, walutowa kwota zostaje na `e.originalAmount`.
// Redostarczone powiadomienie wciąż niesie SUROWĄ, walutową kwotę — porównanie
// WYŁĄCZNIE do `e.amount` nigdy nie wykrywało takiego duplikatu. Sprawdź obie wartości.
//
// Paragon (2026-11-12, user: paragon z Lidla + powiadomienie = dubel): `amount`
// paragonu to suma pozycji NIEWYKLUCZONYCH — po wykluczeniu np. kaucji/rzeczy
// współlokatora różni się od kwoty z karty. Pełna suma WSZYSTKICH pozycji to
// realnie zapłacona kwota, więc też się liczy.
export function amountMatches(e: { amount: number; originalAmount?: number; receiptItems?: { price: number }[] }, txAmount: number): boolean {
  if (Math.abs(e.amount - txAmount) <= 0.011) return true;
  if (e.originalAmount != null && Math.abs(e.originalAmount - txAmount) <= 0.011) return true;
  if (e.receiptItems?.length) {
    const gross = e.receiptItems.reduce((sum, it) => sum + (it.price || 0), 0);
    if (Math.abs(gross - txAmount) <= 0.011) return true;
  }
  return false;
}

export function sameLocalDay(a: number, b: number): boolean {
  const da = new Date(a), db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

// 'YYYY-MM-DD' lokalny klucz dnia — część klucza blokady, patrz asyncLock.ts.
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Sklep z banku a wpis: ten sam, inny, nie wiadomo (wpis bez nazwy sklepu) albo wpis gotówkowy (bank go nie zna). */
export function storeFit(tx: Pick<ParsedBankTx, 'storeKey' | 'method'>, e: MatchExpense): 'same' | 'other' | 'unknown' | 'cash' {
  if (e.paymentMethod === 'cash' && tx.method !== 'cash') return 'cash';
  const first = (e.storeName ?? '').trim().toLowerCase().split(/\s+/)[0] ?? '';
  if (!tx.storeKey) return 'unknown';
  if (`${e.storeName ?? ''} ${e.note ?? ''}`.toLowerCase().includes(tx.storeKey)) return 'same';
  if (!first) return 'unknown';
  return tx.storeKey.includes(first) ? 'same' : 'other';
}

/**
 * Wpis już podpięty do banku: to TA SAMA płatność tylko, gdy przyszła w tej samej chwili (dwie apki, ponowna
 * dostawa). Drugi bilet za 4,80 tego samego dnia to osobny wydatek (2026-12-26; dotąd znikał bez śladu).
 * Stare wpisy bez godziny (`bankAt` dopiero od teraz) — jak dawniej, cały dzień.
 */
export function sameBankMoment(tx: Pick<ParsedBankTx, 'dateISO'>, e: MatchExpense): boolean {
  const at = e.bankAt ?? e.date ?? '';
  if (!/T\d{2}:\d{2}/.test(at) || /T(00:00|12:00)(:00)?/.test(at)) return true;
  return Math.abs(new Date(at).getTime() - new Date(tx.dateISO).getTime()) <= 5 * 60000;
}

export function findMatchingExpense(tx: ParsedBankTx, expenses: MatchExpense[], windowMin = 150): MatchExpense | null {
  const txTime = new Date(tx.dateISO).getTime();
  let best: { e: MatchExpense; score: number } | null = null;
  for (const e of expenses) {
    if (e.type === 'income' || e.bankMatched || e.payroll) continue;
    if (!amountMatches(e, tx.amount)) continue;
    const et = new Date(e.date ?? '').getTime();
    if (!et) continue;
    const diffMin = Math.abs(et - txTime) / 60000;
    const fit = storeFit(tx, e);
    if (fit === 'cash') continue;
    const storeOk = fit !== 'other';
    const sameDay = sameLocalDay(et, txTime);
    // inna NAZWA (własna, wpisana ręcznie zaraz po zakupie) łączy się tylko przez godzinę
    if (diffMin > (storeOk ? windowMin : Math.min(60, windowMin)) && !(storeOk && sameDay)) continue;
    const score = (storeOk ? 100 : 0) + (sameDay ? 50 : 0) - diffMin;
    if (!best || score > best.score) best = { e, score };
  }
  return best ? best.e : null;
}

// Istniejący wydatek, z którym zatwierdzenie płatności z banku się POŁĄCZY
// zamiast dodać nowy — dokładnie ta sama logika co `commitBankTx` (bankCommit.ts
// woła to samo), wydzielona żeby bank-review mógł to POKAZAĆ przed tapnięciem
// ("to już jest: paragon Lidl — połączę"). Najpierw ten sam dzień + sklep
// (też już podpięty — redostarczone powiadomienie), potem `findMatchingExpense`.
export function findExpenseForBankTx(tx: ParsedBankTx, expenses: MatchExpense[]): MatchExpense | null {
  const txTime = new Date(tx.dateISO).getTime();
  const already = expenses.find((e) =>
    e.type === 'expense'
    && amountMatches(e, tx.amount)
    && !!e.date && sameLocalDay(new Date(e.date).getTime(), txTime)
    && (storeFit(tx, e) === 'same' || storeFit(tx, e) === 'unknown')
    && (!e.bankMatched || sameBankMoment(tx, e)));
  return already ?? findMatchingExpense(tx, expenses);
}
