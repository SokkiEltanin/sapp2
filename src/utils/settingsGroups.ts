// Podział okna sekcji w Ustawieniach na podpisane grupy (2026-12-29, user: „uprościć wizualnie, bez zabierania opcji”):
// „Finanse” miało do 16 wierszy jeden pod drugim. Klucze wierszy z components/settings/settingsSections.tsx; pilnuje
// __tests__/settingsGroups.test.ts (nowy wiersz w podzielonej sekcji musi trafić do którejś grupy).
export const SECTION_GROUPS: Record<string, [string, RegExp][]> = {
  konto: [['Profil', /^profile-/], ['Konto', /^account-/]],
  wyglad: [['Wygląd', /^(theme|theme-tone|lang)$/], ['Klawiatura do liczb', /^numpad-/], ['Animacje', /^anim-/]],
  ekrany: [['Części appki', /^mod-/], ['Wygląd ekranów', /^(dash-layout|year-ago|nav-labels|history)$/], ['Okna i podpowiedzi', /^(auto-summaries|tours)$/]],
  kalendarz: [['Skąd brać wydarzenia', /^(device-calendars|declined-events)$/], ['Co wyróżniać', /^(holidays|highlight-tags)$/], ['Praca', /^work-leave$/]],
  polaczenia: [['Kalendarz', /^gcal-/], ['Zegarek i zdrowie', /^(watch|health)-/], ['Czas z telefonem', /^usage-/]],
  finanse: [['Saldo', /^payday$/], ['Kategorie i osoby', /^(categories|category-rules|people)$/], ['Paragony', /^(receipt-memory|item-cats|product-prices|warranties|fuel-from-receipt)$/], ['Bank', /^bank-/], ['Import', /^import-/]],
  alerty: [['Wymaga zgody', /^(notif-allow|exact-alarm)$/], ['Przypomnienia', /^(sleep-reminder|mood-reminder|task-nudge|evening-together|bills-together)$/], ['Kiedy i które', /^(thresholds|notif-channels|notify-test)$/]],
  telefon: [['Wibracje', /^haptics-/], ['Praca w tle', /^bg-/]],
  dane: [['W chmurze', /^backup-/], ['W pliku', /^file-/]],
};

export interface ItemGroup<T> { title: string | null; items: T[] }
/** Wiersze sekcji w podpisanych grupach; jedna grupa = bez podpisu, wiersz spoza grup trafia na koniec. */
export function groupItems<T extends { key: string }>(section: string, items: T[]): ItemGroup<T>[] {
  const defs = SECTION_GROUPS[section];
  if (!defs) return [{ title: null, items }];
  const out: ItemGroup<T>[] = defs.map(([title, re]) => ({ title, items: items.filter((x) => re.test(x.key)) })).filter((g) => g.items.length);
  const rest = items.filter((x) => !defs.some(([, re]) => re.test(x.key)));
  if (rest.length) out.push({ title: null, items: rest });
  return out.length === 1 ? [{ ...out[0], title: null }] : out;
}
