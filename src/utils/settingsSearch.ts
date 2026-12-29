import { normText } from '@/utils/categoryRules';
import { tr } from '@/i18n';

const SYN: Record<string, string> = { eksport: 'kopia', backup: 'kopia', aktualizacja: 'aktualizacje', kategoria: 'kategorie', dzwiek: 'powiadomien', powiadomienie: 'powiadomienia' };
// Słowa, którymi szuka się pozycji, a których nie ma w nazwie ani opisie (2026-12-27: „wzrost”, „przezroczystość”, „ukryj” nic nie dawały).
const KEYWORDS: Record<string, string> = {
  'profile-edit': 'imię data urodzenia wzrost waga płeć wiek name birthday height',
  thresholds: 'godzina przypomnień bateria zegarka podładuj paliwo tankowanie budżet próg reminder time',
  'notif-channels': 'wyłącz dźwięk budżet bateria zegarka stan appki mute',
  'dash-layout': 'dashboard kafle kafelki ukryj kolejność tiles',
  'widget-tasks': 'przezroczystość pulpit', 'widget-weather': 'przezroczystość pulpit', 'widget-note': 'przezroczystość pulpit',
  theme: 'wygląd kolor tryb nocny dark light',
};
interface Item { key?: string; label: string; description: string; options?: { label: string }[] }
/**
 * Szukanie w Ustawieniach (2026-12-26, przegląd UX: „finanse”, „ciemny” i „wyglad” nic nie znajdowały): bez polskich
 * znaków, także po nazwie sekcji (wtedy cała sekcja) i po opcjach wyboru. Po angielsku szuka też po przetłumaczonych tekstach.
 */
export function searchSettings<T extends Item>(sections: { title: string; items: T[] }[], query: string): T[] {
  const words = normText(query).split(/\s+/).filter(Boolean).map((w) => SYN[w] ?? w);
  if (!words.length) return [];
  // Każde słowo osobno, w dowolnej kolejności („motyw jasny”, „kopia dane”) — 2026-12-27.
  return sections.flatMap((sec) => sec.items.filter((i) => {
    const own = [sec.title, i.label, i.description, ...(i.options ?? []).map((o) => o.label)];
    const all = normText([...own, ...own.map((x) => tr(x)), (i.key && KEYWORDS[i.key]) || ''].join(' '));
    return words.every((w) => all.includes(w));
  }));
}
