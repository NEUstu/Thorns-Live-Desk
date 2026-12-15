'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const damageData=require('../data/damage.json');
const maps=require('../data/maps.json');
const Insight=require('../web/insight.js');
const Damage=require('../web/damage.js');
const match=require('../web/game.js')(db);
const tide=require('../web/tide.js')(db);
const live=Insight.create(db,damageData,maps);
function context(x){
  const c=match.sanitize(x);
  return {...c,db,bonds:match.bonds(c)};
}
const read=(x,options)=>live.read(context(x),options);

test('空编队提供可操作的建议，不假定已选策略、战斗数据或领袖',()=>{
  const {stack,boss,strategy}=read({});
  assert.equal(strategy.current,null);
  assert.equal(strategy.choices.length,3);
  assert.match(strategy.hint,/未核对/);
  assert.match(stack.hint,/空弦/);
  assert.equal(stack.enabled,false);
  assert.equal(boss.ready,false);
  assert.equal(boss.damage,null);
  assert.match(boss.hint,/选择/);
  assert.doesNotMatch(read({bans:['空弦','华法琳']}).stack.hint,/空弦|华法琳/);
  assert.equal(read({lineup:[{name:'棘刺',bench:true}],boss:'矩兽'}).boss.ready,false);
});

test('推荐按候选、难度、上场精锐和经济变化重排，已选策略独立呈现',()=>{
  const c={lineup:[{name:'艾雅法拉',elite:true},{name:'棘刺',elite:true,bench:true}],strategy:'band_ioleta'};
  const opt={candidates:['band_protect','正直教官',{id:'band_upgrade'},'band_ioleta']};
  const r=read(c,opt).strategy;
  assert.match(r.current.reason,/1 名精锐.*10%/);
  assert.deepEqual(r.choices.map(s=>s.id),['band_limit','band_upgrade']);
  assert.equal(read({...c,mode:'mode_single_funny'},opt).strategy.choices.length,1);
  assert.match(read({...c,money:9,spend:4,strategy:'band_cannot'}).strategy.current.reason,/结余 5/);
  assert.match(read({...c,money:9,spend:5,strategy:'band_cannot'}).strategy.current.reason,/还差 1/);
  assert.equal(read(c,{candidates:['不认识的策略']}).strategy.choices.length,0);
});

test('精准单轮试算与专项计算器对齐，区分初始层数、开技假设和辅助朝向',()=>{
  const c=context({round:7,strategy:'band_limit',layers:{精准:{permanent:77,temporary:9}},
    lineup:['霍尔海雅','空弦','华法琳','Mon3tr','阿米娅'],goals:['精准']});
  const state=tide.fromDesk(c,'霍尔海雅');
  state.times=4;
  const ref=tide.run(state,c.round,'精准');
  const {stack}=live.read(c,{casts:4});
  assert.equal(stack.enabled,true);
  assert.deepEqual([stack.permanent,stack.temporary,stack.casts],[77,9,4]);
  assert.deepEqual([stack.battle,stack.rest,stack.total,stack.max],[ref.battle,ref.rest,ref.total,ref.max]);
  assert.match(stack.placement,/华法琳.*朝向霍尔海雅.*Mon3tr/);
  assert.match(stack.hint,/假设已用正直教官/);
  assert.equal(live.read(c,{casts:0}).stack.battle,0);
  assert.equal(read({...c,round:15}).stack.rest,0);
});

test('空弦身前识别依赖位置和朝向，整备区不触发相邻，非专项队可用棋盘账单',()=>{
  const archet={name:'空弦',x:0,y:0,facing:'right'},friend={name:'霍尔海雅',x:1,y:0};
  assert.equal(read({lineup:[archet,friend]}).stack.rest,6);
  assert.equal(read({lineup:[{...archet,facing:'up'},friend]}).stack.rest,3);
  assert.equal(read({lineup:[archet,{...friend,bench:true}]}).stack.total,0);
  const other=read({lineup:['棘刺','艾雅法拉']}).stack;
  assert.equal(other.pact,'奥术');
  assert.equal(other.rest,2);
  assert.match(other.hint,/全场售价/);
  assert.match(read({lineup:['棘刺']}).stack.hint,/棘刺.*奥术.*1\/2/);
});

