// Port z sapp (src/utils/bankNotification.ts) 1:1, logika bez zmian — parsuje push
// z banku na strukturalną transakcję i dopasowuje ją do już dodanego wydatku (ta sama
// kwota, blisko w czasie, pasujący sklep), żeby nie zdublować. Dostrojony pod Bank
// Pekao S.A. (PeoPay/Pekao24) + PKO BP (IKO); od 2026-12-12 też typowe formaty mBank/ING/Santander/Millennium/
// Alior/Revolut (kwota z pominięciem salda, sprzedawca po kwocie albo w tytule, data z kropkami).
//
// Przykładowa treść Pekao:
//   "Zapłacono kwotę 10,18 PLN karta *1111 dnia 03-07-2026 godz. 06:37:30
//    w LIDL OGRODOWA LIDL OGRODOWA Warszawa POL. Bank Pekao S.A."

import { sameStoreName } from './storeWords';
import { localISO } from '@/utils/date';
import { senderKey, isGenericSender } from '@/utils/etat';

export interface ParsedBankTx {
  amount: number;        // 10.18
  currency: string;      // 'PLN' | 'EUR' | 'USD' … (płatności kartą za granicą)
  dateISO: string;       // 2026-07-03T06:37:30 (lokalny czas)
  store: string;         // wychodzące: sprzedawca ("LIDL OGRODOWA"); przychodzące: nadawca/tytuł
  rawStore?: string;     // nazwa sprzedawcy prosto z powiadomienia (przed podmianą nauczoną nazwą) — klucz `nameFrom`
  storeKey: string;      // pierwsze słowo, małe litery — do fuzzy-matchingu / pamięci sprzedawcy
  method: 'card' | 'blik' | 'transfer' | 'cash';
  direction: 'out' | 'in'; // out = wydatek (płatność), in = przychód (przelew przychodzący)
  isSalary?: boolean;    // przychodzący wygląda jak wypłata (wynagrodzenie/wypłata)
  atm?: boolean;          // wypłata gotówki z bankomatu
  selfTransfer?: boolean; // wychodzący przelew na WŁASNE inne konto (Revolut/oszczędności)
  raw: string;
  /** Appka, z której przyszło, i czy treść podaje sekundy płatności (bankIngest.ts): dwie różne sekundy = dwie płatności. */
  pkg?: string;
  exact?: boolean;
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
  const isoM = dM ? null : body.match(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)(?:\s+(?:godz\.?\s*)?(\d{2}):(\d{2})(?::(\d{2}))?)?/); // PKO: „2026-12-11 14:22”
  if (!dM && !isoM) return fallback;
  const day = isoM ? isoM[0].slice(0, 10) : `${dM![3]}-${dM![2]}-${dM![1]}`;
  const ago = (new Date(`${fallback.slice(0, 10)}T12:00:00`).getTime() - new Date(`${day}T12:00:00`).getTime()) / 86400000;
  if (isoM?.[4] && ago >= 0 && ago < 7.5) return `${day}T${isoM[4]}:${isoM[5]}:${isoM[6] ?? '00'}`;
  return ago > 0 && ago < 7.5 ? `${day}T12:00:00` : fallback;
}

/** Tylko prośba o potwierdzenie albo nieudana płatność: pieniądze nie wyszły (2026-12-26). */
const lead = (b: string) => { const m = b.match(/^(.*?\d[.,]\d{2})/); const h = m ? m[1] : b; return /zap[łl]acono|zap[łl]aci[łl]/i.test(h) && !/w\s+tym\s+(?:tyg|mies)/i.test(h) ? '' : h.replace(/\sw\s+[A-ZŻŹĆŁŚÓ0-9].*$/, ''); };
// Prośby, reklamy, zapowiedzi i podsumowania z kwotą — nic nie wyszło ani nie wpłynęło (audyt 2026-12-31). `EARLY` = zdanie mówi, że już się stało.
const EARLY = (b: string) => /zap[łl]acono|zap[łl]aci[łl]|wykonano|pobrano|obci[ąa][żz]on|wp[łl]yn[ęe]/i.test(b);
const notMoney = (b: string) =>
  /pro[śs]b\S*\s+o\s+(?:przelew|p[łl]atno|blik)|\bprosi\s+(?:ci[ęe]\s+)?o\b|poprosi[łl]/i.test(b)
  || /\blimit\S*\s+(?:p[łl]atno|transakc|kart|dzienn|blik)/i.test(b) && /zmieni|nowy\s+limit|ustawi/i.test(b)
  || /wycofan|reklamacj|podejrzan\S*\s+(?:transakc|p[łl]atno)/i.test(b)
  || !EARLY(b) && /czeka\s+(?:w\s+aplikacji|na\s+(?:twoj|potwierdz|akcept|autoryz))|do\s+(?:potwierdzenia|zatwierdzenia|odebrania)\b|zostanie\s+(?:pobran|wykonan|zrealizowan)|\bjutro\s+(?:pobierz|wykona|obci)|\bzgarnij|zdob[ąa]d[źz]/i.test(b)
  || /(?:\bwe[źz]\s|ofert|dla\s+ciebie)/i.test(b) && /po[żz]yczk|kredyt/i.test(b)
  || /podsumowani|\b(?:twoje|wszystkie)\s+wydatki|\d+\s+razy\b|tw[óo]j\s+(?:stycz|lut|mar|kwie|maj|czerw|lip|sier|wrze|pa[źz]dz|listop|grud)/i.test(b);
