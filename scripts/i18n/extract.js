// Teksty interfejsu do przetłumaczenia (wersja angielska, 2026-12-16).
//   node scripts/i18n/extract.js            → podsumowanie: ile tekstów, ile brakuje w słowniku, per plik
//   node scripts/i18n/extract.js --missing [filtr-ścieżki] [--json]  → brakujące (do dopisania w src/i18n/en/*.ts)
// Szablony `${x} zadań` → klucz '{0} zadań'. Pomija klucze/style/porównania/importy/logi.
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.join(__dirname, '..', '..');
const SKIP_FILES = /(__tests__|src\/i18n\/|factsData\.ts|factViz\.ts|factArt\.ts|receiptParser|vehicleMatch|bankParser|bankParsers|notifyTests|notify-test|alert-test|health-debug|\.d\.ts$)/;
const UI_ATTRS = new Set(['title', 'label', 'placeholder', 'description', 'text', 'message', 'subtitle', 'hint', 'accessibilityLabel', 'header', 'emptyText', 'caption', 'cta', 'body', 'sub', 'note', 'confirmLabel', 'cancelLabel', 'actionLabel', 'heading', 'unit', 'suffix', 'prefix', 'value', 'name', 'desc', 'question', 'help', 'info', 'tip']);
const STYLE_KEYS = new Set(['fontFamily', 'color', 'backgroundColor', 'borderColor', 'textTransform', 'textAlign', 'alignItems', 'justifyContent', 'flexDirection', 'position', 'fontWeight', 'overflow', 'display', 'resizeMode', 'borderStyle', 'pointerEvents', 'alignSelf', 'flexWrap', 'textAlignVertical', 'fontVariant', 'tintColor', 'shadowColor', 'id', 'key', 'testID', 'nativeID', 'type', 'kind', 'icon', 'route', 'href', 'pathname', 'mode', 'variant', 'tier', 'group', 'source', 'status', 'priority', 'channelId', 'sound', 'tone', 'accent', 'stroke', 'fill']);
const SKIP_CALLS = /^(require|logError|console\.\w+|AsyncStorage\.\w+|router\.(push|replace|navigate)|setParams|useLocalSearchParams|addEventListener|getItem|setItem|removeItem|collection|doc|where|orderBy|query|matchMedia|querySelector|createElement|Linking\.openURL|fetch|Error|new Error|test|describe|it|expect|includes|startsWith|endsWith|split|join|replace|indexOf|match|getElementById|setOptions)$/;