test('难度禁用盟约不参与叠层，装备转职能解锁新的目标盟约',()=>{
  const ctx={lineup:['陨星','华法琳'],goals:['灵巧']};
  assert.equal(read(ctx).stack.enabled,false);
  assert.equal(read({...ctx,mode:'mode_single_5'}).stack.pact,'灵巧');
  const custom=read({lineup:[{name:'霍尔海雅',equipment:['变形同构体','迅捷作战粮']},'W'],goals:['迅捷']}).stack;
  assert.equal(custom.pact,'迅捷');
  assert.equal(custom.enabled,true);
  assert.equal(custom.battle,8);
});

test('十名领袖按普通和隐秘形态精确匹配血量与双抗，未知或无数据时不伪造血量',()=>{
  for(const boss of db.bosses)for(const core of [false,true]){
    const c={lineup:['空弦'],boss:boss.name,mode:'mode_single_10'};
    const r=read(c,{core}).boss;
    const hp=boss.hp.find(x=>x.mode===c.mode)[core?'coreHp':'hp'];
    if(!hp){assert.equal(r.ready,false);continue}
    const panel=damageData.enemies.find(x=>x.id===boss.enemyId+(core?'_2':'')+':0').panel;
    assert.deepEqual([r.hp,r.def,r.res],[hp,panel.def,panel.res]);
    assert.equal(r.ready,true);
    assert.equal(r.percent,Math.round(r.rows[0].damage/hp*1000)/10);
  }
  assert.equal(read({lineup:['棘刺'],boss:'未知'}).boss.ready,false);
  assert.equal(read({lineup:['棘刺'],boss:'矩兽',mode:'mode_training_2'}).boss.hp,null);
  assert.equal(read({lineup:['矩'],boss:'矩兽'}).boss.ready,false);
});

test('领袖输出取伤害引擎时间轴，沿用技能、装备、养成与盟约，整备成员不计输出',()=>{
  const c=context({boss:'假想敌：胄',mode:'mode_single_7',strategy:'band_weakness',layers:{精准:11},
    lineup:[{name:'空弦',elite:true,equipment:['动能单手弩'],skill:'skchr_archet_1',potential:5,trust:120},
      {name:'霍尔海雅'}, {name:'棘刺',elite:true,bench:true}]});
  const result=live.read(c,{seconds:43}).boss;
  const api=Damage.create(damageData);
  const {team,env}=api.init(c);
  assert.equal(env.mode,c.mode);
  assert.equal(api.init({...c,difficulty:'mode_single_1'}).env.mode,'mode_single_1');
  const rows=team.slice(0,2).map(u=>api.compute(u,{...env,eliteEnemy:true,def:1000,res:25,weight:9,near:false,seconds:43},team,true));
  const sum=rows.reduce((v,m)=>v+m.cumulative,0);
  assert.equal(result.damage,Math.round(sum));
  assert.equal(result.dps,Math.round(sum/43));
  assert.equal(result.rows.length,2);
  const a=result.rows.find(r=>r.name==='空弦');
  assert.deepEqual(a.equipment,['动能单手弩']);
  assert.equal(a.skill,'箭矢·散逸');
});

test('重复读取和资金变化复用计算结果，变化的装备、层数、难度刷新预估，不写回编队',()=>{
  const c=context({lineup:['空弦','折光'],boss:'矩兽'});
  const before=JSON.stringify(c);
  const a=live.read(c);
  assert.equal(JSON.stringify(c),before);
  assert.equal(a,live.read(c));
  assert.equal(a.boss,live.read({...c,money:9}).boss);
  c.lineup[0].equipment.push('动能单手弩');
  const b=live.read(c);
  assert.notEqual(b.boss.damage,a.boss.damage);
  c.bonds.精准.permanent=300;
  assert.ok(live.read(c).boss.damage>b.boss.damage);
  c.mode='mode_single_15';
  assert.notEqual(live.read(c).boss.hp,b.boss.hp);
});

