import { normText } from '@/utils/categoryRules';

interface Item { label: string; description: string; options?: { label: string }[] }
/**
 * Szukanie w Ustawieniach (2026-12-26, przegląd UX: „finanse”, „ciemny” i „wyglad” nic nie znajdowały): bez polskich
 * znaków, także po nazwie sekcji (wtedy cała sekcja) i po opcjach wyboru.
 */
export function searchSettings<T extends Item>(sections: { title: string; items: T[] }[], query: string): T[] {
  const q = normText(query);
  if (!q) return [];
  const has = (s: string) => normText(s).includes(q);
  return sections.flatMap((sec) => (has(sec.title) ? sec.items : sec.items.filter((i) => has(i.label) || has(i.description) || !!i.options?.some((o) => has(o.label)))));
}
