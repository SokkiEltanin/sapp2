# Ludzik 3D w formularzu Ciało: klatki + mapy stukania

Formularz Ciało (`src/components/wellbeing/PainSheet.tsx`, widok `Body3D.tsx`) nie renderuje 3D w appce — jak auto
(`scripts/car-render`) pokazuje gotowe klatki co 22,5° (16 widoków, arkusz 4×4) i obraca je palcem. Stuknięcie czyta
mapę stukania z tego samego renderu (`src/data/bodyHit.json`), więc trafia dokładnie w to, co widać.

Widoki (`assets/body/*.webp`): `body-f`/`body-m` (całe ciało), `head` (głowa i szyja), `torso-f`/`torso-m`,
`organs-f`/`organs-m`, `muscles*`, kończyny osobno dla K/M: `armL-f`…, `legL-f`…, `handL-f`…, `footL-f`/`footR-m`… (16 klatek;
stopa na pochylonej orbicie — z przodu z góry, z tyłu z dołu, żeby widać podeszwę; palce stóp z łańcuchów stawów MakeHuman),
`teethU`/`teethL` (1 klatka: łuki z góry/z dołu, numery FDI).
Części spoza widoku (np. tułów przy widoku ręki) są przyciemnione (×0,42); granice części wpieczone w obraz: na skórze jasna linia, na mięśniach i zębach ciemna.
Manekin grafitowy (2026-12-25, user: „inny kolor, żeby było lepiej widoczne”), wcześniej jasnoszary 0xb4b4b9.

