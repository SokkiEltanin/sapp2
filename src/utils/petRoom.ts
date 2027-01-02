// Zwierzak motywu na kafelku eventu nie może zasłaniać tekstu (2027-01-02, user: „słabo widać tekst pod nim”): ma własne
// miejsce w wierszu z tytułem, a gdy tytuł się obok nie mieści w dwóch liniach, jest mniejszy albo go nie ma.
const CHAR = 7.6; // średnia szerokość znaku tytułu (Nunito/Inter ExtraBold 13), z zapasem
const GAP = 8;

/** Ile linii zajmie tekst w szerokości `room`, łamany na spacjach; Infinity = jakieś słowo jest szersze niż linia. */
export function linesFor(text: string, room: number, scale = 1): number {
  const max = room / (CHAR * scale);
  let lines = 1, at = 0;
  for (const w of text.trim().split(/\s+/)) {
    if (w.length > max) return Infinity; // słowo cięte w połowie („6:30-” / „14:30”) czyta się najgorzej
    const next = at ? at + 1 + w.length : w.length;
    if (next > max) { lines += 1; at = w.length; } else at = next;
  }
  return lines;
}

/** Wielkość piksela zwierzaka (3, 2 albo 0 = bez niego) przy tytule `title` w wierszu o szerokości `room`; `cols` = szerokość rysunku. */
export function petSize(title: string, room: number, cols: number, scale = 1): 0 | 2 | 3 {
  if (room <= 0) return 0;
  const fits = (px: number) => linesFor(title, room - cols * px - GAP, scale) <= 2;
  if (room >= 150 && fits(3)) return 3; // węższy wiersz: wysoki zwierzak wchodziłby na dzień i godzinę
  return fits(2) ? 2 : 0;
}
