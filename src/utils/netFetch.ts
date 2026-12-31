/** fetch z limitem czasu (2026-12-31). Android sam limitu nie ma: gdy zasięg znika w trakcie, zapytanie wisi bez końca, a z nim
 *  blokada „trwa odświeżanie” (kalendarz Google nie odświeżał się aż do ubicia appki). Każde zapytanie do sieci idzie tędy. */
export async function netFetch(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
}
