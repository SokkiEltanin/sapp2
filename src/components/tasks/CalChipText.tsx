import { Text, StyleSheet } from 'react-native';
import FitText from '@/ui/FitText';
import { splitTag } from '@/ui/layout';
import { chipLines } from '@/utils/calChip';

// Tekst kafelka w kalendarzu (tydzień i miesiąc, 2026-12-26). Kolumna ma ~45 px, więc „[ABC] 06:30-14:30” kończyło
// się na „06:30…”, a długie słowa łamały się w środku („Wigili/a”). Zakres godzin = dwie linie, jedno długie słowo =
// jedna linia, ściskana do szerokości. `roomy` = w dniu jest miejsce na trzecią linię.
export default function CalChipText({ title, roomy }: { title: string; roomy: boolean }) {
  const { tag, title: rest } = splitTag(title);
  const lines = chipLines(rest || title, !tag || roomy);
  return (
    <>
      {tag ? <Text style={s.tag} numberOfLines={1}>{tag}</Text> : null}
      {lines.map((l, i) => {
        if (!/\s/.test(l)) return <FitText key={i} style={s.label} minimumFontScale={0.7}>{l}</FitText>;
        return <Text key={i} style={s.label} numberOfLines={tag && !roomy ? 1 : 2}>{l}</Text>;
      })}
    </>
  );
}

const s = StyleSheet.create({
  tag: { fontSize: 10, fontFamily: 'Inter_900Black', color: '#FFFFFF', lineHeight: 11, opacity: 0.85 },
  label: { fontSize: 10, fontFamily: 'Inter_700Bold', color: '#FFFFFF', lineHeight: 11 },
});