export const isNotDone = (body: string) =>
  notMoney(body) || /odrzucon|odmow[aęyi]\b|odm[óo]wion|nieudan|nie\s+powiod|brak\s+(?:wystarczaj\S*\s+)?[śs]rodk[óo]w|declined|niezrealizowan|nie\s+zosta[łl]\S*\s+(?:zrealizowan|wykonan)|nie\s+uda[łl]o|zosta[łl]\S*\s+zablokowan|zablokowali[śs]my|niepowodzeni/i.test(body)
  // anulowana płatność tak, ale „zwrot za anulowaną rezerwację” to prawdziwe pieniądze
  || (/anulowan/i.test(body) && !/zwr[óo]/i.test(body))
  // reklamy i podsumowania (2026-12-27): „Zyskaj do 300 zł za płatności kartą”, „Wydatki w tym tygodniu: 340 zł”
  || /oczekuj\S*\s+na\s+(?:akceptacj|potwierdz)|zbli[żz]a\s+si[ęe]|do\s+zap[łl]aty|\bzyskaj|\bodbierz\b|\bw\s+tym\s+(?:tygodniu|miesi[ąa]cu)|suma\s+wydatk/i.test(lead(body))
  || (/\bakceptuj(?!e)|\bautoryzuj|\bzatwierd[źz](?![a-ząęółśżźćń])|\bpotwierd[źz](?![a-ząęółśżźćń])/i.test(body) && !/zap[łl]acono|wykonano|obci[ąa][żz]on|wp[łl]yn[ęe]|potwierd[źz]\s+odbi[óo]r/i.test(body));
/** Komunikatory i poczta: „zrobiłam ci przelew 50,00 zł na konto” to rozmowa, nie bank. */
export const isChatApp = (pkg: string | null) =>
  !!pkg && /whatsapp|facebook|instagram|telegram|securesms|discord|viber|snapchat|\.gm$|android\.email|outlook|slack|teams/i.test(pkg);

/** SMS-y, poczta, przeglądarki i sklepy (2026-12-27): treść może udawać płatność („zapłacisz 1299 zł zamiast 1500 zł”),
 *  więc nigdy automatem — zawsze do zatwierdzenia. Nieznane appki zostają bez zmian (bank spoza listy). */
export const isLoosePkg = (pkg: string | null) =>
  !!pkg && !BANK_PACKAGES.includes(pkg) && /messaging|\.mms|\.sms|mail|poczta|chrome|firefox|browser|sbrowser|opera|allegro|aliexpress|temu|amazon|olx|vinted|shein|zalando/i.test(pkg);

