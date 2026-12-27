import { parseBankNotification, isChatApp, isLoosePkg, isNotDone } from '@/utils/bankNotification';
import { isMissedCandidate, maskNotif } from '@/utils/bankMissed';
import { parseWithTemplates, caughtFormatOf } from '@/utils/bankTemplates';
import { loadMerchantMemory, merchantFor, learnedNameFor } from '@/utils/merchantMemory';
import { useBankQueue } from '@/store/bankQueueStore';
import { useWorkStore } from '@/store/workStore';
import { senderKey, isGenericSender } from '@/utils/etat';

// Port z sapp (src/services/bankIngest.ts), adaptacja do modelu sapp2 bez sztywnej
// kategorii: sapp miał `guessCategory()` (słownik sklep→kategoria) jako ostateczny
// fallback i `useBankRules` jako OSOBNY, równoległy mechanizm dopasowywania wzorców —
// pominięty (sapp2 nie ma `ExpenseCategory`). "Szablon" (2026-11-01, user: "stworzyć
// szablon z wyłapanych") w sapp2 NIE jest drugim mechanizmem dopasowywania — to
// jednorazowy fast-track TEGO SAMEGO `merchantMemory` poniżej (bank-review.tsx/
// bank-history.tsx: "Stwórz szablon" = `saveMerchant`+`setMerchantAuto` od razu,
// zamiast czekać na AUTO_THRESHOLD czystych akceptacji). Nierozpoznany sprzedawca
// dostaje puste `tags: []` — user otaguje ręcznie w przeglądzie, od tego momentu
// `merchantMemory` się uczy, dokładnie jak każdy inny wydatek w tej appce.
//
// Zamienia JEDNO powiadomienie push z banku w zakolejkowaną, wstępnie otagowaną
// płatność. Bezpieczne do wołania bez zamontowanych komponentów (zustand + AsyncStorage
// działają z zamkniętą appką). Zaufani (auto) sprzedawcy i tak trafiają do kolejki, ale
// oflagowani `auto` — procesor w appce (bankAutoProcess.ts) zatwierdza je bez ręcznego
// przeglądu przy następnym otwarciu.
//
// `notifKey` — dostarczona przez wołającego tożsamość dedupu DLA TEGO KONKRETNEGO
// eventu (patrz `bankNotificationDrain.ts`, budowane z `pkg:postTime`). Gdy podane,
// powiadomienie którego klucz już przetworzyliśmy — KIEDYKOLWIEK, nie tylko ostatnio —
// jest odrzucane PRZED parsowaniem (patrz długi komentarz w bankQueueStore.ts).
// `at` = kiedy powiadomienie przyszło (ms); data płatności, gdy bank nie podaje jej w treści.
export async function ingestBankNotification(title: string, text: string, notifKey?: string, at?: number): Promise<boolean> {
  const store = useBankQueue.getState();
  if (!store.enabled) return false;
  if (notifKey && store.wasNotificationSeen(notifKey)) return false;
  const pkg = notifKey ? notifKey.split(':')[0] : null;
  // Własne powiadomienia Sapp („Konto Premium — jutro, 30,00 zł”) to nie płatność (2026-12-27).
  if (pkg?.startsWith('com.sokki.') || isChatApp(pkg) || isNotDone(`${title} ${text}`)) return false;
  // Wzory usera mają pierwszeństwo (utils/bankTemplates.ts) — bank zmienił format = nowy przykład w appce.
  const byTemplate = parseWithTemplates(store.templates ?? [], title, text, pkg, at);
  const parsed = byTemplate ?? parseBankNotification(title, text, at);
  // `raw` też zamaskowany (2026-12-27): kolejka idzie do kopii w chmurze, a z niej uczą się wzory.
  const masked = maskNotif(title, text);
  // Sekundy płatności w treści (Pekao: „godz. 07:10:05”) odróżniają dwa takie same bilety od powtórki powiadomienia.
  const sec = parsed?.dateISO.slice(11, 19) ?? '';
  const exact = !!pkg && sec.length === 8 && `${title} ${text}`.includes(sec);
  const tx = parsed ? { ...parsed, raw: masked.replace(/\s+/g, ' '), notifText: masked, ...(pkg ? { pkg } : {}), ...(exact ? { exact } : {}) } : null;
  if (!tx) {
    if (isMissedCandidate(title, text)) store.addMissed(title, text, pkg, at);
    return false;
  }
  if (notifKey) store.markNotificationSeen(notifKey);
  // Złapany format do podglądu/edycji (Ustawienia → Wzory powiadomień) — tylko z wbudowanego parsera,
  // własne wzory i tak są na liście.
  if (!byTemplate) {
    try { const f = caughtFormatOf(tx.notifText, pkg, tx); if (f) store.noteCaught(f); } catch {}
  }

  const loose = !byTemplate && isLoosePkg(pkg);
  const LOOSE = 'to nie jest appka banku — sprawdź, czy to prawdziwa płatność';

  // Waluta obca (płatność kartą za granicą) — JUŻ NIE blokuje auto-księgowanie
  // (2026-11-09, user: "wywal wgle to nieufanie wszystko z automatu niech
  // dodaje tylko" — foreign przestał wymuszać `uncertain`, patrz niżej). Zamiast
  // tego `commitBankTx` (bankCommit.ts) księguje taką płatność z `amount: 0` +
  // `pendingFxAmount`/`pendingFxCurrency` (types/finances.ts) — realny wydatek
  // już JEST na liście, po prostu nie liczy się w żadnej sumie dopóki user nie
  // otworzy go i nie wpisze prawdziwej kwoty PLN. `foreign` samo w sobie
  // zostaje (nadal warte wzmianki w `flagReason` gdy coś INNEGO i tak wymusi
  // ręczny przegląd, np. zbyt duża kwota).
  const foreign = tx.currency !== 'PLN';

  // Przelew przychodzący → przychód. Pełny autopilot oznacza PEŁNY autopilot: zwykły
  // przelew jest księgowany od razu, tak samo jak płatność kartą — bez tego zwykły
  // przelew ("Wpłynęło 37,00 PLN … od ANNA NOWAK") po prostu siedział w kolejce.
  if (tx.direction === 'in') {
    // Nadawca przypisany do pracodawcy w Pracy (etat, 2026-12-06) = wypłata TEJ pracy, od razu.
    const sk = senderKey({ note: tx.store });
    const bySender = sk ? useWorkStore.getState().employers.find((e) => (e.paySenders ?? []).some((x) => x && !isGenericSender(x) && (sk === x || sk.includes(x)))) : undefined;
    // Bez zgadywania (2026-12-07, user: przelewy od mamy łapało jako wypłatę): tylko szablon nadawcy albo
    // prefiks pracodawcy w treści. Słowo „wynagrodzenie” (`tx.isSalary`) i stara globalna lista nadawców już
    // nie oznaczają wypłaty — ręcznie przełącznik w przeglądzie (uczy szablon pracy).
    const hay = `${title} ${text}`.toLowerCase();
    const byPrefix = bySender ? undefined : useWorkStore.getState().employers.find((e) => {
      const wp = e.workPrefix?.trim().toLowerCase();
      return !!wp && hay.includes(wp);
    });
    const isPaycheck = !!bySender || !!byPrefix;
    // Który pracodawca (2026-11-09, bug fix — patrz bankCommit.ts's dłuższy komentarz
    // przy `payEmployer`) — zapamiętany z POPRZEDNIEGO razu gdy user ręcznie wybrał
    // pracodawcę dla tego samego nadawcy w bank-review.tsx. Bez tego kolejny przelew
    // od znanego nadawcy dalej trafiałby do kolejki jako "wypłata" bez przypisanego
    // prefiksu — ten sam bug, tylko przy autopilocie zamiast ręcznego przeglądu.
    const paycheckEmployerId = bySender?.id ?? byPrefix?.id;
    // Duży przelew, który nie wygląda jak Twoja wypłata, jest wart jednego spojrzenia —
    // to jedyny przypadek gdzie ciche zaksięgowanie mogłoby zafałszować statystyki.
    const uncertain = loose || (!isPaycheck && tx.amount > 1500);
    return store.enqueue({
      ...tx,
      tags: [],
      suggestedTags: [],
      isPaycheck,
      ...(paycheckEmployerId ? { paycheckEmployerId } : {}),
      auto: store.autoAll && !uncertain,
      ...(uncertain ? { flagReason: loose ? LOOSE : foreign ? `przelew w obcej walucie (${tx.currency}) — sprawdź kwotę w PLN` : 'duży przelew przychodzący — potwierdź, czy to przychód' } : {}),
    });
  }

  // Przelew na WŁASNE inne konto (Revolut/oszczędności): nie jest to ani przychód, ani
  // "prawdziwy" wydatek, tylko przesunięcie własnych pieniędzy. ZAWSZE do ręcznego
  // przeglądu (świadomie NIE zmienione przy okazji "wywal nieufanie" wyżej — to
  // osobna prośba usera, tylko o walutę obcą). „Własny” zaznaczony od razu na karcie (2026-12-27).
  if (tx.selfTransfer) {
    return store.enqueue({
      ...tx,
      tags: ['przelew własny'],
      suggestedTags: ['przelew własny'],
      fvOverride: 'transfer', suggestedFv: 'transfer',
      flagReason: 'przelew na Twoje inne konto — „Własny” nie liczy się do wydatków',
    });
  }

  // Wypłata z bankomatu (2026-12-27): saldo spada, ale to nie wydatek — inaczej zakupy za tę gotówkę liczą się drugi raz.
  // Wyłącznik: Ustawienia → Finanse → „Bankomat to nie wydatek”. Na karcie można odznaczyć „Własny”.
  if (tx.atm && store.atmOwn !== false) {
    const big = loose || tx.amount > 1500;
    return store.enqueue({
      ...tx, tags: [], suggestedTags: [], fvOverride: 'transfer', suggestedFv: 'transfer', auto: store.autoAll && !big,
      ...(big ? { flagReason: loose ? LOOSE : 'nietypowo wysoka kwota — potwierdź' } : {}),
    });
  }

  const mem = await loadMerchantMemory();
  const learned = merchantFor(tx.storeKey, mem);
  // Nietypowo wysoka kwota (częsty objaw błędnie odczytanej liczby, np. 10,18 jako
  // 1018) jest jedyną rzeczą wartą potwierdzenia — brakująca nazwa sklepu NIE blokuje
  // (po prostu księguje się jako "Płatność").
  const uncertain = loose || tx.amount > 1500;
  const flagReason = loose ? LOOSE : foreign ? `płatność w obcej walucie (${tx.currency}) — sprawdź kwotę w PLN` : (uncertain ? 'nietypowo wysoka kwota — potwierdź' : undefined);
  return store.enqueue({
    ...tx,
    store: learnedNameFor(learned, tx.store, tx.method) ?? tx.store,
    rawStore: tx.store,
    tags: learned?.tags ?? [],
    suggestedTags: learned?.tags ?? [],
    ...(learned?.fvOverride ? { fvOverride: learned.fvOverride, suggestedFv: learned.fvOverride } : {}),
    ...(learned?.expenseCategory ? { expenseCategory: learned.expenseCategory, suggestedCat: learned.expenseCategory } : {}),
    auto: (store.autoAll || !!learned?.auto) && !uncertain,
    matchedSource: learned ? 'learned' : 'guess',
    ...(uncertain ? { flagReason } : {}),
  });
}

/** Po zapisaniu wzoru: przepuść niezłapane jeszcze raz — rozpoznane idą do kolejki i znikają z listy. */
export async function retryMissedBankNotifications(): Promise<number> {
  const st = useBankQueue.getState();
  let n = 0;
  for (const m of [...(st.missed ?? [])]) {
    const tx = parseWithTemplates(useBankQueue.getState().templates ?? [], m.title, m.text, m.pkg) ?? parseBankNotification(m.title, m.text);
    if (!tx) continue;
    useBankQueue.getState().removeMissed(m.at);
    if (await ingestBankNotification(m.title, m.text, m.pkg ? `${m.pkg}:${m.at}` : undefined, new Date(m.at).getTime() || undefined)) n++;
  }
  return n;
}
