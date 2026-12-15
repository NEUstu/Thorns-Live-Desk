const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const maps=require('../data/maps.json');
const api=require('../web/planner.js');
const unit=(name,extra={})=>({name,equipment:[],bench:false,elite:false,facing:'right',...extra});
const ctx=(names=[],extra={})=>({db,lineup:names.map(t=>typeof t==='string'?unit(t):t),capacity:8,goals:[],round:1,
  strategy:'',bans:[],incomplete:[],layers:{},...extra});

test('目标按阵容保存，Ⅰ档 → Ⅱ档 → 移除，不复用另一套阵容的档位',()=>{
  const first=ctx([],{goals:['炎'],goalLevels:{炎:1,绝技:2}});
  const raised=api.nextGoal(first,'炎');
  assert.deepEqual(raised,{goals:['炎'],goalLevels:{炎:2}});
  assert.deepEqual(api.nextGoal({...first,...raised},'炎'),{goals:[],goalLevels:{}});
  assert.deepEqual(api.nextGoal(first,'绝技').goalLevels,{炎:1,绝技:1});
  assert.deepEqual(api.nextGoal(ctx([],{goals:['远见']}),'远见'),{goals:[],goalLevels:{}});
  const fixed=['折光','空弦','棘刺','车尔尼','黑键','地灵','温蒂','灰喉'];
  const test=level=>api.plan(ctx(fixed,{goals:['绝技'],goalLevels:level}),{fixed})[0].lineup.filter(u=>u.elite).length;
  assert.equal(test({绝技:2}),5);
  assert.equal(test({绝技:1}),2);
  assert.equal(test(undefined),2);
  assert.equal(first.goalLevels.炎,1);
});

test('外部地图名和模式 ID 可直接使用，重叠、近战高台和越界不会混入当前站位',()=>{
  const scene=api.battle(maps,{map:'宫殿',mode:'mode_single_4',round:3});
  assert.equal(scene.mode,'mode_single_4');
  assert.equal(scene.board.id,'m10');
  const state=ctx([unit('涤火杰西卡',{x:0,y:0}),unit('空弦',{x:0,y:0}),
    unit('灰喉',{x:0,y:0}),unit('渡桥',{x:9,y:8}),unit('温蒂',{x:1,y:0,bench:true})]);
  const clean=api.cleanPositions(state.lineup,scene.board,maps);
  assert.deepEqual(clean.map(u=>u.x),[undefined,0,undefined,undefined,undefined]);
  const result=api.compare(state,maps,scene);
  assert.equal(result.current.crew.length,1);
  assert.equal(result.result.crew.length,4);
  assert.equal(state.lineup[0].x,0);
});

test('固定、动态、停用和邻格相互占用的召唤物分别处理',()=>{
  const scene=api.battle(maps,{map:'m01',mode:'mode_single_4',round:3});
  const state=ctx([unit('涤火杰西卡',{x:0,y:0}),unit('渡桥',{x:2,y:0})]);
  const run=summons=>api.pressure(state,maps,scene,{tokens:true,summons}).crew.filter(t=>t.token).map(t=>[t.name,t.block,t.x,t.y]);
  assert.deepEqual(run(),[['机动盾牌',2,1,0]]);
  assert.deepEqual(run({机动盾牌:{dir:'left'}}),[]);
  assert.deepEqual(run({机动盾牌:{dir:'off'},樱桃三号:{block:3}}),[['樱桃三号',3,3,0]]);
  assert.deepEqual(run({樱桃三号:{block:3,dir:'left'}}),[['机动盾牌',2,1,0]]);
  assert.deepEqual(run({机动盾牌:{dir:'down'},樱桃三号:{block:2,dir:'left'}}),[['机动盾牌',2,0,1],['樱桃三号',2,1,0]]);
});

test('关闭怪组隐匿可单独重算，原始数据不变',()=>{
  const scene=api.battle(maps,{map:'m01',mode:'mode_single_4',round:3,group:'enemy_1299_ymkilr'});
  const state=ctx([unit('空弦',{x:0,y:1})]);
  const exposed=api.pressure(state,maps,scene,{mutedTraits:['invisible']});
  const hidden=api.pressure(state,maps,scene);
  assert.ok(exposed.damage>hidden.damage);
});