/** Z nazwy sklepu wypada to, co bank dopisuje obok: karta, data, kwota („LIDL za 64,30 PLN kartą *1234”). */
const SHOP_NOISE: RegExp[] = [
  /\bw\s+dniu\s+\d[\d.\-/]*(?:\s+(?:o\s+)?(?:godz\.?\s*)?\d{1,2}:\d{2}(?::\d{2})?)?/gi,
  /\bdnia\s+\d[\d.\-/]*(?:\s+(?:o\s+)?(?:godz\.?\s*)?\d{1,2}:\d{2}(?::\d{2})?)?/gi,
  /\bprzy\s+u[żz]yciu\s+(?:karty\s+)?(?:(?:Mastercard|Visa|Maestro)\s*)?(?:[*•x.]+\s?\d{2,4})?/gi,
  /(?:\b(?:p[łl]atno[śs][ćc]\s+)?|\b(?:za\s+)?-?\d[\d\s]*[.,]\d{2}\s*(?:PLN|zł|EUR|USD|GBP)\s+)kart[aąy](?![a-ząęółśżźćń])(?:\s+(?:nr\s*)?[*•x.]+\s?\d{2,4}|\s+(?:Mastercard|Visa|Maestro)(?:\s*[*•x.]+\s?\d{2,4})?|(?=\s*(?:$|[.,;]|w\s)))/gi,
  /\bw\s+kwocie\b/gi,
];
/** Sprzedawca z treści: po „w …”, zaraz po kwocie albo z tytułu powiadomienia (Revolut, Portfel Google). */
function shopName(title: string, body: string, afterAmount: string): string {
  const clean = (t: string) => SHOP_NOISE.reduce((x, re) => x.replace(re, ' '), t).replace(/\s+/g, ' ');
  const order = body.match(/polecenie\s+zap[łl]aty\s+(.+?)\s+-?\d[\d\s]*[.,]\d{2}\s*(?:PLN|zł)/i);
  let store = order ? order[1].trim() : '';
  // kropka kończy nazwę dopiero po dłuższym słowie: „DR. MAX APTEKA” to jedna nazwa
  const stM = clean(body).replace(/\bS\.\s?A\./g, 'S.A').match(/(?<![a-ząęółśżźćń])w:?\s+(.+?)(?:\s+POL\b|\.\s*Bank|\.\s*$|\.\s+Data\b|(?<=[a-ząęółśżźćń\d]{3}|\d\d)\.\s|[,;]\s*(?:saldo|dost)|\s+(?:saldo|dost[ęe]pn)|\s+za\s+-?\d|\s+na\s+kwot|\s+sp\.?\s*z\s*o\.?\s*o|$)/i);
  if (!store && stM) {
    const seen = new Set<string>();
    store = stM[1].split(/\s+/)
      .filter((w) => { const k = w.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return w.length > 1; })
      .join(' ')
      .replace(/\s*(POL|POLSKA)\s*$/i, '')
      .replace(/[\s\-–—.,;:*]+$/, '')
      .replace(/^[\s\-–—.,;:*]+/, '')
      .replace(/^(?:sklepie|punkcie|serwisie)\s+/i, '')
      .trim();
  }
  // Inne banki (2026-12-12): sprzedawca zaraz po kwocie („Zakup kartą: -25,99 PLN, BIEDRONKA 123 WARSZAWA. Dostępne…”,
  // „Płatność kartą 25,99 PLN BIEDRONKA…”), a Revolut ma go w tytule powiadomienia („Biedronka” / „Paid 25.99 PLN”).
  if (!store) {
    const m = clean(afterAmount).match(/^[\s,:;.\-–—]*(?:w\s+|u\s+|at\s+)?(.+?)(?:\.\s|[,;]\s*(?:dost|saldo|karta|nr)|\s+(?:dost[ęe]pn|saldo|karta\s*\*|nr\s+karty|bank\b)|$)/i);
    const cand = (m?.[1] ?? '').replace(/\s*(POL|POLSKA|PL)\s*$/i, '').replace(/[\s\-–—.,;:*]+$/, '').trim();
    if (cand && /[a-ząęółśżźćń]{2}/i.test(cand) && !/^(bank\b|dnia|godz|z\s+konta|kart|dost[ęe]pn|saldo|p[łl]atno|za\s+(?:transakcj|p[łl]atno|zakup))/i.test(cand)) store = cand.slice(0, 40).trim();
  }
  // „LIDL WARSZAWA 54,30 PLN płatność kartą *5566” — sklep przed kwotą
  if (!store) {
    const m = body.match(/^(.{0,60}?)\s-?\d[\d\s]*[.,]\d{2}\s*(?:PLN|zł)/i);
    const cand = (m?.[1] ?? '').trim();
    const t = (title ?? '').trim();
    const bare = t && cand.startsWith(t) ? cand.slice(t.length).trim() : cand;
    if (/^[A-ZŻŹĆŁŚÓĄĘŃ0-9&.'\- ]{3,40}$/.test(bare) && /[A-ZŻŹĆŁŚÓ]{3}/.test(bare) && !NOT_SHOP.test(bare)) store = bare;
  }
  const t0 = (title ?? '').trim();
  if (!store && t0 && t0.length <= 40 && /[a-ząęółśżźćń]{3}/i.test(t0) && !/\d[.,]\d|\d\s*(?:zł|PLN)/i.test(t0) && !NOT_SHOP.test(t0)) store = t0;
  return store;
}
/** Wypłata gotówki z bankomatu (2026-12-27): przesunięcie własnych pieniędzy, nie zakup. Prowizja za nią to dalej wydatek. */
export const isAtmWithdrawal = (body: string): boolean =>
  (/bankoma[tc]|wyp[łl]at\S*\s+got[óo]wk|wyp[łl]at\S*\s+blik|blik\S*\s+wyp[łl]at|wyp[łl]aci[łl]e[śs]|wyp[łl]acono\s+got[óo]wk|cash\s+withdraw|\beuronet\b|planet\s?cash/i.test(body) || /\bATM\b/.test(body))
  && !/prowizj|op[łl]at[aęy]\s+za|wp[łl]at[aęy]|wp[łl]acono|wp[łl]yn/i.test(body);
export const ATM_KEY = 'bankomat';
const NOT_SHOP = /bank|powiadom|p[łl]atno|transakc|zakup|kart|mbank|\bing\b|pko|iko|revolut|pekao|santander|millennium|alior|blik|paid|payment|operacj|przelew|zwrot|refund|obci[ąa][żz]|konto|rachun|wydatk|pobran|op[łl]at|zap[łl]ac/i;

export function parseBankNotification(title: string, text: string, at?: number): ParsedBankTx | null {
  const body = `${title ?? ''} ${text ?? ''}`.replace(/\s+/g, ' ').trim();
  if (!body || isNotDone(body)) return null;

  // Kwota + waluta: "kwotę 10,18 PLN" / "22,14 EUR" / "25,99 zł" / Revolut "€12.50". Pomija saldo/dostępne środki
  // (mBank/ING dopisują „Dostępne: 1 234,56 PLN” — 2026-12-12, inne banki).
  const CODES = 'PLN|EUR|USD|GBP|CHF|CZK|SEK|NOK|DKK|HUF|UAH|RON|BGN|TRY|JPY|CAD|AUD';
  const CUR = `${CODES}|zł|z\\u0142|€|\\$|£`;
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
  // Waluta przed kwotą: „Paid CHF 18.50”, „PLN 34,50” (2026-12-27).
  if (!amtM) {
    const re = new RegExp(`\\b(${CODES})\\s?-?(\\d{1,3}(?:[\\s,.]\\d{3})+[.,]\\d{2}|\\d+[.,]\\d{2})(?!\\d)`, 'gi');
    for (let m = re.exec(body); m; m = re.exec(body)) if (!isBalance(m.index)) { amtM = { v: m[2], cur: m[1] }; break; }
  }
  if (!amtM) return null;
  const amount = num(amtM.v);
  if (!(amount > 0)) return null;
  const currency = /z[łl]/i.test(amtM.cur) ? 'PLN' : SYM[amtM.cur] ?? amtM.cur.toUpperCase();
  const amtAt = body.indexOf(amtM.v);

  // Przychodzące (pieniądze WCHODZĄ) vs wychodzące (płatność kartą/zakup). Jeśli żadne
  // nie zostanie rozpoznane, pomiń push.
  // Nazwa sklepu nie decyduje o kierunku (2026-12-27): „w BAR ZWROT AKCJI”, „w WPŁYWOWA CAFE” dalej są wydatkiem.
  const cut = body.search(/\sw\s+(?=[A-ZŻŹĆŁŚÓ0-9])/);
  const head = cut > 0 && /kart|p[łl]atno|transakc|zakup|zap[łl]ac|autoryz|obci[ąa][żz]|blokad|zwr[óo]|blik/i.test(body.slice(0, cut)) ? body.slice(0, cut) + (/[-–:,]\s*(zwrot\b.*)$/.exec(body.slice(cut))?.[0] ?? '') : body;
  // Pieniądze na pewno wróciły albo wpłynęły: „Zwrócono 45,00”, „Przelew z konta JAN…: wpłynęło 70,00”, „na telefon … od MAREK”.
  const mineOut = /wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz/i.test(head);
  const back = !mineOut && (/zwr[óo]con|zwr[óo]ci[łl]|wp[łl]yn[ęe][łl]|(?:wys|przes)[łl]a[łl]a?\s+ci\b|dosta[łl]e?[śa]?\S*\s+(?:przelew|\d)|przysz\S*\s+przelew|\breceived\b/i.test(head) || /p[łl]atno\S*.*zosta[łl]\S*\s+zwr[óo]con/i.test(body)
    || /\+\s?$/.test(body.slice(0, amtAt))
    || (/na\s+telefon/i.test(body) && /\sod\s+[A-ZŁŚŻĆŃÓĄĘ]/.test(body) && !/wykonano|zlecono|wys[łl]a/i.test(body)));
  // „Przelew … na konto … został wysłany / zrealizowany” — „na konto” samo wyglądało jak wpływ.
  const sentByMe = !back && !/przychodz|otrzyma|\bzwrot\b|uznani|wp[łl]yw|\bwp[łl]at|wynagrodz|pensj|zasilen|na\s+twoje\s+konto/i.test(head) && !/\sod\s+[A-ZŁŚŻĆŃÓĄĘ]/.test(head)
    && /wys[łl]ano|zrealizowali[śs]my\s+\S+\s+przelew|\byou\s+sent\b|zosta[łl]\S*\s+(?:wys[łl]an|zrealizowan|wykonan)/i.test(body);
  const inTrig = back || (!sentByMe && /przelew\s+przychodz|uznanie\s+rachunku|wp[łl]y[wn]|wynagrodzen|zasilenie|\buznanie\b|\bodsetki\b|otrzyma[łl]e[śs]|otrzymano|zaksi[ęe]gowano\s+wp[łl]at|\bwp[łl]ata\b|na\s+(?:twoje\s+)?(?:konto|rachunek)|\bzwrot\b|\breceived\b|\brefund/i.test(head));
  // "Wykonano przelew … z konta … na konto …" to pieniądze, które WYSŁAŁEŚ — wychodzące.
  const paidOut = /zap[łl]acono|wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|przelew\s+z\s+konta|z\s+konta\s+\*?\d/i.test(body);
  const outTrig = sentByMe || /zap[łl]acono|transakcj|p[łl]atno[śs][cć]|platnosc|blik|zakup|wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|autoryzac|obci[ąa][żz]eni|pobrano|blokada\s+[śs]rodk|polecenie\s+zap[łl]aty|operacj[aię]\s+kart|kart[ąa](?![a-ząęółśżźćń])|przelew\s+z\s+konta|\bpaid\b|\bspent\b|\bpayment\b/i.test(body);
  const atm = !back && isAtmWithdrawal(body);
  if (!inTrig && !outTrig && !atm) return null;
  const direction: 'in' | 'out' = back || (inTrig && !paidOut && !atm) ? 'in' : 'out';

  // Data + czas: "dnia 03-07-2026 godz. 06:37:30" (bez niej: kiedy powiadomienie przyszło).
  const dateISO = bankDateISO(body, at);

  // ── Przelew przychodzący → przychód ─────────────────────────────────────────
  if (direction === 'in') {
    const isSalary = /wynagrodzen|wyp[łl]at|pensj|sal(?:ary|ariu)/i.test(body);
    const senderM = body.match(/(?:nadawca:?|\bod\s+nadawcy:?|\bod:)\s*(.+?)(?:\s*(?:tytu[łl]|tyt\.?|kwot|dnia|nr\b|rachun|\.\s*Bank|$))/i)
      ?? body.match(/\bfrom\s+(.+?)(?:[,.;]|$)/i)
      ?? body.match(/\bod\s+([A-ZŁŚŻĆŃÓĄĘ][^.,;]+?)(?:[,;]?\s*(?:tytu[łl]|tyt\.?|kwot|dnia|nr\b|rachun|\.\s*Bank|$)|[,;.])/);
    const titleM = body.match(/tytu[łl][:\s]+(.+?)(?:\s*(?:dnia|nr\b|kwot|rachun|\.\s*Bank|$))/i);
    // Zwrot ze sklepu ma nazwę sklepu, nie „Przelew” (2026-12-27).
    const refund = /zwr[óo]|\brefund/i.test(head)
      ? (body.match(/\bz\s+(?!konta|tytu)([A-ZŻŹĆŁŚÓ][^.,;]*?)(?:[.,;]|\s+na\s|$)/)?.[1] || shopName(title, body, amtAt >= 0 ? body.slice(amtAt + amtM.v.length).replace(new RegExp(`^\\s*(?:${CUR})`, 'i'), '') : ''))
      : '';
    let store = (senderM?.[1] ?? titleM?.[1] ?? (refund || (isSalary ? 'Wynagrodzenie' : 'Przelew'))).replace(/\s+/g, ' ').trim();
    if (store.length > 40) store = store.slice(0, 40).trim();
    const storeKey = (store.split(/\s+/)[0] ?? 'przelew').toLowerCase();
    return { amount, currency, dateISO, store, storeKey, method: 'transfer', direction, isSalary, raw: body };
  }

  // ── Przelew WYCHODZĄCY (nie płatność kartą) → odbiorca + sprawdzenie self-transfer ──
  const isTransferOut = (sentByMe && /przelew|zlecenie|wys[łl]ano|\bsent\b/i.test(head)) || /wykonano\s+przelew|zlecono\s+przelew|przelew\s+wychodz|przelew\s+z\s+konta/i.test(body);
  if (isTransferOut) {
    const rcpM = body.match(/(?:odbiorca:?|na\s+rzecz|wys[łl]any\s+do|\d\s+[A-Z]{3}\s+to)\s*(.+?)(?:\s*(?:tytu[łl]|tyt\.?|nr\b|rachun|kwot|dnia|\.\s*Bank|$))/i)
      ?? body.match(new RegExp(`(?:${CUR})\\s+do\\s+(.+?)(?:\\s+(?:UL\\.|ul\\.|tytu[łl])|[,;]|\\.\\s|$)`, 'i'));
    let store = (rcpM?.[1] ?? 'Przelew wychodzący').replace(/\s+/g, ' ').trim();
    if (store.length > 40) store = store.slice(0, 40).trim();
    const selfTransfer = /revolut|oszcz[ęe]dno|w[łl]asne|savings|konto\s+oszcz/i.test(/^\s*revolut\s*$/i.test(title ?? '') ? text : body); // nazwa appki to nie odbiorca
    // Cały odbiorca, nie pierwsze słowo (2026-12-27): po pięciu przelewach do JANA K. przelew do JANA N. wchodził sam,
    // z cudzym tagiem. „Przelew wychodzący” (bez odbiorcy) niczego nie uczy (merchantMemory.ts).
    const storeKey = store.toLowerCase();
    return { amount, currency, dateISO, store, storeKey, method: 'transfer', direction: 'out', selfTransfer, raw: body };
  }

  // ── Płatność kartą/BLIK wychodząca → wydatek ────────────────────────────────
  const shop = shopName(title, body, amtAt >= 0 ? body.slice(amtAt + amtM.v.length).replace(new RegExp(`^\\s*(?:${CUR})`, 'i'), '') : '');
  if (atm) {
    // Miejsce tylko, gdy bank podał je jak sklep („EURONET KRAKOW”); reszta zdania to nie nazwa.
    const place = shop.replace(/^bankoma\S*\s*/i, '').trim();
    const name = /^[A-ZŻŹĆŁŚÓĄĘŃ0-9&.'\- ]{3,}$/.test(place) && !NOT_SHOP.test(place) ? `Bankomat ${place}`.slice(0, 40).trim() : 'Bankomat';
    return { amount, currency, dateISO, store: name, storeKey: ATM_KEY, method: /blik/i.test(body) ? 'blik' : 'card', direction: 'out', atm: true, raw: body };
  }
  const store = shop;
  const storeKey = (store.split(/\s+/)[0] ?? '').toLowerCase();

  const method: ParsedBankTx['method'] = /blik/i.test(body) ? 'blik'
    : /przelew/i.test(body) ? 'transfer'
    : /karta|kart[aąy]/i.test(body) ? 'card' : 'card';

  return { amount, currency, dateISO, store, storeKey, method, direction: 'out', raw: body };
}

// Dopasowuje przelew przychodzący do już zalogowanego przychodu (ta sama kwota, ten sam
// dzień) — żeby ręcznie wpisana wypłata nie zdublowała się przez auto-capture. Gotówki bank nie zna, a przelew
// od kogoś INNEGO z sąsiedniego dnia to osobny przychód (2026-12-27: „Babcia 100 zł” połykała przelew od Jana).
export function findMatchingIncome(tx: ParsedBankTx, expenses: MatchExpense[], windowMin = 1440): MatchExpense | null {
  const txTime = new Date(tx.dateISO).getTime();
  for (const e of expenses) {
    if (e.type !== 'income' || e.bankMatched || e.payroll || e.paymentMethod === 'cash') continue;
    if (!amountMatches(e, tx.amount, tx.currency)) continue;
    const et = new Date(e.date ?? '').getTime();
    if (!et) continue;
    if (sameLocalDay(et, txTime)) return e;
    if (Math.abs(et - txTime) / 60000 <= windowMin && !otherSender(tx, e)) return e;
  }
  return null;
}
/** Oba mają nazwę i są to różne osoby; wypłata („Wypłata grudzień” a „ACME SP. Z O.O.”) nigdy nie jest „inna”. */
function otherSender(tx: ParsedBankTx, e: MatchExpense): boolean {
  if (tx.isSalary || /wyp[łl]at|pensj|wynagr/i.test(`${e.storeName ?? ''} ${e.note ?? ''} ${(e.tags ?? []).join(' ')}`)) return false;
  const a = senderKey({ note: tx.store }), b = senderKey({ note: e.note ?? '', storeName: e.storeName });
  if (!a || !b || isGenericSender(a) || isGenericSender(b)) return false;
  return !a.split(' ').some((w) => w.length > 2 && b.includes(w));
}
/** Przychód, z którym zatwierdzenie przelewu się połączy (`commitBankTx` i karta przeglądu pytają o to samo). */
export function findIncomeForBankTx(tx: ParsedBankTx, expenses: MatchExpense[]): MatchExpense | null {
  const already = expenses.find((e) =>
    e.type === 'income' && !!e.bankMatched
    && amountMatches(e, tx.amount, tx.currency)
    && sameBankPayment(tx, e)
    // dwa przelewy po 37 zł od różnych osób tego samego dnia = dwa przychody
    && senderKey({ note: e.note ?? '', storeName: e.storeName }) === senderKey({ note: tx.store }));
  return already ?? findMatchingIncome(tx, expenses);
}

/**
 * Taki sam przychód wpisany ręcznie obok (±3 dni), ale pod inną nazwą („Od mamy”, a bank podaje nazwisko) — nie łączy się sam,
 * karta przeglądu pyta „to samo?” (2026-12-27). Tylko wpisy bez banku; gotówka to inne pieniądze.
 */
export function incomeTwin(tx: ParsedBankTx, expenses: MatchExpense[]): MatchExpense | null {
  if (tx.direction !== 'in' || findIncomeForBankTx(tx, expenses)) return null;
  const at = new Date(tx.dateISO).getTime();
  let best: MatchExpense | null = null, gap = 3.5 * 86400000;
  for (const e of expenses) {
    if (e.type !== 'income' || e.bankMatched || e.payroll || e.paymentMethod === 'cash' || !amountMatches(e, tx.amount, tx.currency)) continue;
    const d = Math.abs(new Date(e.date ?? '').getTime() - at);
    if (d < gap) { best = e; gap = d; }
  }
  return best;
}
/** Bliźniak, o którego user jeszcze nie odpowiedział (`sameIncome`: id = to samo, null = osobny przychód). */
export const unansweredTwin = (tx: ParsedBankTx & { sameIncome?: string | null }, expenses: MatchExpense[]): MatchExpense | null =>
  tx.sameIncome === undefined ? incomeTwin(tx, expenses) : null;
export const twinName = (e: MatchExpense): string => (e.storeName || e.note || '').trim() || 'przychód';

// ── Dopasowanie sparsowanej transakcji do już istniejącego wydatku ───────────
export interface MatchExpense { id: string; type?: string; amount: number; originalAmount?: number; date?: string; storeName?: string; note?: string; bankMatched?: boolean; fvOverride?: string | null; payroll?: unknown; receiptItems?: { price: number; excluded?: boolean; suspect?: boolean }[]; bankAt?: string; bankSrc?: string; paymentMethod?: string; originalCurrency?: string; receiptTotal?: number; tags?: string[] }

// Gdy `e.amount` jest skonwertowaną wartością PLN (`plnOverride` przy potwierdzaniu
// walutowej płatności), oryginalna, walutowa kwota zostaje na `e.originalAmount`.
// Redostarczone powiadomienie wciąż niesie SUROWĄ, walutową kwotę — porównanie
// WYŁĄCZNIE do `e.amount` nigdy nie wykrywało takiego duplikatu. Sprawdź obie wartości.
//
// Paragon (2026-11-12, user: paragon z Lidla + powiadomienie = dubel): `amount`
// paragonu to suma pozycji NIEWYKLUCZONYCH — po wykluczeniu np. kaucji/rzeczy
// współlokatora różni się od kwoty z karty. Pełna suma WSZYSTKICH pozycji to
// realnie zapłacona kwota, więc też się liczy.
//
// Waluta (2026-12-27): 12 EUR nie jest wpisem za 12 zł. Podana `currency` obca pasuje tylko do kwoty w walucie, PLN tylko
// do złotówek. `receiptTotal` = suma wydrukowana na paragonie — trafia też wtedy, gdy parser zgubił pozycję.
export function amountMatches(
  e: { amount: number; originalAmount?: number; originalCurrency?: string; receiptTotal?: number; receiptItems?: { price: number; excluded?: boolean; suspect?: boolean }[] },
  txAmount: number, currency?: string,
): boolean {
  const eq = (x?: number) => x != null && Math.abs(x - txAmount) <= 0.011;
  const foreign = !!currency && currency !== 'PLN';
  if (eq(e.originalAmount) && (!currency || !e.originalCurrency || e.originalCurrency === currency)) return true;
  if (foreign) return false;
  if (eq(e.amount) || eq(e.receiptTotal)) return true;
  return !!e.receiptItems?.length && eq(e.receiptItems.reduce((sum, it) => sum + (it.price || 0), 0));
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
export function storeFit(tx: Pick<ParsedBankTx, 'storeKey' | 'method'> & { store?: string }, e: MatchExpense): 'same' | 'other' | 'unknown' | 'cash' {
  if (e.paymentMethod === 'cash' && tx.method !== 'cash') return 'cash';
  // Bankomat łączy się tylko z wpisem o wypłacie albo „Własnym”, nigdy z zakupem za tę samą kwotę (2026-12-27).
  if (tx.storeKey === ATM_KEY) return e.fvOverride === 'transfer' || /bankomat|wyp[łl]at|got[óo]wk/i.test(`${e.storeName ?? ''} ${e.note ?? ''}`) ? 'same' : 'cash';
  const first = (e.storeName ?? '').trim().toLowerCase().split(/\s+/)[0] ?? '';
  if (!tx.storeKey) return 'unknown';
  if (`${e.storeName ?? ''} ${e.note ?? ''}`.toLowerCase().includes(tx.storeKey)) return 'same';
  if (!first) return 'unknown';
  // „Czynsz Jan”, „Rata ZUS” wpisane ręcznie i przelew do JAN KOWALSKI / ZUS ODDZIAŁ: wspólne dowolne słowo (2026-12-27).
  if (tx.method === 'transfer' && !e.bankMatched) {
    const to = tx.storeKey.split(/[^a-ząćęłńóśźż0-9]+/).filter((w) => w.length > 2);
    if (`${e.storeName ?? ''} ${e.note ?? ''}`.toLowerCase().split(/[^a-ząćęłńóśźż0-9]+/).some((w) => to.includes(w))) return 'same';
  }
  return tx.storeKey.includes(first) || sameStoreName(tx.store || tx.storeKey, e.storeName) ? 'same' : 'other';
}

/**
 * Wpis już podpięty do banku: to TA SAMA płatność tylko, gdy przyszła w tej samej chwili (dwie apki, ponowna
 * dostawa). Drugi bilet za 4,80 tego samego dnia to osobny wydatek (2026-12-26; dotąd znikał bez śladu).
 * Stare wpisy bez godziny (`bankAt` dopiero od teraz) — jak dawniej, cały dzień.
 */
const timed = (iso: string) => /T\d{2}:\d{2}/.test(iso) && !/T(00:00|12:00)(:00)?/.test(iso);
export function sameBankMoment(tx: Pick<ParsedBankTx, 'dateISO' | 'pkg' | 'exact'>, e: Pick<MatchExpense, 'bankAt' | 'bankSrc' | 'date'>): boolean {
  const at = e.bankAt ?? e.date ?? '';
  // Ta sama appka podaje w treści sekundy: 07:10:05 i 07:10:48 to dwa bilety, nie jeden (2026-12-27).
  if (tx.exact && tx.pkg && e.bankSrc === tx.pkg) return at.slice(0, 19) === tx.dateISO.slice(0, 19);
  if (!timed(at)) return true;
  return Math.abs(new Date(at).getTime() - new Date(tx.dateISO).getTime()) <= 5 * 60000;
}
/** Wpis z banku i ta sama płatność drugi raz: ta sama chwila, a gdy wpis nie ma godziny — ten sam dzień. Też przez północ. */
function sameBankPayment(tx: ParsedBankTx, e: MatchExpense): boolean {
  if (!sameBankMoment(tx, e)) return false;
  const at = e.bankAt ?? e.date ?? '';
  return timed(at) || (!!e.date && sameLocalDay(new Date(e.date).getTime(), new Date(tx.dateISO).getTime()));
}

export function findMatchingExpense(tx: ParsedBankTx, expenses: MatchExpense[], windowMin = 150): MatchExpense | null {
  const txTime = new Date(tx.dateISO).getTime();
  let best: { e: MatchExpense; score: number } | null = null;
  for (const e of expenses) {
    if (e.type === 'income' || e.bankMatched || e.payroll) continue;
    if (!amountMatches(e, tx.amount, tx.currency)) continue;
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
    && amountMatches(e, tx.amount, tx.currency)
    && (e.bankMatched ? sameBankPayment(tx, e) : !!e.date && sameLocalDay(new Date(e.date).getTime(), txTime))
    && (storeFit(tx, e) === 'same' || storeFit(tx, e) === 'unknown'));
  return already ?? findMatchingExpense(tx, expenses);
}

/** Ile naprawdę zapłacono: kwota wpisu + to, co user odznaczył z paragonu (kaucja, rzeczy współlokatora). */
const dropped = (items?: { price: number; excluded?: boolean; suspect?: boolean }[]) =>
  Math.round((items ?? []).reduce((a, it) => a + (it.excluded && !it.suspect ? it.price : 0), 0) * 100) / 100;
/**
 * Kwota płatności z banku po dołożeniu pozycji (2026-12-27): bank wie, ile zeszło z konta, więc paragon jej nie zmienia ani
 * w dół (zgubiona pozycja), ani w górę (nieodczytany rabat). Odejmuje się tylko to, co user sam odznaczył; wiersze, które
 * parser uznał za podejrzane („Total 92,40”), się nie liczą. Zaznaczone dają dokładnie kwotę z banku = odznaczonych w niej
 * nie było (zdublowany wiersz, współlokator płacił osobno). `Expense.bankPaid` pamięta kwotę z banku.
 */
export function bankPaidWith(paid: number, items?: { price: number; excluded?: boolean; suspect?: boolean }[]): number {
  const kept = (items ?? []).reduce((a, it) => a + (it.excluded ? 0 : it.price), 0);
  if (kept > 0 && Math.abs(kept - paid) < 0.005) return paid;
  return Math.max(0, Math.round((paid - dropped(items)) * 100) / 100);
}
export const bankPaidOf = (e: { amount: number; bankPaid?: number; receiptItems?: { price: number; excluded?: boolean; suspect?: boolean }[] }): number =>
  // zapamiętana kwota liczy się, póki zgadza się z wpisem (user mógł poprawić `amount` gdzie indziej)
  e.bankPaid && Math.abs(bankPaidWith(e.bankPaid, e.receiptItems) - e.amount) < 0.005 ? e.bankPaid : Math.round((e.amount + dropped(e.receiptItems)) * 100) / 100;
