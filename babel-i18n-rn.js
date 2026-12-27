// Wersja angielska (2026-12-16): w kodzie appki (app/, src/ poza src/i18n/) importy `Text`, `TextInput`, `Alert`
// z 'react-native' idą z src/i18n/rn.tsx (te same komponenty, tekst przez tr()). Biblioteki bez zmian.
const path = require('path');

const ROOT = __dirname;
const RN_I18N = path.join(ROOT, 'src', 'i18n', 'rn');
const NAMES = new Set(['Text', 'TextInput', 'Alert']);

module.exports = function i18nRn({ types: t }) {
  return {
    name: 'i18n-rn',
    visitor: {
      // `accessibilityLabel={…}` → `accessibilityLabel={_trLabel(…)}` (2026-12-27: TalkBack mówił po polsku).
      Program: {
        exit(p, state) {
          if (!state.trLabel) return;
          let target = path.relative(path.dirname(state.filename), RN_I18N).split(path.sep).join('/');
          if (!target.startsWith('.')) target = './' + target;
          p.unshiftContainer('body', t.importDeclaration([t.importSpecifier(t.identifier('_trLabel'), t.identifier('trLabel'))], t.stringLiteral(target)));
        },
      },
      JSXAttribute(p, state) {
        if (p.node.name.name !== 'accessibilityLabel' || !p.node.value) return;
        const rel = path.relative(ROOT, state.filename || '');
        if (rel.startsWith('..') || !(rel.startsWith('app' + path.sep) || rel.startsWith('src' + path.sep)) || rel.startsWith(path.join('src', 'i18n') + path.sep)) return;
        const v = p.node.value;
        const expr = t.isJSXExpressionContainer(v) ? v.expression : v;
        if (t.isJSXEmptyExpression(expr) || (t.isCallExpression(expr) && t.isIdentifier(expr.callee, { name: '_trLabel' }))) return;
        p.node.value = t.jsxExpressionContainer(t.callExpression(t.identifier('_trLabel'), [expr]));
        state.trLabel = true;
      },
      ImportDeclaration(p, state) {
        if (p.node.source.value !== 'react-native' || p.node.importKind === 'type') return;
        const file = state.filename || '';
        const rel = path.relative(ROOT, file);
        if (rel.startsWith('..') || !(rel.startsWith('app' + path.sep) || rel.startsWith('src' + path.sep))) return;
        if (rel.startsWith(path.join('src', 'i18n') + path.sep)) return;
        const moved = p.node.specifiers.filter((s) => t.isImportSpecifier(s) && s.importKind !== 'type'
          && NAMES.has(s.imported.name || s.imported.value));
        if (!moved.length) return;
        p.node.specifiers = p.node.specifiers.filter((s) => !moved.includes(s));
        let target = path.relative(path.dirname(file), RN_I18N).split(path.sep).join('/');
        if (!target.startsWith('.')) target = './' + target;
        const decl = t.importDeclaration(moved, t.stringLiteral(target));
        if (p.node.specifiers.length) p.insertAfter(decl); else p.replaceWith(decl);
      },
    },
  };
};
