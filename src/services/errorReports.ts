import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/firebase';
import { useErrorLog } from './errorLog';
import { pickReports, type ReportState } from '@/utils/errorReports';
import { todayISO } from '@/utils/date';

// Raporty błędów z telefonów (2026-12-13, NEXT_STEPS pkt 11). Wpisy z dziennika (services/errorLog.ts) idą do
// wspólnej kolekcji `errorReports` — reguły pozwalają tylko DOPISAĆ (czytanie: Firebase Console). Bez treści
// danych użytkownika: tylko miejsce, komunikat, stos, wersja. Wyłączane w Ustawieniach → Diagnostyka.
// Crash zapisuje dziennik od razu, więc wyśle się przy następnym uruchomieniu.
const STATE_KEY = 'error-report-state';
export const REPORT_OFF_KEY = 'error-report-off';
const DELAY_MS = 8000;

let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;

async function flush(): Promise<void> {
  const user = auth.currentUser;
  if (busy || !user || __DEV__) return;
  if ((await AsyncStorage.getItem(REPORT_OFF_KEY)) === '1') return;
  busy = true;
  try {
    let st: ReportState = { sentT: 0, day: '', n: 0 };
    try { st = { ...st, ...JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? '{}') }; } catch { /* */ }
    // Pierwsze uruchomienie: nie wysyłaj historii sprzed tej wersji.
    if (!st.sentT) st.sentT = Date.now() - 24 * 3600 * 1000;
    const { send, next } = pickReports(useErrorLog.getState().entries, st, todayISO());
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify(next));
    const col = collection(db, 'errorReports');
    const meta = {
      uid: user.uid,
      platform: Platform.OS,
      version: Constants.expoConfig?.version ?? '?',
      build: process.env.EXPO_PUBLIC_BUILD_NUMBER ?? 'dev',
      commit: process.env.EXPO_PUBLIC_BUILD_COMMIT ?? 'dev',
    };
    // Zapisy czekają w kliencie Firestore, gdy sieć wyłączona (appka w tle) — nie blokujemy na nich.
    send.forEach((e) => {
      addDoc(col, { ...meta, t: e.t, where: String(e.where ?? '').slice(0, 200), msg: String(e.msg ?? '').slice(0, 2000), stack: (e.stack ?? '').slice(0, 2000), n: e.n ?? 1, _s: serverTimestamp() })
        .catch(() => {});
    });
  } finally {
    busy = false;
  }
}

function schedule() {
  if (timer) return;
  timer = setTimeout(() => { timer = null; flush().catch(() => {}); }, DELAY_MS);
}

let installed = false;
export function installErrorReports(): void {
  if (installed || Platform.OS === 'web' && __DEV__) return;
  installed = true;
  useErrorLog.subscribe(schedule);
  schedule(); // zaległe z poprzedniego uruchomienia (np. crash)
}

export async function setErrorReports(on: boolean): Promise<void> {
  if (on) {
    // Błędów z czasu, gdy raporty były wyłączone, nie wysyłamy (2026-12-27).
    let st: Partial<ReportState> = {};
    try { st = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? '{}'); } catch { /* */ }
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ day: '', n: 0, ...st, sentT: Date.now() }));
    await AsyncStorage.removeItem(REPORT_OFF_KEY);
  }
  else await AsyncStorage.setItem(REPORT_OFF_KEY, '1');
}
