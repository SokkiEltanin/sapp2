# Auto na Dashboardzie: arkusze klatek z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce (lagowałoby i wymagało natywnego
modułu). Pokazuje 24 gotowe widoki co 15° (arkusze 4×6 klatek po 720×360 = 2880×2160, przezroczyste tło; do 2026-12-21
6×4 po 480×240 — user: „ostrzejsze klatki auta”; szerokość arkusza ≤ 4096 px, limit tekstury części telefonów).

Kolor lakieru wybiera user (Pojazdy → Edytuj → Lakier, `Vehicle.paint`), więc auto to 3 warstwy:
- `assets/car/octavia-rest.webp`  — wszystko poza lakierem: szyby, koła, światła, grill, tablica, cień,
- `assets/car/octavia-mask.webp`  — kształt lakieru (biały); w appce `tintColor` = kolor usera,
- `assets/car/octavia-shade.webp` — matowe cieniowanie lakieru (czarny z przezroczystością) na wierzchu.
- `assets/car/octavia-spec.webp`  — odblaski (połysk / metalik): biały z alfą; w appce opacity = `Vehicle.gloss`.
- `assets/car/octavia-wheel-<hub|alu>-<silver|graphite|black>.webp` — same koła (2026-12-08): kołpak z tekstury
  police albo felga 5-ramienna z tekstury karoserii (przemapowanie UV tarczy), kolor felgi w shaderze; REST jest bez kół.
- `assets/car/octavia-light-<front|rear|left|right>.webp` — świecące części lamp ze strefami UV w teksturze karoserii
  (`index.html`, `lightKind`), poświata (blur) wpieczona; w appce moc = opacity, migacz = miganie.
Razem ~850 KB. Lakier matowy (2026-11-29, user: "bardziej matowy, nie świecący"), bez brudu z tekstury.

Odtworzenie / inny model:
1. Model jest w repo: `scripts/car-render/model.glb` (glTF binarny, 6,5 MB; od 2026-12-08 trzymany w repo na prośbę usera).
2. `npm i --no-save three@0.170.0` (w katalogu repo) + `mkdir -p scripts/car-render/node_modules && ln -s $PWD/node_modules/three scripts/car-render/node_modules/three`, potem `cd scripts/car-render && node serve.js &`
3. `node sheet.js` — nadpisuje arkusze w `assets/car/` (`node sheet.js "" spec` = tylko jeden, `"" wheel-*` = grupa). Parametry cieniowania (`scale`, `gamma`, `gain`) w adresie.
   Lakier rozpoznawany z tekstury modelu (kremowe piksele) — dla innego modelu trzeba poprawić warunek `cream`.

Klatka 0 = przód do kamery, kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).

## Typy nadwozia (2026-12-12)

Bryły bez logo: hatchback, sedan, kombi, liftback, suv, pickup, van → `assets/car/<typ>-{rest,mask,shade,spec}.webp`
(koła wpieczone w REST, bez świateł; w appce `Vehicle.body`, `CarSpin` → `BODY`). Modele ze Sketchfab (poza repo,
`scripts/car-render/models/<typ>/scene.gltf` — `.gitignore`), autorzy w `CAR_BODIES` (src/types/vehicles.ts):
hatchback = Fiat Abarth 500 (Luquita, CC BY), sedan = Audi RS3 (Ddiaz Design, CC BY-NC-SA), kombi = Škoda Octavia
Combi 2024 (geyges, Sketchfab Standard), liftback = Škoda Octavia 2024 (geyges, Sketchfab Standard; od 2026-12-13, wcześniej BMW 335i GT NC), suv = BMW X5 M
(David_Holiday, CC BY), pickup = Ford Ranger (Asadawut.Kaewma, CC BY), van = Ford Transit L2H2 (geyges, Sketchfab Standard).
NC-SA = tylko niekomercyjnie — przy sprzedaży podmienić sedan i liftback.

1. Rozpakuj model do `models/<typ>/`, dopisz typ w `bodies.json`: `paint` (regex materiału lakieru), `glass`
   (szyby → ciemne), `hide` / `hideNode` (znaczki, tablice), `rotate` (klatka 0 = przód), `zones` (znaczki wtopione
   w większe części: trójkąty w pasie środka przodu/tyłu → `paint` / `dark` / `hide`; `hl` = zielone do szukania).
2. `node serve.js &`, potem `node body-sheet.js <typ>` i `python3 compress.py ../../assets/car/<typ>-*.webp`.
   Felgi i światła: `rims` (regex materiałów felg → tryb 5) i `lights: { front: {mat, y0?, y1?}, rear: {...}, blink?: {mat} }`
   (tryb 6; bez `blink` migacze = zewnętrzne 30% lamp, `blinkOuter`). Po `body-sheet.js` uruchom
   `python3 wheels.py ../../assets/car/*-wheel.webp` (srebrne/grafit/czarne), potem `compress.py`.
   Lakier wpieczony w teksturę (jeden materiał — rower, Vespa): `key: { mat, h: [h0, h1], s, v }` — texele o tym odcieniu
   (stopnie, zakres może przechodzić przez 0, np. [340, 25]) to lakier; części bez tekstury w tym kolorze idą w całości.
   Strefa `to: "rim"` = wycięte trójkąty to felgi (warstwa kół z kolorami — Vespa ma koła w teksturze). `noBlink` w `lights` = bez migaczy. Kadr mieści też wysokość (rower, hulajnoga).
   Podgląd/szukanie: `body.html?m=<typ>&hl=<regex>` (zielone części), `&pick=1` + `window.pick(deg, [[x,y]])`.
