import { useEffect } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router, type ErrorBoundaryProps } from 'expo-router';
import { logError } from '@/services/errorLog';
import { colors } from '@/theme/colors';
import { haptic } from '@/utils/haptics';

/**
 * Ekran, który się wywalił (2026-11-14): komunikat i „Spróbuj ponownie” zamiast pustki, błąd w dzienniku
 * (Ustawienia → Diagnostyka → Dziennik błędów). Od 2027-01-01 KAŻDY plik z app/ eksportuje tę granicę osobno, więc psuje się
 * jeden ekran, a dolny pasek i reszta appki działają (pilnuje __tests__/crashSafety.test.ts).
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { logError('ekran', error); }, [error]);
  const back = (() => { try { return router.canGoBack(); } catch { return false; } })(); // błąd w samym układzie: nawigacji jeszcze nie ma
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg.primary, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
      <Text style={{ color: colors.text.primary, fontSize: 18, fontFamily: 'Inter_900Black' }}>Coś się wywaliło</Text>
      <Text style={{ color: colors.text.muted, fontSize: 13, textAlign: 'center' }} numberOfLines={4}>{error.message}</Text>
      <Text style={{ color: colors.text.muted, fontSize: 12, textAlign: 'center' }}>Zapisane w Ustawienia → Diagnostyka → Dziennik błędów. Dane są bezpieczne.</Text>
      <TouchableOpacity onPress={() => { haptic.tap(); void retry(); }} style={{ backgroundColor: colors.text.primary, borderRadius: 16, paddingHorizontal: 22, paddingVertical: 13 }} accessibilityRole="button">
        <Text style={{ color: colors.bg.primary, fontFamily: 'Inter_800ExtraBold' }}>Spróbuj ponownie</Text>
      </TouchableOpacity>
      {back && (
        <TouchableOpacity onPress={() => { haptic.tap(); router.back(); }} style={{ paddingHorizontal: 22, paddingVertical: 12 }} accessibilityRole="button">
          <Text style={{ color: colors.text.secondary, fontFamily: 'Inter_700Bold' }}>Wróć</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
