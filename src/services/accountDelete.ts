import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, deleteDoc, doc, getDocs, writeBatch } from 'firebase/firestore';
import { deleteUser } from 'firebase/auth';
import { auth, db } from '@/firebase';
import { blockCloudSync, syncCollectionNames } from './cloudSync';
import { signInWithGoogle, signOutGoogle } from './googleAuth';
import { restartApp, wipeLocalFiles } from './dataOwner';
import { freezeStores } from './safeStorage';
import { bigClear } from '@/services/webBigStore';

// Usuwanie konta (2026-12-13, NEXT_STEPS pkt 9 — RODO). Kolejność: ponowne logowanie Google (Firebase wymaga
// świeżego logowania do usunięcia konta, a dane chcemy kasować dopiero, gdy wiadomo, że konto też zniknie) →
// zatrzymanie synchronizacji → wszystkie kolekcje users/{uid}/… → konto Firebase → pamięć telefonu → restart.
// Firestore z klienta nie wylistuje podkolekcji, więc lista jest jawna: synchronizacja + stare kolekcje serwisów.
// Nowa kolekcja pod users/{uid} = dopisz ją tutaj (albo do bindings w cloudSync, wtedy wejdzie sama).
const LEGACY = ['events', 'tasks', 'expenses', 'backup'];

export function accountCollections(): string[] {
  return [...new Set([...syncCollectionNames(), ...LEGACY])];
}

async function wipeCollection(uid: string, name: string): Promise<number> {
  const snap = await getDocs(collection(db, 'users', uid, name));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  return snap.size;
}

export async function deleteAccount(onStep: (msg: string) => void): Promise<void> {
  const before = auth.currentUser;
  if (!before) throw new Error('Nie jesteś zalogowany');
  onStep('Potwierdź konto Google…');
  blockCloudSync(true); // okno Google chowa appkę, a powrót włączał synchronizację w środku kasowania
  try {
    await wipeAccount(before.uid, onStep);
  } catch (e) {
    blockCloudSync(false);
    throw e;
  }
}

async function wipeAccount(uid: string, onStep: (msg: string) => void): Promise<void> {
  const user = await signInWithGoogle();
  if (user.uid !== uid) throw new Error('To inne konto Google niż zalogowane — nic nie usunięto');
  let n = 0;
  for (const name of accountCollections()) {
    onStep(`Usuwam dane z chmury… (${n})`);
    n += await wipeCollection(user.uid, name);
  }
  await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
  onStep('Usuwam konto…');
  await deleteUser(user);
  await signOutGoogle().catch(() => {});
  onStep('Czyszczę telefon…');
  freezeStores(true); // store'y w pamięci nie wpiszą danych z powrotem przed restartem
  await AsyncStorage.clear();
  await bigClear().catch(() => {});
  await wipeLocalFiles();
  await restartApp();
}
