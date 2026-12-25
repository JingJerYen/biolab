// Translator's tool: lists the text in a source file, then writes the translations back as tr(en, zh).
//
//   node scripts/tr-tool.mjs extract <file.js> ...   writes shots/tr/<name>.strings.json
//   node scripts/tr-tool.mjs apply <file.js> ...     reads  shots/tr/<name>.zh.json
//
// <name>.strings.json is a numbered list of every string in the file that might be prose:
//   { "n": 12, "line": 87, "key": "title", "en": "Add 3 drops of phenolphthalein indicator" }
// A template literal shows each ${...} as {0}, {1}, ... and lists the expressions in "exprs".
//
// <name>.zh.json, written by the translator, maps a number to its Chinese text:
//   { "12": "加入 3 滴酚酞指示劑", "13": null }
// Leave out a number, or give null, for anything that is not prose (an id, a formula, a unit).
// In a template's translation write the same {0}, {1}, ... placeholders.
//
// apply wraps each translated string in place as tr(<the original literal>, '<中文>') and adds `tr` to
// the import from src/define.js. The English is never altered. See docs/TRANSLATING.md.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { COLOR, SKIP_KEYS } from './i18n-keys.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = path.join(root, 'shots', 'tr');


function load(file) {
  const src = readFileSync(file, 'utf8');
  return { src, sf: ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS) };
}

