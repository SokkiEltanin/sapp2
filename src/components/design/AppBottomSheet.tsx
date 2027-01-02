import { useRef, useEffect, useState, useContext } from 'react';
import { NavigationContext } from '@react-navigation/native';
import {
  Modal, View, Text, StyleSheet, ScrollView, TouchableWithoutFeedback,
  Platform, Animated, Easing, Dimensions, Keyboard, useWindowDimensions, type TextInput,
} from 'react-native';
import { DESKTOP_MIN_W } from '@/utils/desktopColumns';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BlurView } from 'expo-blur';
import { nextSheetId, sheetOpened, sheetClosed } from '@/services/undo';
import { SheetIdCtx, seeTouch } from '@/services/rest';
import { UndoToast } from '@/components/UndoToast';
import { TextScaleCtx, SHEET_TEXT_SCALE } from '@/i18n/rn';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '@/utils/haptics';
import { isLight } from '@/theme/mode';
import { spacing, radius, themedStyles } from '@/theme';

// Popup uniwersalny z design/app-design.html §Komponenty "BottomSheet".
//
// PRZEBUDOWANY OD ZERA (2026-11-04, Faza 3.15, KRYTYCZNE) — poprzednia wersja
// (Faza 3.1-3.14) owijała `@gorhom/bottom-sheet`'s `BottomSheetModal`. User
// zgłosił, powtarzalnie na realnym Samsungu: KAŻDY popup w appce (Humor,
// "+" w Zadaniach, Finanse...) nie otwierał się WCALE — zero błędu, haptic
// działał (stan się zmieniał), ale nic się wizualnie nie pojawiało. Dwa
// targetowane fixy w `@gorhom/bottom-sheet` (overrideReduceMotion, patrz git
// log) NIE pomogły. Diagnostyka `Alert.alert()` tuż przed `.present()`
// POTWIERDZIŁA: alert się pokazywał (więc JS/dotyk/natywne nakładki działają
// OGÓLNIE na tym telefonie), ale sam sheet dalej nie — czyli problem był
// w 100% izolowany do samej biblioteki `@gorhom/bottom-sheet`/jej
// reanimated-worklet-driven mechanizmu pozycjonowania na tym konkretnym
// urządzeniu (znany, udokumentowany na GitHubie projektu jako klasa bugów
// na Androidzie/Samsungu, bez jednego pewnego fixu).
//
// Zamiast dalej zgadywać kolejne opcje głęboko wewnątrz cudzej biblioteki,
// CAŁY mechanizm prezentacji zamieniony na goły, wbudowany RN `Modal`
// (`animationType="slide"`) — to natywna animacja okna systemu
// (Android/iOS), ZERO zależności od reanimated/worklets/gorhom. Jeśli to
// też nie zadziała na jakimś urządzeniu, to już nie problem tej appki, tylko
// samego RN `Modal`-a (skrajnie mało prawdopodobne — to jeden z
// najstarszych, najbardziej przetestowanych prymitywów frameworka).
// Backdrop (blur+przyciemnienie, tap=zamknij) własny, prosty `View`+
// `TouchableWithoutFeedback`, bez animacji (świadomie — cel tej przebudowy
// to USUNĄĆ wszystkie ruchome części które mogły być winne, nie dodać nowe).
//
// Zewnętrzny kontrakt (`visible`/`onClose`/`header`/`footer`/`scrollable`/
// `children`) BEZ ZMIAN — każdy z ~10 konsumentów w appce działa bez
// modyfikacji. JEDNA zmiana dotykająca konsumentów: `BottomSheetTextInput`/
// `BottomSheetFlatList` (gorhom, wymagały `BottomSheetModalProvider`z
// kontekstu którego już nie ma) zamienione z powrotem na zwykłe
// `TextInput`/`FlatList` z 'react-native' wszędzie gdzie były użyte —
// bezpieczne, bo oryginalny powód ich użycia ("zwykły TextInput gubi
// fokus przy przewijaniu Z GESTEM sheeta") już nie dotyczy: ten sheet nie
// ma własnego gestu przeciągania wcale (zamykanie TYLKO przez przycisk X/
// tap w tło), więc nie ma już z czym konkurować o dotyk.
//
// "Dynamiczny" rozmiar (rośnie do treści, max 78% ekranu, od tego momentu
// scrolluje) osiągnięty BEZ żadnej biblioteki pomiarowej — `sheet` ma
// `maxHeight`, `header`/`footer` są zwykłymi (nie-flex) dziećmi, środkowy
// `ScrollView` dostaje `flexShrink: 1` (nie `flex: 1`) — standardowy trik
// RN: kurczy się do dostępnego miejsca gdy treść za duża, ale NIE rozciąga
// się na siłę gdy treści mało (to dawał `enableDynamicSizing` w gorhom).
const SCREEN_H = Dimensions.get('window').height;
const DEFAULT_MAX_HEIGHT_RATIO = 0.78;
// Startowe/końcowe przesunięcie sheeta w dół przy animacji wjazdu/zjazdu —
// stały piksel, nie pełna wysokość ekranu: sheet ma dynamiczny rozmiar (rośnie
// do treści), więc nie znamy jego realnej wysokości z góry; 80px daje wyraźny,
// czytelny "wjazd z dołu" bez próby liczenia dokładnej wysokości treści.
const SHEET_OFFSET = 80;
// Zjazd przy zamykaniu — CAŁA wysokość okna, nie 80px (2026-12-21, user: "animacje
// chowania zaczynają się, a potem kafelek nagle znika"): przy 80px sheet był po
// animacji nadal prawie cały na ekranie i znikał w jednej klatce przy odmontowaniu
// `Modal`. Wysokość okna ≥ wysokość sheeta, więc zawsze wyjeżdża całkiem.

