import { safeStorage } from '@/services/safeStorage';
import { RETIRED_KEYS } from '@/utils/backupSnapshot';

// Dane usuniętych funkcji (utils/backupSnapshot.ts RETIRED_KEYS) — kasowane przy starcie, żeby nie wisiały
// w pamięci telefonu ani w „Też w kopii (inne)”. Brak klucza = nic się nie dzieje.
export function dropRetiredKeys(): void {
  for (const k of RETIRED_KEYS) safeStorage.removeItem(k).catch(() => {});
}
