// Własny punkt wejścia (2026-11-14): przed ekranami rejestruje obsługę akcji
// powiadomień w tle (notifee przy zamkniętej appce uruchamia sam JS) — patrz
// src/services/notifeeBackground.ts. Reszta jak domyślnie: expo-router/entry.
import { Platform, AppState } from 'react-native';
import { registerNotifeeBackground } from './src/services/notifeeBackground';
import { defineBackgroundTask } from './src/services/backgroundRefresh';

if (Platform.OS === 'android') registerNotifeeBackground();
// Odświeżanie w tle (2026-11-22) — zadanie musi być zdefiniowane przy ładowaniu paczki.
if (Platform.OS === 'android') defineBackgroundTask();
// Rejestr pracy appki (2026-12-11): każdy start JS — na ekranie czy w tle (zadanie, powiadomienie).
if (Platform.OS === 'android') {
  // stan sprawdzany po chwili — tuż po załadowaniu paczki AppState bywa jeszcze „unknown”
  const t0 = Date.now();
  setTimeout(() => {
    try { require('./src/services/bgActivity').bgLog('start', AppState.currentState === 'active' ? 'na ekranie' : 'w tle', undefined, undefined, t0); } catch { /* */ }
  }, 2000);
}

import 'expo-router/entry';