/** Names of the properties a node sits inside, nearest first. */
function keys(node) {
  const out = [];
  for (let n = node.parent; n; n = n.parent) if (ts.isPropertyAssignment(n)) out.push(n.name.getText().replace(/^['"`]|['"`]$/g, ''));
  return out;
}

const isText = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n);

/** Is this literal already an argument of tr(...)? */
function insideTr(node) {
  for (let n = node.parent; n; n = n.parent) if (ts.isCallExpression(n) && n.expression.getText() === 'tr') return true;
  return false;
}

/** The text of a literal as the translator should see it, with ${...} shown as {0}, {1}, ... */
function shown(node) {
  if (!ts.isTemplateExpression(node)) return { en: node.text, exprs: undefined };
  let en = node.head.text;
  const exprs = [];
  node.templateSpans.forEach((sp, i) => {
    exprs.push(sp.expression.getText());
    en += `{${i}}${sp.literal.text}`;
  });
  return { en, exprs };
}

/** Every literal in the file that might be prose, in source order. */
function candidates(sf) {
  const list = [];
  const visit = (node) => {
    if (isText(node)) {
      const p = node.parent;
      const k = keys(node);
      const { en } = shown(node);
      const skip =
        insideTr(node) ||
        ts.isImportDeclaration(p) || ts.isExportDeclaration(p) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        (ts.isElementAccessExpression(p) && p.argumentExpression === node) ||
        (ts.isBinaryExpression(p) && /^[=!]==?$/.test(p.operatorToken.getText())) ||
        ts.isCaseClause(p) ||
        SKIP_KEYS.has(k[0]) || (k[0] === 'name' && k[1] === 'indicator') ||
        COLOR.test(en) ||
        !/[a-z]{2,}/.test(en.replace(/\{\d+\}/g, ''));
      if (!skip) list.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return list;
}

const hash = (s) => createHash('sha1').update(s).digest('hex');
const nameOf = (file) => path.basename(file).replace(/\.js$/, '');
const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')}'`;

function extract(file) {
  const { src, sf } = load(file);
  const items = candidates(sf).map((node, i) => {
    const { en, exprs } = shown(node);
    return { n: i + 1, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, key: keys(node)[0] || '', en, ...(exprs ? { exprs } : {}) };
  });
  mkdirSync(work, { recursive: true });
  const out = path.join(work, `${nameOf(file)}.strings.json`);
  writeFileSync(out, `${JSON.stringify({ file: path.relative(root, path.resolve(file)), hash: hash(src), items }, null, 1)}\n`);
  console.log(`${path.relative(root, out)}: ${items.length} strings`);
}

function apply(file) {
  const { src, sf } = load(file);
  const name = nameOf(file);
  const strings = JSON.parse(readFileSync(path.join(work, `${name}.strings.json`), 'utf8'));
  if (strings.hash !== hash(src)) throw new Error(`${file} has changed since it was extracted: run extract again and renumber`);
  const zh = JSON.parse(readFileSync(path.join(work, `${name}.zh.json`), 'utf8'));
  // Find each numbered string again by its line and text, not by re-deriving the list, so a translation
  // can never land on a different string than the one the translator was shown.
  const all = [];
  const collect = (node) => {
    if (isText(node) && !insideTr(node)) all.push(node);
    ts.forEachChild(node, collect);
  };
  collect(sf);
  const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const byNumber = new Map(strings.items.map((it) => [String(it.n), it]));
  const target = new Map();
  for (const [k, t] of Object.entries(zh)) {
    const it = byNumber.get(k);
    if (!it) throw new Error(`${name}.zh.json: there is no string number ${k}`);
    if (typeof t !== 'string' || !t.trim()) continue;
    const node = all.find((n) => !target.has(n) && lineOf(n) === it.line && shown(n).en === it.en);
    if (!node) throw new Error(`${name}: string ${k} (line ${it.line}) is no longer in the file: run extract again`);
    target.set(node, t);
  }
  const nodes = strings.items;

  /** New source text for a node, with every translated literal inside it wrapped. */
  const emit = (node) => {
    const t = target.get(node);
    if (t == null) return rebuild(node);
    if (!ts.isTemplateExpression(node)) return `tr(${node.getText()}, ${quote(t)})`;
    const spans = node.templateSpans;
    const used = new Set();
    const body = t.split(/(\{\d+\})/).map((part) => {
      const m = /^\{(\d+)\}$/.exec(part);
      if (!m) return part.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
      const sp = spans[Number(m[1])];
      if (!sp) throw new Error(`${name}: translation of line ${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1} uses ${part}, which the English does not have`);
      used.add(Number(m[1]));
      return `\${${emit(sp.expression)}}`;
    }).join('');
    if (used.size !== spans.length) throw new Error(`${name}: translation of line ${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1} must use every placeholder {0}..{${spans.length - 1}}: ${t}`);
    return `tr(${rebuild(node)}, \`${body}\`)`;
  };
  const rebuild = (node) => {
    let out = '';
    let pos = node === sf ? 0 : node.getStart();
    ts.forEachChild(node, (c) => {
      if (c.getStart() < pos) return;
      out += src.slice(pos, c.getStart()) + emit(c);
      pos = c.getEnd();
    });
    return out + src.slice(pos, node === sf ? src.length : node.getEnd());
  };

  let next = emit(sf);
  if (target.size && !/import \{[^}]*\btr\b[^}]*\} from '[^']*(define|lang)\.js'/.test(next)) {
    const before = next;
    next = next.replace(/import \{([^}]*)\} from '([^']*define\.js)';/, (m, names, from) => `import {${names.replace(/\s*$/, '')}, tr } from '${from}';`);
    if (next === before) {
      // not an experiment file: import tr straight from src/lang.js
      let rel = path.relative(path.dirname(path.resolve(file)), path.join(root, 'src', 'lang.js')).split(path.sep).join('/');
      if (!rel.startsWith('.')) rel = `./${rel}`;
      const line = `import { tr } from '${rel}';\n`;
      const at = next.search(/^import /m);
      next = at >= 0 ? next.slice(0, at) + line + next.slice(at) : line + next;
    }
  }
  writeFileSync(file, next);
  console.log(`${path.relative(root, path.resolve(file))}: ${target.size} of ${nodes.length} strings translated`);
}

const [cmd, ...files] = process.argv.slice(2);
if (!['extract', 'apply'].includes(cmd) || !files.length) {
  console.error('usage: node scripts/tr-tool.mjs extract|apply <file.js> ...');
  process.exit(2);
}
let failed = 0;
for (const f of files) {
  try {
    (cmd === 'extract' ? extract : apply)(f);
  } catch (e) {
    failed++;
    console.error(`${f}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
