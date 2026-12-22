OBSTEPS.push({k:'ultraOB',q:'Ultra-Health Mode?',s:'Optional. You can change this later in Settings.',custom:1});
function obUltra(){if(S.ultra.on){S.ultra.on=false;S.ultra.strict=false;save();vib(8);render();return}if(!S.ultra.ack)return ultraDisclaimer();S.ultra.on=true;save();vib(8);render()}
function obStrict(){if(!S.ultra.on||fastOff())return;S.ultra.strict=!S.ultra.strict;save();vib(8);render()}
const _fobUO=finishOB;finishOB=function(){const f=OB.active&&fastOff();_fobUO();if(f&&S.ultra.strict){S.ultra.strict=false;save()}};
const _onbUO=V.onboard;V.onboard=()=>{const s=OBSTEPS[OB.step];if(!(OB.active||!S.profile)||s?.k!=='ultraOB')return _onbUO();
 const st=OB.step,on=!!S.ultra.on,fo=!fastOff(),sk=!!S.ultra.strict,row=(id,t,d,v,fn)=>`<div class="afrow" id="${id}"><span>${t}<small class="t-caption" style="display:block;font-weight:400">${d}</small></span><button class="sw ${v?'on':''}" role="switch" aria-checked="${v}" aria-label="${t}" onclick="${fn}()"><i></i></button></div>`;
 return`<div class="ob"><div class="flex" style="flex:none"><button class="iconbtn" style="flex:none" onclick="OB.step--;render('pop')">‹</button><div class="obbar" style="margin:0"><i style="width:${(st+1)/OBSTEPS.length*100}%"></i></div><span class="muted" style="flex:none">${st+1}/${OBSTEPS.length}</span></div>
 <div style="margin-top:26px"><h2>${s.q}</h2><p class="muted">${s.s}</p></div>
 <div class="card" style="margin-top:var(--s3)">${row('obultra','Ultra-Health Mode','Hard daily limits for sugar, fats, sodium and cholesterol, plus health warnings.',on,'obUltra')}
 ${on&&fo?row('obstrict','Strict fasting window','Block food logging outside your eating window.',sk,'obStrict'):''}</div>
 <div style="flex:1"></div><button class="btn sec2" onclick="if(S.ultra.on){S.ultra.on=false;S.ultra.strict=false;save()}OB.step++;render('push')">Skip</button><button class="btn" style="margin-top:var(--s1)" onclick="OB.step++;render('push')">Continue</button></div>`};
const obOnUltra=()=>OB.active&&OBSTEPS[OB.step]?.k==='ultraOB';
const _tgUO=window.toggleUltra;window.toggleUltra=on=>{if(!obOnUltra())return _tgUO(on);const t=toast;toast=()=>{};try{return _tgUO(on)}finally{toast=t}};
const _scpUO=suggestCP;suggestCP=k=>{const v=_scpUO(k);return Number.isFinite(v)&&v>0?v:null};
const _onbCP=V.onboard;V.onboard=()=>{const h=_onbCP(),s=OBSTEPS[OB.step];if(!s||!['dreamWeight','dreamBF'].includes(s.k)||suggestCP(s.k)!=null)return h;return h.replace(/<div class="coach t" style="margin-top:14px;text-align:left"><span class="ci">🎯<\/span>[\s\S]*?<\/div>(?=<div id="dreamw">)/,'')};
if(!S.profile)render();