export default function AppBottomSheet({
  visible,
  onClose,
  header,
  footer,
  scrollable = true,
  maxHeightRatio = DEFAULT_MAX_HEIGHT_RATIO,
  fixedHeight = false,
  initialFocusRef,
  onClosed,
  onBack,
  guard,
  guardKey,
  scrollKey,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  // Systemowe „wstecz” (gest / przycisk Androida): zwraca true, gdy obsłużył je sam arkusz (np. cofnięcie poziomu
  // w ludziku 3D, 2026-12-21) — wtedy arkusz się nie zamyka. Brak / false = zwykłe zamknięcie.
  onBack?: () => boolean;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
  /** Zmiana klucza przewija treść na górę (inny miesiąc w tym samym oknie). */
  scrollKey?: string;
  // Opcjonalny, wyższy sufit dla sheetów z nietypowo wysoką treścią (2026-11-08,
  // user o Humorze: "nie widać całej siatki jakby bo nie wysuwa się wystarczająco
  // wysoko") — domyślne 78% zostaje dla reszty appki, pojedynczy konsument może
  // poprosić o więcej miejsca zamiast appka globalnie zjadała więcej ekranu
  // wszędzie (np. krótkim popupom nie potrzeba 90% wysokości).
  maxHeightRatio?: number;
  // Stała wysokość = `maxHeightRatio` ekranu (2026-11-22, user: "przeskakuje wysokością
  // między zakładkami, niewygodne") — arkusz z zakładkami nie rośnie/kurczy się przy
  // przełączaniu; treść przewija się w środku.
  fixedHeight?: boolean;
  // Pole, które ma dostać fokus (i otworzyć klawiaturę) zaraz po pokazaniu
  // sheeta (2026-11-11, user: "jak klikam plusik to podczas otwierania od razu
  // z klawiaturą się otwierać"). Goły `autoFocus` na `TextInput` w środku
  // RN-owego `Modal`a na Androidzie odpala się ZA WCZEŚNIE — zanim okno
  // `Dialog`u dostanie fokus, więc klawiatura cicho się nie pokazuje. Fokus
  // wołany z `Modal`'s `onShow` (okno już istnieje i ma fokus) działa.
  initialFocusRef?: React.RefObject<TextInput | null>;
  // Wołane PO zakończeniu animacji zamykania, gdy okno `Modal` już zniknęło
  // (2026-11-11, bug: Ustawienia → "Płatności do zatwierdzenia" dawały pusty,
  // ciemny ekran). Przejście na INNY ekran z otwartego sheeta MUSI iść tędy, nie
  // razem z `onClose` — inaczej nowy ekran pojawia się, zanim animacja zamykania
  // się skończy, ekran-rodzic przestaje być aktywny, a puste okno `Modal`a
  // zostaje na wierzchu (znika dopiero po powrocie).
  onClosed?: () => void;
  // Treść formularza (2026-12-27: stuknięcie obok gubiło wpisane tankowanie bez słowa). Gdy różni się od tej z otwarcia,
  // pierwsze stuknięcie w tło / „wstecz” tylko ostrzega, drugie zamyka. „Anuluj” i X zamykają od razu.
  guard?: unknown;
  // Zmiana = formularz wczytał inną rzecz (np. „Popraw obecny” → „Nowa polisa”): porównujemy od nowa.
  guardKey?: string;
  children: React.ReactNode;
}) {
  const s = makeS();
  // Komputer (2026-11-14): na szerokim oknie arkusz = wyśrodkowane okno dialogowe,
  // nie pasek przyklejony do dołu ekranu pod kolumnami.
  // Wysokość z bieżącego okna, nie z chwili ładowania modułu (2026-12-19, user: paragon z „Udostępnij” w Lidlu —
  // na liście kategorii brakowało końcówki, np. herbat). Appka uruchomiona przez udostępnienie mogła złapać
  // inny rozmiar okna przy imporcie i arkusz wystawał poza ekran — dół treści nie dał się przewinąć.
  const { width: winW, height: winH } = useWindowDimensions();
  const sheetH = (winH || SCREEN_H) * maxHeightRatio;
  const dialog = Platform.OS === 'web' && winW >= DESKTOP_MIN_W;
  const focusInitial = () => {
    if (!initialFocusRef) return;
    setTimeout(() => initialFocusRef.current?.focus(), 60);
  };
  // Backdrop i sheet animowane OSOBNO, własnym JS-driven `Animated` (NIE
  // reanimated/worklets — świadomie, patrz komentarz wyżej: cel przebudowy był
  // wyeliminować tę warstwę jako podejrzaną, nie wciągnąć ją z powrotem
  // tylnymi drzwiami) — `Modal`'s wbudowane `animationType="slide"` (poprzednia
  // wersja) animowało CAŁĄ zawartość modala jako jedną bryłę, więc blur/
  // przyciemnienie TEŻ wjeżdżało od dołu razem z sheetem zamiast po prostu
  // natychmiast/płynnie się pojawić w miejscu (2026-11-04, user: "ten blur
  // powinien być natychmiastowy smooth a on się wysuwa od dołu"). Teraz
  // `animationType="none"` na `Modal`u, a backdrop (fade opacity) i sheet
  // (translateY) mają NIEZALEŻNE animacje — `modalVisible` (stan lokalny,
  // osobny od propa `visible`) trzyma `Modal` zamontowany przez czas trwania
  // animacji ZAMYKANIA, zanim faktycznie zniknie.
  const [modalVisible, setModalVisible] = useState(visible);
  // „Cofnij” w oknie arkusza (services/undo.ts `useSheetStack`): zapis od `visible`, nie od `modalVisible` — przy
  // zamykaniu pasek od razu wraca do głównego okna.
  const sheetId = useRef(0);
  if (!sheetId.current) sheetId.current = nextSheetId();
  useEffect(() => { if (visible) sheetOpened(sheetId.current); else sheetClosed(sheetId.current); }, [visible]);
  useEffect(() => () => sheetClosed(sheetId.current), []);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(SHEET_OFFSET)).current;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const closeDistRef = useRef(0);
  closeDistRef.current = (winH || SCREEN_H) + 40;
  useEffect(() => {
    if (visible) {
      // Ponowne otwarcie W TRAKCIE animacji zamykania — `Modal` nigdy nie
      // zniknął, więc `onShow` się nie odpali drugi raz; fokus ręcznie.
      if (modalVisible) focusInitial();
      setModalVisible(true);
      backdropOpacity.setValue(0);
      sheetY.setValue(SHEET_OFFSET);
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        // Sprężyna zamiast stałej krzywej (2026-11-24, user: "płynniejsze otwieranie okien") —
        // szybki start, miękkie dohamowanie; `overshootClamping`, żeby spod okna nie mignęła szpara.
        Animated.spring(sheetY, { toValue: 0, stiffness: 260, damping: 26, mass: 0.9, overshootClamping: true, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(sheetY, { toValue: closeDistRef.current, duration: 240, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]).start(({ finished }) => {
        // Przerwane ponownym otwarciem (`visible` znów true) → NIE chowaj —
        // wcześniej szybkie zamknij+otwórz potrafiło schować świeżo otwarty sheet.
        if (!finished && visibleRef.current) return;
        setModalVisible(false);
        onClosedRef.current?.();
      });
    }
  }, [visible, backdropOpacity, sheetY]);

  // Siatka bezpieczeństwa (2026-11-11): ekran z otwartym sheetem przestaje być
  // aktywny (przejście z powiadomienia, z innego miejsca niż `onClosed`) → okno
  // znika OD RAZU, bez animacji, i rodzic dostaje `onClose`, żeby po powrocie
  // jego stan zgadzał się z tym co widać. `NavigationContext` zamiast
  // `useNavigation()` — nie rzuca, gdyby sheet kiedyś był poza nawigatorem.
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    if (!navigation) return;
    return navigation.addListener('blur', () => {
      if (!visibleRef.current) return;
      backdropOpacity.stopAnimation();
      sheetY.stopAnimation();
      setModalVisible(false);
      onCloseRef.current?.();
    });
  }, [navigation, backdropOpacity, sheetY]);

  // Klawiatura: WŁASNE śledzenie przez `Keyboard` eventy zamiast
  // `KeyboardAvoidingView` (2026-11-09, user: "jak wyłączam klawiaturę to
  // zostaje w złej pozycji jakby kafelek") — `behavior="height"` kazało
  // `KeyboardAvoidingView` samemu ZMIERZYĆ i ustawić swoją wysokość gdy
  // klawiatura się pokazuje, ale na Androidzie to mierzenie czasem nie
  // przelicza się z powrotem poprawnie po schowaniu klawiatury (znany
  // RN-owy problem z `behavior="height"` + dynamicznie rosnącą/malejącą
  // treścią dziecka, jak nasz `sheet`'s `maxHeight`) — sheet zostawał
  // wsunięty w górę na stałe. Teraz jawny `Animated.Value` (`keyboardOffset`)
  // odpychany TYLKO przez explicit `keyboardDidShow`/`keyboardDidHide`
  // eventy — `keyboardDidHide` ZAWSZE animuje z powrotem do 0, więc nie ma
  // czego "zaciąć się" w pół drogi.
  const keyboardOffset = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvt, (e) => {
      Animated.timing(keyboardOffset, {
        toValue: e.endCoordinates.height,
        duration: e.duration || 220,
        useNativeDriver: false,
      }).start();
    });
    const hideSub = Keyboard.addListener(hideEvt, (e) => {
      Animated.timing(keyboardOffset, {
        toValue: 0,
        duration: e.duration || 200,
        useNativeDriver: false,
      }).start();
    });
    return () => { showSub.remove(); hideSub.remove(); };
  }, [keyboardOffset]);

  const insets = useSafeAreaInsets();
  const guardNow = guard === undefined ? null : JSON.stringify(guard);
  const guardRef = useRef<string | null>(null);
  guardRef.current = guardNow;
  const opened = useRef<string | null>(null);
  const [warned, setWarned] = useState(false);
  useEffect(() => {
    opened.current = null; setWarned(false);
    if (!visible) return;
    const t = setTimeout(() => { opened.current = guardRef.current; }, 250); // pola wypełniają się po otwarciu
    return () => clearTimeout(t);
  }, [visible, guardKey]);
  useEffect(() => {
    if (!warned) return;
    const t = setTimeout(() => setWarned(false), 4000);
    return () => clearTimeout(t);
  }, [warned]);
  const leave = () => {
    if (!warned && opened.current != null && guardRef.current != null && opened.current !== guardRef.current) { haptic.warn(); setWarned(true); return; }
    onClose();
  };
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [scrollKey]);
  const Body = (scrollable ? ScrollView : View) as typeof ScrollView;
  const bodyProps = scrollable
    // `style` (NIE tylko `contentContainerStyle`) z `flexShrink:1` — bez tego
    // `ScrollView` sam, jako komponent, nie ma OGRANICZONEJ wysokości (tylko
    // jego WEWNĘTRZNA treść ją miała), więc po prostu rósł do pełnej
    // wysokości treści zamiast przycinać się do `sheet`'s `maxHeight` i
    // scrollować — user: "nadal nie działa scroll np w paragonie... nie da
    // się scrollować" (2026-11-04).
    ? { ref: scrollRef, style: s.scroll, contentContainerStyle: [s.body, !!footer && s.bodyWithFooter], keyboardShouldPersistTaps: 'handled' as const }
    // Web (2026-11-17, user: "na komputerze w wielu miejscach nie działa scroll"): bez
    // flexShrink ten View rósł do pełnej treści, a sheet ją ucinał (overflow:hidden) —
    // wewnętrzna lista (FlatList w Transakcjach itp.) nie miała czego przewijać.
    // Od 2026-12-26 też telefon (klawiatura zmniejsza arkusz — stopka ma zostać widoczna).
    : { style: [s.body, !!footer && s.bodyWithFooter, s.bodyShrink] };

  return (
    <Modal visible={modalVisible} transparent animationType="none" onRequestClose={() => { if (!onBack?.()) leave(); }} onShow={focusInitial} statusBarTranslucent>
      {/* `GestureHandlerRootView` WŁASNY, drugi w appce (2026-11-04, user: w
          Humorze "nie mogę kliknąć" MoodPada) — `Modal` z 'react-native'
          renderuje swoją treść w OSOBNYM natywnym oknie (Android:
          `ReactModalHostView`), poza hierarchią którą opakowuje jedyny
          `GestureHandlerRootView` w `app/_layout.tsx`. `react-native-
          gesture-handler`-owe gesty (MoodPad's `Gesture.Pan()`, `Toggle`/
          `Segmented`'s `Pressable` z tej biblioteki) bez WŁASNEGO roota W
          TYM oknie po prostu się nie rejestrują — dokładnie ten sam
          mechanizm, który `MoodModal.tsx`'s stary komentarz opisywał jako
          "rozwiązany" przejściem z `Modal` na gorhom (portal WEWNĄTRZ
          głównego roota) — Faza 3.15's powrót do `Modal` przywrócił ten
          problem, ten `GestureHandlerRootView` go naprawia ponownie. */}
      <SheetIdCtx.Provider value={sheetId.current}>
      <GestureHandlerRootView style={s.root} onStartShouldSetResponderCapture={seeTouch}>
        {/* Komputer: po kliknięciu fokus zostaje na tle i Enter liczył się jako drugie stuknięcie. */}
        <TouchableWithoutFeedback focusable={false} onPress={(e) => { const x = e as unknown as { key?: string; nativeEvent?: { key?: string } } | undefined; const k = x?.key ?? x?.nativeEvent?.key; if (k !== 'Enter' && k !== ' ') leave(); }}>
          <Animated.View style={[s.backdrop, { opacity: backdropOpacity }]}>
            {/* `experimentalBlurMethod="dimezisBlurView"` (2026-11-04, user:
                "nie ma blur z tyłu") — `expo-blur`'s domyślny tryb na Androidzie
                to `'none'`, czyli CICHO spada do zwykłego przyciemnienia bez
                realnego rozmycia (to był stan rzeczy OD ZAWSZE, nawet pod
                gorhom — po prostu niewidoczny dotąd, bo żaden sheet w ogóle się
                nie otwierał żeby to zobaczyć). Jawne włączenie eksperymentalnej
                natywnej implementacji blura na Androidzie (iOS ma realny blur
                domyślnie, nie dotyczy). */}
            {/* Intensywność 24 → 14 (2026-11-23, user: "zmniejszyć trochę blur po otwarciu popupu,
                delikatnie, na test"). Przyciemnienie (backdrop 0.6) bez zmian. */}
            <BlurView
              intensity={14}
              tint="dark"
              style={StyleSheet.absoluteFill}
              experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
            />
          </Animated.View>
        </TouchableWithoutFeedback>

        {/* `Modal` z 'react-native' renderuje się jako WŁASNE natywne okno
            (Android `Dialog`), które NIE dziedziczy
            `android:windowSoftInputMode="adjustResize"` z manifestu
            MainActivity (to ustawienie dotyczy samej Activity, nie
            dowolnego Dialogu nad nią) — stąd klawiatura sama z siebie
            nakłada się na sheet, nic go nie przesuwa. `keyboardOffset`
            (patrz hook wyżej) daje dodatkowy `paddingBottom`, który przez
            `justifyContent:'flex-end'` wypycha sheet w górę dokładnie o
            wysokość klawiatury — i, kluczowe, ZAWSZE wraca do 0 jawnie na
            `keyboardDidHide`, bez polegania na `KeyboardAvoidingView`'s
            własnym (zawodnym na Androidzie przy dynamicznej wysokości
            dziecka) przeliczaniu. */}
        <Animated.View style={[s.sheetOuter, dialog && { justifyContent: 'center' }, { paddingBottom: Animated.add(spacing[2], keyboardOffset) }]} pointerEvents="box-none">
          <Animated.View style={[s.sheet, { maxHeight: sheetH }, fixedHeight && { height: sheetH }, { transform: [{ translateY: sheetY }] }]}
            // Zamykający się arkusz nie przyjmuje stuknięć (2027-01-02): drugie „Zapisz” dodawało drugie tankowanie albo gwarancję.
            pointerEvents={visible ? 'auto' : 'none'}>
            {dialog ? <View style={{ height: spacing[3] }} /> : <View style={s.handleWrap}><View style={s.handle} /></View>}
            {/* Arkusz otwarty z ekranu z kaflami nie dziedziczy jego ciaśniejszej granicy czcionki. */}
            <TextScaleCtx.Provider value={SHEET_TEXT_SCALE}>
              {header && <View style={s.header}>{header}</View>}
              <Body {...bodyProps}>{children}</Body>
              {footer && <View style={s.footer}>{footer}</View>}
            </TextScaleCtx.Provider>
          </Animated.View>
        </Animated.View>
        <UndoToast sheet={sheetId.current} />
        {warned && (
          <TouchableWithoutFeedback focusable={false} onPress={onClose}>
            <View style={[s.warnWrap, { top: insets.top + spacing[3] }]} accessibilityLiveRegion="polite">
              <Text style={s.warn}>Nie zapisano. Stuknij jeszcze raz, żeby zamknąć.</Text>
            </View>
          </TouchableWithoutFeedback>
        )}
      </GestureHandlerRootView>
      </SheetIdCtx.Provider>
    </Modal>
  );
}

