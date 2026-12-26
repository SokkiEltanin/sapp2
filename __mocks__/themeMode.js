// Testy czystej logiki: motyw ciemny, bez react-native (src/theme/mode.ts czyta zapisany wybór i Appearance).
module.exports = { isLight: false, MODE: 'dark', THEME_PREF: 'dark', readThemePref: () => 'dark', writeThemePref: () => {}, resolveMode: (p) => (p === 'light' ? 'light' : 'dark') };