test('首页与伤害编辑器共享加载承诺，资料加载失败允许重试',async t=>{
  const original=global.fetch;
  t.after(()=>global.fetch=original);
  let calls=0;
  global.fetch=async url=>{
    assert.equal(url,'/data/damage.json');
    calls++;
    return {ok:calls>1,status:503,json:async()=>damageData};
  };
  const inst=Insight.create(db,undefined,maps);
  const ctx=context({lineup:['空弦'],boss:'矩兽'});
  assert.match(inst.read(ctx).boss.hint,/正在读取/);
  assert.equal(await inst.load(),false);
  assert.match(inst.read(ctx).boss.hint,/damage.json/);
  const [ok,data]=await Promise.all([inst.load(),Damage.load()]);
  assert.equal(calls,2);
  assert.equal(ok,true);
  assert.equal(data,damageData);
  assert.equal(inst.read(ctx).boss.ready,true);
});

test('未指定领袖时按标准单体靶试算，输出按人排序，禁用虚假的血条与击杀率',()=>{
  const x={lineup:['霍尔海雅','空弦','华法琳',{name:'棘刺',bench:true}]};
  const t=read(x,{seconds:15,core:true}).boss;
  assert.equal(t.assumed,true);
  assert.deepEqual([t.name,t.def,t.res,t.hp,t.percent],['标准单体靶',450,30,null,null]);
  assert.equal(t.rows.length,3);
  assert.equal(t.carry,t.rows[0].name);
  assert.equal(t.damage,Math.round(t.rows.reduce((v,r)=>v+r.damage,0)));
  for(const [i,r] of t.rows.entries()){
    if(i)assert.ok(t.rows[i-1].damage>=r.damage);
    assert.equal(r.dps,Math.round(r.damage/15));
  }
  assert.ok(Math.abs(t.rows.reduce((v,r)=>v+r.share,0)-100)<0.2);
  const b=read({...x,boss:'假想敌：胄'},{seconds:15}).boss;
  assert.equal(b.assumed,false);
  assert.ok(b.hp>0&&b.percent>0);
  assert.notEqual(b.damage,t.damage);
  const none=read({lineup:['华法琳']}).boss;
  assert.equal(none.damage,0);
  assert.equal(none.carry,'');
  assert.equal(none.rows[0].share,0);
});

test('按资金、实时报价、禁用、已上阵和激活差额推荐，缺员排除当前商品和不可购来源',()=>{
  const x={lineup:['空弦'],goals:['精准'],money:3,bans:['折光','雪猎']};
  const shop=['空弦','霍尔海雅','灰喉','折光','黄金','精准狙击镜'].map((name,slot)=>({name,slot}));
  const a=read(x,{shop}).buy;
  assert.deepEqual(a.shop.map(r=>r.name),['霍尔海雅','灰喉']);
  assert.deepEqual([a.shop[0].affordable,a.shop[0].slot,a.shop[0].price],[true,1,3]);
  assert.match(a.shop[0].reason,/上阵激活精准/);
  assert.match(a.shop[1].reason,/获得时/);
  assert.equal(a.shop[0].gain,14);
  for(const r of a.missing){
    const op=db.ops.find(o=>o.name===r.name);
    assert.ok(!x.bans.includes(r.name)&&!op.diy&&!op.obtain&&op.inShopPool!==false);
    assert.ok(!shop.some(card=>card.name===r.name));
  }
  const b=read({...x,money:2},{shop}).buy;
  assert.equal(b.shop[0].name,'灰喉');
  assert.equal(b.shop[1].action,'资金不足');
  assert.equal(read({...x,money:0},{shop:[{name:'霍尔海雅',price:0}]}).buy.shop[0].affordable,true);
  assert.equal(read({...x,skip:['灰喉']},{shop}).buy.shop.length,1);
  assert.equal(read({...x,owned:{空弦:2}},{shop}).buy.shop.find(a=>a.name==='空弦').action,'合成精锐');
});