// Raz na motyw, nie przy każdym renderze każdego arkusza (2026-12-26); wysokość z okna idzie w `sheetH`.
const makeS = themedStyles((colors) => StyleSheet.create({
  root: { flex: 1 },
  warnWrap: { position: 'absolute', left: spacing[3], right: spacing[3], alignItems: 'center', zIndex: 61 },
  warn: { fontSize: 13, fontFamily: 'Inter_700Bold', color: colors.bg.primary, backgroundColor: colors.text.bright, borderRadius: radius.lg, paddingHorizontal: spacing[4], paddingVertical: spacing[3], overflow: 'hidden', textAlign: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: isLight ? 'rgba(0,0,0,0.32)' : 'rgba(0,0,0,0.6)' },
  sheetOuter: {
    flex: 1, justifyContent: 'flex-end',
    paddingHorizontal: spacing[2], paddingBottom: spacing[2],
  },
  sheet: {
    // Wersja na komputer (2026-11-13): sheet nie rozlewa się na cały szeroki ekran.
    width: '100%', maxWidth: 560, alignSelf: 'center',
    // Klawiatura + wysoki arkusz: kurczy się do wolnego miejsca zamiast wyjeżdżać nagłówkiem nad ekran (2026-12-26).
    flexShrink: 1,
    backgroundColor: colors.bg.sheet, borderRadius: radius.sheet,
    borderWidth: 1, borderColor: colors.border.subtle, overflow: 'hidden',
  },
  handleWrap: { alignItems: 'center', paddingTop: spacing[2], paddingBottom: spacing[1] },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.ui.dim },
  header: { paddingHorizontal: spacing[4], paddingTop: spacing[1] },
  // `flexShrink:1` TUTAJ (na samym `ScrollView`, nie tylko na jego
  // `contentContainerStyle`) — to jest to co faktycznie ogranicza jego
  // wysokość do miejsca zostawionego przez `header`/`footer` w `sheet`'s
  // `maxHeight`, więc treść dłuższa niż to miejsce faktycznie scrolluje
  // zamiast rozpychać `sheet` w nieskończoność.
  scroll: { flexShrink: 1 },
  bodyShrink: { flexShrink: 1, minHeight: 0 },
  body: { paddingHorizontal: spacing[4], paddingTop: spacing[1], paddingBottom: spacing[4] },
  bodyWithFooter: { paddingBottom: spacing[2] },
  footer: {
    paddingHorizontal: spacing[4], paddingTop: spacing[2], paddingBottom: spacing[4],
    backgroundColor: colors.bg.sheet, borderTopWidth: 1, borderTopColor: colors.border.subtle,
  },
}));
