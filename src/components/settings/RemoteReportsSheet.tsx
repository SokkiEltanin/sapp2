import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, RefreshCw } from 'lucide-react-native';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { auth, db } from '@/firebase';
import { formatReportGroups, groupReports, type RemoteReport, type ReportGroup } from '@/utils/reportGroups';
import { haptic } from '@/utils/haptics';

// Raporty błędów od wszystkich (2026-12-16, tryb deweloperski → Diagnostyka). Czytać może tylko konto z dokumentem
// admins/{uid} w Firestore (firestore.rules) — inaczej pokazujemy UID do skopiowania i instrukcję.
type Load = { st: 'loading' } | { st: 'denied' } | { st: 'error'; msg: string } | { st: 'ok'; groups: ReportGroup[]; total: number };

export default function RemoteReportsSheet({ visible, onClose, header }: { visible: boolean; onClose: () => void; header: string }) {
  const s = makeS();
  const [load, setLoad] = useState<Load>({ st: 'loading' });
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const uid = auth.currentUser?.uid ?? null;

  const fetchAll = async () => {
    setLoad({ st: 'loading' });
    try {
      const snap = await getDocs(query(collection(db, 'errorReports'), orderBy('_s', 'desc'), limit(500)));
      const reports: RemoteReport[] = snap.docs.map((d) => {
        const x = d.data() as any;
        return { uid: x.uid ?? '?', where: x.where ?? '?', msg: String(x.msg ?? ''), stack: x.stack, n: x.n, version: x.version, build: x.build, commit: x.commit, platform: x.platform, t: typeof x.t === 'number' ? x.t : x._s?.toMillis?.() ?? 0 };
      });
      setLoad({ st: 'ok', groups: groupReports(reports), total: reports.length });
    } catch (e: any) {
      if (String(e?.code ?? e?.message).includes('permission')) setLoad({ st: 'denied' });
      else setLoad({ st: 'error', msg: String(e?.message ?? e) });
    }
  };
  useEffect(() => { if (visible) fetchAll(); }, [visible]);

  const copy = async (what: string, text: string) => {
    await Clipboard.setStringAsync(text);
    haptic.tap();
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };

  const footer = load.st === 'ok' && load.groups.length > 0 ? (
    <View style={s.btns}>
      <TouchableOpacity style={[s.btn, s.btnMain]} onPress={() => copy('all', formatReportGroups(load.groups, load.total, header))}>
        <Copy size={15} color={colors.bg.primary} />
        <Text style={[s.btnLabel, s.btnLabelMain]}>{copied === 'all' ? 'Skopiowano' : 'Kopiuj dla Claude'}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.btn} onPress={() => { haptic.tap(); fetchAll(); }}>
        <RefreshCw size={15} color={colors.text.secondary} />
        <Text style={s.btnLabel}>Odśwież</Text>
      </TouchableOpacity>
    </View>
  ) : undefined;

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.9} header={<Text style={s.title}>Raporty od wszystkich</Text>} footer={footer}>
      {load.st === 'loading' ? <ActivityIndicator color={colors.text.muted} style={{ paddingVertical: spacing[5] }} />
        : load.st === 'denied' ? (
          <View style={s.info}>
            <Text style={s.msg}>To konto nie może czytać raportów. Jednorazowo w Firebase Console:</Text>
            <Text style={s.step}>1. Firestore Database → Rules → wklej aktualny plik firestore.rules z repo → Publish.</Text>
            <Text style={s.step}>2. Firestore Database → Data → Start collection „admins” → Document ID = Twój UID (niżej) → pole on = true.</Text>
            <TouchableOpacity style={[s.btn, s.btnMain, { marginTop: spacing[3] }]} onPress={() => uid && copy('uid', uid)}>
              <Copy size={15} color={colors.bg.primary} />
              <Text style={[s.btnLabel, s.btnLabelMain]}>{copied === 'uid' ? 'Skopiowano' : `Kopiuj UID`}</Text>
            </TouchableOpacity>
            <Text style={s.uid} selectable>{uid ?? 'niezalogowany'}</Text>
          </View>
        )
        : load.st === 'error' ? <Text style={s.empty}>Nie udało się pobrać: {load.msg}</Text>
        : load.groups.length === 0 ? <Text style={s.empty}>Brak raportów — nikomu nic się nie wywaliło.</Text>
        : (
          <>
            <Text style={s.sum}>{load.total} wpisów · {load.groups.length} różnych błędów (od najszerszych)</Text>
            {load.groups.map((g) => (
              <TouchableOpacity key={g.key} style={s.row} activeOpacity={0.7} onPress={() => { haptic.tap(); setOpen(open === g.key ? null : g.key); }}>
                <View style={s.rowHead}>
                  <Text style={s.where}>{g.where} ×{g.count}</Text>
                  <Text style={s.time}>{g.users} os. · build {g.builds[0] ?? '?'}</Text>
                </View>
                <Text style={s.msg} numberOfLines={open === g.key ? undefined : 2}>{g.msg}</Text>
                {open === g.key && g.stack ? <Text style={s.stack}>{g.stack}</Text> : null}
              </TouchableOpacity>
            ))}
          </>
        )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[2] },
  empty: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[4], textAlign: 'center' },
  sum: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginBottom: spacing[2] },
  info: { gap: spacing[2], paddingVertical: spacing[2] },
  step: { fontSize: 12.5, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 18 },
  uid: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, textAlign: 'center' },
  row: { backgroundColor: c.ui.in, borderRadius: radius.inner, padding: spacing[3], marginBottom: spacing[2] },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  where: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.accent.red, textTransform: 'uppercase', letterSpacing: 0.5 },
  time: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  msg: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.text.primary, lineHeight: 17 },
  stack: { fontSize: 10.5, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  btns: { flexDirection: 'row', gap: spacing[2], paddingTop: spacing[2] },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], paddingVertical: spacing[3], borderRadius: radius.btn, backgroundColor: c.ui.in },
  btnMain: { backgroundColor: c.text.primary },
  btnLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  btnLabelMain: { color: c.bg.primary },
}));
