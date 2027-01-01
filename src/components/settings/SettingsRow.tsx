import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronRight, ShieldCheck, Clock } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import Toggle from '@/components/design/Toggle';
import { haptic } from '@/utils/haptics';
import type { SettingsItem } from './settingsSections';

// Jeden wiersz ustawień (wydzielony z app/settings.tsx 2026-12-06 przy szlifie "ustawienia niewygodne").
// Rodzaje (settingsSections.ts SettingsItem):
// - 'action'  → strzałka; `permission` = odznaka "Zgoda" (ekran systemowy),
// - 'value'   → sama wartość po prawej, bez akcji,
// - 'switch'  → Toggle; cały wiersz też przełącza; `time` = pigułka z godziną (stuknięcie →
//               handlers[`${key}-time`]) zamiast osobnego wiersza "Godzina…",
// - 'choice'  → pigułki opcji pod etykietą, wybór jednym stuknięciem (choices[key](opt)),
// `tier: 'sub'` → wcięty, mniejszy wiersz pod rodzicem.
export default function SettingsRow({ item, isLast, onPress, onChoose }: {
  item: SettingsItem;
  isLast: boolean;
  onPress: (key: string) => void;
  onChoose: (key: string, opt: string) => void;
}) {
  const s = makeS();
  const Icon = item.icon;
  const sub = item.tier === 'sub';
  const isPermission = item.kind === 'action' && !!item.permission && !item.granted; // zgoda już dana = zwykły wiersz
  const choice = item.kind === 'choice';

  const head = (
    <>
      <View style={[s.icon, sub && s.iconSub, isPermission && s.iconPermission]}>
        <Icon size={sub ? 14 : 16} color={isPermission ? colors.accent.blue : colors.text.secondary} />
      </View>
      <View style={s.textCol}>
        <View style={s.labelRow}>
          <Text style={[s.label, sub && s.labelSub]} numberOfLines={2}>{item.label}</Text>
        </View>
        {!!item.description && <Text style={[s.desc, sub && s.descSub]} numberOfLines={item.kind === 'value' && !item.value ? undefined : 3}>{item.description}</Text>}
        {isPermission && (
          <View style={s.badge}>
            <ShieldCheck size={10} color={colors.accent.blue} />
            <Text style={s.badgeLabel}>Zgoda</Text>
          </View>
        )}
      </View>
      {item.kind === 'value' && !!item.value && <Text style={s.value} numberOfLines={1}>{item.value}</Text>}
      {item.kind === 'switch' && item.time && (
        <TouchableOpacity style={s.time} onPress={() => { haptic.tap(); onPress(`${item.key}-time`); }} hitSlop={6} accessibilityLabel={`${item.label}: godzina ${item.time} — zmień`}>
          <Clock size={12} color={colors.text.secondary} />
          <Text style={s.timeTxt}>{item.time}</Text>
        </TouchableOpacity>
      )}
      {/* Stuknięcie obsługuje cały wiersz — Toggle bez dotyku, inaczej oba odpalały i stan wracał (2026-12-12). */}
      {item.kind === 'switch' && <View pointerEvents="none"><Toggle value={item.value} onValueChange={() => {}} /></View>}
      {item.kind === 'action' && <ChevronRight size={15} color={colors.text.muted} />}
    </>
  );

  const rowStyle = [s.item, sub && s.itemSub, !isLast && s.divider];
  if (item.kind === 'value' && !item.tappable) return <View style={rowStyle}>{head}</View>;
  if (choice) {
    return (
      <View style={[rowStyle, s.choiceRow]}>
        <View style={s.choiceHead}>{head}</View>
        <View style={[s.opts, sub && s.optsSub]}>
          {item.options.map((o) => {
            const on = o.key === item.value;
            return (
              <TouchableOpacity key={o.key} style={[s.opt, on && s.optOn]} onPress={() => onChoose(item.key, o.key)} activeOpacity={0.8} hitSlop={{ top: 4, bottom: 4 }}
                accessibilityLabel={`${item.label}: ${o.label}`} accessibilityState={{ selected: on }}>
                <Text style={[s.optTxt, on && s.optTxtOn]}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }
  return (
    <TouchableOpacity
      style={rowStyle}
      onPress={() => { if (item.kind === 'switch') haptic.toggle(!item.value); else haptic.tap(); onPress(item.key); }}
      activeOpacity={0.7}
      accessibilityRole={item.kind === 'switch' ? 'switch' : 'button'}
      accessibilityState={item.kind === 'switch' ? { checked: item.value } : undefined}
    >
      {head}
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[3], paddingVertical: spacing[3] },
  itemSub: { paddingLeft: spacing[3] + spacing[5], paddingVertical: spacing[2] },
  divider: { borderBottomWidth: 1, borderBottomColor: c.border.subtle },
  icon: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in2 },
  iconSub: { width: 24, height: 24 },
  iconPermission: { backgroundColor: `${c.accent.blue}1A`, borderWidth: 1, borderColor: `${c.accent.blue}55` },
  textCol: { flex: 1, gap: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flexShrink: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  labelSub: { fontSize: 13 },
  desc: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  descSub: { fontSize: 12 },
  badge: { flexDirection: 'row', alignSelf: 'flex-start', marginTop: 3, alignItems: 'center', gap: 3, backgroundColor: `${c.accent.blue}1A`, borderRadius: radius.full, paddingHorizontal: 6, paddingVertical: 2 },
  badgeLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.blue },
  value: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, maxWidth: 160 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  timeTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  choiceRow: { flexDirection: 'column', alignItems: 'stretch', gap: spacing[2] },
  choiceHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 32 + spacing[3] },
  optsSub: { paddingLeft: 24 + spacing[3] },
  opt: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  optOn: { backgroundColor: c.text.bright },
  optTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  optTxtOn: { color: c.bg.primary },
}));
