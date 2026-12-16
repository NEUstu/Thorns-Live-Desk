'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const api=require('../web/game.js')(db);
const live=require('../web/live.js');
const frame=(r,last,s=api.blank())=>live.processFrame(db,api,s,r,last);
test('商店刷掉时独立确认回合，资金为零也能被确认，不会记入上一回合',()=>{
  const r={round:4,level:3,money:0,shop:[{name:'蓝毒'}]};
  const one=frame(r);
  assert.equal(one.patch.money,undefined);
  assert.equal(one.patch.bank,undefined);
  const two=frame({...r,shop:[]},r);
  assert.deepEqual(two.patch.bank,{4:0});
  assert.equal(two.patch.round,4);
  assert.equal(two.patch.level,3);
  const three=frame({...r,round:5},r);
  assert.equal(three.patch.money,0);
  assert.equal(three.patch.bank,undefined);
  assert.deepEqual(three.pending,['round']);
});
test('升级后价格不可见时不沿用旧价格，保留已记下的回合初资金',()=>{
  const s=api.sanitize({round:6,level:4,upgrade:9,bank:{6:15}});
  const r={round:6,level:5,money:6};
  assert.equal(frame(r,{},s).patch.upgrade,undefined);
  const {patch}=frame(r,r,s);
  assert.equal(patch.upgrade,null);
  assert.equal(patch.money,6);
  assert.equal(patch.bank,undefined);
});
test('策略选择面板给出候选而不记为已选，单一有效策略可以写入',()=>{
  const [a,b]=db.strategies;
  const r={lines:['选择策略',a.name,b.name].map(text=>({text}))};
  assert.equal(frame(r).patch.strategy,undefined);
  assert.deepEqual(frame(r).candidates,[a.id,b.id]);
  assert.equal(frame({strategy:b.id}).patch.strategy,b.id);
  assert.equal(frame({strategy:'unknown'}).patch.strategy,undefined);
  assert.equal(frame({lines:[{text:'当前策略：'+a.name}]}).patch.strategy,a.id);
});
test('实况允许同名干员，匹配装备，忽略低置信结果且不改原有计划',()=>{
  const gear=db.gear[0].name;
  const s=api.sanitize({lineup:[{name:'蓝毒',equipment:[gear],elite:true},'蓝毒','棘刺'],layers:{坚守:{permanent:8,temporary:4}}});
  const before=structuredClone(s);
  const r={units:[{name:'蓝毒',confidence:85},{name:'蓝毒',confidence:100},{name:'棘刺',confidence:84}],counts:{坚守:2}};
  const {state,seen}=live.project(api,s,r);
  assert.equal(seen,2);
  assert.equal(state.lineup[0].elite,true);
  assert.deepEqual(state.lineup.map(u=>u.equipment),[[gear],[]]);
  assert.deepEqual(state.layers['坚守'],{permanent:0,temporary:2});
  assert.deepEqual(s,before);
  assert.deepEqual(live.project(api,s,{units:[{name:'蓝毒',bench:true,confidence:99}]}).state.lineup,s.lineup);
});
test('连接、未出首帧、空帧、过期、暂停和最小化不误报同步',()=>{
  const ok={continuous:true,game:true,available:true,interval:350};
  const f={time:1000,frame:1,ms:120,useful:true,scene:'商店'};
  assert.equal(live.status(ok,f,1100).good,true);
  for(const [props,m,t] of [[{},null,1100],[{},{...f,useful:false},1100],[{},f,6000],[{continuous:false},f,1100],[{game:false},f,1100],[{available:false,code:'minimized'},f,1100],[{problem:'采集失败'},f,1100]]){
    assert.equal(live.status({...ok,...props},m,t).good,false);
  }
  assert.equal(frame({lines:[]}).useful,false);
  assert.equal(frame({lines:[{text:'敌人列表'}]}).useful,false);
  assert.equal(frame({visiblePacts:['坚守']}).useful,true);
  assert.equal(frame({enemyNames:['源石虫']}).useful,true);
});

test('确认开局需要独占标记和连续两帧，保留手工阵容与首帧识别到的情报',()=>{
  const s=api.sanitize({round:6,bank:{6:4},level:5,money:9,bans:['真言'],strategy:'band_amiya',
    owned:{棘刺:1},layers:{坚守:20},lineup:['蓝毒'],enemies:['重装防御者'],boss:'矩兽'});
  const first={scene:'opening',starting:true,covenants:[{name:'炎',incomplete:true}],
    banned:['泡泡'],boss:'假想敌：鳍',enemies:['特训敌人·元素']};
  assert.deepEqual(frame(first,null,s).patch,{});
  const next={scene:'opening',starting:true,banned:['锏'],enemies:['特训敌人·隐匿']};
  const {newGame,patch}=frame(next,first,s);
  assert.equal(newGame,true);
  const updated=api.sanitize({...s,...patch});
  assert.equal(updated.lineup[0].name,'蓝毒');
  assert.deepEqual(updated.bans,['泡泡','锏']);
  assert.deepEqual(updated.enemies,['特训敌人·元素','特训敌人·隐匿']);
  assert.deepEqual(updated.incomplete,['炎']);
  assert.equal(updated.boss,'假想敌：鳍');
  assert.equal(updated.round,1);
  assert.equal(updated.level,null);
  assert.equal(updated.money,null);
  assert.equal(updated.strategy,'');
  assert.deepEqual(updated.owned,{});
  assert.deepEqual(updated.layers,{});
  assert.equal(frame(next,next,updated).newGame,false);
  const details={...first,starting:false};
  const viewed=frame(details,details,s);
  assert.equal(viewed.newGame,false);
  assert.equal(viewed.patch.round,undefined);
  assert.deepEqual(viewed.patch.bans,['真言','泡泡']);
});

test('中途查看情报保留当前干员和盟约，换回合清掉旧敌人和位置',()=>{
  const shop={scene:'shop',round:3,money:5,shop:[{name:'蓝毒'}],units:[{name:'棘刺'}],
    visiblePacts:['坚守'],counts:{坚守:12},strategy:'band_prepfin',map:'m06'};
  const overlay={scene:'opening',covenants:[{name:'炎',incomplete:true}],enemyNames:['高能源石虫'],boss:'矩兽',shop:[],units:[]};
  const viewing=live.merge(shop,overlay);
  assert.deepEqual(viewing.units,shop.units);
  assert.deepEqual(viewing.shop,[]);
  assert.deepEqual(viewing.visiblePacts,['坚守']);
  assert.equal(viewing.round,3);
  assert.equal(viewing.strategy,'band_prepfin');
  const swapped=live.merge(viewing,{scene:'board',round:4,units:[]});
  assert.deepEqual(swapped.units,[]);
  assert.equal(swapped.enemyNames,undefined);
  assert.deepEqual(swapped.covenants,overlay.covenants);
  assert.equal(swapped.boss,'矩兽');
  const old=api.sanitize({round:3,enemies:['特训敌人·飞行','重装防御者']});
  assert.deepEqual(frame(overlay,null,old).patch.enemies,['特训敌人·飞行','高能源石虫']);
  assert.deepEqual(frame({round:4},{round:4},old).patch.enemies,['特训敌人·飞行']);
});
