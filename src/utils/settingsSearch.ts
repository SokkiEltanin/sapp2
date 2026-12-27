import { normText } from '@/utils/categoryRules';

const SYN: Record<string, string> = { eksport: 'kopia', backup: 'kopia' };
interface Item { label: string; description: string; options?: { label: string }[] }
/**
 * Szukanie w Ustawieniach (2026-12-26, przegląd UX: „finanse”, „ciemny” i „wyglad” nic nie znajdowały): bez polskich
 * znaków, także po nazwie sekcji (wtedy cała sekcja) i po opcjach wyboru.
 */
export function searchSettings<T extends Item>(sections: { title: string; items: T[] }[], query: string): T[] {
  const words = normText(query).split(/\s+/).filter(Boolean).map((w) => SYN[w] ?? w);
  if (!words.length) return [];
  // Każde słowo osobno, w dowolnej kolejności („motyw jasny”, „kopia dane”) — 2026-12-27.
  return sections.flatMap((sec) => sec.items.filter((i) => {
    const all = normText([sec.title, i.label, i.description, ...(i.options ?? []).map((o) => o.label)].join(' '));
    return words.every((w) => all.includes(w));
  }));
}
