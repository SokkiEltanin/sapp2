import { tabFromPath, type DesktopTab } from './desktopColumns';

// Podpowiedzi na ekranach (2026-12-29, user: „starting guide, żeby ludzie wiedzieli, co jest co”). Jedno, dwa zdania na
// krok; `spot` = miejsce z services/spots.ts. Kroku bez widocznego miejsca (moduł wyłączony, kafel ukryty) po prostu nie ma.
export interface TourStep { spot: string; title: string; text: string }
/** Zakładki i ekrany otwierane z nich (Praca, Wymiany, Pojazdy, Stałe opłaty, Notatki, bank). */
export type TourKey = DesktopTab | 'bank' | 'notes' | 'subscriptions' | 'work' | 'replacements' | 'vehicles';
export const TOUR_TABS: TourKey[] = ['index', 'daily', 'finances', 'tasks', 'work', 'replacements', 'vehicles', 'subscriptions', 'notes', 'bank'];
/** Ścieżka → podpowiedzi tego ekranu. */
export function tourFromPath(path: string): TourKey | null {
  const seg = path.replace(/^\/+/, '').split(/[/?#]/)[0];
  if (seg === 'bank-review') return 'bank';
  return seg === 'notes' || seg === 'work' || seg === 'replacements' || seg === 'vehicles' || seg === 'subscriptions' ? seg : tabFromPath(path);
}

export const TOURS: Record<TourKey, TourStep[]> = {
  index: [
    { spot: 'nav-tabs', title: 'Cztery ekrany', text: 'Start to podgląd dnia, Daily to Ty i Twoje samopoczucie, dalej Finanse i Zadania.' },
    { spot: 'dash-next', title: 'Co teraz', text: 'Najbliższe wydarzenie i ile do niego zostało. Stuknięcie w kafelek pokazuje szczegóły.' },
    { spot: 'dash-upcoming', title: 'Najbliższe eventy', text: 'Zadania, wydarzenia i opłaty na jednej liście, od najbliższych.' },
    { spot: 'nav-side', title: 'Zawsze pod ręką', text: 'Ustawienia, szukanie w całej appce i dzwoneczek. W nim cofniesz zmianę z ostatniej doby.' },
  ],
  daily: [
    { spot: 'daily-fact', title: 'Ciekawostka albo notatka', text: 'Przełącznik u góry zmienia, co tu widać. Pinezka w notatce przypina ją w tym miejscu.' },
    { spot: 'daily-month', title: 'Miesiąc', text: 'Ile wydajesz na tle tych samych dni poprzednich miesięcy. „karty” to podsumowania.' },
    { spot: 'daily-mood', title: 'Humor', text: 'Stuknij kafelek i zapisz nastrój. Z czasem appka pokaże, co ma na niego wpływ.' },
    { spot: 'daily-body', title: 'Ciało', text: 'Coś boli? Zaznacz miejsce na ludziku, a appka zapamięta, kiedy i jak długo.' },
  ],
  finances: [
    { spot: 'fin-balance', title: 'Saldo', text: 'Stuknij i wpisz, ile masz. Potem liczy się samo. Kwota w rogu mówi, ile dziennie możesz wydać do wypłaty.' },
    { spot: 'fin-side', title: 'Skróty', text: 'Ceny produktów z paragonów i gwarancje, pojazdy i rzeczy do regularnej wymiany, np. filtry.' },
    { spot: 'fin-spend', title: 'Wydatki', text: 'Stałe, jedzenie i zmienne. Stuknij część, żeby zobaczyć szczegóły. W „Budżety” ustawisz limity.' },
    { spot: 'fin-add', title: 'Dodawanie', text: 'Wpisz wydatek, wklej tekst paragonu albo zrób mu zdjęcie telefonem.' },
  ],
  tasks: [
    { spot: 'task-week', title: 'Kalendarz', text: 'Stuknij dzień, żeby zobaczyć plan. Przesunięcie palcem zmienia tydzień.' },
    { spot: 'task-list', title: 'Lista zadań', text: 'Kółko: zrobione. Stuknięcie: szczegóły i kroki. Przytrzymanie: usuń.' },
    { spot: 'task-history', title: 'Historia', text: 'Zrobione zadania i kosz. Usunięte zadanie można stąd przywrócić.' },
    { spot: 'task-add', title: 'Nowe zadanie', text: 'Termin, przypomnienie, kroki i powtarzanie.' },
  ],
  work: [
    { spot: 'work-hero', title: 'Ile zarobisz', text: 'Prognoza wypłaty, stawka i godziny. Stuknij godziny, żeby zobaczyć zmiany i je poprawić.' },
    { spot: 'work-edit', title: 'Ustawienia pracy', text: 'Tu wskazujesz, skąd brać godziny (np. z kalendarza) i kto przelewa wypłatę.' },
    { spot: 'work-shifts', title: 'Najbliższe zmiany', text: 'Prosto z kalendarza. Niżej kolejne miesiące, jeśli masz grafik dalej, nawet na rok w przód.' },
  ],
  subscriptions: [
    { spot: 'subs-sum', title: 'Ile zostało', text: 'Tyle jeszcze zapłacisz w tym miesiącu. Obok koszt na miesiąc i na rok.' },
    { spot: 'subs-list', title: 'Twoje opłaty', text: 'Gdy wpadnie pasujący wydatek, opłata sama przejdzie do „Opłacone”. Stuknij, żeby ją zmienić.' },
    { spot: 'subs-year', title: 'Rok do roku', text: 'Prąd, gaz i każda opłata obok tego samego miesiąca rok wcześniej.' },
    { spot: 'subs-add', title: 'Nowa opłata', text: 'Kwota, nazwa i termin. Appka przypomni przed płatnością.' },
  ],
  notes: [
    { spot: 'note-dirs', title: 'Katalogi', text: 'Stuknij, żeby zobaczyć jeden katalog. Drugie stuknięcie zmienia jego nazwę i kolor.' },
    { spot: 'note-card', title: 'Notatka', text: 'Pozycje listy odhaczysz bez otwierania. Pinezka w środku przypina notatkę w Daily.' },
    { spot: 'note-new', title: 'Nowa notatka', text: 'Tekst, listy i rysunek w jednej notatce. Narzędzie wybierasz na dole.' },
  ],
  bank: [
    { spot: 'bank-card', title: 'Płatność z banku', text: 'Wybierz kategorię i zatwierdź. Pod spodem tagi, szablon i poprawa odczytu.' },
    { spot: 'bank-hist', title: 'Historia', text: 'Wszystko, co przyszło z banku. Stamtąd też cofniesz zatwierdzenie.' },
  ],
  replacements: [
    { spot: 'rep-stats', title: 'W skrócie', text: 'Ile rzeczy jest po terminie i ile wypada w ciągu 30 dni.' },
    { spot: 'rep-row', title: 'Rzecz do wymiany', text: 'Pasek pokazuje zużycie. „Zrobione” liczy termin od dziś, a stuknięcie otwiera szczegóły.' },
    { spot: 'rep-add', title: 'Nowa rzecz', text: 'Filtr, szczoteczka, bateria. Podajesz, co ile, a appka przypomni.' },
  ],
  vehicles: [
    { spot: 'veh-main', title: 'Twój pojazd', text: 'Licznik, spalanie i koszty. Kontrolki mówią, co trzeba zrobić; stuknij, żeby to odhaczyć.' },
    { spot: 'veh-add', title: 'Dodawanie', text: 'Tankowanie, stan licznika i serwis. Z nich liczy się spalanie i terminy.' },
  ],
};

/** Widoczna część kafla: mały telefon przewija ekran, więc dół bywa schowany pod paskiem zakładek (`floor`). null = za mało widać, krok odpada. */
export function visibleBox<T extends { y: number; h: number }>(b: T, floor: number): T | null {
  const h = Math.min(b.h, floor - b.y);
  return b.y >= -4 && h >= b.h * 0.6 ? { ...b, h } : null;
}

export interface Place { top: number; left: number; width: number; below: boolean }
/** Dymek pod podświetleniem, a gdy brak miejsca, nad nim (`top` = wtedy dolna krawędź dymka). */
export function bubblePlace(box: { x: number; y: number; w: number; h: number }, win: { w: number; h: number }, bubbleH: number, gap = 14): Place {
  const width = Math.min(360, win.w - 32);
  const left = Math.max(16, Math.min(win.w - 16 - width, box.x + box.w / 2 - width / 2));
  const under = win.h - (box.y + box.h) - gap - 24, over = box.y - gap - 24;
  if (under >= bubbleH || (under >= over && over < bubbleH)) return { top: Math.min(box.y + box.h + gap, win.h - bubbleH - 24), left, width, below: true };
  return { top: Math.max(24, box.y - gap - bubbleH), left, width, below: false };
}
