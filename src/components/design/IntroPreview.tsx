import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { SKIN } from '@/theme/mode';
import { introKind, type IntroPref } from '@/utils/introArt';
import BootIntro from './BootIntro';

/** Podgląd animacji startu nad Ustawieniami (osobne okno, bo arkusz sekcji też jest oknem). Zamyka się sam, „wstecz” od razu. */
export default function IntroPreview({ pref, onDone }: { pref: IntroPref; onDone: () => void }) {
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 450); return () => clearTimeout(t); }, []);
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onDone}>
      <BootIntro ready={go} forced={introKind(pref, SKIN)} onDone={onDone} />
    </Modal>
  );
}
