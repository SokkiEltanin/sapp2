import { useEffect } from 'react';
import { syncWarrantyReminders } from '@/services/warrantyReminders';
import { usePopupStore } from '@/store/popupStore';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { useHydrated, type Persisted } from './useReplaceReminderSync';

/** Przypomnienia zgodne z listą gwarancji: po wczytaniu, przy każdej zmianie, przełączniku i nowej godzinie. */
export function useWarrantyReminderSync() {
  const items = useWarrantyStore((st) => st.items);
  const on = usePopupStore((st) => st.warranties);
  const hour = useThresholdsStore((st) => st.t.reminderHour);
  const ready = useHydrated(useWarrantyStore as unknown as Persisted);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void syncWarrantyReminders(items), 900);
    return () => clearTimeout(t);
  }, [ready, items, on, hour]);
}
