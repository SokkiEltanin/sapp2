# Ludzik 3D w formularzu Ciało: klatki + mapy stukania

Formularz Ciało (`src/components/wellbeing/PainSheet.tsx`, widok `Body3D.tsx`) nie renderuje 3D w appce — jak auto
(`scripts/car-render`) pokazuje gotowe klatki co 22,5° (16 widoków, arkusz 4×4) i obraca je palcem. Stuknięcie czyta
mapę stukania z tego samego renderu (`src/data/bodyHit.json`), więc trafia dokładnie w to, co widać.

Widoki (`assets/body/*.webp`): `body-f`/`body-m` (całe ciało), `head` (głowa i szyja), `torso-f`/`torso-m`,
`armL`/`armR`, `legL`/`legR`, `handL`/`handR` (16 klatek), `teethU`/`teethL` (1 klatka: łuki z góry/z dołu, numery FDI).
Części spoza widoku (np. tułów przy widoku ręki) są przyciemnione; granice części wpieczone w obraz (×0,6).

Model: manekin Mixamo z przykładów three.js (`Xbot.glb`) — NIE trafia do repo (publiczne), `fetch.sh` go pobiera.
**Głowa** (2026-12-21, user: „podział głowy jak lalka narysowana przez 8-latka”) = osobna strona `head.html`: skan
Lee Perry-Smith (Infinite Realities, CC BY 3.0 — podpis w appce pod widokiem głowy; `head.glb` + `head-normal.jpg` z
`fetch.sh`). Strefy z punktów zmierzonych na skanie: oczy, nos, usta = elipsy/pas z przodu; ucho = wystawanie poza
czaszkę (mierzoną tuż przed i za uchem, osobno dla stron) rozszerzone do elipsy małżowiny; reszta (czoło, czubek,
potylica, skronie, policzki, żuchwa, broda, gardło, kark, boki szyi) = najbliższy środek strefy (`SEEDS`) — granice
idą łagodnie po krzywiźnie. Barki = poza widokiem. W `sheet.js` płeć 'h' = ta strona.
Dorobione w `render.html`: poza A (ręce w dół o 62°), uszy (elipsoidy), wersja męska (`?sex=m`: płaska klatka,
węższe biodra — przesunięcie wierzchołków w pozie T, w układzie siatki), zęby (zaokrąglone bryły z guzkami na łuku
Catmull-Rom, dziąsło = rurka pod zębami).

Części: `VIEWS` w `render.html` (kolejność = litera w mapie: a = 1. część). Podział liczony co piksel w shaderze
(`classifyId`, GLSL): najbliższy odcinek kości w pozie T (atrybut `bindPos`), potem reguły wysokości/strony/przodu;
`classify()` w JS to ta sama logika dla kadrów (`shotBox`). Strona L = lewa strona ciała (z przodu po prawej obrazu).

Mapa (`bodyHit.json`): `{ w, h, cell, cols, parts, frames }`; klatka = wiersze kratki `cell` px (głosowanie większością)
złączone `|`, wiersz = RLE: litera części albo `.` (tło) + długość. Odczyt: `src/utils/body3d.ts` (`partAt`,
`regionPath`), testy `__tests__/body3d.test.ts` (środek części trafia tę część, L/P, zagłębianie).

Odtworzenie:
1. `sh fetch.sh` (model.glb), `npm i --no-save three@0.170.0` w repo + `mkdir -p scripts/body-render/node_modules && ln -s $PWD/node_modules/three scripts/body-render/node_modules/three`
2. `cd scripts/body-render && node serve.js &` (port 8124)
3. `node sheet.js` — wszystkie widoki, albo `node sheet.js head,teethU` — wybrane. `node dbg.js` = kadry (`window.dbg`).
Nowa część: dopisz id w `VIEWS` (na końcu listy widoku — inaczej przesuną się litery), regułę w `classifyId` i `classify`,
mapowanie w `utils/body3d.ts` (`tapResult`, `painIn`) i podpis w `types/wellbeing.ts`.