test('同阵容只调整开技次数时，转授和上限加成重新计算，满员时不承诺收益',()=>{
  const x={lineup:['霍尔海雅','棘刺'],money:5,goals:['奥术']};
  const shop=[{name:'华法琳'},{name:'Mon3tr'}];
  const a=read(x,{shop,casts:10}).buy;
  assert.equal(a.shop.find(r=>r.name==='华法琳').gain,7);
  assert.equal(a.shop.find(r=>r.name==='Mon3tr').gain,3);
  const b=read(x,{shop,casts:1}).buy;
  assert.equal(b.shop.find(r=>r.name==='Mon3tr').gain,0);
  const full=read({...x,lineup:[...x.lineup,'空弦','陨星','折光','雪猎','灰喉','薇薇安娜']},{shop}).buy;
  assert.ok(full.shop.every(r=>r.gain===null&&r.reason.includes('满员')));
});

test('候选怪组、手动切换和屏幕识别来源分开，不把特训敌人或重复候选当成已知波次',()=>{
  const c={map:'m01',mode:'mode_single_1',round:1};
  const w=read(c,{observed:['特训敌人·源石虫']}).wave;
  assert.equal(w.source,'候选推演');
  assert.equal(w.map,'沙漠（中央木箱）');
  assert.equal(w.total,4);
  assert.ok(w.groups.length>1&&w.rows.every(r=>!r.observed&&r.trait));
  const m=read(c,{group:w.groups[1].id}).wave;
  assert.equal(m.source,'手动推演');
  assert.equal(m.groupId,w.groups[1].id);
  const a=read(c,{observed:['源石虫']}).wave;
  assert.equal(a.source,'屏幕识别');
  assert.equal(a.total,null);
  assert.deepEqual([a.rows[0].count,a.rows[0].observed,a.rows[0].name],[null,true,'源石虫']);
  const labelOnly=read(c,{observed:['法术大师A1']}).wave;
  assert.equal(labelOnly.source,'屏幕识别');
  assert.equal(labelOnly.rows[0].name,'法术大师A1');
  assert.equal(labelOnly.total,null);
  const r=read({...c,round:5},{observed:['法术大师A1']}).wave;
  assert.equal(r.source,'屏幕匹配推演');
  assert.ok(r.rows.some(row=>row.observed)&&r.rows.some(row=>!row.observed));
  assert.equal(r.total,r.rows.reduce((s,a)=>s+a.count,0));
});

test('领袖组匹配普通与隐秘核心，单人血量采用该难度实值，不捏造缺失的地图和回合',()=>{
  const c={boss:'假想敌：铳',mode:'mode_single_5',round:14,map:'m05'};
  const normal=read(c), core=read({...c,round:15},{core:true});
  assert.equal(normal.wave.group,c.boss);
  assert.equal(normal.wave.rows[0].hp,normal.boss.hp);
  assert.equal(core.wave.rows[0].hp,core.boss.hp);
  assert.notEqual(normal.wave.groupId,core.wave.groupId);
  assert.equal(read({...c,round:16}).wave.ready,false);
  assert.equal(read({...c,map:'无此地图'}).wave.ready,false);
  assert.equal(read({...c,map:''}).wave.mapId,'');
  assert.equal(read({...c,mode:'mode_training_2',round:1}).wave.ready,false);
});

test('切换商店和怪组时按需复用输出结果，所有有效回合均可安全读取',()=>{
  const c=context({map:'m10',lineup:['棘刺','霍尔海雅']});
  const a=live.read(c),b=live.read(c,{shop:[{name:'华法琳'}]});
  assert.equal(a.wave,b.wave);assert.equal(a.boss,b.boss);assert.notEqual(a.buy,b.buy);
  const f=live.read({...c,map:'m12'},{shop:[{name:'华法琳'}]});
  assert.notEqual(b.wave,f.wave);assert.equal(b.buy,f.buy);assert.equal(b.boss,f.boss);
  for(const [mode,table] of Object.entries(maps.battles))for(const round of Object.keys(table)){
    const w=live.read({...c,round:+round,mode}).wave;
    if(mode==='mode_training_2'&&!w.ready)continue;
    assert.equal(w.ready,true,mode+' '+round);
    assert.ok(w.total>0&&w.rows.every(e=>e.name&&e.hp>0&&e.trait));
  }
});
