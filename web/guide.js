/* Read-only guide import. This parser never contacts the network. */
(function(scope) {
'use strict';
const asArray=value=>Array.isArray(value)?value:value==null?[]:[value];
const text=(value,n=80)=>typeof value==='string'?value.replace(/[<>&"'﻿\u0000-\u001f]/g,' ').trim().slice(0,n):'';
const regexEscape=value=>value.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
const pattern=names=>new RegExp([...names].filter(Boolean).sort((a,b)=>b.length-a.length).map(regexEscape).join('|'),'gu');
const nth=(v,min,max)=>Math.max(min,Math.min(max,Math.trunc(+v)||min));
const phaseDefaults={前期:[1,4],开局:[1,4],中期:[5,9],过渡:[5,9],后期:[10,15],决战:[10,15]};
const stageTitle=(a,b)=>a===b?'第 '+a+' 回合':'第 '+a+'–'+b+' 回合';
const inspectLink=/https:\/\/game\.skland\.com\/arknights\/stronghold-guide\/detail\?[^\s]+/i;
function parse(value,db){
  if(!db?.ops?.length||!db?.gear?.length)throw Error('未加载干员和装备资料。');
  const profiles=new Map(), names=new Map(), equipment=new Map(), pacts=new Map(), strategies=new Map();
  for(const op of db.ops){
    profiles.set(op.name,op);
    if(op.charId)profiles.set(op.charId,op);
    names.set(op.name,op.name);
  }
  for(const [from,to] of Object.entries({'阿米娅（医疗）':'阿米娅','阿米娅(医疗)':'阿米娅','char_1037_amiya3':'阿米娅','“暴躁铁皮”':'暴躁铁皮','盟约·辅助干员':'Pith（优等生）','雅雅':'霍尔海雅','小羊':'艾雅法拉','维娜':'维娜·维多利亚','棘哥':'棘刺'})){
    if(!profiles.has(to))continue;
    profiles.set(from,profiles.get(to));if(!from.startsWith('char_'))names.set(from,to);
  }
  for(const g of db.gear)for(const key of [g.name,g.itemId,...(g.itemAliases||[])])if(key)equipment.set(key,g.name);
  for(const p of db.pacts){
    pacts.set(p.name,p.name);
    const id=db.ids?.[p.name];
    if(id){pacts.set(id,p.name);pacts.set(id+'Ship',p.name)}
  }
  for(const s of db.strategies)for(const k of [s.id,s.name,s.initiator])if(k)strategies.set(k,s.id);
  const warnings=new Set();
  const unknown=(kind,id)=>{if(id&&warnings.size<12)warnings.add('未识别'+kind+'「'+text(String(id),40)+'」')};
  function gearOf(list){
    const chosen=[];
    for(const value of asArray(list)){
      const v=value?.itemId||value?.name||value?.id||value;
      if(equipment.has(v))chosen.push(equipment.get(v));else unknown('装备',v);
    }
    return chosen.slice(0,80);
  }
  function unit(raw){
    if(!raw)return null;
    const id=raw.charId||raw.operatorName||raw.name||raw.id||raw;
    const op=profiles.get(id);
    if(!op){unknown('干员',id);return null}
    const out={
      name:op.name,elite:raw.elite===true||raw.isElite===true||Number(raw.mergeLevel)>0,
      bench:raw.bench===true||raw.isReserve===true,
      equipment:gearOf(raw.equipment||raw.equipments||raw.itemIds||raw.items).slice(0,6)
    };
    if(raw.skillId&&op.skills?.some(e=>e.id===raw.skillId))out.skill=raw.skillId;
    if(raw.moduleId&&op.modules?.some(e=>e.id===raw.moduleId))out.module=raw.moduleId;
    return out;
  }
  function segment(o){
    const data=o.activeBonds||{};
    const goals=[...new Set([...asArray(o.goals||o.targetCovenants),...asArray(data.seasonBondIds),
      ...asArray(data.regularBondIds)].map(g=>pacts.get(g?.name||g?.id||g)).filter(Boolean))];
    const from=nth(o.startRound??o.from,1,30),to=nth(o.endRound??o.to??from,from,30);
    const list=asArray(o.recChars||o.lineup||o.members||o.slots||o.operators);
    if(list.length>26)warnings.add('单阶段仅保留前 26 名可识别的干员');
    const items=gearOf(o.recItems||o.items||o.equipment);
    return {name:text(o.title||o.name)||stageTitle(from,to),from,to,
      lineup:list.map(unit).filter(Boolean).slice(0,26),items,equipment:items,
      note:text(o.operationIdea||o.note,2000),goals};
  }
  function fromJson(raw){
    if(raw?.code!=null&&Number(raw.code)!==0)throw Error('此攻略暂时不可读取，请粘贴公开攻略正文。');
    const doc=raw?.data?.guide?.guide||raw?.data?.guide||raw?.guide?.guide||raw?.guide||raw;
    if(!doc||typeof doc!=='object')throw Error('未找到攻略内容。');
    if(doc.versionId&&!db.season?.endsWith('/'+doc.versionId))warnings.add('攻略来自其他版本，请核对当前轮替干员和盟约。');
    const pages=asArray(doc.tabs||doc.stages||doc.phases).filter(item=>item&&typeof item==='object');
    const main=pages.find(tab=>+tab.tabType===1);
    const stages=pages.filter(tab=>tab!==main).map(segment).filter(p=>p.lineup.length)
      .sort((a,b)=>a.from-b.from).slice(0,30);
    const focus=segment(main||doc);
    const final=focus.lineup.length?focus:stages.at(-1);
    if(!final)throw Error('攻略中没有可识别的干员，请检查赛季或粘贴阵容正文。');
    const requested=asArray(doc.strategyIds||doc.strategyId||doc.strategy).filter(Boolean);
    const strategy=requested.map(id=>strategies.get(id)).find(Boolean)||'';
    if(requested.length&&!strategy)unknown('策略',requested[0]);
    if(requested.length>1)warnings.add('攻略含多个策略，已选择第一个受支持的策略。');
    const items=focus.items.length?focus.items:final.items;
    return {name:text(doc.title||doc.name)||'攻略阵容',strategy,goals:focus.goals.length?focus.goals:final.goals,
      lineup:final.lineup,note:focus.note||final.note,items,equipment:items,stages,warnings:[...warnings]};
  }
  function fromText(source){
    source=source.replace(inspectLink,'').replace(/https?:\/\/[^\s]+/gi,'').trim();
    if(!source)throw Error('请使用链接读取公开攻略，或粘贴攻略正文。');
    const opRe=pattern(names.keys()),gearRe=pattern(db.gear.map(g=>g.name)),
      goalRe=pattern(db.pacts.map(p=>p.name)),strategyRe=pattern(strategies.keys());
    const doc={title:'',strategy:'',goals:[],lineup:[],items:[],stages:[]};
    let target=doc,bench=false,latest=null;
    function attachEquipment(chunk,member){
      const hits=chunk.match(gearRe)||[];
      if(!hits.length)return;
      if(member)member.equipment.push(...hits.slice(0,6-member.equipment.length));
      else target.items.push(...hits);
    }
    let lineNo=0;
    const rows=source.replace(/\r/g,'\n').replace(/[；;]/g,'\n').split('\n').filter(x=>x.trim().length);
    if(rows.length>1500)throw Error('攻略文本过长，请只保留阵容部分。');
    for(const raw of rows){
      lineNo++;
      let line=raw.trim().replace(/^[#*>·\s]+/,'').replace(/[【】]/g,' ').trim();
      if(!line)continue;
      if(/^(?:攻略名|标题|阵容名|名称)\s*[:：]/.test(line)){doc.title=line.split(/[:：]/).slice(1).join(' ').trim();continue}
      if(/^(?:推荐|起手|选择)?策略\s*[:：]/.test(line)){doc.strategy=line.split(/[:：]/).slice(1).join('').match(strategyRe)?.[0]||'';continue}
      if(/^(?:目标盟约|盟约|羁绊|目标羁绊|目标)\s*[:：]/.test(line)){doc.goals.push(...(line.match(goalRe)||[]));continue}
      const range=line.match(/^(?:(?:前期|中期|后期|过渡|决战|开局)\s*)?(?:第|[rR])?\s*(\d{1,2})\s*(?:回合)?\s*(?:[~～\-—–至到]\s*(?:第|[rR])?\s*(\d{1,2}))\s*(?:回合|轮)?\s*[:：]?\s*/);
      const named=line.match(/^(前期|中期|后期|过渡|决战|开局|成型阵容|最终阵容|成型|最终|毕业阵容|终局)(?:\s*[:：]\s*|\s+|$)/);
      if(range||named){
        if(range||phaseDefaults[named[1]]){
          const [a,b]=range?[+range[1],+range[2]]:phaseDefaults[named[1]];
          if(a<1||b<a||b>30)throw Error('阶段回合范围应在 1–30 之间。');
          target={name:range?stageTitle(a,b):named[1],from:a,to:b,lineup:[],items:[]};
          doc.stages.push(target);
          if(!range)warnings.add('未标明回合的阶段按前期 1–4、中期 5–9、后期 10–15 估算。');
        }else target=doc;
        bench=false;latest=null;line=line.slice((range||named)[0].length);
      }
      const zone=line.match(/^(上场|场上|主力|干员|阵容|整备区?|备选|替补|备战区?)\s*[:：]\s*/);
      if(zone){bench=/^(整备|备选|替补|备战)/.test(zone[1]);line=line.slice(zone[0].length)}
      if(/^(?:推荐装备|装备池|装备|配件)\s*[:：]/.test(line)){attachEquipment(line,null);continue}
      if(/^(?:思路|运营|说明|提示)\s*[:：]/.test(line)){target.note=line.slice(line.search(/[:：]/)+1);continue}
      const visible=line.replace(gearRe,s=>' '.repeat(s.length));
      const matches=[...visible.matchAll(opRe)].filter(m=>m[0].length!==1||
        (!/[\p{L}\d]/u.test(visible[m.index-1]||'')&&!/[\p{L}\d]/u.test(visible[m.index+1]||'')));
      if(!matches.length){
        if(lineNo===1&&rows.length>1&&!range&&!named&&!zone&&!line.match(gearRe))doc.title=line;
        else attachEquipment(line,latest);
        continue;
      }
      for(let i=0;i<matches.length&&target.lineup.length<26;i++){
        const match=matches[i];
        const prefix=visible.slice(0,match.index);
        const end=matches[i+1]?.index??line.length;
        const tail=line.slice(match.index+match[0].length,end);
        const localTail=tail.replace(/[\s,，、/+|]+(?:精锐|精英|金|★|黄金)\s*$/,'');
        if(/(?:整备区?|备选|替补|备战区?)\s*[:：]\s*$/.test(prefix))bench=true;
        if(/(?:上场|场上|主力)\s*[:：]\s*$/.test(prefix))bench=false;
        const elite=/(?:精锐|精英|黄金|★|金)\s*$/.test(prefix)||/^\s*[（(【\[]?\s*(?:精锐|精英|黄金|★|金)/.test(localTail);
        latest={name:names.get(match[0]),elite,bench,equipment:[]};
        attachEquipment(localTail,latest);
        target.lineup.push(latest);
      }
    }
    warnings.add('已按攻略文字提取，请核对人数、精锐、装备和阶段。');
    return fromJson(doc);
  }
  if(value&&typeof value==='object')return fromJson(value);
  const raw=String(value??'').replace(/^\uFEFF/,'').trim();
  if(!raw||raw.length>2097152)throw Error('请粘贴不超过 2 MB 的攻略内容。');
  if(raw.startsWith('{')||raw.startsWith('[')){
    let data;
    try{data=JSON.parse(raw)}catch{throw Error('攻略 JSON 不完整。')}
    return fromJson(Array.isArray(data)?{lineup:data}:data);
  }
  return fromText(raw);
}
const publicApi={parse};
if(typeof module!=='undefined'&&module.exports)module.exports=publicApi;
else scope.ThornsGuide=publicApi;
})(globalThis);
