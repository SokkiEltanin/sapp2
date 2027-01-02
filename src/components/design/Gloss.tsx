import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SKIN } from '@/theme/mode';
import { SKIN_TONES } from '@/theme/skins';

/** Błyszczące szkło dla elementu, który w zwykłych motywach jest biały (najbliższy event, aktywna zakładka), 2027-01-02.
 *  Kładziony jako pierwsze dziecko; poza motywem dodatkowym nic nie rysuje. Rodzic ma wtedy tło z `C.hot`. */
export default function Gloss({ radius }: { radius: number }) {
  if (!SKIN) return null;
  const r = { borderRadius: radius }, hot = SKIN_TONES[SKIN].hot;
  if (hot) return (
    <View style={[StyleSheet.absoluteFill, r, s.clip]} pointerEvents="none">
      <LinearGradient colors={hot} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']} style={s.sheen} />
      <View style={[StyleSheet.absoluteFill, r, s.rimCute]} />
    </View>
  );
  return (
    <View style={[StyleSheet.absoluteFill, r, s.clip]} pointerEvents="none">
      <LinearGradient colors={['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.13)']} locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* odblask od góry, ucięty w połowie jak na szkle */}
      <LinearGradient colors={['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.03)']} style={s.sheen} />
      <View style={[StyleSheet.absoluteFill, r, s.rim]} />
    </View>
  );
}

const s = StyleSheet.create({
  clip: { overflow: 'hidden' },
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '46%' },
  rimCute: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)' },
  rim: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)', borderTopColor: 'rgba(255,255,255,0.42)' },
});
