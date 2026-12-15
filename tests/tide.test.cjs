'use strict';
// Local engine only. Oracle outputs observed with the 2026-12-12 snapshot of
// https://soillayer.github.io/garrison-stack-calculator/muguizifenxiao/
// HTML SHA-256 06ab87477f1efcc19e4622c9ecbf9a7fed5eb7f4aad13c107e2c98206f89bd36
// The reference engine is neither bundled nor evaluated by these tests.
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const crypto=require('node:crypto');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const tide=require('../web/tide.js')(db);

const make=(name,lv=1,on=true)=>({name,lv,on});
const base=tide.defaults();
const allElite={...base,grade:[2,2,2],crew:base.crew.map(o=>({...o,lv:2})),times:999};
const heyak={...allElite,lead:'霍尔海雅'};
const meteor={...allElite,lead:'陨星',pact:'灵巧'};
const switchUp={...meteor,equip:'维多利亚',pact:'维多利亚',piece:'加速维式重锤',since:4,round:4,start:2,end:6,check:true,more:{维多利亚:2},seed:{维多利亚:100}};
const incident={...base,lead:'霍尔海雅',pact:'奥术',check:true,round:5,start:4,end:7,turn:{4:{times:0},5:{coach:false,times:777},6:{times:1},7:{coach:false}},seed:{奥术:115}};
const duplicates={...meteor,times:23,round:9,crew:[make('华法琳',2),make('华法琳',2),make('华法琳',1),make('阿米娅',1),make('阿米娅',2),make('凛御银灰',2,false),make('Mon3tr',1),make('Mon3tr',1),make('Mon3tr',2),make('Mon3tr',2),make('Mon3tr',2),make('薇薇安娜')]};
const none={...base,crew:[],times:0,start:14,round:14,end:15,paired:{精准:true},seed:{精准:35}};

const compact=s=>tide.ledger(s).map(r=>[r.round,r.battle,r.rest,r.total,r.sum]);
const summary=s=>{
  const plan=tide.ledger(s), r=plan[s.round-s.start];
  return [r.battle,r.rest,r.total,r.max,r.sum,plan.at(-1).sum,r.ami,r.multiplier,r.add];
};
test('三名启动位与精锐品质的战斗、休整、封顶次数、累计层数和加成',()=>{
  assert.deepEqual(summary(base),[20,3,23,32,230,342,1,205,17]);
  assert.deepEqual(summary(allElite),[136,6,142,34,1335,2072,2,310,24]);
  assert.deepEqual(summary(heyak),[230,12,242,34,2274,3520,2,310,24]);
  assert.deepEqual(summary(meteor),[211,6,217,34,1990,3129,2,310,24]);
});

test('盟约条件区分已有干员、效果覆盖和共享盟约',()=>{
  const board={...base,check:true};
  assert.deepEqual(summary(board),[0,0,0,0,0,0,1,130,10]);
  assert.equal(tide.run(board).enabled,false);
  assert.deepEqual(summary({...board,vivi:true}),[20,3,23,27,230,342,1,130,17]);
  const out={...board,vivi:true,crew:[...base.crew.slice(0,-1),make('薇薇安娜',1,false)]};
  assert.equal(tide.run(out).count,2);
  assert.deepEqual(summary(out),[20,3,23,20,230,342,1,130,10]);
});

test('陨星转职维多利亚仅享受转授，配件就绪前只能保留已有层数',()=>{
  assert.deepEqual(compact(switchUp),[[2,0,0,0,100],[3,0,0,0,100],[4,96,6,102,202],[5,99,6,105,307],[6,100,0,100,407]]);
  assert.equal(tide.run(switchUp).account.length,1);
  assert.equal(tide.run({...switchUp,piece:'奥术法阵'}).my,false);
  for(const [pact,items] of Object.entries(db.pairs))for(const piece of items){
    const cfg={...switchUp,equip:pact,pact,piece,more:{[pact]:3}};
    assert.ok(tide.run(cfg,4).enabled);
    assert.equal(tide.run(cfg,3).my,tide.base.陨星.includes(pact));
  }
});

test('回合覆盖可关闭坚雷或填零次开技，非首回合起算',()=>{
  assert.deepEqual(compact(incident),[[4,0,3,3,118],[5,57,3,60,178],[6,7,3,10,188],[7,43,0,43,231]]);
  assert.equal(tide.run(incident,5).coach,false);
  assert.equal(tide.run(incident,4).casts,0);
});

test('霍尔海雅与陨星的百分比取整和末笔规则',()=>{
  for(const [s,expected] of [
    [heyak,[[222,33,3374],[225,33,3449],[222,33,3384],[226,33,3468],[226,34,3412],[230,34,3520]]],
    [meteor,[[204,33,3024],[204,33,3024],[204,33,3024],[204,33,3024],[208,34,3084],[211,34,3129]]],
  ]){
    const actual=[];
    for(const rounding of ['floor','round','ceil'])for(const whole of [true,false]){
      const plan=tide.ledger({...s,rounding,whole});
      actual.push([plan[9].battle,plan[9].max,plan.at(-1).sum]);
    }
    assert.deepEqual(actual,expected);
  }
});

