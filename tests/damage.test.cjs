'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const db=require('../data/damage.json');
const {create,defaults,csv,parseCsv}=require('../web/damage.js');
const api=create(db);
const env=defaults();
const run=(name,skill=3,extra={},unit={})=>api.compute(api.unit({name,elite:true,skill:skill-1,...unit}),{...env,...extra},[],true);
const approx=(v,expected)=>assert.ok(Math.abs(v-expected)<.00001,v+' ≠ '+expected);

test('data and finite results under different combat conditions',()=>{
  assert.equal(db.ops.length,363);assert.equal(db.enemies.length,316);assert.equal(db.gear.length,116);
  let checked=0;
  for(const e of [env,{...env,targets:4,air:true,eliteEnemy:true,fps:30,status:'frozen',interval:.5,cart:3,
    stack:2,thaw:2,overload:true,priorHits:18,stacksHit:12,casts:2,mark:true,overlap:2,
    fromTeam:false,bonds:Object.fromEntries(db.bonds.map(b=>[b.name,{count:b.minimum,permanent:50,temporary:10}]))}]){
    for(const op of db.ops)for(const [i,f] of op.forms.entries())for(const k of f.skills){
      const m=api.compute(api.unit({id:op.id,elite:!!i,skill:k.index}),e,[],true);
      for(const value of [m.normalDps,m.skillDps,m.cycle,m.cumulative,m.actual]){
        assert.ok(Number.isFinite(value)&&value>=0,op.name+' '+k.name+' '+value);
      }
      checked++;
    }
  }
  assert.equal(checked,4016);
  for(const g of db.gear){
    const m=run('空弦',3,{}, {equipment:[g.id]});
    assert.ok(Number.isFinite(m.cycle),g.name);
  }
});
test('physical floor, spell resistance, frame rounding and override',()=>{
  const person={baseAtk:1000,baseTime:1,module:'none',normalFrames:0};
  const p=run('空弦',-1,{def:5000,seconds:10},person);
  approx(p.normal.hit,50);approx(p.cumulative,500);assert.equal(p.events.length,10);
  const a=run('空弦',-1,{res:60,fps:30},{...person,type:'m',normalFrames:15});
  approx(a.normal.hit,400);approx(a.normalDps,800);
  approx(run('空弦',-1,{def:500,res:70},{...person,type:'w'}).normal.hit,500);
  approx(run('空弦',-1,{def:500,res:10},{...person,type:'w'}).normal.hit,900);
  assert.equal(run('空弦',-1,{speed:10},person).normal.frames,18);
});
test('finite HP, shield, respawn and timed damage',()=>{
  const u={baseAtk:100,baseTime:1,module:'none',type:'r'};
  const e={hp:120,shield:50,seconds:8};
  const a=run('空弦',-1,e,u);
  approx(a.cumulative,120);approx(a.absorbed,50);assert.equal(a.kills,1);
  approx(run('空弦',-1,{...e,respawn:true,gap:2},u).cumulative,360);
  approx(run('空弦',-1,{seconds:10,ally:100,allyStart:3,allyDuration:2},u).cumulative,1200);
});
test('formation, disabled mode, duplicate members, equipment conversion and fusion',()=>{
  const ctx=api.init({lineup:[{name:'空弦',elite:true},{name:'空弦',elite:true}]});
  const info=api.activation(ctx.u,ctx.env,ctx.team);
  assert.equal(info.active['绝技'].n,2);
  assert.equal(info.active['精准'].n,1);
  assert.equal(api.activation(ctx.u,{...ctx.env,mode:'mode_single_funny'},ctx.team).active['灵巧'].blocked,true);
  const eq=api.unit({name:'空弦',equipment:['变形同构体','维式重锤']});
  assert.ok(api.tags(eq).has('victoriaShip'));
  assert.equal(api.loadout(api.unit({name:'空弦',equipment:['维式重锤','维式重锤']}))[0].quality,'advanced');
  const boosted=run('空弦',3,{def:0,fromTeam:false,bonds:{精准:{count:3,permanent:50,temporary:25}}},{module:'none',baseAtk:1000});
  approx(boosted.normal.atk,2000);
});
test('Thorns turns permanent at second cast, venom, counterattack and ranged penalty',()=>{
  const result=run('棘刺',3,{seconds:220});
  assert.equal(result.events.filter(r=>r.label.startsWith('开技')).length,2);
  assert.equal(run('棘刺',3,{casts:2}).permanent,true);
  const venom=opts=>run('棘刺',3,{...opts,res:0}).special.parts.find(x=>x.label==='中毒折算').total;
  approx(venom({ranged:true}),2*venom({ranged:false}));
  assert.equal(run('棘刺',2,{interval:0}).special.hit,0);
  assert.ok(run('棘刺',2,{interval:.2}).special.period>=.75);
  const silver=distance=>run('银灰',3,{distance,def:0,targets:6});
  approx(silver(3).normal.hit,.8*silver(1).normal.hit);approx(silver(3).special.hit,silver(1).special.hit);
  assert.equal(silver(3).special.parts[0].qty,5);
});
test('Exusiai, Archetto, Degenbrecher, Wisadel, Logos and Mlynar',()=>{
  assert.equal(run('能天使').special.parts[0].qty,5);
  assert.equal(run('空弦',3,{targets:2}).special.parts[0].qty,6);
  assert.equal(run('锏',2,{block:0}).special.parts[0].qty,2);
  assert.equal(run('锏',2,{block:1}).special.parts[0].qty,3);
  assert.equal(run('锏',3).special.parts[1].label,'终结');
  const w=run('维什戴尔',3,{}, {module:'uniequip_002_wisdel',rank:3});
  assert.equal(w.cycles,6);assert.equal(w.special.parts.find(x=>x.label==='余震').qty,2);
  assert.equal(run('逻各斯',2).special.period,.5);
  assert.ok(run('逻各斯',2,{lock:5}).skillDps>run('逻各斯',2,{lock:0}).skillDps);
  assert.equal(run('玛恩纳',3).normalDps,0);
  assert.ok(run('玛恩纳',3,{charge:40}).skillDps>run('玛恩纳',3,{charge:0}).skillDps);
  assert.equal(run('新约能天使',3).cycles,10);
});
test('Morphis summon and splash, Eyjafjalla, Talulah',()=>{
  const m=run('莫菲丝',3,{targets:2,cart:2,cartDown:1,overlap:1});
  assert.ok(m.special.parts.some(p=>p.label==='卡尔顿普攻'&&p.total>0));
  assert.ok(m.special.parts.some(p=>p.label==='交叉溅射'&&p.qty===2));
  assert.ok(m.special.start>0);
  assert.ok(run('艾雅法拉',2,{targets:3}).special.parts.some(p=>p.label==='点燃溅射'));
  assert.ok(run('艾雅法拉',3).special.period<run('艾雅法拉',3).normal.period);
  assert.equal(run('塔露拉',3,{status:'burn'}).special.parts[0].kind,'e');
  assert.equal(run('塔露拉',2,{interval:0}).firstTime,Infinity);
});
test('UTF-8 CSV escapes quoted fields, newlines and formula triggers',()=>{
  assert.deepEqual(parseCsv(csv([['标题','附注'],['单元,格','"跨\n行"'],['=1+1',123]]).slice(1)),
    [['标题','附注'],['单元,格','"跨\n行"'],["'=1+1",'123']]);
});
