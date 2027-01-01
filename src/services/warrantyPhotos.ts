import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { pickReceiptPhoto, receiptPhotoAvailable } from './receiptPhoto';

// Zdjęcie paragonu do gwarancji (2027-01-01): TYLKO w tym telefonie, poza chmurą i kopią. Plik „<id wpisu>.<czas>.jpg”,
// bez zapisu w storze, więc drugi telefon nie udaje, że ma zdjęcie. Inne konto na telefonie: katalog kasuje dataOwner.
export const WARRANTY_DIR = 'warranty/';
const dir = () => `${FileSystem.documentDirectory}${WARRANTY_DIR}`;
export const warrantyPhotosAvailable = Platform.OS === 'android';
export const warrantyCameraAvailable = receiptPhotoAvailable;

const files = async (): Promise<string[]> => { try { return await FileSystem.readDirectoryAsync(dir()); } catch { return []; } };
const drop = (path: string) => FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});

export async function warrantyPhoto(id: string): Promise<string | null> {
  if (!warrantyPhotosAvailable) return null;
  const f = (await files()).filter((n) => n.startsWith(`${id}.`)).sort().pop();
  return f ? `${dir()}${f}` : null;
}

/** Nowe zdjęcie (jeszcze niezapisane przy wpisie); null = user się rozmyślił. */
export async function pickWarrantyPhoto(from: 'camera' | 'gallery'): Promise<string | null> {
  if (receiptPhotoAvailable) {
    const p = await pickReceiptPhoto(from);
    return p ? (p.startsWith('file://') ? p : `file://${p}`) : null;
  }
  const { getDocumentAsync } = await import('expo-document-picker');
  const r = await getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
  return r.canceled ? null : r.assets?.[0]?.uri ?? null;
}

/** `uri` null = usuń zdjęcie. Nowe najpierw się zapisuje, dopiero potem znika stare. */
export async function saveWarrantyPhoto(id: string, uri: string | null): Promise<void> {
  if (!warrantyPhotosAvailable) return;
  const old = (await files()).filter((n) => n.startsWith(`${id}.`));
  if (uri) {
    await FileSystem.makeDirectoryAsync(dir(), { intermediates: true }).catch(() => {});
    await FileSystem.copyAsync({ from: uri, to: `${dir()}${id}.${Date.now()}.jpg` });
    await drop(uri);
  }
  await Promise.all(old.map((n) => drop(`${dir()}${n}`)));
}

/** Zdjęcia po wpisach usuniętych ponad miesiąc temu. Pusta lista może znaczyć „jeszcze niewczytana”, więc wtedy nic nie ruszamy. */
export async function tidyWarrantyPhotos(ids: string[]): Promise<void> {
  if (!warrantyPhotosAvailable || !ids.length) return;
  for (const n of await files()) {
    if (ids.some((id) => n.startsWith(`${id}.`))) continue;
    const info = await FileSystem.getInfoAsync(`${dir()}${n}`).catch(() => null);
    if (info?.exists && info.modificationTime && Date.now() / 1000 - info.modificationTime > 30 * 86400) await drop(`${dir()}${n}`);
  }
}
