// Komunikat błędu logowania dla człowieka (2026-12-20, audyt UX). `null` = nic nie pokazuj (user sam anulował).
// Wcześniej: anulowanie wyboru konta dawało „Błąd logowania: Google nie zwrócił idToken” (google-signin v16 przy
// anulowaniu nie rzuca, tylko zwraca type 'cancelled'), a zamknięcie okienka na webie — surowy kod Firebase.
export function loginErrorText(e: unknown): string | null {
  const err = e as { code?: unknown; message?: unknown } | null;
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? e ?? '');
  const all = `${code} ${msg}`;
  const has = (...xs: string[]) => xs.some((x) => all.toLowerCase().includes(x.toLowerCase()));
  if (has('cancel', 'popup-closed-by-user', '12501', 'IN_PROGRESS')) return null;
  if (has('Native module', 'cannot be null', 'TurboModule')) return 'Logowanie Google wymaga builda APK — nie działa w Expo Go.';
  if (has('network') || code === '7') return 'Brak połączenia z internetem — sprawdź sieć i spróbuj jeszcze raz.';
  if (has('DEVELOPER_ERROR') || code === '10') return 'Ta wersja appki nie jest dopisana w Google — daj znać autorowi.';
  if (has('PLAY_SERVICES')) return 'Na tym telefonie brakuje Usług Google Play — logowanie Google nie zadziała.';
  if (has('popup-blocked')) return 'Przeglądarka zablokowała okienko logowania — zezwól na wyskakujące okna.';
  if (has('too-many-requests')) return 'Za dużo prób — odczekaj chwilę i spróbuj jeszcze raz.';
  if (has('user-disabled')) return 'To konto jest zablokowane.';
  return `Błąd logowania: ${msg || code}`;
}
