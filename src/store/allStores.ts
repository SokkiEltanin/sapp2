import { useAnimStore } from './animStore';
import { useNumPadStore } from './numPadStore';
import { usePopupStore } from './popupStore';
import { useHistoryStore } from './historyStore';
import { useBillReminderStore } from './billReminderStore';
import { useAppCategoryStore } from './appCategoryStore';
import { useBackgroundStore } from './backgroundStore';
import { useBalanceStore } from './balanceStore';
import { usePaydayStore } from './paydayStore';
import { useBankQueue } from './bankQueueStore';
import { useBudgetsStore } from './budgetsStore';
import { useCalendarStore } from './calendarStore';
import { useCategoriesStore } from './categoriesStore';
import { useCategoryRulesStore } from './categoryRulesStore';
import { useCollectionStore } from './collectionStore';
import { useCountdownStore } from './countdownStore';
import { useDashboardLayoutStore } from './dashboardLayoutStore';
import { useDeviceBatteryStore } from './deviceBatteryStore';
import { useExpensesStore } from './expensesStore';
import { useFactTileStore } from './factTileStore';
import { useFactsStore } from './factsStore';
import { useGoodThingsStore } from './goodThingsStore';
import { useWellbeingStore } from './wellbeingStore';
import { useGuardianStore } from './guardianStore';
import { useHealthStore } from './healthStore';
import { useInsightSeenStore } from './insightSeenStore';
import { useMoodReminderStore } from './moodReminderStore';
import { useMoodStore } from './moodStore';
import { useNoteViewStore } from './noteViewStore';
import { useOnboardingStore } from './onboardingStore';
import { useNotesStore } from './notesStore';
import { usePenStore } from './penStore';
import { useProductMemoryStore } from './productMemoryStore';
import { usePeopleStore } from './peopleStore';
import { useProfileStore } from './profileStore';
import { useReplacementsStore } from './replacementsStore';
import { useWarrantyStore } from './warrantyStore';
import { useTagPrefsStore } from './tagPrefsStore';
import { useDeviceCalendarStore } from './deviceCalendarStore';
import { useModulesStore } from './modulesStore';
import { useScreenTimeStore } from './screenTimeStore';
import { useAppIconsStore } from './screenTimeStore';
import { useSubscriptionsStore } from './subscriptionsStore';
import { useTaskDraftStore } from './taskDraftStore';
import { useFormDraftStore } from './formDraftStore';
import { useTaskNudgeStore } from './taskNudgeStore';
import { useThresholdsStore } from './thresholdsStore';
import { useVehiclesStore } from './vehiclesStore';
import { useWeatherStore } from './weatherStore';
import { useWidgetSettingsStore } from './widgetSettingsStore';
import { useWorkStore } from './workStore';

// Wszystkie store'y z `persist` (2026-11-29, user: "czy wszystkie dane się faktycznie zapisują w kopii"). Po
// przywróceniu kopii (services/cloudBackup.ts applyEntries) KAŻDY musi przeładować się z pamięci — wcześniej
// przeładowywało się 22 z 38, a pozostałe (np. dobre rzeczy z dnia, osoby) zostawały ze starym stanem w pamięci i
// przy pierwszej zmianie nadpisywały przywrócone dane. Nowy store z `persist` → dopisz tu (pilnuje
// __tests__/backupCoverage.test.ts) i w utils/backupSnapshot.ts (BACKUP_PARTS albo BACKUP_SETTINGS_KEYS).
export const ALL_PERSISTED_STORES = [
  useAnimStore,
  usePaydayStore,
  useNumPadStore,
  usePopupStore,
  useHistoryStore,
  useBillReminderStore,
  useAppCategoryStore,
  useBackgroundStore,
  useBalanceStore,
  useBankQueue,
  useBudgetsStore,
  useCalendarStore,
  useCategoriesStore,
  useCategoryRulesStore,
  useCollectionStore,
  useCountdownStore,
  useDashboardLayoutStore,
  useDeviceBatteryStore,
  useExpensesStore,
  useFactTileStore,
  useFactsStore,
  useGoodThingsStore,
  useGuardianStore,
  useHealthStore,
  useInsightSeenStore,
  useMoodReminderStore,
  useMoodStore,
  useNoteViewStore,
  useOnboardingStore,
  useNotesStore,
  usePenStore,
  useProductMemoryStore,
  usePeopleStore,
  useProfileStore,
  useReplacementsStore,
  useWarrantyStore,
  useTagPrefsStore,
  useDeviceCalendarStore,
  useModulesStore,
  useScreenTimeStore,
  useAppIconsStore,
  useSubscriptionsStore,
  useTaskDraftStore,
  useFormDraftStore,
  useTaskNudgeStore,
  useThresholdsStore,
  useVehiclesStore,
  useWeatherStore,
  useWidgetSettingsStore,
  useWorkStore,
  useWellbeingStore,
];
