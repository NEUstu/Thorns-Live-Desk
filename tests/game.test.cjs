'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dbFile=path.join(__dirname,'../web/db.js');
const db=globalThis.DB=JSON.parse(fs.readFileSync(dbFile,'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const game=require('../web/game.js')(db);
const share=require('../web/share.js');
const planner=require('../web/planner.js');
const maps=require('../data/maps.json');
const state=(lineup=[],other={})=>game.sanitize({lineup,...other});
const bench=name=>({name,bench:true});
const track=(s,more)=>Object.fromEntries(game.watch(s,more).map(w=>[w.name,w]));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('每局拥有独立名单、资金、持有数和阶段记录',()=>{
  const first=game.blank(),second=game.blank();
  first.lineup.push('折光');first.bank[1]=7;first.owned['折光']=2;first.stages.push({});
  assert.deepEqual(second.lineup,[]);
  assert.deepEqual(second.bank,{});
  assert.deepEqual(second.owned,{});
  assert.deepEqual(second.stages,[]);
  assert.equal(second.round,1);
  assert.equal(game.ops.size,222);
  assert.equal(game.gear.size,70);
});

test('导入编队筛选非法引用、规范形态与朝向、修正目标且不修改原始对象',()=>{
  const raw={round:800,level:10,capacity:9,spend:-2,money:0,mode:'无效模式',strategy:'无效策略',
    target:'角峰',lineup:[{name:'角峰',bench:true,x:2,y:3},{name:'折光',x:3,y:2,facing:'西',equipment:['变形同构体','无效装备']},'空弦'],
    bans:['棘刺','棘刺','未知'],goals:['精准','精准','其他'],incomplete:['精准','精准'],
    owned:{棘刺:111,未知:4},bank:{1:3,abc:8},layers:{精准:12,炎:{permanent:10,temporary:7},未知:91}};
  const before=structuredClone(raw),s=game.sanitize(raw);
  assert.deepEqual(raw,before);
  assert.deepEqual([s.round,s.capacity,s.level,s.money,s.spend],[30,9,6,0,0]);
  assert.equal(s.mode,'mode_single_1');assert.equal(s.strategy,'');
  assert.equal(s.target,'折光');assert.ok(!('x' in s.lineup[0]));
  assert.equal(s.lineup[1].facing,'right');assert.deepEqual(s.lineup[1].equipment,['变形同构体']);
  assert.deepEqual(s.lineup[2].equipment,[]);
  assert.deepEqual(s.bans,['棘刺']);assert.deepEqual(s.goals,['精准']);assert.deepEqual(s.incomplete,['精准']);
  assert.deepEqual(s.layers,{精准:{permanent:12,temporary:0},炎:{permanent:10,temporary:7}});
  assert.deepEqual(s.owned,{棘刺:99});assert.deepEqual(s.bank,{1:3});
  assert.throws(()=>state(['未知干员']));
  assert.equal(state([bench('折光')]).target,'');
});

test('18 种转职均需要同构体和对应配件，多份配件不重复计入',()=>{
  assert.equal(Object.keys(db.pairs).length,18);
  for(const [tag,pieces] of Object.entries(db.pairs)){
    const name=db.ops.find(o=>![...o.coreCovenants,...o.additionalCovenants].includes(tag)).name;
    for(const piece of pieces){
      assert.ok(!game.tags({name,equipment:[piece]}).includes(tag));
      assert.ok(!game.tags({name,equipment:['变形同构体']}).includes(tag));
      const u={name,equipment:[piece,'变形同构体',piece]};
      assert.equal(game.tags(u).filter(k=>k===tag).length,1);
    }
  }
});

test('调和只补已有核心，场上同名去重，整备区只计指定盟约',()=>{
  const s=state(['折光','折光','黑键','魔王',bench('车尔尼'),bench('空弦'),bench('黍'),
    bench('耶拉'),bench('复奏'),bench('老鲤'),bench('锡人'),bench('山')],
    {layers:{莱塔尼亚:{permanent:34,temporary:5}}});
  const b=game.bonds(s);
  assert.deepEqual(b.莱塔尼亚,{count:3,active:true,permanent:34,temporary:5});
  assert.equal(b.炎.count,0);
  assert.equal(b.精准.count,1);
  for(const tag of ['投资人','奇迹','远见'])assert.equal(b[tag].active,true,tag);
  assert.equal(game.bonds(state(['折光','黑键',bench('魔王')])).莱塔尼亚.active,false);
});

test('独行仅一名生效，绝技只计场上精锐，跨模块盟约计数一致',()=>{
  const elite=name=>({name,elite:true});
  const s=state([elite('艾丽妮'),{...elite('角峰'),bench:true}]);
  assert.ok(game.bonds(s).独行.active);assert.equal(game.bonds(s).绝技.active,false);
  s.lineup.push(...state([elite('地灵'),'黑键','折光','魔王']).lineup);
  const b=game.bonds(s),other=planner.catalog(db).tally(s.lineup);
  assert.ok(!b.独行.active&&b.绝技.active);
  for(const p of db.pacts){
    assert.equal(b[p.name].count,other[p.name].n,p.name);
    assert.equal(b[p.name].active,other[p.name].active,p.name);
  }
});

test('追踪合并普通、精锐、整备与队伍装备数量，手动标记不重复，跳过项不回流',()=>{
  const s=state([{name:'折光',elite:true,key:true,equipment:['坚守盾牌']},'折光',bench('黑键')],
    {equipment:['坚守盾牌','变形同构体'],owned:{折光:2,坚守盾牌:1},marked:['折光','空弦','变形同构体'],skip:['变形同构体']});
  const rows=track(s);
  assert.deepEqual([rows.折光.total,rows.折光.have,rows.折光.key],[4,2,true]);
  assert.deepEqual([rows.坚守盾牌.total,rows.坚守盾牌.have,rows.坚守盾牌.key],[2,1,true]);
  assert.equal(rows.黑键.total,1);
  assert.equal(rows.空弦.total,1);assert.equal(rows.空弦.source,'手动');
  assert.ok(!rows.变形同构体);
  assert.ok(game.watch(s).slice(0,2).every(r=>r.key));
});

test('阶段首尾均计入，核心提前留一份，关闭自动阶段后恢复成型阵容',()=>{
  const rows=[{name:'起步',from:2,to:4,lineup:['车尔尼'],equipment:['坚守盾牌']}];
  const s=state([{name:'折光',key:true,elite:true},'黑键'],{round:2,stages:rows});
  for(const round of [2,4]){
    const r=track({...s,round});
    assert.ok(r.车尔尼&&r.坚守盾牌&&!r.黑键);
    assert.equal(r.折光.total,1);assert.equal(r.折光.key,true);
  }
  for(const data of [{...s,round:5},{...s,autoStage:false}]){
    const r=track(data);assert.ok(!r.车尔尼&&r.黑键);assert.equal(r.折光.total,3);
  }
});

test('同时追踪多套已存阵容时共享持有进度，遵循本局回合与跳过项',()=>{
  const s=state(['折光'],{round:5,owned:{折光:2},skip:['空弦']});
  const other=state(['黑键'],{name:'额外阵容',round:1,stages:[{name:'过渡',from:4,to:7,lineup:['折光','空弦','温蒂']}]});
  const list=track(s,[other]);
  assert.equal(list.折光.total,2);assert.equal(list.折光.have,2);
  assert.ok(list.温蒂&&!list.空弦&&!list.黑键);
});

test('利滚利按计划支出后余额结转，恰好五资金触发额外收益',()=>{
  const s=state([],{strategy:'band_cannot',round:1,money:8});
  assert.equal(game.forecast({...s,spend:3}).total,11);
  assert.equal(game.forecast({...s,spend:4}).total,9);
  assert.equal(game.forecast({...s,spend:10}).total,5);
  assert.equal(game.forecast({...s,strategy:''}).total,5);
});

test('得闲饮茶将前两轮移至第三轮，超出资金表不编造收入',()=>{
  const s=state([],{strategy:'band_lmlee'});
  assert.equal(game.forecast(s).total,0);
  assert.equal(game.forecast({...s,round:2}).total,15);
  assert.equal(game.forecast({...s,round:3}).total,7);
  assert.equal(game.forecast({...s,round:30}).total,null);
});

test('资金预测只纳入同模式且无特殊策略的历史记录，不足三条回退基础值',()=>{
  const s=state([],{round:2});
  const records=[{mode:'mode_single_2',bank:{3:90}},{mode:s.mode,strategy:'band_cannot',bank:{3:80}},
    {mode:s.mode,bank:{3:12}},{mode:s.mode,bank:{3:5}}];
  assert.equal(game.forecast(s,records).base,6);
  records.push({mode:s.mode,bank:{3:7}});
  assert.equal(game.forecast(s,records).base,7);
});

test('偶数条历史资金记录的中位数应取中间两项的均值',()=>{
  const s=state([],{round:2});
  const records=[8,4,10,6].map(v=>({mode:s.mode,bank:{3:v}}));
  assert.equal(game.forecast(s,records).base,7);
});

test('连续开局识别合并缺损盟约与禁用，手动替换时去掉旧结果',()=>{
  const s=state([],{bans:['折光'],incomplete:['炎']});
  const shot={boss:'假想敌：鳍',map:'m06',enemies:['特训敌人·元素'],banned:['黑键','黑键'],
    covenants:[{name:'远见',incomplete:false},{name:'精准',incomplete:true}]};
  const patch=game.readPatch(s,shot,true);
  assert.deepEqual(patch.bans,['折光','黑键']);
  assert.deepEqual(patch.incomplete,['炎','精准']);
  assert.deepEqual([patch.boss,patch.map,patch.enemies],[shot.boss,'m06',shot.enemies]);
  const replace=game.readPatch(s,shot,false);
  assert.deepEqual(replace.bans,['黑键']);assert.deepEqual(replace.incomplete,['精准']);
  assert.deepEqual(s.bans,['折光']);assert.deepEqual(s.incomplete,['炎']);
});

test('商店读数保留各轮首次资金，允许零值，空读数不抹掉先前记录',()=>{
  const s=state([],{round:4,bank:{4:7}});
  const patch=game.readPatch(s,{round:5,money:0,level:4,upgrade:0},true);
  assert.deepEqual(patch.bank,{4:7,5:0});
  assert.deepEqual([patch.round,patch.money,patch.level,patch.upgrade],[5,0,4,0]);
  const next=game.readPatch({...s,...patch},{round:5,money:6},true);
  assert.equal(next.money,6);assert.ok(!next.bank||next.bank[5]===0);
  assert.deepEqual(game.readPatch(s,{round:-1,money:null,level:NaN,upgrade:Infinity},true),{});
});

test('开局、商店、休整连续切换，识别结果不覆盖手动编队和第一笔资金',()=>{
  // Trimmed wire records from opening.png, shop-ursus and prep-ready image tests.
  const frames=[
    {scene:'opening',boss:'假想敌：鳍',enemies:['特训敌人·元素','特训敌人·频次','特训敌人·致命'],
      covenants:[{name:'维多利亚',incomplete:false},{name:'炎',incomplete:true}]},
    {scene:'opening',banned:['真言','莎草','锏','雪猎','佩佩','艾丝黛尔']},
    {scene:'shop',round:1,money:4,level:1,shop:[{name:'陨星',kind:'operator',slot:2}]},
    {scene:'shop',money:2,shop:[{name:'地灵',kind:'operator',slot:1},{name:'地灵',kind:'operator',slot:4}]},
    {scene:'board',round:7,money:null,level:null}
  ];
  let s=state(['空弦','折光'],{marked:['陨星']});
  for(const frame of frames)s=game.sanitize({...s,...game.readPatch(s,frame,true)});
  assert.equal(s.round,7);assert.deepEqual(s.bank,{1:4});
  assert.equal(s.boss,'假想敌：鳍');assert.equal(s.enemies.length,3);
  assert.ok(s.bans.includes('锏'));assert.deepEqual(s.incomplete,['炎']);
  assert.deepEqual(s.lineup.map(u=>u.name),['空弦','折光']);
  assert.equal(track(s).陨星.total,1);
});

test('棋盘投影按展开与收起相机精确经过四个标定角，单位箭头对齐格心',()=>{
  for(const expanded of [false,true]){
    const refs=db.cameras[expanded?'expanded':'collapsed'];
    const payload={expanded,paths:[refs.map(([[x,y]])=>({x,y})),[{x:2.5,y:1.5}]],
      units:['left','up','right','down'].map(facing=>({name:'空弦',x:2,y:1,facing}))};
    const result=game.project(payload);assert.equal(result.board,true);
    refs.forEach(([,xy],i)=>{close(result.paths[0][i].x,xy[0]);close(result.paths[0][i].y,xy[1])});
    result.boxes.forEach((box,i)=>{
      close(box.x+box.w/2,result.paths[1][0].x);close(box.y+box.h/2,result.paths[1][0].y);
      assert.equal(box.text,'空弦'+'←↑→↓'[i]);
    });
  }
});

test('关卡路线与站位推荐输出可直接投影，坐标有限并对齐相机',()=>{
  const s=state(['折光','角峰','空弦','黑键']);
  const battle=planner.battle(maps,{mode:'险境模拟',map:'m06',round:6});
  const units=planner.recommend({...s,db},maps,battle);
  const paths=battle.routes.flatMap(r=>r.lines.map(l=>l.map(([x,y])=>({x,y}))));
  const overlay=game.project({units,paths,expanded:false});
  assert.equal(overlay.boxes.length,4);
  assert.ok(overlay.paths.length>0);
  for(const p of overlay.paths.flat().concat(overlay.boxes)){
    assert.ok(Number.isFinite(p.x+p.y));assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
  }
});

test('SA4 经工作台导入、保存、重发保留分组、阶段与升本提醒',()=>{
  const code='SA4-BDKXB-a1i-ivlTQAAQEAAAD_AAECBwFRAAECAAAAAAEBAgECAAAAAAABAQIBAgAAAAAAAQMC';
  const s=game.sanitize(share.parse(code));
  assert.equal(s.groups[0].lineup[0].name,'车尔尼');
  assert.equal(s.stages[0].lineup[0].name,'黑键');
  assert.equal(s.upgrades[0].round,3);
  assert.equal(share.encode(s,'sa'),code);
});

test('鸿雪 JSON 导入、追踪与输出保留整备、精锐、转职装备和目标档位',()=>{
  const original={name:'演练',strategies:[{strategyId:'band_amiya'}],
    slots:[{operatorName:'折光',isElite:true,equipments:['变形同构体','炎国短刀']},
      {operatorName:'盟约·辅助干员',isReserve:true}],targetCovenants:[{name:'炎',tier:2}]};
  const s=game.sanitize(share.parse(JSON.stringify(original)));
  assert.ok(game.tags(s.lineup[0]).includes('炎'));
  assert.equal(track(s).折光.total,3);
  assert.equal(track(s).炎国短刀.total,1);
  const out=JSON.parse(share.encode(s,'hx'));
  assert.equal(out.slots[1].operatorName,'盟约·辅助干员');
  assert.equal(out.slots[1].isReserve,true);
  assert.deepEqual(out.targetCovenants,original.targetCovenants);
  assert.deepEqual(out.strategies,original.strategies);
});

test('场上追踪取相邻两帧共同的稳定数量，忽略低置信度和未收录成员',()=>{
  const first={units:[{name:'蓝毒',confidence:100},{name:'蓝毒',confidence:96},{name:'棘刺',confidence:89},{name:'罗比菈塔',bench:true,confidence:100}]};
  const s=state([],{owned:{棘刺:3}});
  assert.deepEqual(game.progress(s,first,first),{棘刺:3,蓝毒:2,罗比菈塔:1});
  assert.deepEqual(game.progress(s,first,{units:first.units.slice(1)}),{棘刺:3,罗比菈塔:1});
  assert.deepEqual(game.progress(s,first,null),{棘刺:3});
});
test('结算要求胜负及模式证据，敌人和策略文字按界面区分',()=>{
  const frame=(...v)=>({lines:v.map(text=>({text}))});
  assert.equal(game.settlement(frame('胜利')),'');
  assert.equal(game.settlement(frame('对局结算','模拟成功')),'win');
  assert.equal(game.settlement(frame('卫戍协议','行动失败')),'lose');
  const x=game.readPatch(state(),frame('规程等级 6','当前策略','利滚利','敌人列表','简饲源石虫'),true);
  assert.equal(x.mode,'mode_single_6');assert.equal(x.strategy,'band_cannot');
  assert.deepEqual(x.enemies,['简饲源石虫']);
});
test('选够候选人数后停止其他候选，关键干员保留在阶段中',()=>{
  const s=state([{name:'蓝毒',key:true}],{stages:[{from:1,to:3,lineup:['蓝毒'],groups:[{need:1,lineup:['棘刺','空弦']}]}]});
  assert.equal(track(s).蓝毒.key,true);
  assert.equal(track(s).棘刺.total,1);
  s.owned.空弦=1;assert.equal(track(s).棘刺,undefined);
});
