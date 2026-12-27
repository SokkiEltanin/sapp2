import { Platform } from 'react-native';

// Udostępnienie narysowanego SVG jako PNG (2026-12-27, karta miesiąca). Telefon: `toDataURL` z react-native-svg → plik w
// cache → systemowe „Udostępnij”. Komputer: SVG → <canvas> z dołączonymi czcionkami (obrazek SVG nie widzi czcionek
// strony), potem systemowe udostępnianie, a gdzie go nie ma — pobranie pliku.
const FONTS: [string, () => string][] = [
  /* eslint-disable @typescript-eslint/no-var-requires */
  ['Inter_600SemiBold', () => require('@expo-google-fonts/inter').Inter_600SemiBold],
  ['Inter_700Bold', () => require('@expo-google-fonts/inter').Inter_700Bold],
  ['Inter_900Black', () => require('@expo-google-fonts/inter').Inter_900Black],
];

const asDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); });

async function webPng(el: SVGSVGElement, w: number, h: number, scale: number): Promise<Blob> {
  const { Asset } = require('expo-asset');
  const css = (await Promise.all(FONTS.map(async ([name, mod]) => {
    try { return `@font-face{font-family:'${name}';src:url(${await asDataUrl(await (await fetch(Asset.fromModule(mod()).uri)).blob())})}`; } catch { return ''; }
  }))).join('');
  const svg = el.cloneNode(true) as SVGSVGElement;
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('width', String(w * scale)); svg.setAttribute('height', String(h * scale));
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = css;
  svg.insertBefore(style, svg.firstChild);
  const img = new window.Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`; });
  const cv = document.createElement('canvas');
  cv.width = w * scale; cv.height = h * scale;
  cv.getContext('2d')!.drawImage(img, 0, 0);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('toBlob'))), 'image/png'));
}

/** `ref` = <Svg ref>. Rzuca, gdy się nie udało; anulowanie okna udostępniania to nie błąd. */
export async function shareSvg(ref: any, o: { w: number; h: number; name: string; title: string }): Promise<void> {
  const scale = 3;
  if (Platform.OS === 'web') {
    const blob = await webPng(ref.elementRef.current, o.w, o.h, scale);
    const file = new File([blob], `${o.name}.png`, { type: 'image/png' });
    const nav = navigator as any;
    if (nav.maxTouchPoints > 0 && nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title: o.title }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const b64 = await new Promise<string>((ok, no) => {
    const t = setTimeout(() => no(new Error('toDataURL: brak odpowiedzi')), 6000);
    ref.toDataURL((x: string) => { clearTimeout(t); ok(x); }, { width: Math.round(o.w * scale), height: Math.round(o.h * scale) });
  });
  const FileSystem = require('expo-file-system/legacy');
  const uri = `${FileSystem.cacheDirectory}${o.name}.png`;
  await FileSystem.writeAsStringAsync(uri, b64.replace(/\s/g, ''), { encoding: FileSystem.EncodingType.Base64 });
  await require('expo-sharing').shareAsync(uri, { mimeType: 'image/png', dialogTitle: o.title });
}
