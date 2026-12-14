const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
const GEO = `(()=>{let i=0;const pos=()=>({coords:{latitude:14.5547+i*0.0002,longitude:121.0244+i*0.0001,accuracy:8},timestamp:Date.now()});
 navigator.geolocation.getCurrentPosition=ok=>setTimeout(()=>ok(pos()),30);
 navigator.geolocation.watchPosition=ok=>setInterval(()=>{i++;ok(pos())},200);navigator.geolocation.clearWatch=t=>clearInterval(t);
 navigator.permissions.query=async()=>({state:'granted',onchange:null});})();`;
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });

for (const [name, height] of [['a normal phone', 844], ['a short phone', 640]]) {
  for (const format of ['1:1', '3:1', 'free']) {
    test(`the live map is visible on ${name} with animations on (${format})`, async () => {
      await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: true });
      await p.open({ state: baseState(), inject: GEO, fx: true });
      await p.eval(`trainSub='run';go('train');const f=${JSON.stringify(format)};ivPick(FORMATS.some(x=>x[0]===f)?f:'free');await goActivity()`);
      await p.waitFor('.rl');
      const seen = [];
      for (const wait of [60, 900]) {
        await new Promise(r => setTimeout(r, wait));
        seen.push(await p.eval(`const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return{top:r.top,left:r.left,width:r.width,height:r.height}};
          const panel=b('.rl-panel'),map=b('.rl-map .leaflet-container'),x=innerWidth/2,y=map?map.top+(panel.top-map.top)*.6:0,hit=document.elementFromPoint(x,y);
          return {map,panel,hit:!!hit?.closest('.rl-map'),visible:map?panel.top-map.top:0}`));
      }
      if (process.env.RW_SHOT) await p.shot(`${process.env.RW_SHOT}-${height}-${format.replace(':', '-')}.png`);
      for (const s of seen) {
        assert.ok(s.map, 'map exists');
        assert.ok(s.visible >= height * .3, `only ${Math.round(s.visible)}px of map is visible: ${JSON.stringify(s)}`);
        assert.ok(s.map.width >= 380 && Math.abs(s.map.left) < 2 && Math.abs(s.map.top) < 2, JSON.stringify(s.map));
        assert.ok(s.hit, 'something covers the map');
      }
      assert.deepEqual(p.errors, []);
    });
  }
}
