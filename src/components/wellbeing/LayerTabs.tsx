import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { PersonStanding, HeartPulse, Dumbbell } from 'lucide-react-native';
import { themedStyles } from '@/theme';
import { layersOf, type ViewKey } from '@/utils/body3d';

// Skóra / Narządy / Mięśnie nad modelem ciała — formularz (PainSheet) i historia (WellbeingHistorySheet).
const LAYER_UI = [['Skóra', PersonStanding], ['Narządy', HeartPulse], ['Mięśnie', Dumbbell]] as const;

export default function LayerTabs({ view, figH, onPick }: { view: ViewKey; figH: number; onPick: (v: ViewKey) => void }) {
  const s = makeS();
  const layers = layersOf(view);
  if (!layers) return null;
  return (
    <View style={[s.fabs, { top: figH / 2 - 92 }]} accessibilityRole="tablist">
      {LAYER_UI.map(([l, Icon], i) => {
        const on = view === layers[i];
        return (
          <TouchableOpacity key={l} style={[s.fab, on && s.fabOn]} onPress={() => onPick(layers[i])} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l}>
            <Icon size={18} color={(on ? s.fabTxtOn.color : s.fabTxt.color) as string} />
            <Text style={[s.fabTxt, on && s.fabTxtOn]}>{l}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  fabs: { position: 'absolute', right: 0, gap: 8 },
  fab: { width: 58, alignItems: 'center', gap: 3, paddingVertical: 9, borderRadius: 14, backgroundColor: c.ui.in },
  fabOn: { backgroundColor: c.text.primary },
  fabTxt: { fontSize: 10, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  fabTxtOn: { color: c.bg.primary },
}));
