'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const training=require('../web/training.js');
const db=JSON.parse(fs.readFileSync(path.join(__dirname,'../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const sim=require('../web/damage.js').create(require('../data/damage.json'));
const api=training.create(db),o=api.cards.get('棘刺'),id=o.skills[2].id,mod=o.modules[0].id;
const r={...training.draft(o),trust:189,potential:6,level:90,skill:id,module:mod,masteries:{[id]:3},ranks:{[mod]:2}};
test('all training records round-trip through JSON and defaults',()=>{
 const records=Object.fromEntries(db.ops.map(x=>[x.name,training.draft(x)]));
 const restored=api.decode('\uFEFF'+api.encode(records));
 assert.deepEqual(restored.skipped,[]);assert.deepEqual(restored.records,records);
});
test('reject malformed records, keep known fields only',()=>{
 const records={无此干员:r,棘刺:{...r,xyz:true},锏:{...r},空弦:{...training.draft(api.cards.get('空弦')),trust:201}};
 const restored=api.decode(api.encode(records));
 assert.deepEqual(restored.skipped,['无此干员','锏','空弦']);assert.equal(restored.records.棘刺.xyz,undefined);
 for(const v of [{level:91},{level:-3},{phase:1,level:81},{masteries:{[id]:4}},{ranks:{[mod]:0}},{skillLevel:'3'},{module:'bad'}])
   assert.throws(()=>training.normalize(o,{...r,...v}));
 assert.throws(()=>api.decode('{}'));assert.throws(()=>api.decode(' '.repeat(2097153)));
});
test('apply to matching positions, keep field state and equipment, preserve missing entries',()=>{
 const rows=[{name:'棘刺',elite:false,x:3,y:4,equipment:['维式重锤']},{name:'棘刺',bench:true,elite:true},{name:'锏',elite:true}];
 const {lineup,applied,missing}=api.project(rows,{棘刺:r});
 assert.deepEqual(applied,['棘刺','棘刺']);assert.deepEqual(missing,['锏']);assert.equal(lineup[2],rows[2]);assert.equal(rows[0].level,undefined);
 assert.equal(lineup[0].elite,false);assert.equal(lineup[1].bench,true);assert.equal(lineup[0].x,3);
 assert.deepEqual(lineup[0].equipment,rows[0].equipment);assert.equal(lineup[0].mastery,3);assert.equal(lineup[0].rank,2);
 const state=sim.init({lineup,db});
 for(const [k,v] of Object.entries({potential:5,trust:100,skill:2,rank:2,module:mod,cult:3}))assert.equal(state.u[k],v,k);
 assert.ok(sim.compute(state.u,state.env,state.team).cycle>0);
 const changed=sim.init({lineup:[{...lineup[0],skill:o.skills[1].id,potential:1,trust:14,module:''}],db}).u;
 assert.equal(changed.skill,1);assert.equal(changed.potential,0);assert.equal(changed.module,'none');assert.equal(changed.trust,14);
});
test('cultivation thresholds match season table',()=>{
 assert.deepEqual([[0,50],[1,80],[2,1],[2,59],[2,60],[2,90]].map(([phase,level])=>training.progress({phase,level})),[0,1,2,2,3,3]);
});
