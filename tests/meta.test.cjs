'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const damage=require('../data/damage.json');
const meta=require('../web/meta.js');
const api=require('../web/game.js')(db);
const mode='mode_single_20';
const read=(params={},history=[],scope='match',offers=[])=>meta.board(db,damage,api.sanitize({mode,...params}),history,scope,offers);
const target=meta.routes.find(x=>x.name==='灵巧棘刺');
const row=(result,name)=>result.rows.find(r=>r.name===name);
const win=(time,outcome='win')=>({time,mode,outcome,strategy:'band_prepfin',lineup:target.anchors.map(name=>({name}))});

test('22 个阵容样本、26 个开局策略、51 次搭配均可在本季数据库查到',()=>{
  const r=read({},[],'sample');
  assert.equal(r.team.rows.length,22);
  assert.equal(r.strategy.rows.length,26);
  assert.equal(r.strategy.rows.reduce((n,x)=>n+x.links.length,0),51);
  assert.equal(new Set(meta.routes.map(x=>x.name)).size,22);
  for(const x of meta.routes){
    assert.equal(x.anchors.length,3);
    assert.equal(new Set([...x.anchors,...x.flex]).size,x.anchors.length+x.flex.length);
    for(const n of [...x.anchors,...x.flex])assert.ok(api.ops.has(n),n);
    for(const p of x.needs)assert.ok(db.pacts.some(t=>t.name===p),p);
    for(const n of x.bands)assert.ok(db.strategies.some(t=>t.name===n),n);
  }
  assert.equal(row(r.strategy,'二重奏').links.length,5);
  assert.equal(row(r.team,'六维 6222').family,3);
  assert.deepEqual(r.team.groups.map(g=>g.label),['夯','顶级','人上人','NPC','拉完了']);
  assert.equal(r.total,0);
});
test('分档保留并列，不重复计入整备区或第二张同名牌',()=>{
  const sample=read({lineup:['海沫','海沫',{name:'棘刺',bench:true}]});
  assert.equal(row(sample.team,target.name).used,1);
  for(const {groups,rows} of [sample.team,sample.strategy]){
    assert.deepEqual(groups.flatMap(g=>g.rows),rows);
    const levels=new Map();
    for(const group of groups)for(const x of group.rows){
      if(levels.has(x.score))assert.equal(levels.get(x.score),group.label);
      levels.set(x.score,group.label);
    }
  }
});
test('这把优先现成关键牌、策略和候选，攻略榜次序不随禁牌变化',()=>{
  const r=read({lineup:target.anchors,strategy:'band_prepfin'});
  assert.equal(r.team.rows[0].name,target.name);
  assert.equal(r.team.rows[0].compatible,true);
  const open=read({},[],'match',['band_prepfin']);
  assert.ok(row(open.strategy,'强制休整').seen);
  assert.ok(row(open.strategy,'强制休整').fit>row(read().strategy,'强制休整').fit);
  const sample=x=>read(x,[],'sample').team.rows.map(r=>r.id);
  assert.deepEqual(sample({bans:['棘刺']}),sample({}));
});
test('阵容受限时列明缺牌、专属策略与模式限制，未把不完整盟约整体禁用',()=>{
  const r=read({bans:['海沫'],strategy:'band_bond'});
  assert.equal(row(r.team,target.name),undefined);
  assert.ok(r.team.waiting.find(t=>t.name===target.name).blocked.some(reason=>reason.includes('海沫')));
  assert.ok(r.team.waiting.find(t=>t.name==='大丑速本').blocked.some(reason=>reason.includes('暴躁铁皮')));
  assert.ok(row(read({incomplete:['伊比利亚']}).team,target.name));
  assert.equal(row(read({mode:'mode_single_1'}).team,target.name),undefined);
  assert.equal(row(read({mode:'mode_single_funny'}).strategy,'正直教官'),undefined);
});
test('战绩只数同难度已结算的局，重复导入、整备替补和未结算不会混进阵容统计',()=>{
  const h=[win(1),win(1),win(2,'lose'),win(3,'unknown'),{...win(4),mode:'mode_multi_normal'}];
  const low=read({},h,'history');
  assert.equal(low.total,2);assert.equal(low.team.rows.length,0);
  assert.equal(low.team.waiting[0].games,2);
  h.push(win(5),{...win(6),lineup:[{name:'棘刺',bench:true},{name:'海沫'},{name:'流明'}]});
  const full=read({},h,'history');
  assert.equal(full.total,4);
  assert.equal(full.team.rows[0].wins,2);
  assert.equal(full.team.rows[0].games,3);
  assert.equal(full.team.rows[0].score,.6);
  assert.equal(full.strategy.rows[0].wins,3);
  assert.equal(full.strategy.rows[0].games,4);
  assert.ok(row(read({},h).team,target.name).bonus>0);
});
test('本机战绩可查看攻略未列的策略，局数不足不降档',()=>{
  const h=[1,2,3].map(i=>({...win(i,'lose'),strategy:'band_amiya'}));
  const r=read({},h,'history');
  assert.equal(r.strategy.groups[4].rows[0].name,'众志合一');
  assert.equal(r.strategy.groups[4].rows[0].links.length,0);
  assert.equal(read({},h.slice(1),'history').strategy.rows.length,0);
});
test('追牌不包含局内已有、禁用、已标记、跳过、自选或分队赠送的牌',()=>{
  const pick=(route,p={})=>meta.targets(route,api.sanitize(p),db);
  assert.deepEqual(pick(target,{lineup:['棘刺'],bans:['海沫'],marked:['流明']}),[]);
  assert.deepEqual(pick(target,{skip:['海沫']}),['棘刺','流明']);
  assert.ok(!pick(meta.routes.find(x=>x.name==='大丑速本')).includes('暴躁铁皮'));
  assert.ok(!pick(meta.routes.find(x=>x.name==='大变莫菲丝')).includes('莫菲丝'));
});
