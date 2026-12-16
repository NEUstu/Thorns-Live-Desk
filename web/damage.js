/* Thorns • independent damage estimator. No external runtime or calculator. */
(function(root) {
"use strict";
const num=(n,d=0)=>Number.isFinite(+n)?+n:d;
const limit=(n,a,b)=>Math.max(a,Math.min(b,num(n,a)));
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,k=1)=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:k}):'—';
const clone=x=>JSON.parse(JSON.stringify(x));
const specialist=new Set(['暴躁铁皮','逻各斯','维什戴尔','艾雅法拉','塔露拉','空弦','玛恩纳','赤刃明霄陈','莫菲丝','锏','能天使',
  '蓝毒','银灰','棘刺','凛御银灰','新约能天使','艾丽妮','陈','忍冬','灵知','仇白','早露','伊芙利特','鸿雪','赫拉格','佩佩',
  '圣聆初雪','斩业星熊','重岳','黑','耀骑士临光','司霆惊蛰','荒芜拉普兰德']);
const kinds={p:'物理',m:'法术',r:'真实',e:'元素',w:'弱点'};
const key='thorns.damage.v2';
const index=rows=>new Map(rows.map(o=>[o.id,o]));
const defaults=()=>({
  mode:'',enemy:'',def:450,res:30,hp:0,shield:0,dr:0,targets:1,status:'',distance:1,
  fps:20,seconds:60,entry:0,windup:0,delay:0,gap:0,interval:0,respawn:false,
  flat:0,attack:0,speed:0,sp:0,amp:0,ignoreDef:0,ignoreRes:0,reduceDef:0,reduceRes:0,
  strategy:'',bonds:{},fromTeam:true,near:true,adjacent:1,age:15,deployed:1,casts:1,falls:0,priorHits:0,
  rush:true,block:1,dot:0,stack:0,fire:1,overload:false,shadows:0,shadowDamage:0,
  lock:5,charge:40,overlap:0,ally:0,allyStart:0,allyDuration:0,
  stacksHit:0,refill:0,manualSP:0,burstHp:0,repeat:true,air:false,eliteEnemy:false,weight:1,ranged:false,
  hpRatio:100,venom:1,fullAmmo:true,front:true,sniper:false,mark:false,cart:0,cartDown:0,wake:0,blockedToken:false,
  thaw:0,leak:0,bolt:0,shieldHits:0,drone:110,assistAtk:0,assistSpeed:0
});
function create(db) {
  const ops=index(db.ops), gear=index(db.gear), modes=index(db.modes), bonds=index(db.bonds), strat=index(db.strategies);
  const find=o=>ops.get(o.id)||db.ops.find(x=>x.name===o.name&&x.category!=='backup'&&(!o.tier||o.tier===x.tier))||db.ops.find(x=>x.name===o.name);
  const lookupGear=(v,i,row)=>gear.get(v?.id||v)||db.gear.find(g=>g.name===v&&g.id===row.equipmentIds?.[i])||
      db.gear.find(g=>g.name===(v?.name||v)&&g.quality!=='advanced');
  function unit(raw={}) {
    const op=find(raw)||find({name:'空弦'})||db.ops[0], elite=!!raw.elite;
    const equipment=(raw.equipment||[]).map((v,i)=>lookupGear(v,i,raw)?.id||'').slice(0,6);
    return {bench:!!raw.bench,skill:-1,module:'auto',rank:0,potential:0,trust:0,cult:0,
      type:'',normalFrames:0,skillFrames:0,multi:0,scale:0,cap:0,duration:0,ammo:0,spCost:0,
      initialSp:0,baseAtk:0,baseTime:0, ...raw,id:op.id,equipment,elite};
  }
  function init(ctx={}) {
    // Match cards use game IDs and displayed potential/trust. The simulator
    // uses zero-based skill and potential indices, and effective trust.
    const team=(ctx.lineup||[]).filter(o=>find(o)).slice(0,26).map(row=>{
      const u=unit(row);
      if(typeof row.skill==='string'){
        const card=ctx.db?.ops?.find(o=>o.name===row.name);
        u.skill=card?.skills?.findIndex(s=>s.id===row.skill)??(Number.isInteger(row.skillIndex)?row.skillIndex:-1);
      }
      if(row.module==='')u.module='none';
      if(row.module==null)u.module='auto';
      if(row.skill==null)u.skill=-1;
      u.trust=limit(row.trust,0,100);
      u.potential=limit(Math.round(num(row.potential,1))-1,0,5);
      return u;
    });
    const u=team.find(o=>!o.bench&&ops.get(o.id).name===ctx.target)||team.find(o=>!o.bench)||unit({name:'空弦',elite:true});
    const env={...defaults(),strategy:ctx.strategy||'',mode:ctx.difficulty||ctx.mode||'',bonds:clone(ctx.bonds||{}),
      fromTeam:!Object.values(ctx.bonds||{}).some(item=>item?.count>0)};
    for(const [name,r] of Object.entries(env.bonds))if(!r||typeof r!=='object')env.bonds[name]={count:0,permanent:num(r),temporary:0};
    return {u:clone(u),team,env,compare:[],kits:[u.equipment.slice(),[]],tab:'calc',metric:'cycle',query:'',rankBond:'',role:'',tier:'',phase:'elite',scope:'all',axis:'def',records:'ops',filter:'',history:[]};
  }
  function loadout(u) {
    const out=[];
    for(const id of u.equipment){
      const item=gear.get(id);
      if(!item||item.consumable)continue;
      const pos=out.findIndex(g=>g.fuseWith===id||item.fuseWith===g.id||(g.id===id&&g.upgrade));
      if(pos<0)out.push(item);
      else {
        const prev=out[pos],next=gear.get(prev.id===id?prev.upgrade:prev.fuseResult||item.fuseResult);
        if(next)out.splice(pos,1,next); else out.push(item);
      }
    }
    return out.slice(0,ops.get(u.id).forms[+u.elite].slots);
  }
  function tags(u) {
    const items=loadout(u), ids=ops.get(u.id).forms[+u.elite].bonds;
    return new Set(items.some(i=>i.name==='变形同构体')?[...ids,...items.map(i=>i.grantsBond).filter(Boolean)]:ids);
  }
  function activation(u,env,team) {
    let present=false;
    const rows=team.map(row=>{if(!present&&!row.bench&&row.id===u.id){present=true;return u}return row});
    if(!present)rows.push(u);
    const placed=rows.filter(o=>!o.bench), elite=placed.filter(o=>o.elite).length;
    const crews=rows.map(o=>({op:ops.get(o.id),ids:tags(o),bench:o.bench}));
    const blocked=new Set(modes.get(env.mode)?.inactiveBonds||[]);
    const count=b=>b.id==='suntShip'?elite:new Set(crews.filter(o=>(b.condition==='BOARD_AND_DECK'||!o.bench)&&o.ids.has(b.id)).map(o=>o.op.charId)).size;
    const active={};
    for(const b of db.bonds){
      const r=env.bonds[b.name]||{};
      const n=env.fromTeam?count(b):Math.max(0,num(r.count));
      active[b.name]={n,total:n,enabled:false,blocked:blocked.has(b.id),levels:b.stackable?num(r.permanent??r)+num(r.temporary):0};
    }
    const harmony=active['调和']?.n>0&&!active['调和'].blocked;
    for(const b of db.bonds) {
      const r=active[b.name];
      if(env.fromTeam&&harmony&&b.category==='core'&&r.n>0)r.total++;
      r.enabled=!r.blocked&&(b.id==='soloShip'?r.total===1:r.total>=b.minimum);
    }
    return {active,elite,items:loadout(u),ids:tags(u),size:placed.length};
  }
  function compute(u,env,team=[],trace=false) {
    const op=ops.get(u.id), f=op.forms[+u.elite], p=f.panel;
    const skill=u.skill===-2?null:f.skills.find(k=>k.index===(u.skill===-1?f.defaultSkill:u.skill))||f.skills[0];
    const k=skill?.params||{}, s=(skill?.index??-1)+1, n=op.name;
    const {active,items,ids,elite}=activation(u,env,team);
    const activeN=Object.values(active).filter(a=>a.enabled).length;
    const targets=limit(env.targets,1,50), fps=env.fps===30?30:20;
    const mod=op.modules.find(m=>m.id===(u.module==='auto'?f.module:u.module));
    const level=mod?.levels[(u.rank||f.moduleLevel||(u.module!=='auto'?1:0))-1];
    const bonus=level?.stats||{}, pot=op.potentials.slice(0,u.potential).map(x=>x.bonus);
    const plus=key=>pot.reduce((a,b)=>a+num(b[key]),0);
    const talents=f.talents.map(group=>group.filter(t=>t.potential<=u.potential).at(-1));
    const effects=(level?.effects||[]).filter(e=>e.potential<=u.potential);
    // Module records can replace particular talent slots. Preserve unaffected stats.
    const trait=Object.assign({},...effects.filter(e=>e.slot==null).map(e=>e.params));
    const extraTrait=Object.assign({},...effects.filter(e=>e.slot===-1).map(e=>e.params));
    const talentAt=i=>Object.assign({},talents[i]?.params,...effects.filter(e=>e.slot===i&&
      (e.description||n!=='空弦'||env.sniper)).map(e=>e.params));
    const t=talentAt(0),t2=talentAt(1);
    const train=db.cultivation[u.cult]||{};
    const stats={atk:u.baseAtk||p.atk+num(bonus.atk)+plus('ATK')+op.trust.atk*u.trust/100,
      speed:p.aspd+num(bonus.attack_speed)+plus('ATTACK_SPEED')+env.speed, amp:1, add:env.attack/100+num(train.atk),
      pen:1-env.ignoreDef/100,resPen:1-env.ignoreRes/100, shatter:env.reduceRes,weak:!!(n==='赤刃明霄陈'&&t.atk),
      magic:[],real:[],start:env.manualSP,cost:1,recover:env.sp,crit:[],spBack:0,magicFlat:0};
    const logs=[],warn=new Set();
    const mark=(src,txt)=>logs.push([src,txt]);
    const adjust=(src,add=0,speed=0,amp=1)=>{
      stats.add+=add;stats.speed+=speed;stats.amp*=amp;
      const value=[add?'攻击 '+fmt(add*100,2)+'%':'',speed?'攻速 '+fmt(speed,2):'',amp!==1?'伤害 ×'+fmt(amp,3):''].filter(Boolean).join(' · ');
      if(value)mark(src,value);
    };
    const activeStrategy=strat.get(env.strategy);
    if(activeStrategy?.unavailableModes.includes(env.mode))warn.add('本模式不支持所选策略');
    else if(activeStrategy){
      switch(activeStrategy.id){
        case 'band_amiya': if(activeN>=3)adjust('众志合一',Math.min(activeN-1,4)/10);break;
        case 'band_qalaisa':adjust('食腐之蝶',Math.min(2,env.falls*.2));break;
        case 'band_ioleta':if(u.elite)adjust('统御号令',elite*.1);break;
        case 'band_weakness':stats.weak=true;if(u.elite)adjust('以己之长',.16,16);break;
        default:warn.add('策略仅作记录，请手动补充对伤害的影响');
      }
    }
    for(const b of db.bonds){
      const {enabled,total,levels:l}=active[b.name];
      if(!enabled)continue;
      const self=ids.has(b.id)||(ids.has('maniShip')&&b.category==='core');
      const txt=b.name+' · '+l+' 层';
      if(b.id==='arcaneShip'&&total>=3)stats.shatter+=Math.min(100,30+.05*l,env.priorHits);
      if(b.id==='suntShip'&&u.elite){adjust(txt,.3);if(total>=5)stats.cost*=.7}
      if(b.id==='skillfulShip'&&(self||env.near))adjust(txt,0,10+l);
      if(b.id==='preciShip'&&(self||(op.position==='RANGED'&&total>=3))){
        adjust(txt,.1+.012*l);
        if(total>=3){stats.pen*=.7;stats.resPen*=.7}
      }
      if(!self)continue;
      switch(b.id){
        case 'yanShip':adjust(txt,.23+.009*l);break;
        case 'lethaniaShip':adjust(txt,.3+.01*l);break;
        case 'ursusShip':adjust(txt,.35+.0075*l);break;
        case 'victoriaShip':if(items.length)adjust(txt,total>=6?.4*items.reduce((a,j)=>a+1+ +(j.quality==='advanced'),0):0,0,1.25+.008*l);break;
        case 'siracusaShip':if(env.age<=32+.4*l)adjust(txt,0,25+.8*l);break;
        case 'sargonShip':adjust(txt,0,12*Math.min(25,env.stack));break;
        case 'kjeragShip':adjust(txt,0,0,['cold','frozen'].includes(env.status)?1.35+.01*l:1.25);break;
        case 'kazimierzShip':adjust(txt,Math.min(.2*env.deployed,.5+.01*l));break;
        case 'raidShip':if(env.rush)adjust(txt,.25+.01*l,l>=50?50:0);break;
        case 'swiftShip':stats.spBack+=Math.min(1,.2+.0035*l)*(l>=40?15:12);break;
        case 'arcaneShip':stats.magic.push(['奥术',.2+.004*l,1]);break;
        case 'emptyShip':adjust(txt,0,0,u.elite?1.4:1.2);break;
        case 'soloShip':adjust(txt,.6);stats.start+=15;break;
        case 'iberiaShip':warn.add('伊比利亚按设定的持续伤害层数估算');break;
      }
    }
    let swingAtk=0,swingSpeed=0,speedRatio=1;
    for(const g of items){
      const effect=Object.assign({},...g.effects.slice().reverse().map(e=>e.params));
      const label=g.name,adv=g.quality==='advanced';
      switch(label){
        case '动能单手弩':case '动能轰击弩':
          stats.crit.push([.3,1.3]);
          if(label==='动能轰击弩')adjust(label,0,2*Math.min(60,env.stacksHit));
          break;
        case '动能加速器':adjust(label,0,2*Math.min(60,env.stacksHit));break;
        case '驱逐者防暴装备':case '驱逐者警棍':if(['freeze','frozen','stun','fear','palsy','tremble'].includes(env.status))adjust(label,0,0,effect.damage_scale);break;
        case '精准狙击镜':if(env.distance>=effect.radius)adjust(label,0,0,effect.damage_scale);break;
        case '瓶装烈性反应':if(env.status==='burn')adjust(label,0,0,effect.damage_scale);break;
        case '卡西米尔竞技旗':adjust(label,0,0,Math.max(1,effect.damage_scale+num(effect.damage_scale_minus)*Math.max(0,Math.floor((env.age-effect.interval)/effect.ex_interval))));break;
        case '伊比利亚骨刺刀':stats.magic.push([label,.25,adv?2:1]);break;
        case '灵巧涡轮手套':adjust(label,0,effect.attack_speed*Math.min(effect.atk_speed_layer_max,Math.floor(env.age)));break;
        case '可靠怀表':stats.cost*=effect.sp_cost_scale;speedRatio*=1+effect.attack_speed;break;
        case '佣兵名牌':adjust(label,effect.atk*Math.min(effect.max_layer,activeN));break;
        case '炎国短刀':adjust(label,effect.atk*Math.min(effect.atk_buff_cnt,env.casts));break;
        case '迅捷作战粮':stats.start+=effect.sp_each_person*(1+env.adjacent);break;
        case '乌萨斯呼吸器':adjust(label,Math.min(effect.layer_max,env.deployed)*effect.atk_cell);break;
        case '终极维式重锤':warn.add('终极维式重锤的其他持有者增益需手动填写');break;
        default:
          if(label==='电流维式重锤'&&env.status==='palsy'){stats.pen*=.7;stats.resPen*=.7}
          if(label==='双模机械臂')stats.weak=true;
          if(label==='天马之耀')stats.real.push([label,effect.atk_scale,1]);
          if(label==='汲取者之镰'){swingAtk+=effect.atk;swingSpeed+=effect.attack_speed}
          adjust(label,num(effect.atk),num(effect.attack_speed));
          stats.recover+=num(effect.sp_recovery_per_sec);
      }
    }
    if(n==='逻各斯'){stats.shatter-=num(t2.magic_resistance);stats.magicFlat=num(t2.atk_addition)}
    if(n==='艾雅法拉'){
      adjust('炎息',num(t.atk));
      const maximum=env.eliteEnemy&&t2.attack_speed_max;
      const roll=(a,b)=>b?(maximum?b-1:(num(a)+b-1)*.5):0;
      stats.start+=roll(t2.sp_min,t2.sp_max);
      stats.speed+=roll(t2.attack_speed_min,t2.attack_speed_max);
    }
    if(n==='莫菲丝')stats.shatter+=num(t2.pen_per_stack)*Math.min(env.priorHits,num(t2['morphs_t_2[penetrate].max_stack_cnt']));
    if(n==='能天使')adjust('天赋',num(t2.atk),num(t.attack_speed));
    if(n==='赤刃明霄陈')adjust('天赋',num(t.atk),num(t.attack_speed));
    if(n==='锏'){
      if(env.status==='tremble')stats.pen*=1-num(t2.def_penetrate);
      adjust('天赋',num(t2.atk));
    }
    if(n==='银灰')adjust('领袖',num(t.atk));
    if(n==='凛御银灰')stats.start+=num(t.sp);
    if(n==='佩佩'||n==='陈')adjust('天赋',num(t2.atk));
    if(n==='新约能天使'){
      adjust('拉特兰弹药增幅',num(t2.atk)*num(t2.mult,1));
      if(env.hpRatio>=80)stats.recover+=num(trait['angel2_tr[e].sp_recovery_per_sec']);
    }
    if(n==='赫拉格')adjust('坚忍',0,num(t.min_attack_speed)*limit((1-env.hpRatio/100)/(1-num(t.min_hp_ratio,.3)),0,1));
    if(n==='斩业星熊')adjust('坚忍',num(t2.min_atk)*limit((1-env.hpRatio/100)/(1-num(t2.min_hp_ratio,.3)),0,1));
    if(n==='灵知')adjust('寒冷脆弱',0,0,env.status==='frozen'?num(t.damage_scale_freeze,1):env.status==='cold'?num(t.damage_scale_cold,1):1);
    if(n==='艾丽妮')adjust('天赋',num(t2.atk),num(t2.attack_speed));
    if(n==='早露'){if(env.weight>=t.value)stats.pen*=1-num(t.def_penetrate);adjust('天赋',num(t2.atk))}
    if(n==='黑'&&env.sniper)adjust('狙击协同',num(t2.atk));
    if(n==='耀骑士临光')stats.pen*=1-num(t2.def_penetrate);
    if(n==='伊芙利特'){
      stats.resPen*=1+num(t.magic_resistance);
      if(t2.interval)stats.recover+=(num(t2.sp)+num(t2['ifrit_e_002[dice_sp].prob'])*num(t2['ifrit_e_002[dice_sp].sp']))/t2.interval;
      if(trait.max_dist)adjust('距离增伤',0,0,1+num(trait.damage_scale)*limit(env.distance/trait.max_dist,0,1));
    }
    if(n==='荒芜拉普兰德')stats.start+=num(t2.sp);
    if(n==='空弦')stats.start+=num(t2['archet_e_t_2.sp']);
    if(n==='陈'&&t.interval)stats.recover+=num(t.sp)/t.interval;
    if(op.branch==='速射手'){
      if(env.air)adjust('对空增幅',0,0,num(trait.atk_scale,1));
      else adjust('范围内有地面敌人',0,num(trait.attack_speed??extraTrait.attack_speed));
    }
    if(n==='赤刃明霄陈'&&env.block===0)stats.speed+=num(trait.attack_speed);
    if(n==='莫菲丝'&&env.blockedToken)adjust('卡尔顿阻挡',0,0,num(trait.atk_scale,1));
    if(n==='银灰'&&env.eliteEnemy)adjust('精英与领袖',0,0,num(extraTrait.atk_scale,1));
    const flatPen=num(trait.def_penetrate_fixed)+(n==='能天使'?num(t.def_penetrate_fixed)*Math.min(env.priorHits,num(t.max_stack_cnt)):0);
    const def=Math.max(0,(env.def-env.reduceDef)*stats.pen-flatPen);
    stats.shatter+=num(trait.magic_resist_penetrate_fixed);
    const res=limit((env.res-(env.status==='frozen'?15:0))*stats.resPen-stats.shatter,-100,100);
    const natural=op.profession==='术师'||op.profession==='辅助'||op.branch==='术战者'||op.branch==='咒愈师'||n==='塔露拉'?'m':'p';
    const noAttack=op.profession==='医疗'&&op.branch!=='咒愈师'||['吟游者','护佑者'].includes(op.branch);
    const inert=['解放者','阵法术师'].includes(op.branch);
    const fallback=!specialist.has(n);
    if(fallback)warn.add('通用估算仅套用常见面板、倍率与段数，特殊天赋、召唤和触发条件请复核');
    if(noAttack)warn.add('非直接输出职业，未指定攻击伤害类型时按零处理');
    const thorns=n==='棘刺'&&s===3;
    const timeSkill=skill&&(thorns?env.casts>=2:(skill.activation==='PASSIVE'||/持续时间无限|无限持续|在下列状态和初始状态间切换/.test(skill.description)));
    const tick=(x)=>Math.max(1,Math.round(x*fps));
    const calcHit=(raw,type,magicRes=res,armor=def)=>{
      let physical=Math.max(raw-armor,.05*raw);
      if(n==='艾丽妮'){
        const chance=env.air?1:num(t.prob);
        physical=physical*(1-chance)+Math.max(raw-armor*(1-num(t.def_penetrate)),raw*.05)*chance;
      }
      const magic=Math.max(.05*raw,raw*(1-magicRes/100))+stats.magicFlat;
      return type==='w'?Math.max(physical,magic):type==='p'?physical:type==='m'?magic:raw;
    };
    const scaleDamage=stats.amp*(1-env.dr/100)*(1+env.amp/100);
    const DoT=ids.has('iberiaShip')&&active['伊比利亚'].enabled?(.11+.0006*active['伊比利亚'].levels)*Math.min(10,env.dot):0;
    function windowDamage(on,second=false) {
      const a=on?k:{},desc=on?skill.description:'';
      let scale=num(a['attack@atk_scale']??a.atk_scale,1), hits=num(a['attack@times']??a.times,op.branch==='剑豪'?2:1);
      let cap=num(a['attack@max_target']??a.max_target,1),fixed=0,ammo=0,burst=0,first=[],extra=[],last=[];
      let armor=def,magicRes=res,localAmp=1;
      let attackBonus=on?num(a.atk)+swingAtk:0;
      let speed=stats.speed+(on?num(a.attack_speed)+swingSpeed:0);
      let type=desc.includes('真实伤害')?'r':desc.includes('法术伤害')?'m':desc.includes('物理伤害')?'p':natural;
      let crit=[...stats.crit],dmg=!noAttack&&(!inert||on);
      if(/攻击阻挡的所有/.test(desc)||op.branch==='强攻手'||n==='暴躁铁皮')cap=env.block;
      if(/范围内的所有敌人|范围内所有敌人/.test(desc)||['扩散术师','炮手','伏击客','收割者','散射手','投掷手'].includes(op.branch))cap=targets;
      if(/二连击|二连射/.test(desc))hits=2;
      if(/停止攻击/.test(desc)&&fallback)dmg=false;
      if(op.branch==='领主'){
        if((env.distance>1||(n==='棘刺'&&on&&s===2))&&!(on&&s===3&&['棘刺','银灰','仇白'].includes(n)))scale*=.8;
        if(trait.atk_scale_m)extra.push(['领主模组','m',trait.atk_scale_m,Math.min(targets,cap)]);
      }
      if(n==='棘刺'&&on){
        if(s===2){
          if(!env.interval){dmg=false;extra=[];warn.add('护身尖刺需要填写受击间隔，当前按未触发处理')}
          else fixed=Math.ceil(a.cooldown/env.interval)*env.interval;
        }
        if(s===3&&(second||env.casts>=2)){
          attackBonus+=a['thorns_s_3[b].atk']-a.atk;
          speed+=a['thorns_s_3[b].attack_speed']-a.attack_speed;
        }
      }
      if(n==='蓝毒'&&on)cap=s===1?2:3;
      if(n==='凛御银灰'&&on&&s===3){
        scale=a.bird_atk_scale;cap=targets;localAmp*=a.damage_scale;
      }
      if(n==='新约能天使'&&on){
        ammo=a['attack@trigger_time'];
        if(s===2&&env.fullAmmo){ammo+=a.addtional_ammo_each;speed+=a.steal}
        if(s===3){
          hits=5;ammo=Math.ceil(ammo/5);
          if(env.mark)first.push(['投递轰炸','p',a['attack@cannon_atk_scale'],Math.min(1+env.overlap,targets)]);
        }
        extra.push(['弹药轰炸期望','p',num(t.aoe_atk_scale),num(t.prob)*hits*Math.min(1+env.overlap,targets)]);
      }
      if(n==='黑'){
        crit.push([a['talent@prob']??t.prob,t.atk_scale]);
        if(env.mark)armor*=1+num(t.def);
      }
      if(n==='艾丽妮'&&on){
        if(s!==1)hits=1;
        if(s===3){
          cap=targets;burst=a.multi_hit_interval*a.multi_times;
          extra.push(['浮空轰击','p',a.multi_atk_scale,a.multi_times*Math.min(1+env.overlap,targets)]);
        }
      }
      if(n==='仇白'){
        if(on&&s===1){type='p';extra.push(['束缚结束','m',a.aoe_scale,Math.min(1+env.overlap,targets)])}
        if(on&&s===2){
          type='p';first.push(['剑气起手','m',a.sword_begin_atk_scale,targets]);
          last.push(['剑气收尾','p',a.sword_end_atk_scale,targets]);
        }
        if(on&&s===3){cap=3;type='m';speed+=a.attack_speed*(Math.min(a.max_stack_cnt,env.stacksHit)-1)}
        if(['slow','bind'].includes(env.status)||(on&&s===2))extra.push(['天赋追加','m',num(t.atk_scale_t??t.atk_scale),Math.min(targets,cap)]);
      }
      if(n==='忍冬'){
        if(on&&s===1){type='p';extra.push(['惩戒','m',a.extra_damage_ratio,1])}
        if(on&&s===3)speed-=a.attack_speed/2;
        if(env.age<=t.interval)extra.push(['天赋附伤','m',t.atk_scale,Math.min(targets,cap)]);
      }
      if(n==='重岳'){
        if(env.mark)localAmp*=num(t.damage_scale,1);
        if(on&&s===1)hits=env.fullAmmo?a.times:1;
        if(on&&s===2&&env.mark)extra.push(['浮空追击','p',a.atk_scale_down,Math.min(targets,cap)]);
        if(s===3&&env.casts>=k.cast_cnt)hits=2;
        if(on&&s===3)cap=Math.min(1+env.overlap,targets);
      }
      if(n==='佩佩'){
        if(on&&s===2)speed+=a.attack_speed_extra*Math.min(a.max_stack_cnt,Math.max(0,env.casts-1));
        if(on&&s===3)attackBonus+=a['attack@atk']*Math.min(env.stacksHit,a['attack@max_stack_cnt']);
        extra.push(['撼地溅射','p',.5*scale,Math.min(env.overlap,targets-1)]);
      }
      if(n==='陈'&&on){
        hits=s===3?a.times:1;type='p';
        if(s===2)extra.push(['拔刀法术段','m',a.atk_scale,Math.min(targets,cap)]);
      }
      if(n==='赫拉格'&&on&&s===1)hits=2;
      if(n==='早露'&&on&&s===3)fixed=a.hit_interval;
      if(n==='灵知'&&on){
        if(s===1)hits=2;
        if(s===3){
          if(env.status==='frozen')last.push(['冻结结束','m',a.atk_scale,targets]);
          scale=1;
        }
      }
      if(n==='伊芙利特'){
        cap=targets;type='m';
        if(on&&s===2)extra.push(['灼烧三跳','m',a['burn.atk_scale'],3*targets]);
        if(on&&s===3){fixed=1;magicRes+=a.magic_resistance}
        if(env.status==='burn'&&extraTrait.element_atk_scale)extra.push(['灼燃追加','e',extraTrait.element_atk_scale,targets]);
      }
      if(n==='耀骑士临光'&&on){
        hits=1;
        if(s===3){type=env.block>0?'r':'p';first.push(['耀阳','r',a.value,targets])}
      }
      if(n==='圣聆初雪'&&on){
        cap=targets;scale=a['attack@atk_scale_s'+s]||a.atk_scale;
        if(s===3)magicRes-=a.magic_resist_penetrate_fixed;
      }
      if(n==='斩业星熊'&&on){
        type='m';
        if(s===1)scale=1;
        if(s===2){hits=3;cap=env.block;extra.push(['飞盾','m',a.shield_atk_scale,env.shieldHits])}
        if(s===3){hits=env.overload?4:2;if(env.overload)warn.add('按主动关闭后的四连击窗口估算，退出战场未模拟')}
      }
      if(n==='荒芜拉普兰德'){
        hits=1;
        const drones=1+ +(env.age>=3*t.interval)+(s===1?1:num(a['attack@cnt']));
        const top=env.age>=t.interval?1.1*num(t.scale,1):1.1;
        extra.push(['浮游单元','m',Math.min(top,env.drone/100),drones]);
      }
      if(n==='司霆惊蛰'&&on){
        type='p';scale=a['attack@atk_scale_s'+s]*num(t['atk_scale[skill_up]'],1);
        cap=s===3?Math.min(targets,env.overlap+1):3;
        attackBonus+=2*limit(env.charge/40,0,1);
        if(s===2)attackBonus+=Math.min(a.thunder_max_stack_cnt,env.bolt)*a.thunder_atk;
        if(t2.atk_scale_t2)first.push(['落雷','m',t2.atk_scale_t2,targets]);
        if(s===3)extra.push(['电流','m',a['attack@atk_scale_current'],env.leak]);
      }
      if(n==='鸿雪'&&on){
        if(s===1){scale=1;crit.push([a.prob,a.atk_scale])}
        if(s===2)hits=3;
        if(s===3&&env.front&&env.distance<=3)scale=a['bgsnow_s_3[atk_up].atk_scale'];
      }
      if(n==='逻各斯'){
        if(on&&s===2){fixed=a['attack@cooldown'];scale=a['attack@atk_scale_base']*(1+a['attack@atk_scale_delta']*Math.min(a['attack@max_stack_cnt'],Math.floor(env.lock/fixed))*2)}
        const attempts=num(t.prob)*Math.min(targets,num(t.emit_count,1));
        if(attempts)extra.push(['额外投射','m',t.atk_scale,attempts]);
        if(t.element_atk_scale&&env.status==='decay')extra.push(['凋亡追加','e',t.element_atk_scale,attempts]);
      }
      if(n==='玛恩纳'&&on) {
        const charge=Math.max(num(trait.init_atk),2*limit(env.charge/40,0,1));
        attackBonus+=charge*Math.max(0,(a.trait_up||1)+num(a.per_kill_reduce)*env.thaw);
        scale*=targets>=3?t.atk_scale_up||1:t.atk_scale_base||1;
        if(s===3)extra.push(['卡西米尔追加','r',a.atk_scale,Math.min(targets,cap)]);
      }
      if(n==='锏'){
        crit.push([on&&s>1?1:num(t.prob),t.atk_scale||1]);
        if(on)localAmp*=num(trait.damage_scale,1);
        if(on&&s===1)scale=a.atk_scale_s1;
        if(on&&s===2){scale=a.dot_scale;hits=env.block>0?3:2}
        if(on&&s===3){scale=a.d_atk_scale;hits=10;burst=a.d_hit_interval*10;extra.push(['终结','p',a.e_atk_scale_end,Math.min(targets,cap)])}
      }
      if(n==='塔露拉'&&on){
        cap=targets;
        if(s===2){scale=a.retaliate_atk_scale;attackBonus=0;burst=a.skill_duration}
        if(s===3){fixed=env.overload?a.overload_interval:a.normal_interval;scale=a.heatwave_atk_scale;hits=1+Math.max(0,env.fire-1)*a.same_wave_repeat_damage_scale;if(env.status==='burn')type='e'}
      }
      if(n==='赤刃明霄陈'&&on){
        if(s===2){hits=10;burst=skill.duration;warn.add('绝影仅计首轮斩击，不含转火追加和后续普攻')}
        if(s===3){hits=3;first.push(['剑气','m',a.projectile_min_atk_scale,targets,(env.burstHp||env.hp)*a.hp_ratio])}
      }
      if(n==='艾雅法拉'&&on){
        if(s===1){speed+=a['amgoat_s_1[a].attack_speed'];if(env.casts>=2)attackBonus+=a['amgoat_s_1[b].atk']}
        if(s===2){scale=a.fk;extra.push(['点燃溅射','m',a.atk_scale_2,Math.max(0,targets-1)])}
      }
      if(n==='空弦'&&on){
        if(s===1){cap=1;extra.push(['散逸','p',a.atk_scale_2,Math.min(targets-1,a.show_max_target)])}
        if(s===2){let total=0;for(let i=0;i<Math.min(hits,targets);i++)total+=hits-i;hits=total;cap=1}
      }
      if(n==='维什戴尔'){
        cap=1;
        if(on&&s===2){cap=env.overload?1:3;hits=env.overload?4:1;scale=env.overload?a['attack@atk_scale_ol']:1}
        if(on&&s===3){ammo=6;scale=a['attack@atk_scale_3']}
        const main=Math.min(cap,targets)*hits,splash=Math.min(targets-1,env.overlap)*main;
        const echoes=1+ +(!!trait['attack@enable_third_attack'])+(on&&s===1?2:0);
        const explosion=1-(1-num(a['attack@prob']??t['attack@prob']))**echoes;
        extra.push(['溅射','p',scale,splash],['余震','p',scale*(on&&s===1?a.append_atk_scale:.5),(main+splash)*echoes],
          ['残影期望','p',num(t['attack@bomb_atk_scale']),(main+splash)*explosion]);
        scale*=num(t['attack@main_atk_scale'],1);
      }
      if(n==='莫菲丝'&&on){
        if(s===1){scale=a.base_atk_scale*(1+a.extra_atk_scale*Math.min(env.stack,a.max_stack_cnt));cap=targets}
        if(s===2&&env.wake)first.push(['噩梦惊醒','m',a['attack@wake_atk_scale'],env.wake*Math.min(targets,1+env.overlap)]);
        if(s===3)extra.push(['交叉溅射','m',a['attack@splash_atk_scale'],Math.min(targets,cap)*Math.min(targets-1,env.overlap)]);
        if(t2.damage_scale&&env.cartDown)first.push(['卡尔顿冲撞','m',t2.damage_scale,env.cartDown*Math.round(t2.damage_duration/t2.interval)]);
      }
      if(on){scale=u.scale?u.scale/100:scale;hits=u.multi||hits;cap=u.cap||cap;ammo=u.ammo||ammo}
      if(u.type){type=u.type;dmg=true}
      const atk=Math.max(0,stats.atk*(1+stats.add+attackBonus)+env.flat);
      const sec=fixed||Math.max(.05,(u.baseTime||p.interval)+num(a.base_attack_time))*100/limit(speed*(on?speedRatio:1),10,600);
      const frames=(on?u.skillFrames:u.normalFrames)||tick(sec),period=frames/fps;
      const count=dmg?Math.min(targets,cap)*hits:0;
      if(count&&(n==='棘刺'||n==='蓝毒')){
        const poison=num(n==='棘刺'?t[env.ranged?'damage[ranged]':'damage[normal]']:t.poison_damage);
        const layers=Math.min(num(t.max_cnt,1),env.venom);
        const timing=Math.min(period,num(t.duration,3))*Math.min(targets,cap);
        const nerve=t.ep_break_multi&&env.status==='nerve';
        extra.push(['中毒折算',nerve?'e':'m',0,timing*layers,poison*(nerve?t.ep_break_multi:1)]);
      }
      if(n==='莫菲丝'&&env.cart){
        const ghost=db.tokens.find(o=>o.name==='卡尔顿').panels[f.phase];
        const base=Math.round(ghost[0].atk+(ghost[1].atk-ghost[0].atk)*(f.actualLevel-1)/(ghost[1].level-1));
        extra.push(['卡尔顿普攻','m',0,env.cart*period,base]);
      }
      if(n==='斩业星熊'&&on&&s===1&&env.interval)extra.push(['恶业反伤','m',a.atk_scale,period/env.interval]);
      if(n==='圣聆初雪'&&on&&s===2&&env.mark)extra.push(['积雪','m',a['talent@s2_magic_scale'],targets*period]);
      if(n==='荒芜拉普兰德'&&on&&s===3)extra.push(['浮游单元范围','m',a['attack@magic_atk_scale'],Math.min(targets,env.overlap+1)*period]);
      if(n==='司霆惊蛰')extra.push(['落雷期望','m',num(t.atk_scale_t),.1*targets*period]);
      if(n==='鸿雪'&&env.assistAtk)extra.push(['打字机','p',0,hits,env.assistAtk*scale]);
      const dist=crit.reduce((rows,[prob,m])=>rows.flatMap(([mul,chance])=>[[mul,chance*(1-prob)],[mul*m,chance*prob]]),[[1,1]]);
      function packet([label,kind,factor,qty,min=0]){
        if(stats.weak&&['p','m'].includes(kind))kind='w';
        const amount=dist.reduce((sum,[mul,chance])=>sum+chance*calcHit(Math.max(min,atk*factor*mul),kind,magicRes,armor),0)*scaleDamage*localAmp;
        return {label,kind,factor,qty,amount,total:amount*qty};
      }
      let hitsList=[['主伤害',type,scale,count],...extra];
      const sources=hitsList.reduce((sum,r)=>sum+r[3],0);
      for(const [items,kind] of [[stats.real,'r'],[stats.magic,'m']])for(const [name,val,times] of items)hitsList.push([name,kind,val,times*sources]);
      if(DoT)hitsList.push(['伊比利亚持续','m',DoT,period]);
      if(n==='维什戴尔'&&env.shadows&&env.shadowDamage)hitsList.push(['魂灵之影','m',0,period*env.shadows,env.shadowDamage]);
      const parts=hitsList.filter(row=>row[3]>0).map(packet), opener=first.map(packet),finisher=last.map(packet);
      const sum=list=>list.reduce((v,r)=>v+r.total,0);
      return {atk,frames,period,sec,speed,parts,opener,finisher,hit:sum(parts),start:sum(opener),finish:sum(finisher),burst,ammo};
    }

    const normal=windowDamage(false), special=skill?windowDamage(true):normal;
    const passive=skill?.activation==='PASSIVE';
    const permanent=!skill||timeSkill;
    const instant=!!skill&&!permanent&&!special.ammo&&(special.burst||!(u.duration||skill.duration>0));
    const seconds=limit(env.seconds,1,600);
    const duration=permanent?Infinity:special.ammo?special.ammo*special.period:
      instant?u.duration||special.burst||special.period:u.duration||skill.duration;
    const cycles=permanent?Infinity:special.ammo|| (instant?1:Math.max(1,Math.floor(duration/special.period+1e-8)));
    let rate=1;
    if(skill?.recovery==='INCREASE_WHEN_ATTACK')rate=1/normal.period+(n==='空弦'&&t.interval?num(t.sp)/t.interval:0);
    if(skill?.recovery==='INCREASE_WHEN_TAKEN_DAMAGE')rate=env.interval?1/env.interval:0;
    rate+=stats.recover;
    if(env.eliteEnemy&&op.branch==='中坚术师'&&trait.sp)rate+=trait.sp/normal.period;
    const cost=skill?Math.max(0,(u.spCost||skill.spCost)*stats.cost):0;
    const recharge=amount=>amount<=0?0:rate>0?Math.ceil(amount/rate*fps)/fps:Infinity;
    let wait=passive?0:recharge(cost-stats.spBack-env.refill), firstTime=passive||!skill?0:recharge(cost-(u.initialSp||skill?.initialSp||0)-stats.start);
    if(n==='塔露拉'&&s===2){firstTime=env.interval?Math.max(env.interval,firstTime):Infinity;wait=env.interval?Math.max(wait,env.interval-duration):Infinity}
    if(!Number.isFinite(firstTime))warn.add('技能无法启动，请填写受击间隔或检查技力来源');
    const normalDps=normal.hit/normal.period, total=permanent?0:special.start+special.finish+cycles*special.hit;
    const skillDps=permanent?special.hit/special.period:total/duration;
    const cycle=!Number.isFinite(wait)||!Number.isFinite(firstTime)?normalDps:permanent?skillDps:
      (total+normal.hit*Math.floor(wait/normal.period+1e-8))/(wait+duration);
    if(thorns&&env.casts<2)warn.add('静态按首次启动计算，时间轴在第二次开技后转为常驻');
    if(n==='维什戴尔'&&env.shadows&&!env.shadowDamage)warn.add('已填魂灵之影数量，请补充每只每秒法术原伤');
    if(n==='莫菲丝'&&env.cartDown)warn.add('卡尔顿倒地次数按每次技能窗口中互不重叠的事件估算');
    const result={op,skill,f,mod:level,items,talents,logs,warnings:[...warn],active,normal,special,normalDps,skillDps,
      total,def,res,rate,cost,firstTime,wait,duration,cycles,cycle,events:[],cumulative:0,actual:0,seconds,targets,instant,permanent};
    if(!trace)return result;
    const finite=env.hp>0;
    let shield=env.shield*targets,life=env.hp*targets,until=Math.round(seconds*fps),kills=0,deadUntil=0;
    const start=Math.max(0,Math.round(env.entry*fps));
    let at=skill?start+Math.round(firstTime*fps):Infinity,end=-1;
    let next=start+Math.round(env.windup*fps),used=0,hit=0,casts=0,mode=special;
    const events=result.events;
    function emit(label,damage=0){
      if(hit<deadUntil||(!life&&finite&&!env.respawn))return;
      if(finite&&life<=0){life=env.hp*targets;shield=env.shield*targets}
      const sec=hit/fps;
      if(env.allyDuration>0&&sec>=env.allyStart&&sec<env.allyStart+env.allyDuration)damage*=1+env.ally/100;
      const absorbed=Math.min(damage,shield);shield-=absorbed;damage-=absorbed;
      if(finite){damage=Math.min(life,damage);life-=damage;if(life<=0){kills+=targets;deadUntil=hit+tick(env.gap)}}
      result.cumulative+=damage;
      events.push({sec,label,damage,absorbed,life:finite?life:null,sum:result.cumulative});
    }
    const lead= Math.round(env.delay*fps);
    let on=false;
    for(hit=start;hit<until;hit++) {
      if(on&&hit>=end) {
        if(mode.finish)emit('技能终结',mode.finish);
        on=false;
        at=env.repeat?hit+Math.max(0,Math.round(wait*fps)):Infinity;
        next=hit+normal.frames;
      }
      if(!on&&skill&&hit>=at){
        on=true;used=0;casts++;
        if(thorns&&casts>=2)mode=windowDamage(true,true);
        end=permanent||mode!==special?Infinity:hit+tick(duration);
        next=hit+lead;
        emit('开技'+(mode!==special?' · 常驻':mode.start?' · 首击':''),mode.start);
      }
      if(hit>=next){
        if(on&&(used<cycles||mode!==special)){emit('技能',mode.hit);used++;next=hit+mode.frames}
        if(!on&&hit<at){emit('普攻',normal.hit);next=hit+normal.frames}
      }
    }
    result.actual=result.cumulative/seconds;
    result.kills=kills;
    result.absorbed=events.reduce((a,v)=>a+v.absorbed,0);
    return result;
  }
  return {init,unit,compute,ops,gear,tags,find,loadout,activation};
}

