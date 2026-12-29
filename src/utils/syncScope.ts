// Co celowo NIE idzie do chmury (2026-12-19, przegląd synchronizacji po „odliczanie się nie zsynchronizowało”).
// Każdy store z `persist` musi być w synchronizacji (services/cloudSync.ts) albo tu, z powodem —
// pilnuje __tests__/syncCoverage.test.ts. Nowy store → zdecyduj i dopisz.
export const LOCAL_ONLY_STORES: Record<string, string> = {
  useBillReminderStore: 'opłaty w jednym powiadomieniu: wybór dla tego telefonu',
  useHistoryStore: 'dzwoneczek: powiadomienia i cofanie zmian z tego telefonu, tylko 24 h',
  usePopupStore: 'czy podsumowania i tankowanie z paragonu otwierają się same, czy pamiętać poprawki paragonów: wybór dla tego telefonu',
  useNumPadStore: 'klawiatura do liczb: wybór dla tego telefonu',
  useAnimStore: 'animacje zależą od urządzenia (oszczędzanie baterii na telefonie)',
  useBackgroundStore: 'odświeżanie w tle tylko na telefonie',
  useFactTileStore: 'który kafel ciekawostki pokazuje ekran — per urządzenie',
  useFormDraftStore: 'szkic formularza na tym urządzeniu',
  useTaskDraftStore: 'szkic zadania na tym urządzeniu',
  useGuardianStore: 'stan strażnika powiadomień telefonu',
  useInsightSeenStore: 'pierwsze zobaczenie wniosku — per urządzenie',
  useMoodReminderStore: 'przypomnienie o humorze to powiadomienie telefonu',
  useTaskNudgeStore: 'przypomnienie o zadaniach to powiadomienie telefonu',
  useNoteViewStore: 'widok notatek (siatka/lista) per ekran',
  useOnboardingStore: 'przewodnik per urządzenie',
  usePenStore: 'rysik zależy od urządzenia',
  useDeviceCalendarStore: 'id kalendarzy telefonu są lokalne dla urządzenia',
  useWeatherStore: 'pamięć pogody, odtwarzalna',
  useWidgetSettingsStore: 'widgety pulpitu tylko na telefonie',
};