test('空弦同盟约双份、只计一份与末轮休整',()=>{
  assert.deepEqual(compact(none),[[14,0,6,6,41],[15,0,0,0,41]]);
  assert.deepEqual(compact({...none,single:true}),[[14,0,3,3,38],[15,0,0,0,38]]);
  assert.deepEqual(compact({...none,endRest:true}),[[14,0,6,6,41],[15,0,6,6,47]]);
});

test('超过八个辅助时四向格、同品质去重及最优对位',()=>{
  for(const [group,before,after] of [[false,[226,0,226,36,1982,3371,1,280,16],312],[true,[147,0,147,30,1213,2148,1,190,16],261]]){
    const state=structuredClone({...duplicates,group});
    const grid=tide.arrange(state).grid;
    assert.equal(grid.filter(Boolean).length,8);
    assert.equal(grid[4],null);
    for(const i of [0,2,6,8])assert.equal(grid[i].name,'Mon3tr');
    assert.deepEqual(summary(state),before);
    assert.equal(tide.optimize(state),after);
    assert.equal(tide.run(state).total,after);
    assert.equal(tide.optimize(state),after);
  }
});

test('编队适配器读取首选启动干员、装备、初始层数与策略',()=>{
  const ctx={lineup:[{name:'空弦'},{name:'霍尔海雅',elite:true,equipment:['变形同构体','维式重锤']},
    {name:'华法琳',bench:true},{name:'阿米娅'}],layers:{精准:{permanent:24,temporary:11}},
    strategy:'band_limit',round:7,bonds:{精准:{count:3}}};
  const s=tide.fromDesk(ctx,'霍尔海雅');
  assert.equal(s.lead,'霍尔海雅');
  assert.equal(s.start,7);
  assert.equal(s.keep,true);
  assert.equal(s.grade[1],2);
  assert.equal(s.equip,'维多利亚');
  assert.equal(s.seed.精准,24);
  assert.equal(s.coach,true);
  assert.deepEqual(s.crew.map(r=>r.name),['阿米娅']);
  assert.equal(tide.run(s).count,3);
  assert.throws(()=>tide.fromDesk({...ctx,lineup:[{name:'陨星',bench:true}]}));
});

// Reproducible set of 2,500 scenarios. Names and gear are kept in a stable
// order so JSON key order changes do not alter the fixture generator.
let seed=44373;
const next=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>6)%n;
const choose=options=>options[next(options.length)];
const bool=()=>!!next(2);
const grade=()=>1+next(2);
function vectors(n){
 const out=[];
 const names=['空弦','霍尔海雅','陨星'],helpers=['华法琳','阿米娅','凛御银灰','Mon3tr','薇薇安娜'];
 for(let k=0;k<n;k++){
    const s=tide.defaults();
    s.lead=choose(names);s.grade=[grade(),grade(),grade()];
    s.equip=choose(Object.keys(db.pairs).sort());s.piece=choose([...db.pairs[s.equip]].sort());s.since=next(10)+1;
    s.pact=choose([...tide.base[s.lead],s.equip]);
    s.start=next(3)+1;s.end=10+next(10);s.round=s.start+next(s.end-s.start+1);s.times=next(65);
    s.crew=Array.from({length:next(16)},()=>({name:choose(helpers),lv:grade(),on:bool()}));
    for(const field of ['group','whole','single','check','vivi','coach','keep','aim','endRest'])s[field]=bool();
    s.rounding=choose(['round','floor','ceil']);s.more[s.pact]=next(4);s.seed[s.pact]=next(100);s.paired[s.pact]=bool();
    s.turn[s.start]={times:next(15),coach:bool()};s.turn[s.end]={times:next(65),coach:bool()};
    out.push(s);
 }
 return out;
}

test('2,500 组固定种子差分基准，33,930 个回合和完整对位优化',()=>{
  const expected=[
    '130ac8efbdc6f4f304f4c47ef0725a9f6483b1e404702c270c61c14eb57d2ef3',
    '4e893b3dae9836075690c9cad6a155ca1e97c2b547d0ae6734b5ba85359a4b1b',
    '67eb640a0cd25c1bb672e1a312931bcd29608d16fc063c37be0710f08a532ee6',
    'fc110eda357f165a2828c1d1fdcdeec5917b3929ef521283487919adaff9fad4',
    '3df3b58077e49070e129919b8dd086b10d629586ca15af287eb02d818a9ec24c'
  ];
  let digest=crypto.createHash('sha256'),rounds=0,better=0;
  for(const [i,s] of vectors(2500).entries()){
    const rows=tide.ledger(s);
    const fields=rows.map(r=>[r.round,r.count,r.need,r.my,r.enabled,r.battle,r.rest,r.total,r.max,r.sum,r.ami,r.multiplier,r.add]);
    const before=rows[s.round-s.start].total;
    const best=tide.optimize(s);
    assert.equal(tide.run(s).total,best,'optimizer replay '+i);
    assert.ok(best>=before,'worse than user arrangement '+i);
    better+=+(best>before);
    rounds+=rows.length;
    digest.update(JSON.stringify({fields,best}));
    if((i+1)%500===0){
      assert.equal(digest.digest('hex'),expected[Math.floor(i/500)],'fixture range '+(i-499)+'–'+i);
      digest=crypto.createHash('sha256');
    }
  }
  assert.equal(rounds,33930);
  assert.equal(better,1560);
});
