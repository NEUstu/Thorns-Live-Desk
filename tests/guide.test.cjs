'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const db=JSON.parse(fs.readFileSync(require.resolve('../web/db.js'),'utf8').split('const DB=')[1].trim().replace(/;$/,''));
const {parse}=require('../web/guide.js');
const read=body=>parse(body,db);
const unitNames=sheet=>sheet.lineup.map(u=>u.name);

test('森空岛公开记录、装备池、盟约 ID、策略、阶段回合和精锐状态',()=>{
  const data={title:'精准队',strategyIds:['band_amiya'],versionId:'V3_1_1',
    tabs:[
      {tabType:1,startRound:0,endRound:0,recChars:[{charId:'char_293_thorns',skillId:'skchr_thorns_3',moduleId:'uniequip_002_thorns',mergeLevel:1},{charId:'char_332_archet',mergeLevel:0}],
       recItems:[{itemId:'chess_item_1_01_e_a'},{itemId:'chess_item_1_01_e_b'}],operationIdea:'按回合补齐装备',
       activeBonds:{seasonBondIds:['iberiaShip'],regularBondIds:['preciShip','docShip']}},
      {tabType:2,startRound:6,endRound:9,recChars:[{charId:'char_293_thorns'}]},
      {tabType:2,startRound:1,endRound:5,recChars:[{charId:'char_129_bluep'}],recItems:[{itemId:'chess_item_1_01_e_a'}]},
    ]};
  const a=read(JSON.stringify({code:0,data:{guide:{guide:data}}}));
  assert.deepEqual(a,read(data));
  assert.deepEqual(unitNames(a),['棘刺','空弦']);
  assert.deepEqual(a.lineup[0],{name:'棘刺',elite:true,bench:false,equipment:[],skill:'skchr_thorns_3',module:'uniequip_002_thorns'});
  assert.equal(a.lineup[1].elite,false);
  assert.deepEqual(a.goals,['伊比利亚','精准','聚合']);
  assert.deepEqual(a.equipment,['维式重锤','维式重锤']);
  assert.deepEqual(a.stages.map(x=>[x.from,x.to,x.lineup[0].name]),[[1,5,'蓝毒'],[6,9,'棘刺']]);
  assert.deepEqual(a.stages[0].equipment,['维式重锤']);
  assert.equal(a.note,'按回合补齐装备');
  assert.equal(a.strategy,'band_amiya');
  assert.equal(a.warnings.length,0);
});

test('粘贴文本提取范围、主力和整备区，不把变体名称拆成多个干员',()=>{
  const source=[
    '标题：术师与近卫','策略：正直教官','盟约：精准、乌萨斯',
    '第1至4回合：蓝毒、空弦','R5-R9：棘刺（精锐） 维式重锤、霍尔海雅',
    '最终阵容：精锐引星棘刺、纯烬艾雅法拉、新约能天使、W',
    '整备区：陈','推荐装备：阿戈尔重刃、精准狙击镜','说明：可考虑棘刺替补'
  ].join('\r\n');
  const out=read(source);
  assert.equal(out.name,'术师与近卫');
  assert.equal(out.strategy,'band_limit');
  assert.deepEqual(out.goals,['精准','乌萨斯']);
  assert.deepEqual(unitNames(out),['引星棘刺','纯烬艾雅法拉','新约能天使','W','陈']);
  assert.equal(out.lineup[4].bench,true);
  assert.deepEqual(out.equipment,['阿戈尔重刃','精准狙击镜']);
  assert.equal(out.stages[1].lineup[0].elite,true);
  assert.deepEqual(out.stages[1].lineup[0].equipment,['维式重锤']);
});

test('无回合范围时警告，并以末阶段作为成型阵容',()=>{
  const r=read('前期：空弦、蓝毒\n中期：棘刺\n后期：逻各斯、锏');
  assert.deepEqual(r.stages.map(o=>[o.from,o.to]),[[1,4],[5,9],[10,15]]);
  assert.deepEqual(unitNames(r),['逻各斯','锏']);
  assert.ok(r.warnings.some(s=>s.includes('估算')));
});
test('本地阵容 JSON 支持个人配装、替补、丢失记录与版本提醒',()=>{
  const r=read({versionId:'V3_1',name:'阵容',slots:[{operatorName:'空弦',isElite:true,equipments:['精准狙击镜']},{operatorName:'未知干员'},{name:'陈',isReserve:true}]});
  assert.deepEqual(unitNames(r),['空弦','陈']);
  assert.ok(r.lineup[0].elite&&r.lineup[1].bench);
  assert.deepEqual(r.lineup[0].equipment,['精准狙击镜']);
  assert.ok(r.warnings.length>=2);
});
test('空文本、失效页面、无干员、无效阶段和不完整 JSON 被拒绝',()=>{
  for(const invalid of ['', '{}', '{"oops"', '不含任何人选', 'R13-R3：棘刺', '{"code":-1}', 'https://game.skland.com/arknights/stronghold-guide/detail?guideId=1234'])assert.throws(()=>read(invalid));
});
