import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CloudUpload, Check, AlertTriangle } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { collectEntries, fetchBackupMeta, type BackupMeta } from '@/services/cloudBackup';
import { BACKUP_PARTS, partCounts, otherKeys } from '@/utils/backupSnapshot';
import { backupErrorText } from '@/components/settings/settingsSections';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// "Co jest w kopii" (2026-11-29, user: "sprawdźmy, czy wszystkie dane, które zbieramy, faktycznie zapisują się
// w kopii — teraz nie wiem"). Ustawienia → Dane. Każda część danych (utils/backupSnapshot.ts BACKUP_PARTS): ile jest
// teraz w telefonie i ile w ostatniej kopii w chmurze. Kopia sprzed tej wersji nie ma liczb części → "zrób kopię".
// Niżej: czego kopia świadomie nie zawiera.

const fmt = (iso: string) => new Date(iso).toLocaleString(DATE_LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const n = (v: number | undefined) => (v == null || v < 0 ? '—' : v.toLocaleString('pl-PL'));

export default function BackupContentsSheet({ visible, onClose, onBackupNow, busy, lastAt }: {
  visible: boolean; onClose: () => void; onBackupNow: () => void; busy: boolean; lastAt: string | null;
}) {
  const s = makeS();
  const [now, setNow] = useState<Record<string, number> | null>(null);
  const [other, setOther] = useState<string[]>([]);
  const [meta, setMeta] = useState<BackupMeta | null | undefined>(undefined);
  const [cloudErr, setCloudErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    collectEntries().then((e) => { if (alive) { setNow(partCounts(e)); setOther(otherKeys(e)); } }).catch(() => {});
    setCloudErr(null);
    fetchBackupMeta().then((m) => { if (alive) setMeta(m); }).catch((e) => { if (alive) { setMeta(null); setCloudErr(backupErrorText(e)); } });
    return () => { alive = false; };
  }, [visible, lastAt]);

  const cloud = meta?.summary?.parts;
  // Wszystkie części, także puste ("—" = jeszcze nic nie zapisano) — pełna lista tego, co kopia obejmuje.
  const rows = BACKUP_PARTS.map((p) => ({ id: p.id, label: p.label, now: now?.[p.id], cloud: cloud?.[p.id] }));
  // Brakuje w kopii: część ma dane teraz, a kopia (z liczbami części) nie ma jej wcale.
  const missing = cloud ? rows.filter((r) => (r.now ?? 0) > 0 && (r.cloud ?? -1) < 0) : [];

  return (
    <AppBottomSheet visible={visible} onClose={onClose}>
      <Text style={s.title}>Co jest w kopii</Text>
      <Text style={s.sub}>
        {meta ? `Ostatnia kopia w chmurze: ${fmt(meta.createdAt)} · ${Math.round(meta.chars / 1024)} KB`
          : meta === null ? (cloudErr ? `Nie udało się sprawdzić chmury: ${cloudErr}` : 'Brak kopii w chmurze.') : 'Sprawdzam chmurę…'}
      </Text>
      {meta && !cloud && <Text style={[s.sub, { color: colors.accent.orange }]}>Ta kopia jest ze starszej wersji (bez liczb części) — zrób kopię teraz, żeby porównać.</Text>}
      {missing.length > 0 && (
        <View style={s.warn}>
          <AlertTriangle size={13} color={colors.accent.red} />
          <Text style={s.warnTxt}>Brak w kopii: {missing.map((m) => m.label).join(', ')}. Zrób kopię teraz.</Text>
        </View>
      )}

      <View style={s.headRow}>
        <Text style={[s.hCell, { flex: 1 }]}>Dane</Text>
        <Text style={s.hNum}>teraz</Text>
        <Text style={s.hNum}>w kopii</Text>
      </View>
      {now == null ? <ActivityIndicator color={colors.text.muted} style={{ marginTop: spacing[3] }} /> : rows.map((r) => {
        const ok = cloud && (r.cloud ?? -1) >= 0;
        const behind = ok && (r.now ?? 0) > (r.cloud ?? 0);
        return (
          <View key={r.id} style={s.row}>
            <View style={s.mark}>{ok ? <Check size={12} color={behind ? colors.text.muted : colors.accent.green} /> : null}</View>
            <Text style={s.label} numberOfLines={2}>{r.label}</Text>
            <Text style={s.num}>{n(r.now)}</Text>
            <Text style={[s.num, behind && { color: colors.text.muted }]}>{cloud ? n(r.cloud) : '—'}</Text>
          </View>
        );
      })}
      {now && (
        <View style={s.row}>
          <View style={s.mark} />
          <Text style={s.label}>Ustawienia appki (przypomnienia, wygląd, widgety…)</Text>
          <Text style={s.num}>{n(now.settings)}</Text>
          <Text style={s.num}>{cloud ? n(cloud.settings) : '—'}</Text>
        </View>
      )}
      {other.length > 0 && <Text style={s.note}>Też w kopii (inne): {other.join(', ')}</Text>}
      <Text style={s.note}>„Teraz” większe niż „w kopii” = dane dopisane po ostatniej kopii; wejdą w następną (automat co 6 h).</Text>

      <TouchableOpacity style={[s.btn, busy && { opacity: 0.5 }]} disabled={busy} onPress={() => { haptic.tap(); onBackupNow(); }} accessibilityLabel="Zrób kopię teraz">
        {busy ? <ActivityIndicator color={colors.bg.primary} /> : <CloudUpload size={15} color={colors.bg.primary} />}
        <Text style={s.btnTxt}>{busy ? 'Wysyłam…' : 'Zrób kopię teraz'}</Text>
      </TouchableOpacity>

      <Text style={s.h}>Czego kopia nie zawiera (celowo)</Text>
      <Text style={s.note}>Logowanie (po przywróceniu zaloguj się ponownie), token Kalendarza Google (wygasa po godzinie), stan synchronizacji urządzeń (zaczyna od nowa), ikony appek i pliki widgetów (odtwarzają się same). Dane z zegarka i Health Connect są w „Sen, kroki, waga” — za 30 ostatnich dni; starsze zostają w Health Connect.</Text>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 4 },
  warn: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: spacing[2], padding: spacing[2], borderRadius: radius.md, backgroundColor: 'rgba(239,68,68,0.12)' },
  warnTxt: { flex: 1, fontSize: 12, lineHeight: 16, fontFamily: 'Inter_700Bold', color: c.accent.red },
  headRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing[3], paddingLeft: 20, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: c.ui.in2 },
  hCell: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  hNum: { width: 64, textAlign: 'right', fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.ui.in2 },
  mark: { width: 20 },
  label: { flex: 1, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  num: { width: 64, textAlign: 'right', fontSize: 12.5, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  note: { fontSize: 11, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  h: { fontSize: 10.5, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[4] },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[3], paddingVertical: spacing[3], borderRadius: radius.md, backgroundColor: c.text.bright },
  btnTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
