import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { CalendarEvent } from '@/types/calendar';
import { calendarConnected, configureGoogle } from './googleAuth';
import { canSplit, endBefore, followingBody, hasCount, isFirst, type GMaster } from '@/utils/seriesSplit';
import { seriesPatch, seriesTimeMoved, mapEvent, localTz, buildEventBody, type GCalEvent, type EventInput } from '@/utils/googleCalendarMap';
import { netFetch } from '@/utils/netFetch';

// Port z sapp (src/services/googleCalendarService.ts), logika 1:1 — JEDNA świadoma
// różnica: sapp importuje `GoogleSignin` STATYCZNIE na górze pliku, co jest u NAS
// zabronione (zasada z app/_layout.tsx: natywny moduł, którego nie ma w Expo Go —
// statyczny import na poziomie modułu wywaliłby appkę, jeśli cokolwiek, co importuje
// ten serwis, zdąży się zamontować tam). Tu więc DYNAMICZNIE, w jedynym miejscu
// gdzie jest potrzebny (`refreshToken`).
const TOKEN_KEY = 'gcal_access_token';

const BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

function realId(appId: string): string {
  return appId.startsWith('gcal-') ? appId.slice(5) : appId;
}

async function doFetch(token: string, params: URLSearchParams): Promise<Response> {
  return netFetch(`${BASE}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
}

async function apiFetch(token: string, path: string, method: string, body?: object): Promise<Response> {
  return netFetch(path ? `${BASE}/${path}` : BASE, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

/** `foreign` = serii nie da się podzielić (cudza, nietypowa), `rule` = nowy dzień nie pasuje do reguły powtarzania. */
export type SplitResult = 'ok' | 'fail' | 'foreign' | 'rule';

export const googleCalendarService = {
  async storeToken(token: string): Promise<void> {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  },

  async getStoredToken(): Promise<string | null> {
    return AsyncStorage.getItem(TOKEN_KEY);
  },

  async clearToken(): Promise<void> {
    await AsyncStorage.removeItem(TOKEN_KEY);
  },

  /** `stale` = token odrzucony (401): Google trzyma go w pamięci podręcznej i oddałby ten sam. */
  async refreshToken(stale?: string): Promise<string | null> {
    // Komputer: brak logowania Google z Androida — kalendarz przychodzi z telefonu.
    if (Platform.OS === 'web') return null;
    try {
      // Bez połączonego kalendarza (osobna zgoda, services/googleAuth.ts) nie ma po co pytać — API dałoby 403.
      if (!(await calendarConnected())) return null;
      await configureGoogle();
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
      if (stale) { await this.clearToken(); await GoogleSignin.clearCachedAccessToken(stale).catch(() => {}); }
      const tokens = await GoogleSignin.getTokens();
      await AsyncStorage.setItem(TOKEN_KEY, tokens.accessToken);
      return tokens.accessToken;
    } catch {
      return null;
    }
  },

  async getToken(): Promise<string | null> {
    let token = await this.getStoredToken();
    if (!token) token = await this.refreshToken();
    return token;
  },

  async createEvent(opts: {
    title: string;
    description?: string;
    date: string;       // YYYY-MM-DD
    startTime?: string; // HH:mm
    endTime?: string;   // HH:mm
    allDay?: boolean;
  }): Promise<string | null> {
    let token = await this.getToken();
    if (!token) return null;

    const isAllDay = opts.allDay || !opts.startTime;
    const tz = localTz();
    const body: Record<string, any> = {
      summary: opts.title,
      description: opts.description ?? '',
    };

    if (isAllDay) {
      const nextDay = new Date(opts.date + 'T00:00:00');
      nextDay.setDate(nextDay.getDate() + 1);
      body.start = { date: opts.date };
      body.end = { date: `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}` }; // LOCAL (toISOString=UTC → off by a day)
    } else {
      body.start = { dateTime: `${opts.date}T${opts.startTime}:00`, timeZone: tz };
      body.end = { dateTime: `${opts.date}T${opts.endTime || opts.startTime}:00`, timeZone: tz };
    }

    let resp = await netFetch(BASE, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (resp.status === 401) {
      const fresh = await this.refreshToken(token);
      if (!fresh) return null;
      resp = await netFetch(BASE, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fresh}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }

    if (!resp.ok) return null;
    const data = await resp.json();
    return data.id ?? null;
  },

  async updateEvent(appId: string, updates: {
    title?: string;
    description?: string;
    date?: string;       // YYYY-MM-DD
    startTime?: string;  // HH:mm or ''
    endTime?: string;    // HH:mm or ''
    allDay?: boolean;
  }): Promise<boolean> {
    let token = await this.getToken();
    if (!token) return false;

    const id = realId(appId);
    const isAllDay = updates.allDay || !updates.startTime;
    const body: Record<string, any> = {};

    if (updates.title !== undefined) body.summary = updates.title;
    if (updates.description !== undefined) body.description = updates.description ?? '';

    if (updates.date) {
      if (isAllDay) {
        const nextDay = new Date(updates.date + 'T00:00:00');
        nextDay.setDate(nextDay.getDate() + 1);
        body.start = { date: updates.date };
        body.end = { date: `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}` }; // LOCAL (toISOString=UTC → off by a day)
      } else {
        const tz = localTz();
        body.start = { dateTime: `${updates.date}T${updates.startTime}:00`, timeZone: tz };
        body.end = { dateTime: `${updates.date}T${updates.endTime || updates.startTime}:00`, timeZone: tz };
      }
    }

    let resp = await apiFetch(token, id, 'PATCH', body);
    if (resp.status === 401) {
      const fresh = await this.refreshToken(token);
      if (!fresh) return false;
      resp = await apiFetch(fresh, id, 'PATCH', body);
    }
    return resp.ok;
  },

  // Formularz wydarzenia (2026-11-15): pełny zapis (tytuł, opis, początek/koniec, wiele
  // dni, kolor) — treść z utils/googleCalendarMap.ts buildEventBody. Zwraca id Google
  // (nowe) / true (zmiana) albo null/false przy błędzie (brak tokenu, sieć).
  async saveEvent(input: EventInput, appId?: string): Promise<string | null> {
    let token = await this.getToken();
    if (!token) return null;
    const body = buildEventBody(input, undefined, !!appId);
    const send = (t: string) => (appId
      ? apiFetch(t, realId(appId), 'PATCH', body)
      : netFetch(BASE, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    let resp = await send(token);
    if (resp.status === 401) {
      const fresh = await this.refreshToken(token);
      if (!fresh) return null;
      resp = await send(fresh);
    }
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => ({}));
    return data.id ?? (appId ? realId(appId) : null);
  },

  /** Zapytanie z odświeżeniem tokenu przy 401. null = brak dostępu. */
  async call(path: string, method: string, body?: object): Promise<Response | null> {
    const token = await this.getToken();
    if (!token) return null;
    const resp = await apiFetch(token, path, method, body);
    if (resp.status !== 401) return resp;
    const fresh = await this.refreshToken(token);
    return fresh ? apiFetch(fresh, path, method, body) : null;
  },

  /** Cała seria powtarzającego się wydarzenia (utils/googleCalendarMap.ts seriesPatch). Usunięcie serii = deleteEvent(seriesId). */
  async saveSeries(before: CalendarEvent, input: EventInput): Promise<boolean> {
    const id = before.seriesId;
    if (!id) return false;
    let start: string | undefined, rules: string[] | undefined;
    if (seriesTimeMoved(before, input)) {
      const m = await this.call(id, 'GET');
      const g = m?.ok ? ((await m.json()) as GMaster) : null;
      start = g?.start?.dateTime; rules = g?.recurrence;
      if (!start) return false;
    }
    const body = seriesPatch(before, input, start, undefined, rules);
    return !Object.keys(body).length || !!(await this.call(id, 'PATCH', body))?.ok;
  },

  /** Dane do podziału serii: cała seria i miejsce tego wydarzenia w regule. */
  async loadSplit(before: CalendarEvent): Promise<{ m: GMaster; original: GMaster['start'] } | SplitResult> {
    const [a, b] = await Promise.all([this.call(before.seriesId!, 'GET'), this.call(realId(before.id), 'GET')]);
    if (!a?.ok || !b?.ok) return 'fail';
    const m = (await a.json()) as GMaster, one = (await b.json()) as GMaster;
    const original = one.originalStartTime as GMaster['start'] | undefined;
    if (!original) return 'fail';
    return canSplit(m) ? { m, original } : 'foreign';
  },

  /** „To i następne” (utils/seriesSplit.ts): najpierw nowa seria, potem koniec starej; gdy to drugie padnie, nowa znika. */
  async saveFollowing(before: CalendarEvent, input: EventInput): Promise<SplitResult> {
    const x = await this.loadSplit(before);
    if (typeof x === 'string') return x;
    const { m, original } = x, id = before.seriesId!;
    let past = 0;
    if (hasCount(m) && !isFirst(m, original)) {
      const at = original.dateTime ?? `${original.date}T00:00:00Z`;
      const q = new URLSearchParams({ showDeleted: 'true', maxResults: '2500', timeMax: new Date(new Date(at).getTime() + 86400000).toISOString(), fields: 'items(originalStartTime)' });
      const list = await this.call(`${id}/instances?${q}`, 'GET');
      if (!list?.ok) return 'fail';
      const ms = (w?: GMaster['start']) => new Date(w?.dateTime ?? `${w?.date}T00:00:00Z`).getTime();
      past = (((await list.json()).items ?? []) as GMaster[]).filter((e) => ms(e.originalStartTime as GMaster['start']) < ms(original)).length;
    }
    const body = followingBody(before, input, m, original, past);
    if (!body) return 'rule';
    if (isFirst(m, original)) return (await this.call(id, 'PATCH', body))?.ok ? 'ok' : 'fail'; // pierwsze = cała seria
    const made = await this.call('', 'POST', body);
    if (!made?.ok) return 'fail';
    const cut = await this.call(id, 'PATCH', { recurrence: endBefore(m, original) }).catch(() => null);
    if (cut?.ok) return 'ok';
    const newId = (await made.json().catch(() => ({}))).id;
    if (newId) await this.call(newId, 'DELETE').catch(() => null);
    return 'fail';
  },

  async deleteFollowing(before: CalendarEvent): Promise<SplitResult> {
    const x = await this.loadSplit(before);
    if (typeof x === 'string') return x;
    if (isFirst(x.m, x.original)) return (await this.deleteEvent(before.seriesId!)) ? 'ok' : 'fail';
    return (await this.call(before.seriesId!, 'PATCH', { recurrence: endBefore(x.m, x.original) }))?.ok ? 'ok' : 'fail';
  },

  async deleteEvent(appId: string): Promise<boolean> {
    let token = await this.getToken();
    if (!token) return false;

    const id = realId(appId);
    let resp = await apiFetch(token, id, 'DELETE');
    if (resp.status === 401) {
      const fresh = await this.refreshToken(token);
      if (!fresh) return false;
      resp = await apiFetch(fresh, id, 'DELETE');
    }
    return resp.ok || resp.status === 404 || resp.status === 410; // już skasowane w Google = też gotowe
  },

  // Domyślnie ~2 lata wstecz + 1 rok w przód, z paginacją (identycznie jak w sapp —
  // user tam złapał bug "nie ładują mi się eventy z grudnia" przy węższym oknie:
  // `timeMax` obcinał eventy server-side, Google API ich wtedy wogóle nie wraca —
  // nie bug cache'u/UI, samo okno pobierania było za wąskie).
  // Błąd (sieć, token) = wyjątek, nie pusta lista (2026-12-26): pusta kasowała kalendarz z ekranów, zegarka i Pracy.
  // [] tylko, gdy kalendarz Google nie jest połączony.
  async fetchEvents(daysBack = 730, daysForward = 365): Promise<CalendarEvent[]> {
    let token = await this.getStoredToken();
    if (!token) {
      token = await this.refreshToken();
      if (!token) {
        if (await calendarConnected()) throw new Error('kalendarz Google: brak dostępu');
        return [];
      }
    }

    const past = new Date(); past.setDate(past.getDate() - daysBack);
    const future = new Date(); future.setDate(future.getDate() + daysForward);

    const out: CalendarEvent[] = [];
    let pageToken: string | undefined;
    let guard = 0; // safety: never loop more than ~10 pages (25k events)
    do {
      const params = new URLSearchParams({
        timeMin: past.toISOString(),
        timeMax: future.toISOString(),
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '2500',
        maxAttendees: '1', // tylko moja odpowiedź na zaproszenie, bez listy gości
      });
      if (pageToken) params.set('pageToken', pageToken);

      let resp = await doFetch(token, params);
      if (resp.status === 401) {
        const fresh = await this.refreshToken(token);
        if (!fresh) { await this.clearToken(); throw new Error('kalendarz Google: dostęp wygasł'); }
        token = fresh;
        resp = await doFetch(fresh, params);
      }
      if (!resp.ok) throw new Error(`kalendarz Google: ${resp.status}`);

      const data = await resp.json();
      for (const e of ((data.items ?? []) as GCalEvent[])) {
        if (e.status !== 'cancelled') out.push(mapEvent(e));
      }
      pageToken = data.nextPageToken;
    } while (pageToken && ++guard < 10);

    return out;
  },
};