function lineGraph(model){
  const points=model.events;
  const max=Math.max(model.cumulative,1),x=t=>36+564*t/model.seconds,y=v=>158-134*v/max;
  let d='M36 158';
  for(const p of points)d+='H'+x(p.sec).toFixed(1)+'V'+y(p.sum).toFixed(1);
  d+='H600';
  const labels=[0,.25,.5,.75,1].map(v=>'<path d="M'+x(v)+' 24V158" stroke="#d9e7df"/><text y="177" text-anchor="middle" x="'+x(v)+'">'+fmt(model.seconds*v)+'s</text>').join('');
  return '<svg viewBox="0 0 640 190" class="dm-plot" role="img" aria-label="逐帧累计伤害">'+labels+
    '<path d="'+d+'V158H36Z" fill="#dbf1e6" opacity=".7"/><path d="'+d+'" fill="none" stroke="#10714f" stroke-width="2.4"/>'+
    '<text x="37" y="14">累计伤害</text><text x="600" y="14" text-anchor="end">'+fmt(model.cumulative,0)+'</text>'+
    points.filter(p=>p.label.startsWith('开')).slice(0,100).map(p=>'<circle cx="'+x(p.sec)+'" cy="'+y(p.sum)+'" r="3" fill="#d88a21"><title>'+p.sec+' s · 开技</title></circle>').join('')+'</svg>';
}
function csv(rows){
  return '\uFEFF'+rows.map(row=>row.map(v=>{
    const text=String(v??'');
    return '"'+(typeof v==='string'&&/^\s*[=+\-@]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
}
function parseCsv(raw){
  const rows=[];let row=[],word='',quoted=false;
  for(let i=0;i<raw.length;i++){
    const c=raw[i];
    if(c==='"'){if(quoted&&raw[i+1]==='"'){word+='"';i++}else quoted=!quoted}
    else if(!quoted&&[',','\n','\r'].includes(c)){
      row.push(word);word='';
      if(c!==','){rows.push(row);row=[];if(c==='\r'&&raw[i+1]==='\n')i++}
    }else word+=c;
  }
  if(word.length||row.length)rows.push([...row,word]);
  return rows;
}
let dataPromise,seq=0;
function loadData(){
  return dataPromise??=fetch('/data/damage.json')
    .then(r=>{if(!r.ok)throw Error('状态 '+r.status);return r.json()})
    .catch(error=>{dataPromise=null;throw error});
}
async function mount(container,context={}){
  const token=String(++seq);
  container.dataset.damage=token;
  container.innerHTML='<div class="dm-shell">正在读取作战面板…</div>';
  let db;
  try{
    db=await loadData();
  }catch(e){container.textContent='无法读取伤害资料，请检查 data/damage.json。'+e.message;return}
  if(container.dataset.damage!==token||!container.isConnected)return;
  const api=create(db),{ops,gear,init,compute}=api;
  const matchKey=c=>JSON.stringify([c.lineup,c.bonds,c.strategy,c.round,c.target,c.mode,c.bossProfile?.id,c.bossProfile?.core]);
  let signature=matchKey(context);
  function initialMatch(c){
    const value=init(c),profile=c.bossProfile;
    if(profile?.hp){
      value.env.enemy=profile.id+(profile.core?'_2':'')+':0';
      enemy(value.env);
      Object.assign(value.env,{hp:profile.hp,def:profile.def,res:profile.res});
    }
    return value;
  }
  let state=initialMatch(context),message='',exportRows=[];
  const tabs={calc:'伤害计算',time:'时间轴',compare:'干员对比',gear:'装备对比',rank:'输出排行',data:'资料库'};
  const metrics={normalDps:'普攻 DPS',skillDps:'技能 DPS',cycle:'周期 DPS',actual:'实战估算 DPS',cumulative:'累计伤害'};
  const empty=init();
  function clean(input,def){
    const v={};
    for(const [name,base] of Object.entries(def)){
      const val=input?.[name];
      v[name]=typeof val===typeof base&&['string','boolean','number'].includes(typeof base)?
        typeof base==='number'?limit(val,-100000000,100000000):typeof base==='string'?val.slice(0,100):val:base;
    }
    return v;
  }
  function validUnit(raw){
    if(!ops.has(raw?.id))throw Error('未收录的干员');
    const u=clean(raw,api.unit());
    u.equipment=(Array.isArray(raw.equipment)?raw.equipment:[]).slice(0,6).map(id=>gear.has(id)?id:'');
    if(!Object.hasOwn(kinds,u.type))u.type='';
    for(const name in u)if(typeof u[name]==='number'&&name!=='skill')u[name]=Math.max(0,u[name]);
    u.cult=limit(u.cult,0,3);u.trust=limit(u.trust,0,100);
    return u;
  }
  function validEnv(raw){
    const env=clean(raw,defaults());
    env.bonds={};
    for(const b of db.bonds)if(raw.bonds?.[b.name])env.bonds[b.name]=clean(raw.bonds[b.name],{count:0,permanent:0,temporary:0});
    for(const name of ['entry','windup','delay','gap','interval','hp','shield','allyStart','allyDuration'])env[name]=Math.max(0,env[name]);
    return env;
  }
  function load(input) {
    if(input?.season!==db.version||input.format!=='thorns-damage/2')throw Error('请选择本赛季导出的伤害配置 JSON');
    const d=input.data;
    const next=clean(d,empty);
    next.u=validUnit(d.u);next.env=validEnv(d.env);next.team=d.team.slice(0,26).map(validUnit);
    next.compare=d.compare.slice(0,8).map(row=>({u:validUnit(row.u),env:row.env?validEnv(row.env):null}));
    next.kits=d.kits.slice(0,8).map(a=>a.slice(0,6).map(id=>gear.has(id)?id:''));
    if(!Object.hasOwn(tabs,next.tab)||!Object.hasOwn(metrics,next.metric)||!['ops','gear','strategies','bonds','enemies','tokens'].includes(next.records)||!next.kits.length)throw Error('配置无效');
    next.history=[];state=next;
  }
  function serialize(){return JSON.stringify({format:'thorns-damage/2',season:db.version,source:signature,data:{...state,history:[]}})}
  try{
    const old=JSON.parse(localStorage.getItem(key));
    if(old?.source===signature)load(old);
    else if(old){load(old);synchronize()}
  }catch{state=initialMatch(context)}
  function synchronize(){
    if(context.latestMatch)context=context.latestMatch();
    signature=matchKey(context);
    const latest=initialMatch(context);
    state.u=latest.u;state.team=latest.team;state.kits=[state.u.equipment.slice(),[]];
    state.env={...state.env,bonds:latest.env.bonds,fromTeam:latest.env.fromTeam,strategy:latest.env.strategy};
    for(const key of ['mode','enemy','hp','def','res','air','eliteEnemy','weight'])state.env[key]=latest.env[key];
    message='已同步本局'+(context.bossProfile?.hp?' · '+context.bossProfile.name:'');
  }
  const button=(text,name,cls='')=>'<button type="button" data-act="'+html(name)+'" class="'+cls+'">'+html(text)+'</button>';
  const select=(label,path,value,options)=>'<label><span>'+label+'</span><select data-key="'+path+'">'+options.map(([v,l])=>'<option value="'+html(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+html(l)+'</option>').join('')+'</select></label>';
  const field=(label,path,value,min=0,max=99999,step=1)=>'<label><span>'+label+'</span><input type="number" data-key="'+path+'" value="'+html(value||0)+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
  const textBox=(p,v,ph)=>'<input type="search" data-key="'+p+'" value="'+html(v)+'" placeholder="'+ph+'" maxlength="60">';
  const check=(label,path,val)=>'<label class="dm-check"><input type="checkbox" data-key="'+path+'" '+(val?'checked':'')+'>'+label+'</label>';
  const fields=s=>'<div class="dm-fields">'+s+'</div>';
  const note=s=>'<p class="dm-note">'+html(s)+'</p>';
  const fold=(label,body,id,open=false)=>'<details class="dm-box" data-fold="'+id+'" '+(open?'open':'')+'><summary>'+html(label)+'</summary>'+body+'</details>';
  const box=(title,body)=>'<section class="dm-box"><h3>'+html(title)+'</h3>'+body+'</section>';
  const row=(...items)=>'<div class="dm-row">'+items.join('')+'</div>';
  const table=(head,body)=>'<div class="dm-scroll"><table><thead><tr>'+head.map(c=>'<th>'+html(c)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const title=op=>op.name+' · '+op.tier+'阶'+(op.category==='candidate'?' 自选':op.category==='backup'?' 补位 '+(ops.get(op.replacementFor)?.name||''):'');
  const img=o=>'<img alt="" loading="lazy" src="/assets/operators/'+encodeURIComponent(o.name)+'.webp">';
  const opChoices=db.ops.filter(o=>o.category!=='backup').sort((a,b)=>b.tier-a.tier||a.name.localeCompare(b.name,'zh')).concat(db.ops.filter(o=>o.category==='backup')).map(o=>[o.id,title(o)]);
  const gearChoices=[['','空槽'],...db.gear.filter(g=>!g.consumable).map(g=>[g.id,g.name+(g.quality==='advanced'?' · 进阶':'')])];
  function gearFields(path,list,slots){
    return fields(Array.from({length:slots},(_,i)=>select('装备 '+(i+1),path+'.'+i,list[i]||'',gearChoices)).join(''));
  }
  const abilityFields=(prefix,source,entries)=>entries.map(([k,label,...limits])=>field(label,prefix+'.'+k,source[k],...limits)).join('');
  function editor(path,u,compact=false) {
    const op=ops.get(u.id),f=op.forms[+u.elite];
    const chosen=f.skills.find(x=>x.index===(u.skill===-1?f.defaultSkill:u.skill));
    const options=opChoices.filter(([id,title])=>id===u.id||compact||title.toLowerCase().includes(state.query.toLowerCase()));
    const metrics=fields(select('干员',path+'.id',u.id,options)+select('状态',path+'.elite',u.elite,[[false,'初始'],[true,'精锐']])+
      select('技能',path+'.skill',u.skill,[[-1,'赛季预设'],[-2,'仅普通攻击'],...f.skills.map(v=>[v.index,(v.index+1)+' · '+v.name])]));
    const extra=fields(select('模组',path+'.module',u.module,[['auto','赛季预设'],['none','无模组'],...op.modules.map(m=>[m.id,m.name])])+
      select('模组等级',path+'.rank',u.rank,[[0,'预设'],[1,'Ⅰ'],[2,'Ⅱ'],[3,'Ⅲ']])+
      select('持有养成',path+'.cult',u.cult,db.cultivation.map((v,i)=>[i,'精 '+v.phase+' · 等级 '+v.level]))+
      abilityFields(path,u,[['trust','信赖增幅 %',0,100],['potential','潜能提升数',0,5],['baseAtk','覆盖基础攻击',0],['baseTime','覆盖间隔 s',0,120,.01]]));
    const manual=fields(select('伤害类型',path+'.type',u.type,[['','按技能'],...Object.entries(kinds)])+
      abilityFields(path,u,[['normalFrames','普攻间隔帧',0,3600],['skillFrames','技能间隔帧',0,3600],['multi','每击段数',0,100],['scale','技能倍率 %',0,9999,.1],['cap','技能目标上限',0,50],['duration','技能持续 s',0,600,.1],['ammo','弹药数',0,500],['spCost','所需技力',0,800],['initialSp','初始技力',0,800]]));
    return (compact?'':row(img(op),'<div class="dm-name"><strong>'+html(op.name)+'</strong><small>'+html(op.profession+' · '+op.branch+' / '+f.actualLevel+' 级')+'</small></div>',textBox('query',state.query,'搜索干员')))+metrics+
      (chosen&&!compact?'<div class="dm-skill"><strong>'+html(chosen.name)+' · Lv.'+chosen.level+'</strong>'+note(chosen.description)+'</div>':'')+
      gearFields(path+'.equipment',u.equipment,f.slots)+fold('养成与模组',extra,path+'.up')+
      fold('覆盖帧数与技能参数',note('0 沿用模型值。实测帧数优先于攻速和间隔换算。')+manual,path+'.frame');
  }
  function environment(path,e,short=false){
    const inputs=items=>abilityFields(path,e,items);
    const c=(k,l)=>check(l,path+'.'+k,e[k]);
    const current=path==='env'?state.u:state.compare[+path.split('.')[1]].u;
    const currentName=ops.get(current.id).name;
    const individual={
      '棘刺':()=>inputs([['venom','中毒层数',1,4],['casts','开技次数 · 2 常驻',1,2],['interval','护身受击间隔 s',0,99,.05]])+c('ranged','敌人能远程攻击'),
      '银灰':()=>inputs([['distance','攻击距离 / 格',0,40,.1]])+c('eliteEnemy','精英或领袖'),
      '维什戴尔':()=>inputs([['shadows','魂灵之影',0,3],['shadowDamage','每只每秒法术原伤'],['overlap','相邻溅射目标数',0,49]])+c('overload','过载阶段'),
      '玛恩纳':()=>inputs([['charge','蓄力时间 s',0,40],['thaw','本轮已击倒',0,20]]),
      '莫菲丝':()=>inputs([['cart','场上卡尔顿',0,7],['stack','一技能增幅层数',0,5],['cartDown','本次倒地次数',0,50],['wake','噩梦惊醒次数',0,99],['priorHits','卡尔顿命中数',0,50],['overlap','相邻溅射目标数',0,49]])+c('blockedToken','由卡尔顿阻挡'),
      '逻各斯':()=>inputs([['lock','提喻持续锁定 s',0,5,.5]])+c('eliteEnemy','精英或领袖'),
      '塔露拉':()=>inputs([['fire','同波簇火数',1,13],['interval','受击间隔 s',0,600,.05]])+c('overload','过载阶段'),
      '新约能天使':()=>c('fullAmmo','偷取攻速成功')+c('mark','存在投递坐标')+inputs([['hpRatio','自身生命 %',0,100]]),
      '锏':()=>inputs([['block','已阻挡目标数',0,20]]),
      '赤刃明霄陈':()=>inputs([['burstHp','剑气判定生命值',0,100000000]]),
      '空弦':()=>c('sniper','场上有其他狙击干员')+c('air','目标在空中'),
      '能天使':()=>inputs([['priorHits','连续命中',0,25]])+c('air','目标在空中'),
      '艾雅法拉':()=>inputs([['casts','累计开技数',1,99]])+c('eliteEnemy','精英或领袖'),
      '司霆惊蛰':()=>inputs([['charge','蓄力时间 s',0,40],['bolt','落雷次数',0,25],['leak','每击电流命中数',0,40]]),
      '黑':()=>c('mark','天赋减防覆盖')+c('sniper','其他狙击干员在场'),
      '重岳':()=>c('mark','天赋生效')+c('fullAmmo','满充能释放'),
      '鸿雪':()=>inputs([['assistAtk','打字机攻击力']])+c('front','正前方目标'),
      '圣聆初雪':()=>c('mark','目标处于积雪上'),
      '斩业星熊':()=>inputs([['hpRatio','自身生命 %',0,100],['shieldHits','盾牌命中次数',0,40]])+c('overload','主动关闭后'),
      '赫拉格':()=>inputs([['hpRatio','自身生命 %',0,100]]),
      '荒芜拉普兰德':()=>inputs([['drone','浮游单元倍率 %',0,121]]),
      '早露':()=>inputs([['weight','目标重量',0,20]]),
    };
    const special=individual[currentName]?.();
    return fields(select('战斗模式',path+'.mode',e.mode,[['','通用'],...db.modes.map(m=>[m.id,m.name])])+
      select('敌人预设',path+'.enemy',e.enemy,[['','自定义'],...db.enemies.map(t=>[t.id,(t.hpByMode?'领袖 · ':'')+t.name+' Lv.'+t.level])])+
      select('异常状态',path+'.status',e.status,[['','常态'],['cold','寒冷'],['frozen','冻结'],['stun','晕眩'],['fear','恐惧'],['palsy','麻痹'],['burn','灼燃爆发'],['tremble','战栗'],['nerve','神经爆发'],['decay','凋亡爆发'],['slow','停顿'],['bind','束缚']])+
      inputs([['def','防御力'],['res','法抗',-100,100],['targets','敌人数',1,50],['hp','单体生命 · 0 无限',0,100000000],['shield','单体护盾',0,100000000],['dr','减伤 %',0,100],['distance','距离 / 格',0,40,.1]])+
      select('逻辑帧率',path+'.fps',e.fps,[[20,'20 · 领袖'],[30,'30 · 常规']]))+
      (special?fold(currentName+' · 专属参数',fields(special),path+'.'+currentName,true):'')+
      fold('时间轴与技力',fields(inputs([['seconds','观察时长 s',1,600],['entry','进场 s',0,600,.05],['windup','普攻前摇 s',0,600,.05],['delay','开技前摇 s',0,60,.05],['interval','受击间隔 s',0,600,.05],['gap','击倒后等待 s',0,600,.1],['sp','额外技力 / 秒',0,100,.05],['manualSP','部署额外技力'],['refill','技能后返还']])+c('repeat','循环开技')+c('respawn','击倒后刷新')),path+'.time',state.tab==='time')+
      fold('外部增幅与穿透',fields(inputs([['flat','额外攻击',-9999],['attack','攻击增幅 %',-100],['speed','额外攻速',-600,600],['amp','伤害增幅 %',-100],['ignoreDef','无视防御 %',0,100],['ignoreRes','无视法抗 %',0,100],['reduceDef','削减防御'],['reduceRes','削减法抗'],['ally','限时增伤 %'],['allyStart','开始 s',0,600,.1],['allyDuration','持续 s',0,600,.1]])),path+'.amp')+
      fold('站位与盟约条件',fields(inputs([['block','阻挡目标',0,20],['overlap','每目标溅射邻敌',0,49],['age','部署后 s'],['deployed','累计部署数'],['falls','我方倒地数'],['priorHits','敌方已受击数'],['casts','累计开技数'],['adjacent','同盟约友军数'],['stacksHit','动能 / 攻击层数',0,60],['dot','伊比利亚层数',0,10],['stack','萨尔贡层数',0,25]])+c('near','灵巧范围内')+c('rush','突袭生效')+c('air','空中目标')+c('eliteEnemy','精英或领袖')),path+'.specific');
  }

  function alliances(result){
    const e=state.env;
    const edit=(b,field,val,disable)=>'<input type="number" data-key="env.bonds.'+b.name+'.'+field+'" aria-label="'+b.name+field+'" value="'+num(val)+'" min="0" max="99999" '+(disable?'disabled':'')+'>';
    return fields(select('策略','env.strategy',e.strategy,[['','无策略'],...db.strategies.map(g=>[g.id,g.name+' '+g.description.split('\n')[0]])]))+
      check('按编队计算激活人数（含当前干员）','env.fromTeam',e.fromTeam)+
      table(['盟约','人数','永久','临时'],db.bonds.map(b=>{
        const v=result.active[b.name],r=e.bonds[b.name]||{};
        return ['<b class="'+(v.enabled?'dm-good':'')+'" title="'+html(b.description)+'">'+b.name+(v.blocked?' ×':'')+'</b>',
          e.fromTeam?v.total:edit(b,'count',v.n,false),edit(b,'permanent',r.permanent??r,!b.stackable),edit(b,'temporary',r.temporary,!b.stackable)];
      }));
  }
  const card=(a,v,h='')=>'<div class="dm-stat"><span>'+a+'</span><strong>'+v+'</strong><small>'+h+'</small></div>';
  function results(m) {
    const cols=['段落','类型','倍率','命中数','单段','合计'];
    const packets=list=>list.map(p=>[p.label,kinds[p.kind],p.factor,p.qty,p.amount,p.total]);
    const packetsHtml=list=>packets(list).map(r=>r.map((val,i)=>i>1?fmt(val,3):html(val)));
    const type=m.skill?.name||'普攻';
    const stat='<div class="dm-cards">'+
      card('全周期 DPS',fmt(m.cycle),'持续接敌')+
      card('技能 DPS',fmt(m.skillDps),m.instant?'按动作窗口折算':m.permanent?'常驻':fmt(m.duration,2)+' s / '+m.cycles+' 轮')+
      card('普通攻击 DPS',fmt(m.normalDps),fmt(m.normal.period,3)+' s / 次')+
      card('观察期累计',fmt(m.cumulative,0),m.seconds+' s · 均值 '+fmt(m.actual))+'</div>';
    const caption=row(...Object.entries(m.active).filter(([name,v])=>v.enabled).map(([name,v])=>'<span class="dm-pill">'+html(name)+' '+v.total+' 人'+(v.levels?' · '+v.levels+' 层':'')+'</span>'));
    const timeline=state.tab==='time';
    const frame=v=>[fmt(v.atk,2),fmt(v.speed),fmt(v.sec*state.env.fps,2),v.frames,fmt(1/v.period,3),fmt(v.hit)];
    const seg=table(['窗口','攻击力','攻速','理论帧','结算帧','每秒次数','每击合计'],[['普攻',...frame(m.normal)],['技能',...frame(m.special)]]);
    const total=table(['有效防御','有效法抗','技力消耗','每秒回复','首次开技','技能后充能'],[[fmt(m.def),fmt(m.res),fmt(m.cost),fmt(m.rate,3),fmt(m.firstTime,2),fmt(m.wait,2)]]);
    const eventCols=['时间 s','事件','伤害','吸收','剩余生命','累计'];
    const events=m.events.map(p=>[p.sec,p.label,p.damage,p.absorbed,p.life,p.sum]);
    const allParts=[...m.special.opener,...m.special.parts,...m.special.finisher];
    exportRows=timeline?[eventCols,...events]:[['干员','技能','普攻 DPS','技能 DPS','周期 DPS','累计伤害'],[m.op.name,type,m.normalDps,m.skillDps,m.cycle,m.cumulative],[],cols,...packets(allParts)];
    const activations=m.events.filter(v=>v.label.startsWith('开')).length;
    const chart=box('累计伤害 · '+m.seconds+' s',lineGraph(m)+row(...['开技 '+activations+' 次','击倒 '+m.kills+' 人','护盾吸收 '+fmt(m.absorbed,0)].map(s=>'<small>'+s+'</small>'))+
      note('橙点为开技时刻。按帧结算整轮攻击，有限生命按目标共享总血池估算。护盾、刷新与限时增伤仅作用于时间轴。'));
    const details=box('攻击帧与周期',seg+total+note('攻速按 10–600 限制，间隔换算到最近逻辑帧。周期值按技能窗口与再充能窗口折算，不含首次启动。'))+
      box('逐段伤害 · '+html(type),table(cols,packetsHtml(allParts))+
      fold('普通攻击',table(cols,packetsHtml(m.normal.parts)),'normal'))+
      fold('属性来源与模型范围',table(['来源','修饰'],m.logs.map(r=>r.map(html)))+
        m.items.map(g=>note(g.name+' · '+g.description)).join('')+
        m.talents.filter(Boolean).map(t=>note('天赋 · '+t.description)).join('')+
        (m.mod?.effects||[]).filter(e=>e.description&&e.potential<=state.u.potential).map(e=>note('模组 · '+e.description.replace(/\{([^}:]+)(:[^}]*)?\}/g,(_,key,unit)=>e.params[key]==null?'见面板':unit?.includes('%')?fmt(e.params[key]*100)+'%':e.params[key]))).join('')+
        note('装备触发、叠加与部署条件按参数快照处理。模组计基础数值及部分专属效果。暴击和概率伤害使用期望，随机选敌、位移、元素积累、处决与召唤行为不作完整模拟。'),'sources');
    const timelineBox=box('事件记录',note('显示前 200 条，导出 CSV 可查看完整事件。')+table(eventCols,events.slice(0,200).map(r=>r.map(v=>typeof v==='string'?html(v):fmt(v,2)))));
    return stat+caption+(m.warnings.length?'<div class="dm-alert">'+m.warnings.map(html).join('。')+'</div>':'')+
      (timeline?chart+timelineBox+details:details+chart);
  }
  function comparison(gearMode) {
    const {u,env,team,compare,kits,metric}=state;
    const entries=gearMode?kits.map((equipment,i)=>({u:{...u,equipment},name:'方案 '+String.fromCharCode(65+i)})):
      [{u,name:ops.get(u.id).name},...compare.map(r=>({...r,name:ops.get(r.u.id).name}))];
    const pack=entries.map(r=>({...r,m:compute(r.u,r.env||env,team,true)}));
    const first=pack[0].m[metric],max=Math.max(1,...pack.map(r=>r.m[metric]));
    const controls=row(select('比较指标','metric',metric,Object.entries(metrics)),button(gearMode?'增加方案':'复制当前干员',gearMode?'kit':'copy','dm-main'),!gearMode?button('导入上场干员','team'):'');
    const head=['方案','干员','技能',...Object.values(metrics),'相对首行 %'];
    const body=pack.map(({m,name})=>[name,m.op.name,m.skill?.name||'普攻',...Object.keys(metrics).map(k=>m[k]),first?(m[metric]/first-1)*100:null]);
    exportRows=[head,...body];
    const bars=pack.map(({m,name})=>'<div class="dm-bar"><small>'+html(name)+'</small><div><i style="width:'+100*m[metric]/max+'%"></i></div><b>'+fmt(m[metric])+'</b></div>').join('');
    const list=gearMode?kits.map((ids,i)=>box('方案 '+String.fromCharCode(i+65),gearFields('kits.'+i,ids,ops.get(u.id).forms[+u.elite].slots)+
      (kits.length>1?button('删除','removeKit/'+i):''))).join(''):
      compare.map((r,i)=>fold((i+2)+' · '+html(ops.get(r.u.id).name),editor('compare.'+i+'.u',r.u,true)+
        row(button(r.env?'改用共享环境':'独立环境','own/'+i),button('删除','remove/'+i))+
        (r.env?environment('compare.'+i+'.env',r.env,true):''),'cmp'+i,i===compare.length-1)).join('');
    const x=state.axis;
    const dimensions=[['def','敌方防御'],['res','敌方法抗'],...db.bonds.filter(b=>b.stackable).map(b=>[b.name,b.name+'永久层数'])];
    const ticks=x==='def'?[0,200,400,600,800,1000,1500,2000,3000]:x==='res'?[0,10,20,30,40,50,60,70,80,90,100]:[0,10,25,50,75,100,150,200,300,500];
    const curve=['normalDps','skillDps','cycle'].includes(metric)?metric:'cycle';
    const matrix=entries.map(r=>[r.name,...ticks.map(v=>{
      const base=r.env||env;
      const next=x==='def'||x==='res'?{...base,[x]:v}:{...base,bonds:{...base.bonds,[x]:{...base.bonds[x],permanent:v}}};
      return compute(r.u,next,team)[curve];
    })]);
    const axisLabel=dimensions.find(pair=>pair[0]===x)?.[1]||'层数';
    exportRows.push([],[metrics[curve]+' / '+axisLabel,...ticks],...matrix);
    const sweep=fold('不同条件下的输出',fields(select('横轴','axis',x,dimensions))+
      note('逐列比较'+metrics[curve]+'。调整永久层数时不改变激活人数，未激活盟约不生效。')+
      table([axisLabel,...ticks],matrix.map(v=>v.map((n,i)=>i?fmt(n):html(n)))),'sweep');
    return box(gearMode?'装备组合':'多干员对比',controls+note('首行作为增幅基准。沿用伤害计算页的编队与盟约条件。')+bars+
      table(head,body.map(r=>r.map((v,j)=>j<3?html(v):fmt(v,2))))+sweep)+'<div class="dm-grid">'+list+'</div>';
  }
  function ranking(){
    const {u,env,team,metric,rankBond,role,tier,phase,scope}=state;
    const list=db.ops.filter(o=>o.category!=='backup'&&(!role||o.profession===role)&&(!tier||o.tier===+tier)&&
       (scope!=='special'||specialist.has(o.name))).map(o=>api.unit({id:o.id,elite:phase==='elite'})).filter(q=>!rankBond||api.tags(q).has(rankBond));
    const models=list.map(q=>compute(q,env,team,['actual','cumulative'].includes(metric))).sort((a,b)=>b[metric]-a[metric]);
    const opts=fields(select('指标','metric',metric,Object.entries(metrics))+select('盟约','rankBond',rankBond,[['','全部盟约'],...db.bonds.map(b=>[b.id,b.name])])+
      select('职业','role',role,[['','所有职业'],...[...new Set(db.ops.map(o=>o.profession))].map(c=>[c,c])])+
      select('等阶','tier',tier,[['','所有等阶'],...[1,2,3,4,5,6].map(i=>[i,i+' 阶'])])+
      select('状态','phase',phase,[['elite','精锐'],['normal','初始']])+select('覆盖','scope',scope,[['all','所有估算'],['special','专项建模']]));
    const h=['排名','干员','技能','等阶','模型',metrics[metric]];
    const body=models.map((m,i)=>[i+1,m.op.name,m.skill?.name||'普攻',m.op.tier,specialist.has(m.op.name)?'专项':'通用',m[metric]]);
    exportRows=[h,...body];
    return box('同环境输出估算',opts+note('依照当前敌人和盟约配置比较默认技能、无装备状态。通用估算不反映完整天赋机制，非实测强度排行。')+
      table([...h,''],body.map((r,i)=>[...r.slice(0,5).map(html),fmt(r[5]),button('查看','pick/'+models[i].op.id)])));
  }
  function records(){
    const {records,filter,history}=state;
    const options={ops:'干员',gear:'装备',enemies:'敌人',bonds:'盟约',strategies:'策略',tokens:'召唤物'};
    const lines=db[records].map(o=>{
      let desc=o.description||o.trait||'',titleText=o.name;
      if(records==='ops'){
        titleText=title(o);
        desc=o.profession+' · '+o.branch+' / '+o.forms[1].skills.map(k=>k.name).join('、');
      }
      if(records==='enemies')desc='Lv.'+o.level+' · 生命 '+o.panel.hp+' / 防御 '+o.panel.def+' / 法抗 '+o.panel.res;
      if(records==='gear')titleText+=o.quality==='advanced'?' · 进阶':'';
      return [titleText,desc,o.id];
    }).filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase()));
    exportRows=[['名称','说明','ID'],...lines];
    return box('资料检索 · '+db.version,row(select('类型','records',records,Object.entries(options)),textBox('filter',filter,'按名称、ID 或效果搜索'))+
      note(db.asOf+' 快照，共 '+lines.length+' 条。干员含原型补位及不同阶位自选。')+
      table(['名称','说明',''],lines.map(([name,desc,id])=>[html(name),'<div class="dm-desc">'+html(desc)+'</div>',records==='ops'?button('计算','pick/'+id):records==='enemies'?button('套用','enemy/'+id):''])))+
      (history.length?box('导入的历史结果 · 只读',table(history[0],history.slice(1,250).map(r=>r.map(html)))):'');
  }
  const shell=document.createElement('div');
  shell.className='dm-shell';
  container.replaceChildren(shell);
  function render(){
    const opened=Object.fromEntries([...shell.querySelectorAll('details')].map(el=>[el.dataset.fold,el.open]));
    const {u,tab,env,team}=state;
    const nav=row(...Object.entries(tabs).map(([k,name])=>button(name,'tab/'+k,k===tab?'dm-main':'')));
    let body='';
    if(tab==='calc'||tab==='time'){
      const m=compute(u,env,team,true);
      const picker=team.length?row(...team.map((v,i)=>button((v.bench?'备 · ':'')+ops.get(v.id).name,'teamPick/'+i))):'';
      body='<div class="dm-layout"><div class="dm-left">'+box('计算对象',picker+editor('u',u))+
        fold('敌人与战斗条件',environment('env',env),'opponent',true)+fold('策略与盟约',alliances(m),'bonds')+
        row(button('加入对比','copy'),button('重置参数','reset'))+'</div><div class="dm-right">'+results(m)+'</div></div>';
    }else body=tab==='rank'?ranking():tab==='data'?records():comparison(tab==='gear');
    shell.innerHTML='<header>'+nav+row('<button type="button" class="dm-main" data-go="meta">从夯到拉</button>',button('同步本局','sync'),button('导入','open'),button('配置 JSON','json'),button('结果 CSV','csv'),
      '<input type="file" accept=".json,.csv" hidden>')+'</header><div role="status">'+html(message)+'</div>'+body;
    for(const el of shell.querySelectorAll('details'))if(Object.hasOwn(opened,el.dataset.fold))el.open=opened[el.dataset.fold];
    try{localStorage.setItem(key,serialize())}catch{shell.querySelector('[role=status]').textContent='无法自动保存，请导出 JSON 备份。'}
    for(const image of shell.querySelectorAll('img'))image.onerror=()=>{image.hidden=true};
    message='';
  }
  function download(text,type){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:type==='csv'?'text/csv;charset=utf-8':'application/json'}));
    a.href=url;a.download='荆棘-'+tabs[state.tab]+'-'+Date.now()+'.'+type;
    shell.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function enemy(e){
    const target=db.enemies.find(m=>m.id===e.enemy);
    if(!target)return;
    e.def=target.panel.def;e.res=target.panel.res;e.hp=target.hpByMode?.[e.mode]||target.panel.hp;
    e.air=!!target.airborne;e.eliteEnemy=!!(target.elite||target.boss);e.weight=target.panel.weight??1;
  }
  shell.addEventListener('click',event=>{
    const id=event.target.closest('button[data-act]')?.dataset.act;
    if(!id)return;
    const [act,val]=id.split('/');
    switch(act){
      case 'tab': state.tab=val;break;
      case 'pick':state.u=api.unit({id:val,elite:state.phase==='elite'});state.query='';state.tab='calc';break;
      case 'teamPick':state.u={...clone(state.team[+val]),bench:false};state.query='';break;
      case 'enemy':state.env.enemy=val;enemy(state.env);state.tab='calc';break;
      case 'sync':synchronize();break;
      case 'reset':state=initialMatch(context);break;
      case 'open':shell.querySelector('[type=file]').click();return;
      case 'json':download(serialize(),'json');return;
      case 'csv':download(csv(exportRows),'csv');return;
      case 'copy':if(state.compare.length<8)state.compare.push({u:clone(state.u),env:null});else message='最多可添加 8 行';state.tab='compare';break;
      case 'team':state.compare=state.team.filter(o=>!o.bench&&o.id!==state.u.id).slice(0,8).map(u=>({u:clone(u),env:null}));break;
      case 'kit':if(state.kits.length<8)state.kits.push([]);else message='最多可添加 8 组装备';break;
      case 'remove':state.compare.splice(+val,1);break;
      case 'removeKit':state.kits.splice(+val,1);break;
      case 'own':state.compare[+val].env=state.compare[+val].env?null:clone(state.env);break;
      default:return;
    }
    render();
  });
  shell.addEventListener('change',async event=>{
    const el=event.target;
    if(el.type==='file'){
      const file=el.files?.[0];if(!file)return;
      try{
        if(file.size>3_000_000)throw Error('文件不能超过 3 MB');
        const raw=(await file.text()).replace(/^\uFEFF/,'');
        if(/\.csv$/i.test(file.name)){state.history=parseCsv(raw);state.tab='data'}
        else load(JSON.parse(raw));
        message='已导入 '+file.name;
      }catch(e){message='导入失败 · '+e.message}
      render();return;
    }
    const path=el.dataset.key;if(!path||el.type==='search')return;
    const parts=path.split('.'),attr=parts.pop();
    let dest=state;for(const part of parts){dest[part]??={};dest=dest[part]}
    let value=el.value;
    if(el.type==='checkbox')value=el.checked;
    else if(el.type==='number')value=limit(+value,+el.min,+el.max);
    else if(attr==='elite')value=value==='true';
    else if(['skill','fps','rank','cult'].includes(attr))value=+value;
    if(attr==='fromTeam'&&!value){
      const info=api.activation(state.u,state.env,state.team);
      for(const [name,r] of Object.entries(info.active))dest.bonds[name]={...dest.bonds[name],count:r.total};
    }
    dest[attr]=value;
    if(attr==='id')Object.assign(dest,api.unit({id:value,elite:dest.elite}));
    if(attr==='elite'){dest.skill=-1;dest.equipment=dest.equipment.slice(0,ops.get(dest.id).forms[+value].slots)}
    if(['enemy','mode'].includes(attr))enemy(dest);
    if(['hp','def','res'].includes(attr))dest.enemy='';
    render();
  });
  shell.addEventListener('input',event=>{
    const el=event.target;
    if(el.type!=='search'||event.isComposing)return;
    state[el.dataset.key]=el.value;
    const pos=el.selectionStart;
    render();
    const next=shell.querySelector('[type=search]');next.focus({preventScroll:true});next.setSelectionRange(pos,pos);
  });
  render();
}
const Damage={mount,create,csv,parseCsv,defaults,load:loadData};
if(typeof module==='object'&&module.exports)module.exports=Damage;
else root.Damage=Damage;
})(globalThis);
