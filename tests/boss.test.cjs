'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const db=JSON.parse(require('node:fs').readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const Boss=require('../web/boss.js')(db);
const targets=new Map(require('../data/damage.json').enemies.map(e=>[e.id,e]));
test('十位领袖各档血量、攻击和双抗与规程试算资料一致',()=>{
  let normal=0,hidden=0;
  for(const b of db.bosses)for(const row of b.hp){
    for(const core of [false,true]){
      if(core&&!Boss.canCore(b.name,row.mode))continue;
      const v=Boss.read(b.enemyId,row.mode,core);
      const reference=targets.get(b.enemyId+(core?'_2':'')+':0');
      assert.equal(v.hp,reference.hpByMode[row.mode],b.name+' '+row.mode);
      for(const k of ['atk','def','res'])assert.equal(v[k],reference.panel[k],b.name+' '+k);
      assert.match(v.type,/物理|法术/);
      assert.doesNotMatch(v.skill,/暂无/);
      assert.equal(v.note,'');
      if(core)hidden++;else normal++;
    }
  }
  assert.equal(normal,250);
  assert.equal(hidden,114);
});
test('规程修正覆盖通用图鉴，矩兽无普攻',()=>{
  const b=Boss.read('矩兽','mode_multi_abyss');
  assert.equal(b.atk,655);
  assert.equal(b.hp,2486250);
  assert.match(b.type,/无普攻/);
  assert.equal(Boss.read('盐风主教昆图斯','mode_single_20').res,40);
  assert.equal(Boss.read('“萨米的意志”','mode_single_20').def,500);
  assert.equal(Boss.read('帝国余晖','mode_single_20').name,'阿利斯泰尔，帝国余晖');
});
test('核心受领袖与模式双重限制，暂无资料时不编造血量',()=>{
  const n='假想敌：胄';
  for(const mode of ['mode_multi_funny','mode_single_funny','mode_single_4','mode_training_2']){
    assert.equal(Boss.canCore(n,mode),false);
    assert.equal(Boss.read(n,mode,true).core,false);
  }
  assert.equal(Boss.read(n,'mode_training_2').hp,undefined);
  assert.equal(Boss.read(n,'mode_single_5',true).atk,750);
  assert.equal(Boss.read(n,'mode_single_5',true).hp,1206576);
  assert.equal(Boss.read('矩兽','mode_multi_abyss',true).core,false);
  assert.equal(Boss.read('???','mode_multi_abyss'),null);
  assert.match(Boss.panel(n,'mode_single_4',true),/该难度未开放/);
  assert.equal(Boss.panel('<script>', 'mode_single_1',false),'');
});
test('跟随面板与图鉴独立更新，不重复覆盖同一帧，清除领袖不保留旧数字',()=>{
  const box=follow=>({classList:{contains:()=>false},dataset:{boss:'enemy_9013_acstmk',...(follow?{follow:''}:{})}});
  const a=box(true),b=box(false),root={querySelectorAll:()=>[a,b]};
  Boss.refresh('假想敌：鳍','mode_single_5',true,root);
  assert.match(a.innerHTML,/雷暴/);
  assert.match(b.innerHTML,/剑锤/);
  a.innerHTML='已渲染';
  Boss.refresh('假想敌：鳍','mode_single_5',true,root);
  assert.equal(a.innerHTML,'已渲染');
  Boss.refresh('','mode_single_6',false,root);
  assert.equal(a.hidden,true);
  assert.equal(a.innerHTML,'');
  assert.match(b.innerHTML,/832,128/);
  Boss.refresh('矩兽','mode_single_6',false,root);
  assert.equal(a.hidden,false);
  assert.match(a.innerHTML,/655/);
});
