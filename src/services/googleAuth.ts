import { Platform } from 'react-native';
import { GoogleAuthProvider, browserPopupRedirectResolver, signInWithCredential, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '@/firebase';
import { silenceAfterSignOut } from './signedOut';

// Ten sam client ID co test Diagnostyki w app/settings.tsx — jedna stała, żeby obie
// strony nie mogły się rozjechać (wcześniej był ten sam string wklepany dwa razy).
export const GOOGLE_WEB_CLIENT_ID = '237061417548-pent1blbeebj8kov67f8f5focr98usgr.apps.googleusercontent.com';

// JEDYNE miejsce w appce, gdzie logowanie Google realnie ZALOGOWUJE do Firebase
// (`signInWithCredential`) — test w Ustawieniach/Diagnostyka (`testGoogleSignIn`)
// woła samo `GoogleSignin.signIn()` bez tego kroku, bo sprawdza TYLKO czy
// konfiguracja Google Cloud/Firebase Console jest dobra, nie loguje do appki.
// `@react-native-google-signin` importowany dynamicznie — natywny moduł, którego
// nie ma w Expo Go (patrz komentarz w app/_layout.tsx).
export async function signInWithGoogle() {
  // Wersja na komputer (2026-11-13, PWA): okienko Google z Firebase Auth zamiast
  // natywnego modułu — to samo konto, więc te same dane (synchronizacja).
  if (Platform.OS === 'web') {
    // Resolver okienka przeglądarki jawnie (2026-11-14): auth jest tworzony przez
    // initializeAuth (bez resolvera, wspólnie z Androidem) — bez niego popup rzucał
    // "auth/argument-error" na komputerze.
    const cred = await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
    return cred.user;
  }
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  // Samo logowanie zawsze bez kalendarza (też dla kogoś, kto miał go połączonego na innym koncie w tym telefonie).
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: true });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  // v16 przy anulowaniu wyboru konta nie rzuca, tylko zwraca type 'cancelled' (utils/loginError.ts → cisza).
  if (result.type !== 'success') throw new Error('cancelled');
  const idToken = result.data?.idToken;
  if (!idToken) throw new Error('Google nie zwrócił idToken');
  const credential = GoogleAuthProvider.credential(idToken);
  const userCred = await signInWithCredential(auth, credential);
  return userCred.user;
}

export async function signOutGoogle() {
  try {
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    await GoogleSignin.signOut();
  } catch {
    // Expo Go / moduł niedostępny — Firebase i tak wyloguje, to drugorzędne.
  }
  await firebaseSignOut(auth);
  await silenceAfterSignOut();
}

// ── Kalendarz Google osobno od logowania (2026-12-13) ──────────────────────────────────────────────────────
// Logowanie prosi tylko o imię i e-mail (zakresy niewrażliwe) — wtedy opublikowana appka loguje każdego bez
// weryfikacji Google i bez ekranu „niezweryfikowana aplikacja”. Dostęp do kalendarza (zakres wrażliwy) to
// osobny krok: onboarding → „Kalendarz Google”, pasek na ekranie Zadań, Ustawienia → Połączenia.
// Zgoda zapamiętana w `gcal-connected`; stare konta (zalogowane jeszcze z kalendarzem) = mają token → połączone.
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const CONNECTED_KEY = 'gcal-connected';
const LEGACY_TOKEN_KEY = 'gcal_access_token';

export async function calendarConnected(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const v = await AsyncStorage.getItem(CONNECTED_KEY);
  if (v != null) return v === '1';
  const legacy = (await AsyncStorage.getItem(LEGACY_TOKEN_KEY)) != null;
  if (legacy) await AsyncStorage.setItem(CONNECTED_KEY, '1');
  return legacy;
}

/** Konfiguracja natywnego Google Sign-In — z kalendarzem tylko, gdy user go połączył (token ma wtedy ten zakres). */
export async function configureGoogle(): Promise<void> {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  const cal = await calendarConnected();
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: true, ...(cal ? { scopes: [CALENDAR_SCOPE] } : {}) });
}

/** Prośba o dostęp do Kalendarza Google (ekran zgody Google). true = połączone. */
export async function connectGoogleCalendar(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: true });
  if (!GoogleSignin.getCurrentUser()) await GoogleSignin.signInSilently().catch(() => null);
  let res: any = null;
  if (GoogleSignin.getCurrentUser()) res = await GoogleSignin.addScopes({ scopes: [CALENDAR_SCOPE] });
  else {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: true, scopes: [CALENDAR_SCOPE] });
    res = await GoogleSignin.signIn();
  }
  const user = res?.data ?? res?.user ?? (res && 'scopes' in res ? res : null);
  const scopes: string[] = user?.scopes ?? GoogleSignin.getCurrentUser()?.scopes ?? [];
  const ok = scopes.includes(CALENDAR_SCOPE);
  if (ok) {
    await AsyncStorage.setItem(CONNECTED_KEY, '1');
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY); // nowy token (z kalendarzem) pobierze się sam
  }
  return ok;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  await AsyncStorage.multiRemove([LEGACY_TOKEN_KEY]);
  await AsyncStorage.setItem(CONNECTED_KEY, '0');
}
