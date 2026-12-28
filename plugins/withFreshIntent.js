// Stary intent okna (2026-12-28, user: „czasami pokazuje się ostatni ukończony task”). Gdy Android sam ubije appkę
// w tle, odtwarza okno z intentem, którym je kiedyś otwarto: linkiem z widgetu albo powiadomieniem. Appka otwierała
// wtedy stare zadanie, a stuknięcie INNEGO zadania na widgecie przegrywało z tym starym.
// onCreate: okno odtworzone albo otwarte z listy ostatnich → pusty intent. onNewIntent: zapamiętaj najnowszy.
// Druga połowa (przeładowanie po aktualizacji) jest w src/services/launchGuard.ts.
const { withMainActivity } = require('@expo/config-plugins');

const CLEAR = `// plugins/withFreshIntent.js
    if (savedInstanceState != null || ((intent?.flags ?: 0) and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
      setIntent(Intent(Intent.ACTION_MAIN).setClass(this, MainActivity::class.java))
    }
    `;
const OVERRIDE = `  // plugins/withFreshIntent.js
  override fun onNewIntent(intent: Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;

function patch(src) {
  if (src.includes('plugins/withFreshIntent.js')) return src;
  const out = src
    .replace(/(super\.onCreate\()/, `${CLEAR}$1`)
    .replace(/(class MainActivity\s*:\s*ReactActivity\(\)\s*\{\s*\n)/, `$1${OVERRIDE}\n`);
  if (!out.includes('override fun onNewIntent') || !out.includes('LAUNCHED_FROM_HISTORY')) throw new Error('withFreshIntent: MainActivity ma inny układ niż oczekiwany');
  return /^import android\.content\.Intent$/m.test(out) ? out : out.replace(/(^package .*$)/m, '$1\n\nimport android.content.Intent');
}

module.exports = (config) => withMainActivity(config, (cfg) => {
  if (cfg.modResults.language === 'kt') cfg.modResults.contents = patch(cfg.modResults.contents);
  return cfg;
});
module.exports.patch = patch;
