// Powiadomienia już widoczne, których sprawa jest załatwiona (2026-12-27): synchronizacja kasowała tylko zaplanowane,
// więc stare „Jak się spało?” wisiało po ocenie snu, a jego przycisk nadpisywał ocenę; „Wymienione” dopisywało drugą wymianę.
type Shown = { id?: string; notification?: { id?: string; data?: Record<string, unknown> } };
type Notifee = { getDisplayedNotifications: () => Promise<Shown[]>; cancelDisplayedNotification: (id: string) => Promise<void> };

/** Chowa wyświetlone, dla których `done` = true. NIE „brak w planie”: świeżo pokazane też z planu znika. */
export async function hideSettled(notifee: unknown, done: (id: string, data: Record<string, unknown>) => boolean): Promise<void> {
  const n = notifee as Notifee;
  try {
    for (const d of await n.getDisplayedNotifications()) {
      const id = d.id ?? d.notification?.id;
      if (id && done(id, d.notification?.data ?? {})) await n.cancelDisplayedNotification(id);
    }
  } catch { /* stary system bez listy wyświetlonych */ }
}
