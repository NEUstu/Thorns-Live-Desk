'use strict';
function createMatch(db){
  const ops=new Map(db.ops.map(o=>[o.name,o])),gear=new Map(db.gear.map(g=>[g.name,g]));
  const pacts=new Set(db.pacts.map(o=>o.name));
  const names=v=>[...new Set(v)];
  const arr=x=>Array.isArray(x)?x:[];
  const int=(n,a,b)=>Math.max(a,Math.min(Math.round(Number(n)||0),b));
  function blank(){return {name:'本局编队',round:1,capacity:8,money:null,level:null,upgrade:null,spend:0,target:'',strategy:'',mode:'mode_single_1',
    lineup:[],goals:[],goalLevels:{},support:[],incomplete:[],bans:[],layers:{},boss:'',enemies:[],stages:[],autoStage:true,groups:[],upgrades:[],equipment:[],
    marked:[],skip:[],owned:{},bank:{},map:'',note:'',started:Date.now()}}
  function sanitize(x){
    const s={...blank(),...x};
    s.name=String(s.name||'本局编队').slice(0,48);s.note=String(s.note||'').slice(0,2000);
    s.round=int(s.round,1,30);s.capacity=+s.capacity===9?9:8;
    for(const key of ['level','money','upgrade','spend'])s[key]=s[key]==null?null:int(s[key],0,key==='level'?6:999);
    for(const key of ['goals','incomplete'])s[key]=names(arr(s[key]).filter(n=>pacts.has(n)));
    s.bans=names(arr(s.bans).filter(n=>ops.has(n)));
    for(const key of ['marked','skip'])s[key]=names(arr(s[key]).filter(n=>ops.has(n)||gear.has(n)));
    s.equipment=arr(s.equipment).filter(n=>gear.has(n));
    s.layers=Object.fromEntries(Object.entries(s.layers||{}).filter(([n])=>pacts.has(n)).map(([n,v])=>[n,{permanent:int(v?.permanent??v,0,99999),temporary:int(v?.temporary,0,99999)}]));
    s.owned=Object.fromEntries(Object.entries(s.owned||{}).filter(([n])=>ops.has(n)||gear.has(n)).map(([n,v])=>[n,int(v,0,99)]));
    s.bank=Object.fromEntries(Object.entries(s.bank||{}).filter(([r])=>/^\d{1,2}$/.test(r)).map(([r,v])=>[r,int(v,0,999)]));
    s.enemies=arr(s.enemies).slice(0,30).map(n=>String(n).slice(0,60));
    s.boss=String(s.boss||'').slice(0,60);
    const units=rows=>arr(rows).slice(0,26).map(v=>{
      const u=typeof v==='string'?{name:v}:v;
      if(!ops.has(u?.name))throw Error('编队中有未收录的干员，请核对版本');
      const a={...u,elite:!!u.elite,bench:!!u.bench,equipment:arr(u.equipment).filter(n=>gear.has(n)).slice(0,6)};
      if(!Number.isInteger(a.x)||!Number.isInteger(a.y)||a.bench){delete a.x;delete a.y}
      if(!['left','right','up','down'].includes(a.facing))a.facing='right';
      return a;
    });
    const groups=list=>arr(list).slice(0,26).map(g=>{
      const lineup=units(g?.lineup);
      return {need:int(g?.need,1,lineup.length),lineup};
    }).filter(g=>g.lineup.length);
    s.support=units(s.support);
    s.lineup=units(s.lineup);
    s.goalLevels=Object.fromEntries(s.goals.map(p=>[p,s.goalLevels?.[p]===2?2:1]));
    s.groups=groups(s.groups);
    s.upgrades=arr(s.upgrades).slice(0,30).map(x=>({round:int(x.round,1,30),level:int(x.level,1,6)})).sort((a,b)=>a.round-b.round);
    s.map=String(s.map||'').slice(0,64);
    s.stages=arr(s.stages).slice(0,30).map((stage,i)=>({...stage,name:String(stage.name||'阶段 '+(i+1)).slice(0,42),from:int(stage.from,1,30),to:int(stage.to,1,30),lineup:units(stage.lineup),groups:groups(stage.groups),equipment:arr(stage.equipment).filter(n=>gear.has(n))}));
    s.target=s.lineup.find(u=>!u.bench&&u.name===s.target)?.name||s.lineup.find(u=>!u.bench)?.name||'';
    s.strategy=db.strategies.find(t=>t.id===s.strategy)?.id||'';
    s.mode=db.modes.find(t=>t.id===s.mode)?.id||'mode_single_1';
    return s;
  }
  function tags(u){
    const o=ops.get(u.name),p=o.coreCovenants.concat(o.additionalCovenants);
    if(u.equipment?.includes('变形同构体'))for(const [tag,items] of Object.entries(db.pairs)){
      if(items.some(n=>u.equipment.includes(n)))p.push(tag)
    }
    return names(p);
  }
  function bonds(s){
    const result={},elite=s.lineup.filter(x=>x.elite&&!x.bench);
    const boost=s.lineup.some(x=>!x.bench&&tags(x).includes('调和'));
    for(const p of db.pacts){
      const k=p.name;
      const native=s.lineup.filter(u=>(!u.bench||p.condition==='BOARD_AND_DECK')&&tags(u).includes(k));
      const n=k==='绝技'?elite.length:names(native.map(u=>u.name)).length;
      const count=n+(p.bondType==='SEASON'&&boost&&n>0?1:0);
      result[k]={count,permanent:0,temporary:0,...s.layers[k],active:k==='独行'?count===1:count>=p.activateCount};
    }
    return result;
  }
  function watch(s,more=[]){
    const all=new Map();
    const want=(name,n=1,key=false,source='手动')=>{
      if((!ops.has(name)&&!gear.has(name))||s.skip.includes(name))return;
      const old=all.get(name);
      all.set(name,{name,key:key||!!old?.key,total:(old?.total||0)+n,have:s.owned[name]||0,source:old?.source||source});
    };
    for(const target of [s,...more]){
      const stage=s.autoStage&&target.stages?.find(t=>t.from<=s.round&&t.to>=s.round);
      const current=stage||target;
      for(const u of current.lineup){
        const key=u.key||(stage&&target.lineup.some(v=>v.name===u.name&&v.key));
        want(u.name,u.elite?3:1,!!key, current.name);
        u.equipment.forEach((n,i)=>want(n,1,!!key||!!u.priority?.[i],current.name));
      }
      if(stage)for(const u of target.lineup.filter(u=>u.key&&!all.has(u.name)))want(u.name,1,true,'提前留牌');
      for(const n of current.equipment||[])want(n,1,false,current.name);
      for(const [i,g] of (current.groups||[]).entries()){
        const done=g.lineup.filter(u=>(s.owned[u.name]||0)>=(u.elite?3:1));
        if(done.length>=g.need)continue;
        for(const u of g.lineup)if(!done.includes(u)&&!s.bans.includes(u.name)&&!all.has(u.name))
          want(u.name,u.elite?3:1,!!u.key,'候选组 '+(i+1)+' · 还需 '+(g.need-done.length)+' 人');
      }
    }
    for(const n of s.marked)if(!all.has(n))want(n);
    return [...all.values()].sort((a,b)=>Number(b.key)-Number(a.key)||Number(a.have>=a.total)-Number(b.have>=b.total));
  }
  function forecast(s,history=[]){
    const r=s.round+1, carry=s.strategy==='band_cannot'?Math.max(0,s.money-s.spend):0;
    const samples=history.filter(h=>h.mode===s.mode&&!h.strategy&&Number.isFinite(h.bank?.[r])).map(h=>h.bank[r]).sort((a,b)=>a-b);
    let base=samples.length>=3?(samples[(samples.length-1)>>1]+samples[samples.length>>1])/2:db.income.default[r];
    const source=samples.length>=3?'本机记录中位数':'基础参考值';
    if(base==null)return {total:null,source:'超出资金表'};
    if(s.strategy==='band_lmlee'&&r<=3)base=r===3?db.income.default[1]+db.income.default[2]+base:0;
    return {base,carry,total:base+carry+(carry>=5?1:0),source};
  }
  function readPatch(s,data,merge){
    const patch={};
    const words=arr(data.lines).map(l=>String(l.text||'').replace(/\s/g,''));
    const mode=db.modes.find(x=>words.some(t=>t===x.name));
    if(mode)patch.mode=mode.id;
    const selected=/^(?:本局|当前|已选|已选择|携带|使用中|生效中)策略[为是]?[：:]?/;
    const known=db.strategies.filter(x=>words.some(t=>t.replace(selected,'')===x.name));
    if(db.strategies.some(t=>t.id===data.strategy))patch.strategy=data.strategy;
    else if(known.length===1&&words.some(t=>selected.test(t))&&!data.strategyCandidates?.length&&
      !words.some(t=>/选择策略|可选策略|策略选择|挑选策略|更换策略|策略候选/.test(t.replace('已选择策略','已选策略'))))
      patch.strategy=known[0].id;
    if(data.round>0&&data.round<=30)patch.round=data.round;
    for(const k of ['money','level','upgrade'])if(data[k]!=null&&Number.isFinite(data[k]))patch[k]=data[k];
    if(data.level===6||data.level!=null&&data.level!==s.level&&data.upgrade==null)patch.upgrade=null;
    if(patch.money!=null&&!(String(patch.round||s.round) in s.bank))patch.bank={...s.bank,[patch.round||s.round]:patch.money};
    if(data.boss)patch.boss=data.boss;
    if(data.map)patch.map=data.map;
    if(data.enemies?.length)patch.enemies=names([...(merge?s.enemies:[]),...data.enemies]);
    if(data.enemyNames?.length||words.some(t=>/敌人列表|敌方情报|本回合敌人|敌人信息|本轮敌人|敌人一览/.test(t))){
      const visible=data.enemyNames?.length?data.enemyNames:words;
      const detected=db.enemies.filter(x=>visible.includes(x.name)).map(x=>x.name);
      if(detected.length)patch.enemies=names([...(patch.enemies||s.enemies).filter(t=>t.startsWith('特训敌人')), ...detected]);
    }
    if(data.covenants?.length)patch.incomplete=names([...(merge&&data.covenants.length<pacts.size?s.incomplete:[]),...data.covenants.filter(x=>x.incomplete).map(x=>x.name)]);
    if(data.banned?.length)patch.bans=names([...(merge?s.bans:[]),...data.banned]);
    return patch;
  }
  function settlement(r){
    const words=arr(r.lines).map(x=>String(x.text).replace(/\s/g,''));
    if(!words.some(t=>/卫戍协议|模拟结算|本局结算|对局结算|规程等级/.test(t)))return '';
    if(words.some(t=>/^(?:模拟成功|模拟胜利|协议完成|行动结束·胜利|胜利|VICTORY)$/i.test(t)))return 'win';
    if(words.some(t=>/^(?:模拟失败|协议失败|行动失败|失败|DEFEAT)$/i.test(t)))return 'lose';
    return '';
  }
  function progress(s,observed,prior){
    const count=r=>{
      const v={};
      for(const u of arr(r?.units))if(u.confidence>=90&&ops.has(u.name))v[u.name]=(v[u.name]||0)+(u.elite?3:1);
      return v;
    };
    const a=count(observed),b=count(prior),owned={...s.owned};
    for(const n of Object.keys(a))if(a[n]===b[n])owned[n]=Math.max(owned[n]||0,a[n]);
    return owned;
  }
  function project(payload){
    const cam=db.cameras[payload.expanded?'expanded':'collapsed'].map(p=>p[1]);
    const xy=(x,y)=>{
      const axis=i=>{
        const top=cam[0][i]+x*(cam[1][i]-cam[0][i])/6;
        const bottom=cam[2][i]+x*(cam[3][i]-cam[2][i])/6;
        return top+y*(bottom-top)/4;
      };
      return {x:axis(0),y:axis(1)};
    };
    return {board:true,paths:payload.paths.slice(0,60).map(line=>line.map(pt=>xy(pt.x,pt.y))),
      boxes:payload.units.map(u=>{let {x,y}=xy(u.x+.5,u.y+.5);return {x:x-.023,y:y-.035,w:.046,h:.07,key:true,text:u.name+({up:'↑',down:'↓',left:'←',right:'→'})[u.facing]}})};
  }
  return {ops,gear,blank,sanitize,tags,bonds,watch,forecast,readPatch,project,progress,settlement};
}
if(typeof module!=='undefined')module.exports=createMatch;
