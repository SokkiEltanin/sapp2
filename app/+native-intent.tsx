import { rewriteDeepLink } from '@/utils/deepLink';
import { startLink } from '@/services/launchGuard';
import { useCalendarStore } from '@/store/calendarStore';

const isDone = async (id: string): Promise<boolean> => {
  const p = useCalendarStore.persist;
  if (!p.hasHydrated()) await p.rehydrate();
  const t = useCalendarStore.getState().tasks.find((x) => x.id === id);
  return !!t && t.status !== 'pending';
};

// Przepisanie linków z widgetów/powiadomień przed nawigacją (utils/deepLink.ts) —
// bez pustych ekranów-przekierowań w historii. `initial` = link, z którego appka wystartowała (services/launchGuard.ts).
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | Promise<string> {
  try {
    const to = rewriteDeepLink(path);
    return initial ? startLink(to, isDone).catch(() => to) : to;
  } catch {
    return path;
  }
}
