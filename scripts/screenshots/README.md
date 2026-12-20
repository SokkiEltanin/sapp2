# Zrzuty ekranów w kilku rozmiarach (2026-12-13)

Web dev (atrapa usera tylko w `__DEV__`, `src/hooks/useAuthUser.ts`) + Playwright z przykładowymi danymi
wpisanymi do localStorage (stany zustand) — bez logowania i bez Firebase.

1. Serwer (klucz atrapa — tylko żeby `getAuth` nie rzucił; `CI=1` = BEZ obserwowania plików, więc po zmianie
   kodu restart z `--clear`):
   `EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSyDUMMYDUMMYDUMMYDUMMYDUMMYDUMMY00 CI=1 BROWSER=none npx expo start --web --port 8082 --clear`
2. `node scripts/screenshots/shots.js` → `scripts/screenshots/out/<szer>-<ekran>.png` (poza repo).
   `SIZES=320x640,360x760,412x915` i `ROUTES=/,/finances,/tasks,/daily,/vehicles,/settings` zmieniają zestaw, `THEME=light` = jasny motyw.

Web ma limit szerokości `WEB_MAX_W` (560) — prawdziwego tabletu tu nie widać, tylko „szeroki telefon”.

Strona (`public/about.html`): `node scripts/screenshots/site.js` → podmienia `public/site/{dash,finances,tasks,daily,vehicles}.webp`
(585×1266, godzina 10:40, pełne kafle: praca, pogoda, wydarzenia, humor, czas z telefonem).
