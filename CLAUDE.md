# CLAUDE.md — sapp2

Zasady ustalane na bieżąco w trakcie budowy od zera. Dopisuj tu, gdy coś nowego
zostanie przesądzone — to jedyne miejsce, które się o tym pamięta między sesjami.

**[`ARCHITECTURE.md`](./ARCHITECTURE.md) = mapa ekranów i połączeń** (GE/PE/PPE,
co prowadzi dokąd). Czytaj przed dodaniem nowego ekranu/przejścia, aktualizuj przy
każdej decyzji o strukturze.

**[`MAINTENANCE.md`](./MAINTENANCE.md)** = build, aktualizacje OTA/APK, sekrety, „jak dodać X” dla następcy.

**[`NEXT_STEPS.md`](./NEXT_STEPS.md) = aktualna lista "co dalej"** — zdecydowane,
jeszcze niezbudowane rzeczy, pomysły do rozważenia, otwarte pytania. Aktualizuj po
skończeniu/odkryciu czegoś nowego. **Bez checklist „do sprawdzenia na telefonie”** — user testuje na
bieżąco i sam zgłasza, co nie działa (2026-12-06).

## Zasady, których nie łamać

1. **Dwa motywy: ciemny (główny) i jasny** (zmienione 2026-12-28; wcześniej „tylko ciemny”).
   Wybór: Ustawienia → Motyw. Kolory tylko z tokenów motywu, nigdy wpisane na sztywno;
   każdy nowy ekran sprawdzaj w obu motywach.
2. **Nawigacja w zasięgu kciuka.** Najważniejsze akcje/ekrany muszą być wygodne do
   kliknięcia jedną ręką, bez przerzucania telefonu — thumb zone, nie górny róg.
3. **Jeden spójny system stylu, bez ad-hoc wariantów.** Jak tylko ustalimy wygląd
   (user pokazuje wzorce/referencje) — trzymamy się go wszędzie. Nowy ekran/komponent
   nie wymyśla sobie nowych kolorów/radiusów/cieni, tylko korzysta z tego co już jest
   w `src/theme`. (Będzie to też formalny design system do rozpisania, jak wzorce
   wejdą — na razie zasada brzmi: nie duplikuj, nie improwizuj.)
   **Kolory w oknach (2026-11-30, user: „wszystko w stylu aplikacji, nie odbiegamy” — czarne karty baterii
   nie pasowały):** karta w oknie = `c.ui.in` bez ramki (jak `SheetCard`), element w karcie = `c.ui.in2`,
   linia między wierszami = `c.ui.in2`, pigułka/przycisk drugorzędny = `c.ui.in`, kreska/ramka akcentu = `c.ui.dim`.
   NIE: czarne tło (`c.bg.primary` tylko jako kolor tekstu na białym przycisku), niebieskawe `c.bg.elevated` /
   `c.border.default` w nowym kodzie. Kolor tylko z sensem (zielony = cel/trwa, czerwony = błąd/brak).
   Niebieskawe szarości NIGDY nie były zatwierdzone (resztki granatowego motywu) — od 2026-11-30 tokeny
   `bg.elevated`/`border.*`/`text.secondary` są neutralne; nie wprowadzaj szarości z odcieniem.
4. **Styl tylko przez `themedStyles((c) => StyleSheet.create(...))`** — ten sam
   powód co w `sapp`: per-komponentowy `StyleSheet.create` w renderze = realne ryzyko
   zwiechy/ANR, już raz złapane w `sapp`.
5. **Paragon ze zdjęcia czytamy tylko w telefonie** (zmienione 2026-12-28; wcześniej „brak OCR”).
   Bez Vision API i innych usług w chmurze: zdjęcie nie wychodzi z telefonu i znika po odczycie.
   Zdjęcie i tekst (wklejka, share-intent z Lidl+) idą przez ten sam parser. Zdjęć paragonów i
   modeli nie wkładać do repo (ARCHITECTURE „PARAGON ZE ZDJĘCIA”).
6. **`sapp` zostaje nietknięte.** To osobny, działający projekt-referencja — sapp2
   nie modyfikuje, nie usuwa, nie zależy od niczego w `sapp`.
7. **Firestore: `experimentalForceLongPolling` jest wymagane** (patrz `src/firebase.ts`)
   — bez tego zapisy/odczyty na realnym urządzeniu potrafią zawiesić się w
   nieskończoność bez błędu. Nie usuwać tej opcji "dla czystości".
8. **Build APK = GitHub Actions, bez EAS** (`expo prebuild` + goły Gradle, patrz
   `.github/workflows/build.yml` i `INFRA.md`). EAS zarezerwowane tylko pod przyszłe
   OTA, nieużywane jeszcze.
9. **Zero emotek w appce** (UI, teksty, logi, tytuły powiadomień) — user: "zasada
   zero emotek, tylko jeżeli chodzi o wpisywanie humoru xd" (2026-10-28). Wyjątek
   wyłącznie dla treści jawnie humorystycznej/żartobliwej, nigdy dla statusów typu
   sukces/błąd/w toku — te plain-textem ("Błąd: ...", "Wysłano", nie "✅ Wysłano").

10. **Ekran = dane, nie konfiguracja** (user, 2026-11-12: "zobacz ile miejsca
    zajmuje sam wybór koloru... a mało danych... i tak w każdej zakładce musimy, bo
    inaczej lipa, jak na stronie kolorek lub tekst informacyjny zajmuje większość
    miejsca"). Na głównym widoku każdej zakładki/ekranu pierwsze miejsce mają
    LICZBY I WNIOSKI z danych usera (ile, za ile, trend, porównanie, co dalej).
    - Ustawienia obiektu (kolor, typ, tag, nazwa, tryb, ikona) → za przyciskiem
      "Edytuj" (bottom sheet), nie rozłożone na ekranie na stałe.
    - Teksty pomocy/objaśnienia → jedna linijka max, albo w sheecie edycji/pod
      ikoną info; nigdy akapit stale zajmujący pół ekranu.
    - Formularze dodawania → otwierane akcją (przycisk/sheet), nie wiecznie
      rozwinięte.
    - Pusty stan = krótko co zrobić, jednym przyciskiem.
    Dodając nową sekcję, zadaj sobie pytanie: "co user z tego ODCZYTA?" — jeśli
    nic poza konfiguracją, to nie należy do widoku głównego.
11. **Pamięć tylko przez `safeStorage`** (2026-11-25, "samowystarczalna na długo"): nowy store =
    `createJSONStorage(() => safeStorage)` (src/services/safeStorage.ts — duże wartości w kawałkach,
    bo Android nie wczyta wartości > ~2 MB). Kopie/import czytają przez `readLogical`/`writeLogical`,
    nigdy surowe `AsyncStorage.multiGet` kluczy store'ów. Rośnie bez końca? → dodaj limit/przycinanie.
12. **Każda nowa funkcja, która coś robi sama, ma przełącznik w Ustawieniach** (user, 2026-12-25: „jak coś stworzysz i
    komuś to nie będzie pasowało, to będzie go denerwować w kółko — nowe funkcje muszą być modyfikowalne”).
    Powiadomienie = włącz/wyłącz + godzina; automat, podpowiedź, łączenie = włącz/wyłącz. Wiersz w
    `settingsSections.tsx` + obsługa w `app/settings.tsx` w tym samym commicie co funkcja.

## Stack (skrót)

Expo SDK 54 · RN 0.81 New Arch · expo-router v6 · Zustand · Firebase (Firestore) ·
TypeScript · UI po polsku, motyw ciemny i jasny · `com.sokki.sapp2` · APK z GitHub Actions.
