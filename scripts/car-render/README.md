# Auto na Dashboardzie: arkusz klatek pixel-art z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce. Pokazuje 24 gotowe widoki co 15°
z jednego obrazka `assets/car/octavia-pix.png` (6×4 klatek po 480×240, przezroczyste tło, ~160 KB).

Styl (2026-11-29, user: "uproszczona wersja, inny kolor — grafit, pixel-art"): `pix.html` renderuje model w małej
rozdzielczości (96×48), lakier podmieniony na jednolity kolor (`paint`, domyślnie grafit #545a61; kremowy lakier
z tekstury → kolor, światła/grill/tablica zostają), szyby ciemne, koła: ciemna opona + srebrna felga, cieniowanie
w 4 stopniach, ciemny kontur 1 px i pikselowy cień; potem powiększenie ×5 bez wygładzania.

Nowe auto albo kolor:
1. Wrzuć model jako `scripts/car-render/model.glb` (glTF binarny; nie commitujemy).
2. `cd scripts/car-render && npm i three@0.170.0 && node serve.js &`
3. Kolor: parametr `paint` w adresie w `sheet.js` (np. `%23545a61`). `node sheet.js` nadpisuje arkusz.

Klatka 0 = przód do kamery, kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).
