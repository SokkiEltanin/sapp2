import Logo from '@/ui/Logo';
import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { isEn, writeLangPref } from '@/i18n';
import { applyOtaUpdate } from '@/services/appUpdate';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { signInWithGoogle } from '@/services/googleAuth';
import { loginErrorText } from '@/utils/loginError';
import { haptic } from '@/utils/haptics';

// Jedyna droga do appki (2026-10-28, user: "wymagaj logowania Google od razu") —
// bramka w app/_layout.tsx (useAuthGate) przekierowuje tu KAŻDEGO niezalogowanego
// usera z każdego innego ekranu, więc to NIE jest opcjonalny krok do przeskoczenia.
export default function LoginScreen() {
  const s = makeS();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePress = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      // Sukces: bramka w app/_layout.tsx sama przekieruje na '/' po zmianie stanu
      // `onAuthStateChanged` — bez ręcznego router.replace tutaj.
    } catch (e: any) {
      setError(loginErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.center}>
        {/* 2026-11-08, user: "Dodałem nowe logo dodaj je do appki" — `LogIn`
            z lucide był tylko tymczasowym placeholderem dopóki nie było
            realnego znaku marki. */}
        <View style={s.logoWrap}>
          <Logo size={44} />
        </View>
        <Text style={s.title}>Sapp</Text>
        <Text style={s.subtitle}>Wydatki, zadania, kalendarz i zdrowie w jednym miejscu.</Text>
      </View>
      {/* Przycisk na dole (2026-12-29): w zasięgu kciuka, a pod nim od razu odpowiedź, co bierzemy z konta
          (services/googleAuth.ts prosi tylko o imię i e-mail; kalendarz osobną zgodą). */}
      <View style={s.foot}>
        {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
        <TouchableOpacity style={s.button} onPress={() => { haptic.tap(); handlePress(); }} disabled={loading} activeOpacity={0.8}>
          {loading ? (
            <ActivityIndicator color={colors.bg.primary} />
          ) : (
            <Text style={s.buttonLabel}>Zaloguj przez Google</Text>
          )}
        </TouchableOpacity>

        <Text style={s.note}>Z konta Google używamy tylko imienia i e-maila. Kalendarz podłączysz później, jeśli zechcesz.</Text>
      {/* Wybór języka już przed logowaniem (2026-12-16) — to samo co Ustawienia → Ekrany → Język. */}
      <TouchableOpacity
        style={s.lang}
        onPress={() => {
          haptic.select();
          writeLangPref(isEn ? 'pl' : 'en');
          if (Platform.OS === 'web') window.location.reload(); else applyOtaUpdate();
        }}
      >
        <Text style={s.langLabel}>{isEn ? 'Polski' : 'English'}</Text>
      </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3], paddingHorizontal: spacing[6] },
  logoWrap: {
    width: 104, height: 104, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.bg.card, marginBottom: spacing[2],
  },
  title: { fontSize: 34, fontFamily: 'Inter_900Black', color: c.text.primary },
  subtitle: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 },
  foot: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing[5], paddingBottom: spacing[2], gap: spacing[3] },
  note: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.muted, textAlign: 'center' },
  button: {
    backgroundColor: c.text.primary, borderRadius: radius.lg,
    height: 54, alignItems: 'center', justifyContent: 'center',
  },
  buttonLabel: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.bg.primary },
  lang: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[5] },
  langLabel: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  error: { fontSize: 14, lineHeight: 20, fontFamily: 'Inter_700Bold', color: c.accent.redTxt, textAlign: 'center', padding: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card },
}));

export { ErrorBoundary } from '@/components/ScreenError';