3. Dopisz typ w `CAR_BODIES` i `BODY` w CarSpin.
4. Kadr (2026-12-13): pojazd nie może dotykać dolnej krawędzi klatki (ucięte koła w appce). Sprawdź min. odstęp
   nieprzezroczystych pikseli od dołu/góry klatek (≥ ~10 px z 240); popraw `zoom` (oddala) i `lookY` (cel kamery jako
   ułamek wysokości, domyślnie 0.42 — mniej = pojazd wyżej w kadrze) w `bodies.json`.

## Klatka HERO, garażowe światło, lampy (2026-12-13)

- **HERO** (user: „modele rozmyte”): `HERO=1 node body-sheet.js <typy>` / `HERO=1 node sheet.js` renderują tylko widok
  spoczynkowy 45° w 960×480 → `assets/car/<typ>-hero-<warstwa>.webp`. Potem `python3 scripts/car-render/hero-map.py`
  (z katalogu repo) generuje `src/components/vehicles/carHero.ts`. CarSpin pokazuje HERO, gdy auto stoi (arkusz tylko
  przy obracaniu), CarThumb tylko HERO.
- **Garaż** (`body.html` i `index.html` — Klasyk, domyślnie; `?garage=0` = dawne studio): ciemne pomieszczenie, 3 świetlówki pod sufitem, jasna
  brama z boku — pasy odblasków w lakierze. Octavia (`index.html`) też; jej warstwy lakieru mają dwa przebiegi (głębia, potem lakier), jak body.html.
- **Lampy**: renderer zapisuje sam rdzeń lamp (materiał lampy z modelu + świecenie, `?lamp=flat` = płaski kolor),
  poświatę, przygaszony brzeg klosza i „żarówkę” w środku robi `python3 lights.py assets/car/*-light-*.webp`
  (każda klatka osobno). Kolejność: render → `wheels.py` → `lights.py` → `compress.py` (bez świateł i felg).

## Snop mijania / drogowych (2026-12-13)
- `body.html` tryb 7 (`opt.beam: 'low' | 'high'`): dwa SpotLighty na wysokości przednich lamp (środki trójkątów lamp,
  jedna lampa przy osi = motocykl/hulajnoga) oświetlają ziemię przed autem + otwarty stożek „smugi w powietrzu”
  (addytywnie, słabnie z odległością i gdy patrzymy wzdłuż snopa). Auto tylko zasłania (przebieg głębi). Wynik = jasność.
- `node body-sheet.js <typy> beam-low,beam-high` (i z `HERO=1`), potem `python3 beams.py *-beam-*.webp` — PO `lights.py`
  (drogowe biorą rdzenie lamp z `light-front` na poziomą smugę). `?bk=` / `?ck=` = mnożniki ziemi / stożka do prób.

## Po renderze REST/MASK (2026-12-13, jasny motyw)
`python3 shadowfade.py *-rest.webp && python3 shadowsoft.py 0.4 *-rest.webp && python3 seamfill.py *-rest.webp`
(z `assets/car`): cień zanika przy dolnej krawędzi klatki, cień 40%, szczeliny między lakierem a resztą zalane ciemnym
podkładem (inaczej na białym tle prześwitują jasne linie). Każdy skrypt raz na świeży render.
Też na dziennych `*-hero-day-rest.webp` (2026-12-20: liftback i suv miały cień ucięty prostą linią). Sprawdzenie:
w każdej klatce (arkusz 4×6, hero 1×1) alfa 2 skrajnych wierszy/kolumn ≈ 0 — wyjątek: koła skutera dotykają dołu w 3 klatkach.

## Migacze (2026-12-14)
`bodies.json lights`: `blink.mat` = materiał migacza (np. lusterka); bez niego albo z `blinkStrip: true` (dodatkowo)
migacz = zewnętrzny pasek lamp przód/tył, szerokość `blinkOuter` (część max |x| lampy, domyślnie 0.7; 0.9 = wąsko).
Po renderze: `lights.py`, potem `blinkboost.py` (pełny bursztyn w kształcie, wycięte na kołach).

## Dzienne arkusze obrotu (2026-12-21)
User: „pod jednym kątem jest taki, a pod innymi ciemny i mniej wyraźny”. W jasnym motywie klatka spoczynkowa była
dzienna (studio), a obrót z nocnego garażu. Teraz też arkusz obrotu z dnia: `DAY=1 node body-sheet.js <typy> rest,shade`
→ `<typ>-day-{rest,shade}.webp` (CarSpin `DAY_SHEET`), potem na samych `<typ>-day-rest.webp` (NIE `*-day-rest`, bo to
łapie też `*-hero-day-rest` — każdy skrypt raz na świeży render) `shadowfade.py`, `shadowsoft.py 0.4`, `seamfill.py`,
i `compress.py` na nowych rest/shade. Lakier, odblaski, koła i lampy wspólne z nocnym. ~2,6 MB.

## Ostrzejsze klatki obrotu (2026-12-21)
Arkusze obrotu 720×360 w układzie 4×6 (`sheet.js`, `body-sheet.js`, CarSpin `COLS`/`ROWS`) — wszystkie warstwy
i nadwozia naraz (układ musi być wspólny). Skrypty obróbki rozpoznają układ z proporcji (3:1 = stary 6×4, 4:3 = 4×6).
Kolejność po pełnym renderze (pliki bez `-hero-`!): `wheels.py *-wheel.webp` → `lights.py *-light-*` → `blinkboost.py
*-light-{left,right}` → `beams.py *-beam-*` → `shadowfade.py`, `shadowsoft.py 0.4`, `seamfill.py` na `*-rest` (też
`*-day-rest`) → `compress.py` na rest/mask/shade/spec. Arkusze obrotu ~15 MB (było ~9 MB); pamięć: ~25 MB na warstwę.
