import { readFileSync } from 'fs';
import { join } from 'path';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('drobiazgi (2026-12-27)', () => {
  it('ekran alarmu: „Wycisz” i klawisze głośności', () => {
    const k = src('plugins/withFullScreenAlert.js');
    expect(k).toContain('"Wycisz"');
    expect(k).not.toContain('"Gotowe"');
    expect(k).toContain('KEYCODE_VOLUME_DOWN');
  });

  it('każdy formularz ma wspólną stopkę z „Anuluj”', () => {
    for (const f of ['app/subscriptions.tsx', 'app/(tabs)/tasks.tsx', 'src/components/mood/MoodModal.tsx', 'src/components/mood/GoodThingSheet.tsx',
      'src/components/finances/MerchantTemplateSheet.tsx', 'src/components/finances/AddExpenseModal.tsx', 'src/components/replacements/ReplaceSheet.tsx',
      'src/components/calendar/EventEditSheet.tsx', 'src/components/budgets/BudgetSheet.tsx', 'src/components/settings/BankTeachSheet.tsx',
      'src/components/health/WeightSheet.tsx', 'src/components/design/NumPadSheet.tsx', 'src/components/design/usePadForm.tsx',
      'src/components/vehicles/FuelSheet.tsx', 'src/components/wellbeing/PainSheet.tsx', 'src/components/notes/FolderSheet.tsx']) {
      expect([f, src(f).includes("@/components/design/FormFooter'")]).toEqual([f, true]);
    }
  });

  it('wpis humoru usuwa się z „Cofnij”', () => {
    expect(src('src/components/mood/MoodModal.tsx')).toContain("removeWithUndo(useMoodStore, 'entries'");
  });
});