test('固定、禁用与保留原有成员，目标炎六人档',()=>{
  const data=ctx(['锏','烛煌','艾雅法拉'],{bans:['锏'],capacity:9,goals:['炎']});
  const [choice]=api.plan(data,{fixed:['烛煌'],high:['炎'],repair:true});
  assert.equal(choice.lineup.length,9);
  assert.ok(choice.lineup.some(u=>u.name==='烛煌'));
  assert.ok(!choice.lineup.some(u=>u.name==='锏'));
  assert.ok(choice.counts.炎.n>=6);
  const stages=api.stages(data,choice.lineup);
  assert.deepEqual(stages.map(s=>s.lineup.length),[4,6,8,9]);
  assert.deepEqual(stages.map(s=>s.from),[1,4,8,13]);
  assert.equal(api.plan(data,{fixed:db.ops.slice(0,15).map(o=>o.name)}).length,0);
});

test('转职补位不挤掉原有装备，目标绝技以精锐人数计算',()=>{
  const names=['折光','空弦','棘刺','车尔尼','黑键','地灵','温蒂','灰喉'];
  const data=ctx(names,{goals:['奥术','绝技']});
  const [choice]=api.plan(data,{fixed:names,transfers:2,high:['绝技']});
  assert.ok(choice.counts.绝技.n>=5);
  assert.ok(choice.counts.奥术.active);
  assert.ok(choice.changes.length>=1);
  assert.ok(choice.lineup.every(u=>u.equipment.length<=2));
  assert.ok(data.lineup.every(u=>!u.equipment.length&&!u.elite));
});

test('精锐、调和、整备区激活与去重',()=>{
  const tally=api.catalog(db).tally;
  const list=ctx(['折光','车尔尼','魔王',unit('锏',{bench:true}),
    unit('逻各斯',{bench:true}),unit('黍',{bench:true}),unit('黍',{bench:true})]).lineup;
  const t=tally(list);
  assert.equal(t.远见.n,2);
  assert.equal(t.远见.active,true);
  assert.equal(t.莱塔尼亚.n,3);
  assert.equal(t.莱塔尼亚.count,2);
  assert.equal(t.卡西米尔.n,0);
});

test('折光/黑键逐项账单、上限和实填触发次数',()=>{
  const data=ctx([unit('折光',{elite:true}),'黑键','艾雅法拉','空弦'],{layers:{精准:{permanent:8,temporary:3}}});
  const capped=api.settle(data,{full:true});
  assert.equal(capped.layers.莱塔尼亚.permanent,20);
  assert.equal(capped.layers.精准.permanent,17);
  assert.equal(capped.layers.精准.temporary,3);
  assert.equal(api.settle(data,{inputs:{'1-范围击倒':3}}).layers.莱塔尼亚.permanent,9);
  assert.equal(capped.rows.find(x=>x.name==='黑键').limit,14);
  assert.equal(data.layers.精准.permanent,8);
});

test('方向与同一格的上限加成、重复获得与整备区',()=>{
  const data=ctx([unit('空弦',{x:0,y:0}),unit('折光',{x:1,y:0}),'车尔尼','黑键',
    unit('Mon3tr',{x:1,y:1}),unit('黍',{bench:true})]);
  data.lineup[3].x=2;data.lineup[3].y=1;
  const bill=api.settle(data,{full:true,inputs:{'5-本轮获得':1}});
  assert.equal(bill.rows.find(x=>x.name==='黑键').limit,19);
  assert.equal(bill.layers.莱塔尼亚.permanent,25);
  assert.equal(bill.layers.炎.permanent,8);
  assert.equal(bill.layers.远见.permanent,7); // 空弦 +3, 获得黍 +4
  data.lineup[0].facing='left';
  assert.equal(api.settle(data,{full:true}).layers.莱塔尼亚.permanent,22);
  assert.equal(api.settle(data,{full:true,rounding:'floor'}).layers.莱塔尼亚.permanent,21);
});

test('乌萨斯临时层数转换、塔露拉与多功能补剂',()=>{
  const data=ctx(['乌啾','塔露拉',unit('折桠',{equipment:['多功能补剂']})],
    {layers:{乌萨斯:{permanent:12,temporary:3}}});
  const result=api.settle(data,{inputs:{ursus:1,'2-造成伤害':40}});
  assert.deepEqual(result.layers.乌萨斯,{permanent:15,temporary:16});
});

