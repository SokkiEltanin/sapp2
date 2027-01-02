// Wersja TYLKO do testu na emulatorze (workflow „Test na emulatorze”). Zmienia pliki w kopii roboczej serwera przed budową,
// więc w zwykłej appce nie ma ani śladu po tym trybie: konto na niby, bez Google i bez zapisu do chmury.
import fs from 'node:fs';
const swap = (file, from, to) => {
  const s = fs.readFileSync(file, 'utf8');
  if (!s.includes(from)) { console.error(`prepare: nie znalazłem w ${file}: ${from}`); process.exit(1); }
  fs.writeFileSync(file, s.replace(from, to));
};
swap('src/hooks/useAuthUser.ts', "if (Platform.OS === 'web' && __DEV__) {", 'if (true) {');
// Emulator na serwerze ma procesor x86_64; zwykły APK go nie zawiera (plugins/withReceiptOcr.js).
swap('plugins/withReceiptOcr.js', "value: 'armeabi-v7a,arm64-v8a'", "value: 'x86_64'");
