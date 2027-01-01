import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Compass } from 'lucide-react-native';
import EmptyState from '@/components/design/EmptyState';
import { colors } from '@/theme/colors';

// Zły adres (stary link, literówka) — bez tego expo-router pokazywał swoją angielską stronę ze spisem ekranów.
export default function NotFound() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg.primary }}>
      <EmptyState icon={Compass} title="Nie ma takiej strony" secondary={{ label: 'Wróć na Start', onPress: () => router.replace('/') }} />
    </SafeAreaView>
  );
}

export { ErrorBoundary } from '@/components/ScreenError';
