// Minimal CDP harness: serves www/ and drives headless Chromium (Brave/Chrome) at 390x844.
// No dependencies — uses Node's built-in http, child_process and WebSocket.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), os = require('node:os');
const ROOT = process.env.RW_WWW || path.join(__dirname, '..', '..', 'www');
const BROWSERS = [process.env.CHROME, '/usr/bin/brave-browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, r) => {
      const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}
const STALE_MS = 15 * 60 * 1000, live = new Set();
function killUsersOf(dir) {
  if (process.platform !== 'linux') return;
  let pids = []; try { pids = fs.readdirSync('/proc').filter(n => /^\d+$/.test(n)); } catch (e) { return; }
  for (const pid of pids) { let cmd = ''; try { cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); } catch (e) { continue; }
    if (cmd.includes(`--user-data-dir=${dir}`)) try { process.kill(+pid, 'SIGKILL'); } catch (e) {} }
}
function sweepStale() {
  const tmp = os.tmpdir(); let names = []; try { names = fs.readdirSync(tmp).filter(n => n.startsWith('rw-e2e-')); } catch (e) { return; }
  for (const n of names) { const d = path.join(tmp, n);
    try { if (Date.now() - fs.statSync(d).mtimeMs < STALE_MS) continue; } catch (e) { continue; }
    killUsersOf(d); try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
}
function cleanupAll() { for (const { proc, dir } of live) { try { proc.kill('SIGKILL'); } catch (e) {} killUsersOf(dir); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} } live.clear(); }
sweepStale();
process.on('exit', cleanupAll);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { cleanupAll(); process.exit(128 + (sig === 'SIGINT' ? 2 : 15)); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FX_DEFAULT = process.env.RW_E2E_FX === '1';

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = []; this.logs = [];
    ws.onmessage = m => { const d = JSON.parse(m.data);
      if (d.id && this.pending.has(d.id)) { const { res, rej } = this.pending.get(d.id); this.pending.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') this.errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled') { const t = d.params.args.map(a => a.value ?? a.description).join(' '); this.logs.push(`[${d.params.type}] ${t}`); if (d.params.type === 'error') this.errors.push(t); } }; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.pending.set(id, { res, rej })); }
  async eval(expr) { const r = await this.send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
  // Load the app with optional initial state (object or raw string), fake clock (ISO/ms) and timezone.
  async open({ state, raw, clock, tz, autoDialogs = true, inject, fx = FX_DEFAULT } = {}) {
    const pre = [];
    if (!fx) pre.push(`(()=>{const css='*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;scroll-behavior:auto!important}';
      const add=()=>{if(document.getElementById('__e2eNoFx'))return;const st=document.createElement('style');st.id='__e2eNoFx';st.textContent=css;(document.head||document.documentElement).appendChild(st);if(document.body)document.body.dataset.fx='0'};
      window.__e2eNoFx=1;if(document.documentElement)add();document.addEventListener('DOMContentLoaded',add);
      if(document.documentElement)new MutationObserver((m,o)=>{if(document.body){add();o.disconnect()}}).observe(document.documentElement,{childList:true});})();`);
    if (inject) pre.push(inject);
    if (autoDialogs) pre.push(`window.confirm=()=>true;window.alert=()=>{};window.prompt=()=>null;window.__asked=[];
      Object.defineProperty(window,'askSheet',{configurable:true,set(f){window.__realAsk=f},get(){return (t,b,ok,onOk)=>{window.__asked.push(t);onOk&&onOk()}}});
      Object.defineProperty(window,'noticeSheet',{configurable:true,set(f){window.__realNotice=f},get(){return t=>{window.__asked.push(t)}}});`);
    if (clock !== undefined && state && state.__baseNow) {
      const off = new Date(clock).getTime() - state.__baseNow, b = state.__baseNow; state = JSON.parse(JSON.stringify(state));
      const mv = t => (t === b - 864e5 * 3 ? t + off : t);
      if (state.profile) state.profile.setTs = mv(state.profile.setTs);
      if (Array.isArray(state.weights)) state.weights = state.weights.map(w => [mv(w[0]), ...w.slice(1)]);
      if (state.goals?.weight) state.goals.weight.set = mv(state.goals.weight.set);
    }
    if (raw !== undefined || state !== undefined) pre.push(`if(!sessionStorage.__seeded){localStorage.clear();${raw !== undefined ? `localStorage.setItem('gq',${JSON.stringify(raw)});` : `localStorage.setItem('gq',${JSON.stringify(JSON.stringify(state))});`}sessionStorage.__seeded=1}`);
    else pre.push(`if(!sessionStorage.__seeded){localStorage.clear();sessionStorage.__seeded=1}`);
    if (clock !== undefined) pre.push(`(()=>{const off=${new Date(clock).getTime()}-Date.now();const R=Date;class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}};window.Date=D;window.__clockOff=off})();`);
    if (this._script) await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this._script });
    this._script = (await this.send('Page.addScriptToEvaluateOnNewDocument', { source: pre.join('\n') })).identifier;
    await this.send('Emulation.setTimezoneOverride', { timezoneId: tz || '' }).catch(() => {});
    await this.send('Runtime.evaluate', { expression: 'sessionStorage.clear()' }).catch(() => {});
    this.errors = [];
    await this.send('Page.navigate', { url: this.base + '/index.html' }); await sleep(120); await this.ready();
  }
  async reload() { await this.send('Page.reload'); await sleep(120); await this.ready(); }
  // Wait until every app script has run (a fixed delay was flaky as the app grew).
  async ready() { let ok = false; for (let i = 0; i < 150; i++) { const r = await this.send('Runtime.evaluate', { expression: "document.readyState==='complete'&&typeof V!=='undefined'&&!!V.train&&typeof afSearch==='function'&&typeof startActivity==='function'", returnByValue: true }).catch(() => null); if (r?.result?.value) { ok = true; break; } await sleep(100); } if (!ok) throw new Error('page did not finish loading'); await sleep(150); }
  async waitFor(what, timeout = 5000) {
    const expr = typeof what === 'function' ? `return await (${what.toString()})()`
      : typeof what === 'object' ? `return (${what.js})` : `return !!document.querySelector(${JSON.stringify(what)})`;
    const end = Date.now() + timeout; let last;
    for (;;) { try { last = await this.eval(expr); if (last) return last; } catch (e) { last = e; }
      if (Date.now() > end) throw new Error(`waitFor timed out after ${timeout}ms: ${typeof what === 'function' ? what.toString().slice(0, 80) : JSON.stringify(what)}${last instanceof Error ? ' (' + last.message + ')' : ''}`);
      await sleep(25); }
  }
  async shot(file) { const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }
}

