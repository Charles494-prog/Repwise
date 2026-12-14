const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });

test('calorie track: corrupt food entries count as 0, never NaN', async () => {
  const t = new Date(), d = new Date(t.getTime() - 86400000), iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const food = { [iso(t)]: [['Rice', 500, 10, 100, 2], ['Bad', 'abc', null], null, ['Missing']], [iso(d)]: [['Egg', null, 6], ['Toast', 200, 4]], '2020-01-01': 'oops' }, burn = { [iso(t)]: 'abc', [iso(d)]: { x: 1 } };
  await p.open({ state: baseState({ food, burn }) });
  await p.waitFor({ js: "typeof V==='object'&&!!V.caltrack" }, 6000);
  const r = await p.eval(`trackRange='week';const h=V.caltrack();return {nan:/NaN/.test(h),total:/This week total/.test(h)}`);
  assert.ok(r.total); assert.equal(r.nan, false);
});

test('calorie track: year view shows exactly one Show all row', async () => {
  const food = {}, c = new Date();
  for (let i = 0; i < 120; i++) { const x = new Date(c.getTime() - i * 86400000); food[`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`] = [['Rice', 3000, 10, 100, 2]]; }
  await p.open({ state: baseState({ food }) });
  await p.waitFor({ js: "typeof V==='object'&&!!V.caltrack" }, 6000);
  const r = await p.eval(`window.__ctAll=0;trackRange='year';const h=V.caltrack();return (h.match(/Show all \\d+ days/g)||[]).length`);
  assert.equal(r, 1);
});