Model ciała (2026-12-21, user: „lepszy model całego ciała … bez sutków i miejsc intymnych”): **MakeHuman** (CC0, bez
wymogu podpisu) — siatka bazowa hm08 + oficjalne kształty kobiety/mężczyzny (`caucasian-*-young`), spłaszczone
brodawki (targety `nipple-*-decr`; u mężczyzny dodatkowo wygładzenie Laplace'a wokół czubka), wygładzone krocze.
`mh.js` składa z tego SkinnedMesh z kośćmi o nazwach Mixamo (stawy = środki grup `joint-*`, wagi z
`default_weights.mhw` przepięte na kości Mixamo), więc reszta `render.html` działa jak na manekinie. Dla MakeHuman:
dodatkowe odcinki tułowia miednica→krocze i miednica→pośladki (inaczej pośladki szły do uda), granice tułowia z
punktów orientacyjnych (`TH`: sutki, krocze z `mh.js`, pępek 0,605 wzrostu), widoki rąk/nóg/dłoni z przycięciem
wszystkiego przed kadrem (`cam.near` — tułów nie zasłania ręki z drugiej strony), dłoń od strony grzbietu w 1. klatce.
Pliki MakeHuman (`mh/`) i stary manekin Mixamo (`Xbot.glb`, `?model=xbot`) NIE trafiają do repo — `fetch.sh` je pobiera.
**Narządy** (2026-12-21, user: „model realnego wnętrza: serce, płuca, jelita, wątroba”; „przełącznik widoku ciała: skóra,
narządy, mięśnie”): widok `organs` (`organs-f`/`organs-m`) = ta sama kamera i kadr co `torso`, ciało półprzezroczyste, w
środku 16 narządów z **BodyParts3D** (© DBCLS, CC BY-SA 2.1 JP — podpis w appce pod widokiem; model w repo NIE ląduje,
`fetch.sh` pobiera 143 MB do `bp3d/`). `bp3d-prep.py` wybiera części z drzewa „part of” i składa `bp3d/organs.bin`;
płuca w BP3D to tylko oskrzela i naczynia, więc ich obrys liczy sam (woksele wokół drzewa, minus serce i narządy pod
przeponą, wygładzenie, marching cubes — scipy + scikit-image). Dopasowanie do MakeHuman w `render.html`: wysokość i
szerokość ze stawów (główki kości udowych/ramiennych ↔ `joint-*-upper-leg`/`-shoulder`, szerokość płynnie od bioder do
barków), głębokość osobno na każdej wysokości z profilu skóry (przód/tył środka tułowia), żeby nic nie wyszło poza ciało.
**Mięśnie** (widoki `muscles` = kadr całego ciała, `musclesTorso` = kadr tułowia): 29 grup (`VIEWS.muscles`) malowanych na
skórze MakeHuman w `classifyId` (view 6) z tych samych odcinków kości i progów co tułów — piersiowy z dolnym brzegiem
ku pasze, kaptur jako latawiec, biceps/triceps i czworogłowy/dwugłowy/przywodziciele z normalnej; `sheet.js` daje im
szersze bruzdy (2 px). `organsBody` = narządy w kadrze całego ciała (przełącznik na poziomie całego ciała).
Model jest męski (bez macicy/jajników — u kobiety „ból miesiączkowy”/„jajnik” zostają przyciskami), prostata pominięta.
**Głowa** (2026-12-21, user: „podział głowy jak lalka narysowana przez 8-latka”) = osobna strona `head.html`: skan
Lee Perry-Smith (Infinite Realities, CC BY 3.0 — podpis w appce pod widokiem głowy; `head.glb` + `head-normal.jpg` z
`fetch.sh`). Strefy z punktów zmierzonych na skanie: oczy, nos, usta = elipsy/pas z przodu; ucho = wystawanie poza
czaszkę (mierzoną tuż przed i za uchem, osobno dla stron) rozszerzone do elipsy małżowiny; reszta (czoło, czubek,
potylica, skronie, policzki, żuchwa, broda, gardło, kark, boki szyi) = najbliższy środek strefy (`SEEDS`) — granice
idą łagodnie po krzywiźnie. Barki = poza widokiem. W `sheet.js` płeć 'h' = ta strona.
Dorobione w `render.html`: poza A (ręce w dół o 62°), dla manekina `?model=xbot` też uszy (elipsoidy) i wersja męska
(płaska klatka, węższe biodra), zęby (zaokrąglone bryły z guzkami na łuku
Catmull-Rom, dziąsło = rurka pod zębami).

Części: `VIEWS` w `render.html` (kolejność = litera w mapie: a = 1. część). Podział liczony co piksel w shaderze
(`classifyId`, GLSL): najbliższy odcinek kości w pozie T (atrybut `bindPos`), potem reguły wysokości/strony/przodu;
`classify()` w JS to ta sama logika dla kadrów (`shotBox`). Strona L = lewa strona ciała (z przodu po prawej obrazu).

Mapa (`bodyHit.json`): `{ w, h, cell, cols, parts, frames }`; klatka = wiersze kratki `cell` px (głosowanie większością)
złączone `|`, wiersz = RLE: litera części albo `.` (tło) + długość. Odczyt: `src/utils/body3d.ts` (`partAt`,
`regionPath`), testy `__tests__/body3d.test.ts` (środek części trafia tę część, L/P, zagłębianie).

Odtworzenie:
1. `sh fetch.sh` (mh/, model.glb, głowa), `npm i --no-save three@0.170.0` w repo + `mkdir -p scripts/body-render/node_modules && ln -s $PWD/node_modules/three scripts/body-render/node_modules/three`
2. `cd scripts/body-render && node serve.js &` (port 8124)
3. `node sheet.js` — wszystkie widoki, albo `node sheet.js head,teethU` — wybrane. `node dbg.js` = kadry (`window.dbg`).
Nowa część: dopisz id w `VIEWS` (na końcu listy widoku — inaczej przesuną się litery), regułę w `classifyId` i `classify`,
mapowanie w `utils/body3d.ts` (`tapResult`, `painIn`) i podpis w `types/wellbeing.ts`.

## Rozdzielczość (2026-12-22)

Klatki renderują się z gęstością `PR` (6. pole w `JOBS`: 1,6, głowa/dłonie/zęby 2) — `window.PR` w render.html/head.html.
Mapy stukania i `w`/`h`/`cell` w `src/data/bodyHit.json` są w jednostkach logicznych (jak dotąd). 16 klatek = 2 pliki
po 8 (`nazwa.webp`, `nazwa.2.webp`, pole `per`), żeby bok arkusza nie przekraczał 4096 px.
