// Grupowanie raportów błędów od wszystkich (Ustawienia → Diagnostyka → Raporty od wszystkich, 2026-12-16).
// Ten sam błąd z różnymi liczbami/identyfikatorami w treści = jedna grupa. Test: __tests__/reportGroups.test.ts.
export interface RemoteReport {
  uid: string; where: string; msg: string; stack?: string; n?: number;
  version?: string; build?: string; commit?: string; platform?: string; t: number;
}
export interface ReportGroup {
  key: string; where: string; msg: string; stack: string;
  count: number; users: number; builds: string[]; platforms: string[]; first: number; last: number;
}

/** Treść bez zmiennych części: liczby, identyfikatory, adresy → „#”. */
export function normalizeMsg(msg: string): string {
  return msg
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '#')
    .replace(/\d+([.,]\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export function groupReports(reports: RemoteReport[]): ReportGroup[] {
  const map = new Map<string, ReportGroup & { uids: Set<string>; b: Set<string>; p: Set<string> }>();
  for (const r of reports) {
    const key = `${r.where}|${normalizeMsg(r.msg ?? '')}`;
    let g = map.get(key);
    if (!g) {
      g = { key, where: r.where, msg: r.msg, stack: r.stack ?? '', count: 0, users: 0, builds: [], platforms: [], first: r.t, last: r.t, uids: new Set(), b: new Set(), p: new Set() };
      map.set(key, g);
    }
    g.count += r.n ?? 1;
    g.uids.add(r.uid);
    if (r.build) g.b.add(r.build);
    if (r.platform) g.p.add(r.platform);
    if (r.t > g.last) { g.last = r.t; g.msg = r.msg; if (r.stack) g.stack = r.stack; }
    if (r.t < g.first) g.first = r.t;
    if (!g.stack && r.stack) g.stack = r.stack;
  }
  return [...map.values()]
    .map(({ uids, b, p, ...g }) => ({
      ...g, users: uids.size,
      builds: [...b].sort((x, y) => (Number(y) || 0) - (Number(x) || 0)),
      platforms: [...p].sort(),
    }))
    .sort((a, b) => b.users - a.users || b.count - a.count || b.last - a.last);
}

const day = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Tekst do wklejenia w czat: grupy od najczęstszych, ze stosem (skróconym). */
export function formatReportGroups(groups: ReportGroup[], total: number, header: string): string {
  const lines = [`${header}`, `Raporty błędów: ${total} wpisów, ${groups.length} różnych błędów`, ''];
  groups.forEach((g, i) => {
    lines.push(`#${i + 1} [${g.where}] ×${g.count} · ${g.users} os. · build ${g.builds.slice(0, 4).join(', ') || '?'} · ${g.platforms.join('/')} · ${day(g.first)} – ${day(g.last)}`);
    lines.push(g.msg);
    if (g.stack) lines.push(g.stack.split('\n').slice(0, 8).join('\n'));
    lines.push('');
  });
  return lines.join('\n');
}
