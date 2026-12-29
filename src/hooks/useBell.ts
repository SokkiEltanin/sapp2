import { useHistoryOpen, useHistoryStore, hasNews } from '@/store/historyStore';
import { usePopupStore } from '@/store/popupStore';
import { haptic } from '@/utils/haptics';

/** Dzwoneczek w pasku zakładek (telefon i komputer). */
export function useBell(): { on: boolean; news: boolean; open: () => void } {
  const on = usePopupStore((s) => s.history);
  const news = useHistoryStore((s) => hasNews(s, Date.now()));
  return { on, news, open: () => { haptic.tap(); useHistoryOpen.setState({ open: true }); } };
}
