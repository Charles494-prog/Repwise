const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const until = (c, ms = 4000) => `await (async()=>{const __e=Date.now()+${ms};while(!(${c})){if(Date.now()>__e)throw new Error(${JSON.stringify('waitFor timed out: ' + c)});await new Promise(r=>setTimeout(r,25))}})();`;

test('risky deficit: tapping "Use this deficit" on the confirm sheet saves it', async () => {
  await p.open({ state: baseState(), clock: '2026-11-23T10:00:00', autoDialogs: false });
  const r = await p.eval(`deficitSheet();${until(`$('#dfr')`)}$('#dfr').value=1500;updDeficit();
    [...document.querySelectorAll('#sheet button')].find(b=>/Save deficit/.test(b.innerText)).click();
    ${until(`[...document.querySelectorAll('#sheet button')].some(b=>/Use this deficit/.test(b.innerText))`)}
    [...document.querySelectorAll('#sheet button')].find(b=>/Use this deficit/.test(b.innerText)).click();
    await new Promise(r=>setTimeout(r,300));return {d:S.profile.deficit,body:document.body.innerText}`);
  assert.equal(r.d, 1500);
  assert.match(r.body, /Deficit set to 1500/);
  assert.deepEqual(p.errors, []);
});