test('所有地图、模式、关卡与候选组均可列出路线和敌人',()=>{
  assert.equal(maps.boards.length,10);
  assert.equal(Object.keys(maps.modes).length,25);
  for(const mode in maps.modes)for(const map of maps.boards){
    for(const round in maps.battles[maps.modes[mode]]){
      const spec={mode,map:map.id,round:+round};
      const b=api.battle(maps,spec);
      assert.ok(b.groups.length);
      for(const group of b.groups){
        const s=api.battle(maps,{...spec,group:group.id||group.key});
        assert.ok(s.routes.length&&s.acts.length);
        assert.ok(s.acts.every(a=>maps.enemies[a.enemy]));
      }
    }
  }
});

test('自动站位遵守地形、无重叠、保留整备区，旋转攻击范围',()=>{
  const data=ctx(['折光','空弦','棘刺','车尔尼','黑键','地灵','温蒂','灰喉',unit('黍',{bench:true})]);
  for(const board of maps.boards){
    const s=api.battle(maps,{mode:'标准模拟',map:board.id,round:4});
    const result=api.recommend(data,maps,s);
    const field=result.filter(u=>!u.bench);
    assert.equal(new Set(field.map(u=>u.x+','+u.y)).size,8);
    for(const u of field){
      const t=board.cells[u.y][u.x+2];
      assert.ok('GHT'.includes(t));
      assert.ok(t!=='H'||maps.units[u.name].position!=='近战');
    }
  }
  const test=unit('灰喉',{x:0,y:0});
  const a=api.footprint(maps,test,'right'),b=api.footprint(maps,test,'left');
  assert.ok(a.every(([x,y],i)=>x===-b[i][0]&&y===-b[i][1]));
});

test('压力模型按怪组批次计数，地面阻挡与飞行分开，费用限制可延迟到场',()=>{
  const spec={map:'m01',mode:'标准模拟',round:6};
  const fly=api.battle(maps,spec);
  const scene=api.battle(maps,{...spec,group:fly.groups.find(g=>!g.flying).key});
  const bare=api.pressure(ctx(),maps,scene);
  assert.equal(bare.leaks,scene.acts.reduce((n,a)=>n+a.count,0));
  const data=ctx([unit('角峰',{x:1,y:1,elite:true})]);
  const ground=api.pressure(data,maps,scene);
  assert.ok(ground.held>0&&ground.totalCost>0);
  assert.equal(ground.kills+ground.leaks+ground.unresolved,ground.count);
  assert.equal(ground.gates.lower+ground.gates.upper,ground.leaks);
  const lag=api.pressure(data,maps,scene,{costs:true,budget:0,recovery:1});
  assert.equal(lag.crew[0].ready,lag.totalCost);
  assert.equal(ground.crew[0].ready,0);
  assert.equal(api.pressure(data,maps,fly).held,0);
});

test('站位对比考虑固定召唤物、调权及当前阵容，无需挪动时保留原位',()=>{
  const scene=api.battle(maps,{map:'m01',mode:'险境模拟',round:9});
  const data=ctx(['涤火杰西卡','角峰','灰喉','空弦','艾雅法拉']);
  const r=api.compare(data,maps,scene,{tokens:true});
  assert.ok(r.result.leaks<=r.current.leaks);
  assert.ok(r.result.crew.some(t=>t.name==='机动盾牌'&&t.token));
  const now=ctx(r.lineup);
  const test=api.compare(now,maps,scene,{tokens:true});
  assert.ok(test.result.loss<=test.current.loss);
  const stress=api.pressure(now,maps,scene,{health:200});
  assert.ok(Math.abs(stress.totalHp-test.current.totalHp*2)<.01);
  assert.ok(!stress.crew.some(t=>t.token));
  assert.ok(data.lineup.every(t=>t.x===undefined));
});

test('222 名干员的普通与精锐均能产生有限的伤害、费用及阵线估计',()=>{
  const scene=api.battle(maps,{map:'m01',mode:'标准模拟',round:2});
  for(const op of db.ops)for(const elite of [false,true]){
    const u=unit(op.name,{x:4,y:0,elite});
    const p=api.pressure(ctx([u]),maps,scene,{tokens:true});
    assert.ok(Number.isFinite(p.damage+p.totalCost+p.totalHp+p.loss),op.name);
    assert.ok(p.crew.every(v=>Number.isFinite(v.hp)),op.name);
  }
});
