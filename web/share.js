/* Independent Thorns interchange codec. SA1–SA4 records are byte indexed; the two
   prior catalogues differ in a few operators. No network or executable input. */
(function(scope){
'use strict';
const fingerprint=0x3297;
const legacy=new Set(['截云','诗怀雅','镜匠','莫菲丝']);
const aliases=new Map([
  ['Pith（优等生）','盟约·辅助干员'],['暴躁铁皮','“暴躁铁皮”'],
  ...'郁金香 Sharp Mechanist Stormeye Pith Touch Raidian Misery'.split(' ').map(n=>[n,n+'(卫戍协议)'])
]);
const reverse=new Map(Array.from(aliases,([a,b])=>[b,a]));
class ShareError extends Error{}
function check(ok,msg='阵容内容无效，请检查分享码或 JSON 的完整性'){
  if(!ok)throw new ShareError(msg);
}
function integer(x,min=0,max=255){
  check(Number.isInteger(x)&&min<=x&&x<=max,'阵容的编号、数量或回合范围无效');return x;
}
function list(a=[],max=255){check(Array.isArray(a)&&a.length<=max,'阵容列表格式有误或条目过多');return a}
function object(x){check(x&&typeof x==='object'&&!Array.isArray(x));return x}
function text(x){check(typeof x==='string'&&x.trim().length>0&&x.length<512,'请填写有效的阵容或阶段名称');return x.trim()}
function named(a,id,kind){
  check(typeof id==='string'&&a.includes(id),'当前赛季无法匹配'+kind);
  return a.indexOf(id);
}
function get(a,i){check(Number.isInteger(i)&&i>=0&&i<a.length,'分享码含有未知的赛季编号');return a[i]}
function catalogue(sig=fingerprint){
  const db=typeof DB==='undefined'?scope.DB:DB;
  check(db?.ops?.length===222&&db?.gear?.length===70&&db.pacts.length===26&&db.strategies.length===61,'阵容资料版本不匹配');
  check([fingerprint,0xf462,0x981d].includes(sig),'分享码的赛季版本不受支持');
  const cards=db.ops.filter(o=>sig===fingerprint||(!legacy.has(o.name)&&!(sig===0x981d&&o.name==='Pith（优等生）')));
  const skills=new Map(cards.map(o=>[o.name,(o.skills||[]).map(x=>x.id)]));
  const modules=new Map(cards.map(o=>[o.name,(o.modules||[]).map(x=>x.id)]));
  if(sig===0x981d){
    skills.set('Pith',['skchr_accast_1','skchr_accast_2','skchr_accast_3']);
    modules.set('Pith',['uniequip_002_accast']);
  }
  if(sig===0xf462){
    modules.set('引星棘刺',['uniequip_002_thorn2']);
    modules.set('蕾缪安',['uniequip_002_lemuen']);
  }
  return {db,ops:cards.map(o=>o.name),gear:db.gear.map(o=>o.name),goals:db.pacts.map(o=>o.name),
          strategies:db.strategies.map(o=>o.id),skills,modules};
}
const field=team=>list(team.lineup,26).filter(u=>!u.bench);
const hasKit=u=>u.elite||u.skill!=null||u.module!=null;
function codecVersion(s){
  const phases=list(s.stages,30), units=field(s);
  if(list(s.upgrades).length||[s,...phases].some(t=>list(t.groups).length))return 4;
  if(phases.length||units.some(hasKit))return 3;
  return units.some(u=>list(u.equipment).length)?2:1;
}
function saEncode(s,c){
  const v=codecVersion(s),buf=[v,fingerprint>>8,fingerprint&255];
  const byte=n=>buf.push(integer(n));
  const block=bytes=>{byte(bytes.length);buf.push(...bytes)};
  const string=label=>{
    const enc=new TextEncoder(),buf=new Uint8Array(60);
    const {written}=enc.encodeInto(text(label),buf);
    block(buf.subarray(0,written));
  };
  function bits(flags){
    for(let i=0;i<flags.length;i+=8){
      let b=0;
      for(let k=0;k<8;k++)if(flags[i+k])b|=1<<k;
      byte(b);
    }
  }
  const gearId=x=>named(c.gear,x,'装备');
  function body(t,main=false,group=false){
    if(!group){
      string(t.name);
      block(list(t.goals).map(p=>named(c.goals,p,'盟约')|(t.goalLevels?.[p]===2?128:0)));
    }
    const party=field(t);
    block(party.map(u=>named(c.ops,u.name,'干员')));
    bits(party.map(u=>u.key));
    if(!group)block(list(t.equipment).map(gearId));
    if(v>=3)for(const u of party){
      const a=u.skill?1+named(c.skills.get(u.name),u.skill,'技能'):0;
      const b=u.module==null?0:u.module===''?1:2+named(c.modules.get(u.name),u.module,'模组');
      byte((u.elite?1:0)+(a<<1)+(b<<3));
    }
    if(main)byte(t.strategy?named(c.strategies,t.strategy,'策略'):255);
    if(v>=2)for(const u of party){
      const items=list(u.equipment);
      block(items.map(gearId));bits(items.map((g,i)=>u.priority?.[i]!==false));
    }
  }
  const groups=t=>{
    const choices=list(t.groups,26);byte(choices.length);
    for(const g of choices){
      byte(integer(g.need,1,field(g).length));body(g,false,true);
    }
  };
  body(s,true);
  if(v>=3){
    const phases=list(s.stages,30);byte(phases.length);
    for(const t of phases){
      byte(integer(t.from,1,30));byte(integer(t.to,t.from,30));body(t);
    }
  }
  if(v===4){
    groups(s);
    for(const t of s.stages||[])groups(t);
    byte(list(s.upgrades,30).length);
    for(const tick of s.upgrades||[]){byte(integer(tick.round,1,30));byte(integer(tick.level,1,6))}
  }
  check(buf.length<48000,'阵容分享码过长');
  const code=btoa(buf.map(n=>String.fromCharCode(n)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return 'SA'+v+'-'+code;
}
function saRead(match){
  const packed=match[2],bin=atob(packed.replace(/-/g,'+').replace(/_/g,'/'));
  let pos=0;
  const take=()=>{check(pos<bin.length,'分享码已截断');return bin.charCodeAt(pos++)};
  const slice=()=>Array.from({length:take()},take);
  const v=take();check(v===Number(match[1])&&v>0&&v<=4,'仅支持 SA1 至 SA4 分享码');
  const sig=(take()<<8)+take(),c=catalogue(sig);
  const label=()=>text(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(slice())));
  function flags(rows){
    let mask;
    return rows.map((_,i)=>{if(!(i%8))mask=take();return Boolean(mask&(1<<(i%8)))});
  }
  const equipment=()=>slice().map(x=>get(c.gear,x));
  function section(main,group){
    const t={};
    if(!group){
      t.name=label();t.goalLevels={};
      t.goals=slice().map(x=>{
        const k=get(c.goals,x&127);t.goalLevels[k]=x&128?2:1;return k;
      });
    }
    const ids=list(slice(),26),keys=flags(ids);
    t.lineup=ids.map((x,i)=>({name:get(c.ops,x),bench:false,elite:false,key:keys[i],equipment:[]}));
    if(!group)t.equipment=equipment();
    if(v>=3)for(const u of t.lineup){
      const n=take(),a=(n>>1)&3,b=n>>3;
      u.elite=!!(n&1);
      if(a)u.skill=get(c.skills.get(u.name),a-1);
      if(b)u.module=b===1?'':get(c.modules.get(u.name),b-2);
      // Older ids may have been removed. Preserve the character but clear obsolete selections.
      if(sig!==fingerprint){
        const current=c.db.ops.find(o=>o.name===u.name);
        if(u.skill&&!current.skills?.some(s=>s.id===u.skill))delete u.skill;
        if(u.module&&!current.modules?.some(s=>s.id===u.module))delete u.module;
      }
    }
    if(main){
      const x=take();t.strategy=x===255?'':get(c.strategies,x);
    }
    if(v>=2)for(const u of t.lineup){
      u.equipment=equipment();u.priority=flags(u.equipment);
    }
    return t;
  }
  const t=section(true,false);
  t.stages=v<3?[]:Array.from({length:integer(take(),0,30)},()=>{
    const from=integer(take(),1,30),to=integer(take(),from,30);
    return {from,to,...section(false,false)};
  });
  if(v===4){
    for(const part of [t,...t.stages]){
      part.groups=Array.from({length:integer(take(),0,26)},()=>{
        const need=take(),group=section(false,true);integer(need,1,group.lineup.length);
        return {need,lineup:group.lineup};
      });
    }
    t.upgrades=Array.from({length:integer(take(),0,30)},()=>({round:integer(take(),1,30),level:integer(take(),1,6)}));
  }
  check(pos===bin.length,'分享码末尾有多余内容');
  check(t.lineup.length||t.stages.some(a=>a.lineup.length)||t.groups?.length,'分享码未包含干员');
  return t;
}

function hxEncode(s,c){
  const slots=t=>list(t.lineup,26).map(u=>{
    named(c.ops,u.name,'干员');
    const names=list(u.equipment);
    names.forEach(n=>named(c.gear,n,'装备'));
    const capacity=u.name==='暴躁铁皮'?(u.elite?6:4):2;
    const row={operatorName:aliases.get(u.name)||u.name,isElite:!!u.elite,isReserve:!!u.bench,
      equipments:names.slice(0,capacity)};
    if(u.key)row.tags=[4];
    const candidates=names.slice(capacity).map((name,i)=>({name,isPriority:u.priority?.[i+capacity]!==false}));
    if(candidates.length)row.candidateEquipments=candidates;
    return row;
  });
  const result={name:text(s.name),versionId:'V3_1_1',seasonId:'act3autochess',slots:slots(s),
    targetCovenants:list(s.goals).map(name=>{
      named(c.goals,name,'盟约');return {name,tier:s.goalLevels?.[name]===2?2:1};
    }),strategies:[]};
  if(s.strategy){
    named(c.strategies,s.strategy,'策略');result.strategies=[{strategyId:s.strategy}];
  }
  const phases=list(s.stages,30);
  if(phases[0])result.earlySlots=slots(phases[0]);
  if(phases[1])result.midSlots=slots(phases[1]);
  if(s.support)result.supportSlots=slots({lineup:s.support});
  return JSON.stringify(result);
}
function jsonRead(data,c){
  const toName=k=>c.goals.find(name=>c.db.ids[name]===k);
  function convert(row){
    if(typeof row==='string')row={name:row};
    object(row);
    const rawName=row.operatorName||row.name,name=reverse.get(rawName)||rawName;
    named(c.ops,name,'干员');
    const eq=list(row.equipments??row.equipment);
    const u={name,bench:!!(row.isReserve??row.bench),elite:!!(row.isElite??row.elite),
      equipment:eq.map(x=>{const value=typeof x==='string'?x:object(x).name;named(c.gear,value,'装备');return value}),
      priority:eq.map((x,i)=>typeof x==='string'?row.priority?.[i]!==false:x.priority!==false)};
    if(row.key||list(row.tags).includes(4))u.key=true;
    if(row.skill&&c.skills.get(name).includes(row.skill))u.skill=row.skill;
    if(row.module===''||c.modules.get(name).includes(row.module))u.module=row.module;
    if(!u.bench&&Number.isInteger(row.x)&&Number.isInteger(row.y)){
      u.x=integer(row.x,-2,9);u.y=integer(row.y,0,4);
      u.facing=['left','up','right','down'].includes(row.facing)?row.facing:'right';
    }
    return u;
  }
  function team(row){
    object(row);
    const t={name:text(row.name||'导入阵容'),goals:[],goalLevels:{},
      lineup:list(row.slots??row.members??row.lineup,26).map(convert)};
    for(const p of list(row.targetCovenants??row.goals)){
      const name=typeof p==='string'?p:object(p).name||toName(p.id);
      named(c.goals,name,'盟约');t.goals.push(name);
      t.goalLevels[name]=(p.tier??p.level??row.goalLevels?.[name])===2?2:1;
    }
    if(row.groups)t.groups=list(row.groups,26).map(g=>{
      const lineup=list(g.lineup??g.members,26).map(convert);
      return {need:integer(g.need,1,lineup.length),lineup};
    });
    return t;
  }
  const result=team(data);
  result.strategy=data.strategy||data.strategyId||list(data.strategies)[0]?.strategyId||'';
  if(result.strategy)named(c.strategies,result.strategy,'策略');
  result.stages=list(data.stages,30).map(t=>{
    const from=integer(t.from??t.fromRound,1,30),to=integer(t.to??t.toRound,from,30);
    return {from,to,...team(t)};
  });
  if(!result.stages.length&&(data.earlySlots?.length||data.midSlots?.length)){
    for(const [id,name,from,to] of [['earlySlots','前期',1,3],['midSlots','中期',4,7],['slots','后期',8,15]])
      if(data[id]?.length)result.stages.push({name,from,to,lineup:list(data[id],26).map(convert)});
  }
  if(data.supportSlots?.length)result.support=list(data.supportSlots,26).map(convert);
  if(!result.lineup.length&&result.stages.length)result.lineup=result.stages.at(-1).lineup.slice();
  if(data.upgrades||data.upgradeReminders)result.upgrades=list(data.upgrades??data.upgradeReminders,30).map(x=>({
    round:integer(x.round??x.startRound,1,30),level:integer(x.level??x.targetLevel,1,6)}));
  check(result.lineup.length||result.groups?.length,'没有找到可导入的阵容');
  return result;
}
function guarded(fn){
  try{return fn()}catch(e){
    if(e instanceof ShareError)throw e;
    throw new ShareError('分享内容无效，请核对是否复制了完整的阵容 JSON 或 SA 分享码');
  }
}
function parse(input){
  return guarded(()=>{
    check(typeof input==='string'&&input.length<=500000,'请粘贴分享码或小于 50 万字符的阵容 JSON');
    const txt=input.trim();
    if(txt.startsWith('{'))return jsonRead(JSON.parse(txt),catalogue());
    const token=txt.match(/\bSA(\d+)-([A-Za-z0-9_-]+)/);
    check(token&&token[2].length<65536,'请粘贴 SA1–SA4 分享码或阵容 JSON');
    return saRead(token);
  });
}
function encode(state,fmt){
  return guarded(()=>{
    const c=catalogue();
    check(state.lineup?.length||state.groups?.length||state.stages?.length,'请先添加干员');
    if(fmt==='hx')return hxEncode(state,c);
    check(fmt==='sa','未知的分享格式');
    check(field(state).length||state.groups?.length||state.stages?.length,'SA 格式不包含整备区，请先上阵干员');
    return saEncode(state,c);
  });
}
const api={encode,parse};
scope.TShare=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
