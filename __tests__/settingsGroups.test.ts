import fs from 'fs';
import path from 'path';
import { groupItems, SECTION_GROUPS } from '@/utils/settingsGroups';

// Sekcje czytane ze źródła: settingsSections.tsx ciągnie ikony i natywne moduły.
const src = fs.readFileSync(path.join(__dirname, '../src/components/settings/settingsSections.tsx'), 'utf8');
const sections = new Map(src.split(/\n    (?:\/\/[^\n]*\n    )?id: '/).slice(1).map((p) => [p.slice(0, p.indexOf("'")), [...p.matchAll(/kind: '\w+'(?: as const)?,[^{}]*?\bkey: ['`]([\w-]+)/g)].map((m) => m[1])] as const));

test('każdy wiersz podzielonej sekcji ma swoją podpisaną grupę, żaden nie ginie', () => {
  for (const [id, defs] of Object.entries(SECTION_GROUPS)) {
    const keys = sections.get(id) ?? [];
    expect([id, keys.length > 1]).toEqual([id, true]);
    const groups = groupItems(id, keys.map((key) => ({ key })));
    expect([id, groups.filter((g) => !g.title).flatMap((g) => g.items)]).toEqual([id, []]);
    expect(groups.flatMap((g) => g.items.map((x) => x.key)).sort()).toEqual([...keys].sort());
    expect(groups.length).toBe(defs.length);
  }
});

test('jedna grupa nie ma podpisu, nieznany wiersz ląduje na końcu', () => {
  expect(groupItems('dane', [{ key: 'file-export' }])).toEqual([{ title: null, items: [{ key: 'file-export' }] }]);
  expect(groupItems('dane', [{ key: 'nowy' }, { key: 'backup-now' }]).map((g) => g.items[0].key)).toEqual(['backup-now', 'nowy']);
  expect(groupItems('widget', [{ key: 'a' }])).toEqual([{ title: null, items: [{ key: 'a' }] }]);
});