function page0Fail(proc, srv, dir, entry) { try { proc.kill('SIGKILL'); } catch (e) {} srv.close(); killUsersOf(dir); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} live.delete(entry); }
async function launch() {
  const srv = await serve(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-e2e-'));
  const bin = BROWSERS.find(b => fs.existsSync(b)); if (!bin) throw new Error('No Chromium-based browser found; set CHROME=/path/to/chrome');
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  const entry = { proc, dir }; live.add(entry);
  let port, ver; for (let i = 0; i < 200 && !ver; i++) { await sleep(50);
    if (!port) { try { port = +fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0] || 0; } catch (e) {} if (!port) continue; }
    ver = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).catch(() => null); }
  if (!ver) { page0Fail(proc, srv, dir, entry); throw new Error('Browser did not expose DevTools'); }
  const t = ver.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const page = new Page(ws); page.base = `http://127.0.0.1:${srv.address().port}`;
  await page.send('Runtime.enable'); await page.send('Page.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  page.close = async () => { try { try { ws.close(); } catch (e) {} if (process.platform === 'win32') { try { require('node:child_process').execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' }); } catch (e) {} } else proc.kill('SIGKILL'); srv.close(); killUsersOf(dir); fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} live.delete(entry); };
  return page;
}

// A fully onboarded profile so tests can start inside the app.
function baseState(over = {}) {
  const now = Date.now();
  const st = Object.assign({ profile: { name: 'Tester', goal: 'cut', sex: 'm', age: 30, height: 180, weight: 90, build: 'average', activity: 1.375, deficit: 500, setTs: now - 864e5 * 3 },
    weights: [[now - 864e5 * 3, 90]], goals: { weight: { target: 85, start: 90, down: true, set: now - 864e5 * 3, done: null } }, startDate: null, quests: {} }, over);
  return Object.defineProperty(st, '__baseNow', { value: now, enumerable: false });
}
module.exports = { launch, baseState, sleep, waitFor: (page, what, timeout) => page.waitFor(what, timeout) };
