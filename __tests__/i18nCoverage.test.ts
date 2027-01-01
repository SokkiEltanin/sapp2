import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { makeTranslator, trPieces } from '@/i18n/translate';
import { EN, EN_WORDS } from '@/i18n/en';

// Każdy polski napis z kodu ma angielski odpowiednik (2027-01-01: klikanie po ekranach nie pokazuje błędów, pustych stanów
// i etykiet czytnika). Szablony sprawdzamy z podstawioną liczbą i z każdą gałęzią warunku. Nowy napis = wpis w src/i18n/en/*.
const ROOT = path.join(__dirname, '..');
// Słowniki rozpoznawania, dane i ekrany testowe (tryb deweloperski).
const SKIP_FILES = /i18n\/|facts|data\/|\.d\.ts$|factViz|receiptParser|receiptNames|receiptPhoto|bankNotification|bankMissed|vehicleMatch|recurringBills|productMemory|importedTagFix|settingsSearch|syncScope|nonFood|itemCategory|merchantMemory|goodThings|factText|dataImport|import-sapp|notifyTests|notify-test|alert-test|health-debug|safeStorage|webBigStore|bodyHit|taskDateParse|eventParse|billGuess|storeNames|appCategories|screenCategories/;
// Wywołania, których tekst nie trafia na ekran (dziennik błędów, nazwy kroków).
const SKIP_CALLS = /^(logError|bgLog|step|console\.\w+|fail|new RegExp|require|import|cleanTag|tagEq|append)$|\.(includes|startsWith|endsWith|indexOf|split|has)$/;
const PL = /[ąćęłńóśźż]/i;
const WORDS = /(^|[^\p{L}])(brak|nie|jest|dla|albo|oraz|tylko|razem|teraz|dodaj|wybierz|usun\p{L}*|zapisz|zmiana|zmiany|kwota|sklep|dni|temu|jeszcze|nowe|nowy|nowa|wszystkie|otwarte|stuknij|przytrzymaj|ustaw|wpisz)(?=$|[^\p{L}])/iu;

// Po angielsku nie może zostać polska resztka („3 payments z banku do zatwierdzenia”).
const LEFT = /(^|[^\p{L}])(z|ze|na|od|przy|przed|już|ile|temu|dni|jazdy|oraz|albo|jest|nie|dla)(?=$|[^\p{L}])/u;

const { tr } = makeTranslator(EN, EN_WORDS);
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));

function missing(file: string): string[] {
  const out: string[] = [];
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const vars = (n: ts.Expression): string[] => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isParenthesizedExpression(n)) return vars(n.expression);
    if (ts.isConditionalExpression(n) && n.condition.getText() === 'isEn') return vars(n.whenTrue);
    if (ts.isConditionalExpression(n)) return [...vars(n.whenTrue), ...vars(n.whenFalse)];
    if (ts.isBinaryExpression(n) && /^(\|\||\?\?)$/.test(n.operatorToken.getText())) return [...vars(n.left), ...vars(n.right)];
    if (ts.isTemplateExpression(n)) return tpl(n);
    if (ts.isCallExpression(n) && n.expression.getText() === 'plural') return n.arguments.slice(1).flatMap((a) => vars(a)).map(tr); // plural() tłumaczy samo
    return ['7'];
  };
  const tpl = (n: ts.TemplateExpression): string[] => n.templateSpans.reduce(
    (acc, s) => { const v = [...new Set(vars(s.expression))].slice(0, 4); return acc.flatMap((a) => v.map((x) => a + x + s.literal.text)).slice(0, 24); }, [n.head.text]);
  const ok = (s: string, label: boolean) => {
    const bad = (t: string) => PL.test(t.replace(/zł|Język|Kraków|“prąd”/g, '')) || (t === s && WORDS.test(t)) || LEFT.test(t.replace(/[\w-]+\.json/g, ''));
    return !bad(tr(s)) || (s.startsWith('· ') && !bad(tr(s.slice(2)))) || (s.startsWith('· ') && s.endsWith(':') && !bad(tr(`${s.slice(2)} 7`))) || (label && !bad(trPieces(tr, s))) || (s.endsWith(':') && !bad(tr(`${s} 7`))); // „Usunięto: ” + nazwa
  };
  const visit = (n: ts.Node, inTpl: boolean, label = false) => {
    if (ts.isJsxAttribute(n) && /^accessibility(Label|Hint)$/.test(n.name.getText())) label = true;
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && SKIP_CALLS.test(n.expression.getText())) return;
    if (ts.isPropertyAssignment(n) && /^(kw)$/.test(n.name.getText())) return;
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return;
    let c: string[] = [];
    if (ts.isTemplateExpression(n) && !inTpl) { c = tpl(n); inTpl = true; } else if (ts.isJsxText(n)) c = [n.text]; // Text tłumaczy każde dziecko osobno
    else if (!inTpl && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n))) c = [n.text];
    for (const raw of c) {
      if (/^[MmLl\d][\d\s.,a-zA-Z-]*$/.test(raw.trim()) && /\d.*\d.*\d/.test(raw) && !/[a-z]{3}/.test(raw)) continue; // ścieżka SVG
      const s = raw.replace(/\s+/g, ' ').trim();
      if (/^\w+:\S+$|^toDataURL/.test(s) || !(PL.test(s) || (/ /.test(s) && (WORDS.test(s) || LEFT.test(s))))) continue; // „food:słodycze” = klucz
      if (!ok(s, label)) {
        const t = tr(s);
        out.push(`${path.relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${s.slice(0, 200)}${t === s ? '' : `  ⇒  ${t.slice(0, 120)}`}`);
        break;
      }
    }
    ts.forEachChild(n, (k) => visit(k, inTpl, label));
  };
  visit(sf, false);
  return out;
}

test('każdy napis z kodu ma tłumaczenie', () => {
  const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'app'))].filter((f) => !SKIP_FILES.test(f));
  expect(files.length).toBeGreaterThan(200);
  expect(files.flatMap(missing)).toEqual([]);
});