const looksUi = (s) => {
  const t = s.trim();
  if (!t || !/\p{L}/u.test(t)) return false;
  if (/^(https?:|\/|#|Inter_|rgba?\(|[a-z]+:\/\/)/.test(t)) return false;
  if (/^[a-z0-9_.\-:/]+$/.test(t) && !/[ąćęłńóśźż]/.test(t)) return false; // identyfikatory, klucze
  if (/^[A-Z0-9_]+$/.test(t) && t.length > 1 && /_/.test(t)) return false;
  if (/^[a-z]+[A-Z]\w*$/.test(t)) return false; // camelCase
  return true;
};

function calleeName(n) {
  if (!n) return '';
  if (n.type === 'Identifier') return n.name;
  if (n.type === 'MemberExpression') return `${calleeName(n.object)}.${n.property.name ?? ''}`.replace(/^.*\.(\w+\.\w+)$/, '$1');
  return '';
}

const UI_KEYS = new Set(['label', 'title', 'description', 'hint', 'short', 'text', 'sub', 'unit', 'summary', 'desc', 'body', 'caption', 'empty', 'placeholder', 'message', 'name', 'cta', 'help', 'question']);
// Pewnie tekst UI (wtedy przyjmujemy też pojedyncze małe słowa): dziecko JSX, atrybut UI, wartość pola UI.
function uiContext(p) {
  let cur = p;
  for (let i = 0; i < 6 && cur.parentPath; i++) {
    const par = cur.parentPath.node;
    if (par.type === 'JSXExpressionContainer') {
      const gp = cur.parentPath.parentPath.node;
      if (gp.type === 'JSXElement' || gp.type === 'JSXFragment') return true;
      if (gp.type === 'JSXAttribute') return UI_ATTRS.has(gp.name.name);
      return false;
    }
    if (par.type === 'JSXAttribute') return UI_ATTRS.has(par.name.name);
    if (par.type === 'ObjectProperty' && par.value === cur.node) return UI_KEYS.has(par.key.name ?? par.key.value);
    if (!['ConditionalExpression', 'LogicalExpression', 'TemplateLiteral', 'ArrayExpression', 'TSAsExpression'].includes(par.type)) return false;
    cur = cur.parentPath;
  }
  return false;
}
const anyText = (s) => { const t = s.trim(); return !!t && /\p{L}{2,}/u.test(t) && !/^(https?:|\/|#|Inter_)/.test(t) && !/^[a-z]+[A-Z]\w*$/.test(t) && !/[_]/.test(t); };

function skipContext(p) {
  const par = p.parentPath;
  const pn = par.node;
  switch (pn.type) {
    case 'ImportDeclaration': case 'ExportNamedDeclaration': case 'ExportAllDeclaration': case 'TSLiteralType':
    case 'TSEnumMember': case 'SwitchCase': case 'TSPropertySignature': case 'TSExternalModuleReference':
      return true;
    case 'ObjectProperty': case 'ObjectMethod':
      if (pn.key === p.node) return true;
      if (pn.key && STYLE_KEYS.has(pn.key.name ?? pn.key.value)) return true;
      return false;
    case 'MemberExpression': case 'OptionalMemberExpression':
      return pn.property === p.node;
    case 'BinaryExpression':
      return ['===', '!==', '==', '!=', 'in', 'instanceof'].includes(pn.operator);
    case 'JSXAttribute': {
      const name = pn.name.name;
      return !UI_ATTRS.has(name);
    }
    case 'CallExpression': case 'NewExpression': case 'OptionalCallExpression': {
      const name = calleeName(pn.callee);
      if (SKIP_CALLS.test(name) || SKIP_CALLS.test(name.split('.').pop())) return true;
      return false;
    }
    case 'TaggedTemplateExpression': return true;
    default: return false;
  }
}

function collect(file) {
  const code = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = parser.parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] }); } catch (e) { return []; }
  const out = [];
  traverse(ast, {
    JSXText(p) { const t = p.node.value.replace(/\s+/g, ' ').trim(); if (anyText(t)) out.push(t); },
    StringLiteral(p) {
      const v = p.node.value;
      if (skipContext(p)) return;
      if (!looksUi(v) && !(uiContext(p) && anyText(v))) return;
      // Argumenty JSXExpressionContainer w nie-UI atrybutach (style={...}) — pomijane przez skipContext rodzica.
      out.push(v);
    },
    TemplateLiteral(p) {
      if (p.parentPath.node.type === 'TaggedTemplateExpression') return;
      const q = p.node.quasis.map((x) => x.value.cooked ?? x.value.raw);
      if (skipContext(p)) return;
      let key = '';
      q.forEach((s, i) => { key += s; if (i < q.length - 1) key += `{${i}}`; });
      const words = key.replace(/\{\d\}/g, ' ');
      const textLike = /\p{L}{3,}/u.test(words) && (/\S\s+\S/.test(key.trim()) || /[ąćęłńóśźż]/i.test(words));
      if (!q.some((s) => looksUi(s.replace(/[{}]/g, ' '))) && !textLike && !(uiContext(p) && anyText(words))) return;
      if (/^[\s{}\d]*(px|ms|%|deg)?$/.test(words.trim())) return;
      if (!/\p{L}{2,}/u.test(key.replace(/\{\d\}/g, ''))) return;
      out.push(key);
    },
  });
  return out;
}

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, acc);
    else if (/\.(tsx?|jsx?)$/.test(e.name) && !SKIP_FILES.test(f.split(path.sep).join('/'))) acc.push(f);
  }
  return acc;
}

function dictKeys() {
  const keys = new Set();
  const dir = path.join(ROOT, 'src', 'i18n', 'en');
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.ts')) continue;
    const ast = parser.parse(fs.readFileSync(path.join(dir, f), 'utf8'), { sourceType: 'module', plugins: ['typescript'] });
    traverse(ast, { ObjectProperty(p) { const k = p.node.key; if (k.type === 'StringLiteral') keys.add(k.value); else if (k.type === 'Identifier') keys.add(k.name); } });
  }
  return keys;
}

const args = process.argv.slice(2);
const missingMode = args.includes('--missing');
const filter = args.find((a) => !a.startsWith('--')) ?? '';
const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))].filter((f) => f.includes(filter));
const have = dictKeys();
const seen = new Set();
const perFile = [];
let total = 0, missing = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  const strs = [...new Set(collect(f))].filter((s) => !seen.has(s));
  strs.forEach((s) => seen.add(s));
  const miss = strs.filter((s) => !have.has(s));
  total += strs.length; missing += miss.length;
  if (strs.length) perFile.push({ rel, n: strs.length, miss });
}
if (missingMode) {
  if (args.includes('--json')) console.log(JSON.stringify(Object.fromEntries(perFile.filter((x) => x.miss.length).map((x) => [x.rel, x.miss])), null, 1));
  else perFile.filter((x) => x.miss.length).forEach((x) => { console.log(`\n# ${x.rel}`); x.miss.forEach((s) => console.log(JSON.stringify(s))); });
} else {
  perFile.sort((a, b) => b.miss.length - a.miss.length).slice(0, 40).forEach((x) => console.log(`${String(x.miss.length).padStart(4)} / ${String(x.n).padStart(4)}  ${x.rel}`));
  console.log(`\nRazem: ${total} tekstów, w słowniku ${total - missing}, brakuje ${missing} (${files.length} plików)`);
}
