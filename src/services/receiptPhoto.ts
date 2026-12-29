import { NativeModules, Platform } from 'react-native';
import { joinPages } from '@/utils/receiptPhotoText';

// Paragon ze zdjęcia (2026-12-28): natywny moduł z plugins/withReceiptOcr.js. Czyta w telefonie, bez internetu; zdjęcie znika
// po odczycie. Stary APK, komputer i telefon 32-bitowy = brak modułu, przycisk się nie pokazuje.
export type ReceiptSource = 'camera' | 'gallery' | 'pdf';

const native = Platform.OS === 'android' ? (NativeModules.ReceiptOcr as {
  available(): boolean;
  pdf?(): boolean;
  pick(from: ReceiptSource): Promise<string | null>;
  pending(): Promise<string | null>;
  read(path: string): Promise<string>;
} | undefined) : undefined;

export const receiptPhotoAvailable = (() => { try { return !!native?.available?.(); } catch { return false; } })();
/** E-paragon w PDF (2026-12-29): starszy APK ma tylko zdjęcia. */
export const receiptPdfAvailable = receiptPhotoAvailable && (() => { try { return !!native?.pdf?.(); } catch { return false; } })();

/** Ścieżka zdjęcia; null = user się rozmyślił. */
export async function pickReceiptPhoto(from: ReceiptSource): Promise<string | null> {
  return native ? native.pick(from) : null;
}

/** Zdjęcie zrobione aparatem, gdy Android w międzyczasie zamknął appkę. */
export async function pendingReceiptPhoto(): Promise<string | null> {
  return receiptPhotoAvailable ? native!.pending().catch(() => null) : null;
}

/** Teksty paragonów ze zdjęcia albo PDF (zwykle jeden). Pusta lista = nic nie widać. Błąd ma w `message` powód: memory, timeout… */
export async function readReceiptPhoto(path: string): Promise<string[]> {
  if (!native) throw new Error('brak');
  const got = JSON.parse(await native.read(path)) as string[] | { pages: string[] };
  return Array.isArray(got) ? got : joinPages(got.pages);
}
