// Powiadomienia po angielsku (2026-12-16): tekst powiadomień nie idzie przez <Text>, więc przy języku angielskim
// metody notifee tłumaczą tytuł, treść, przyciski i nazwy kanałów. Serwisy importują notifee dynamicznie — to ta
// sama instancja modułu, więc wystarczy podmiana raz (src/i18n/index.ts).
export function patchNotifee(tr: (s: string) => string): void {
  let notifee: any;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    notifee = require('@notifee/react-native').default;
  } catch {
    return;
  }
  if (!notifee || notifee.__i18n) return;
  notifee.__i18n = true;
  const t = (s: unknown) => (typeof s === 'string' ? s.split('\n').map(tr).join('\n') : s); // lista opłat: każda linia osobno
  const trN = (n: any) => {
    if (!n || typeof n !== 'object') return n;
    const out = { ...n, title: t(n.title), body: t(n.body) };
    if (n.android?.actions) out.android = { ...n.android, actions: n.android.actions.map((a: any) => ({ ...a, title: t(a.title) })) };
    if (typeof n.android?.style?.text === 'string') out.android = { ...out.android, style: { ...n.android.style, text: t(n.android.style.text) } };
    return out;
  };
  for (const name of ['createTriggerNotification', 'displayNotification'] as const) {
    const orig = notifee[name]?.bind(notifee);
    if (orig) notifee[name] = (n: any, ...rest: any[]) => orig(trN(n), ...rest);
  }
  const ch = notifee.createChannel?.bind(notifee);
  if (ch) notifee.createChannel = (c: any) => ch({ ...c, name: t(c?.name), description: t(c?.description) });
}
