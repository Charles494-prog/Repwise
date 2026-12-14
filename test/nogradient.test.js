const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = process.env.RW_WWW || path.join(__dirname, '..', 'www');
const RX = /gradient\(|<\s*(linear|radial)Gradient|url\(#[^)]*grad/gi;
function files(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : files(path.join(d, e.name))) : /\.(js|html|css)$/.test(e.name) ? [path.join(d, e.name)] : []); }
function rankScoped(src, at) {
  const stack = [];
  let start = 0;
  for (let i = 0; i < at; i++) {
    const c = src[i];
    if (c === '{') { stack.push(src.slice(start, i)); start = i + 1; }
    else if (c === '}') { stack.pop(); start = i + 1; }
    else if (c === ';') start = i + 1;
  }
  return stack.some(s => /data-rank/.test(s));
}
function hits(root) {
  const out = [];
  for (const f of files(root)) {
    const src = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
    for (const m of src.matchAll(RX)) {
      if (rel === 'themeui.js' && rankScoped(src, m.index)) continue;
      out.push(`${rel}:${src.slice(0, m.index).split('\n').length}`);
    }
  }
  return out;
}
test('no CSS or SVG gradients in www/ outside rank-scoped themeui.js rules', () => {
  assert.deepEqual(hits(ROOT), [], 'gradient found');
});
test('rank-scoped exemption only covers data-rank selectors', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rw-ng-'));
  try {
    fs.writeFileSync(path.join(dir, 'themeui.js'), "const c=`body[data-rank=gold] .card{background:linear-gradient(#000,#111)}\n.card{background:radial-gradient(#000,#111)}`;");
    fs.writeFileSync(path.join(dir, 'x.js'), "const s='<linearGradient id=\"a\"/>';");
    assert.deepEqual(hits(dir), ['themeui.js:2', 'x.js:1']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
