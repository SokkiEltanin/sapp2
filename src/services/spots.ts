// Miejsca na ekranach, które potrafi podświetlić przewodnik (components/TourOverlay.tsx, treść: utils/tours.ts).
// Kafel dostaje `spot="id"`, zwykły widok `ref={spot('id')} collapsable={false}`.
export interface Box { x: number; y: number; w: number; h: number }
type Node = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;

const nodes = new Map<string, Node>();
const refs = new Map<string, (n: any) => void>();

/** Stały ref dla danego id (nowa funkcja przy każdym renderze odpinałaby i podpinała widok od nowa). */
export function spot(id: string): (n: any) => void {
  let r = refs.get(id);
  if (!r) { r = (n) => { if (n) nodes.set(id, n); else nodes.delete(id); }; refs.set(id, r); }
  return r;
}

/** Położenie w oknie; null = nie ma go teraz na ekranie (moduł wyłączony, kafel ukryty). */
export function measureSpot(id: string): Promise<Box | null> {
  const n = nodes.get(id);
  if (!n?.measureInWindow) return Promise.resolve(null);
  return new Promise((done) => {
    const t = setTimeout(() => done(null), 400);
    n.measureInWindow!((x, y, w, h) => { clearTimeout(t); done(w > 0 && h > 0 ? { x, y, w, h } : null); });
  });
}
