/* Live desk projections. No writes to the match, damage editor or stack ledger. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const matchFactory=node?require('./game.js'):createMatch;
const tideFactory=node?require('./tide.js'):makeTide;
const planner=node?require('./planner.js'):root.Planner;
const damage=node?require('./damage.js'):root.Damage;
const distinct=list=>[...new Set(list)];
const clamp=(n,low,high)=>Math.max(low,Math.min(high,Math.round(+n||0)));
const fmt=n=>Math.round(n).toLocaleString('zh-CN');
const placed=u=>Number.isInteger(u.x)&&Number.isInteger(u.y);
const adjacent=(a,b)=>placed(a)&&placed(b)&&Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
function faces(a,b){
  if(!adjacent(a,b))return false;
  return {left:a.x>b.x,right:a.x<b.x,up:a.y>b.y,down:a.y<b.y}[a.facing];
}

function create(db,damageData,maps){
  const match=matchFactory(db), tide=tideFactory(db);
  const bosses=node?require('./boss.js')(db):root.Boss;
  const strategies=new Map(db.strategies.map(s=>[s.id,s]));
  const pacts=new Map(db.pacts.map(p=>[p.name,p]));
  const stackable=new Set(db.pacts.map(p=>p.name).filter(k=>!['协防干员','绝技','独行','调和'].includes(k)));
  const enemyById=new Map(db.enemies.map(e=>[e.id,e]));
  const enemyByName=new Map();
  for(const e of db.enemies)if(!enemyByName.has(e.name))enemyByName.set(e.name,e);
  let engine,enemies,blocked=new Map(),failure=false,previous,projection,bossKey,bossResult;
  let mapFailure=false,mapPromise,waveKey,waveResult,buyKey,buyResult;
  function prepare(data){
    engine=damage.create(data);
    enemies=new Map(data.enemies.map(e=>[e.id,e]));
    const names=new Map(data.bonds.map(b=>[b.id,b.name]));
    blocked=new Map(data.modes.map(m=>[m.id,new Set(m.inactiveBonds.map(id=>names.get(id)))]));
    failure=false; previous=bossKey=buyKey=waveKey=undefined;
  }
  if(damageData)prepare(damageData);
  async function loadDamage(){
    if(engine)return true;
    try{prepare(await damage.load());return true}
    catch{failure=true;engine=previous=bossKey=undefined;return false}
  }
  async function loadMaps(){
    if(maps)return maps;
    mapPromise??=fetch('/data/maps.json').then(r=>{
      if(!r.ok)throw Error('无法读取地图资料');
      return r.json();
    }).then(data=>{
      if(!data.boards||!data.battles||!data.enemies)throw Error('地图资料不完整');
      previous=waveKey=undefined;mapFailure=false;
      return maps=data;
    }).catch(err=>{
      mapFailure=true;mapPromise=previous=waveKey=undefined;throw err;
    });
    return mapPromise;
  }
  async function load(){
    // A missing map snapshot must not break the independent damage panel.
    const [ok]=await Promise.all([loadDamage(),loadMaps().catch(()=>null)]);
    return ok;
  }

  // Rank by known conditions only. A catalogue suggestion is not a detected offer.
  function strategyAdvice(c,field,active,stack,candidates){
    const elites=field.filter(u=>u.elite).length, enabled=active.length, target=field.find(u=>u.name===c.target)||field[0];
    const spare=c.money==null?null:Math.max(0,c.money-c.spend);
    const stackTags=active.filter(k=>stackable.has(k));
    const best=field.map(u=>({name:u.name,tags:match.tags(u).filter(k=>stackTags.includes(k))}))
      .sort((a,b)=>b.tags.length-a.tags.length)[0];
    const focus=target?.name||'主力', appraise=s=>{
      const item=(score,reason)=>({id:s.id,name:s.name,description:s.description,reason,score});
      if(s.inactiveModes.includes(c.mode))return item(-1,'当前模式不支持这项策略');
      switch(s.id){
        case 'band_amiya':return enabled>=3?item(87+Math.min(5,enabled),'已激活 '+enabled+' 种盟约，全队攻击和生命 +'+Math.min(40,(enabled-1)*10)+'%'):
          item(enabled===2?45:2,'还需激活 '+(3-enabled)+' 种盟约才有首档加成');
        case 'band_ioleta':return item(Math.min(elites*20,95),elites?elites+' 名精锐，开战时精锐攻击和生命 +'+elites*10+'%':'先晋升精锐才能获得加成');
        case 'band_weakness':return item(c.boss?88:elites?60:25,'按目标双抗转换物法伤害'+(elites?'，'+elites+' 名精锐另得攻击 +16%、攻速 +16':''));
        case 'band_limit':return item(stack.max>0&&stack.enabled?90:4,'拖给'+(stack.lead||focus)+'，下场战斗叠层上限 +'+c.round+'，仍需触发特质');
        case 'band_jenga':return item(best?.tags.length?(c.round>=4?86:52):5,(c.round<4?'第 4 回合解锁，':'冷却就绪时，')+
          (best?.tags.length?'拖给'+best.name+'使'+best.tags.join('、')+'各 +9 层':'先激活目标干员的盟约'));
        case 'band_cannot':return item(spare>=5?89:65,spare==null?'每轮可结转余额，留足 5 资金再多得 1':spare>=5?
          '预计结余 '+spare+'，下轮可结转并多得 1':'预计结余 '+spare+'，距额外 1 资金还差 '+(5-spare));
        case 'band_upgrade':{
          const next=target&&!target.elite?target:field.find(u=>!u.elite);
          return item(next?68:field.length?3:60,'全局限一次，优先晋升'+(next?.name||'未精锐的主力'));
        }
        case 'band_copy':return item(target?.elite?79:18,'全局限一次，可复制'+focus+'及装备，同名通常不增加盟约人数');
        case 'band_takecare':return item(stackTags.length?64:3,'场上 '+new Set(field.map(u=>match.ops.get(u.name)?.tier)).size+' 个等阶，每阶随机一人增加已激活盟约层数');
        case 'band_fund':return item(spare!=null&&spare<3?73:50,'可补 1–6 资金，冷却回合数等于所得资金');
        case 'band_price':return item(c.equipment.length?72:38,'买装备前点击，下件减 1 资金，最低为 0');
        case 'band_smith':{
          const r=[3,6,9,12,14].find(n=>n>=c.round);
          return item(r?48:0,r?'第 '+r+' 回合进入休整时可获当前等级随机装备':'本轮后无固定发放回合');
        }
      }
      const group=db.pacts.find(p=>p.bondType==='SEASON'&&s.description.includes('【'+p.name+'】'));
      if(group){
        const name=group.name, n=c.bonds[name]?.count||0;
        if(blocked.get(c.mode)?.has(name))return item(0,name+'在当前难度不激活');
        return item(c.goals.includes(name)?85:n>=3?70:n*11,name+' '+n+'/'+group.activateCount+' 人 · '+s.description.split('\n')[0]);
      }
      return item(1,s.description.split('\n')[0]);
    };
    const current=strategies.get(c.strategy);
    const offered=new Set(candidates.map(x=>x?.id||x?.name||x));
    const choices=db.strategies.filter(s=>s.id!==c.strategy&&!s.inactiveModes.includes(c.mode)&&
      (!offered.size||offered.has(s.id)||offered.has(s.name))).map(appraise)
      .sort((a,b)=>b.score-a.score).slice(0,3);
    return {current:current?appraise(current):null,choices,hint:offered.size?'按这把的候选和阵容排':'按阵容排，未核对候选和解锁情况'};
  }

  function stackAdvice(c,field,active,casts){
    const empty={lead:'',pact:'',permanent:0,temporary:0,enabled:false,battle:0,rest:0,total:0,max:0,casts,placement:''};
    const leaders=distinct(field.map(u=>u.name).filter(n=>tide.starts.includes(n)));
    const rows=[];
    for(const name of leaders){
      const s=tide.fromDesk(c,name);
      if(strategies.get(c.strategy)?.inactiveModes.includes(c.mode))s.coach=false;
      s.times=casts;
      const lead=field.find(u=>u.name===name);
      const partner=name==='空弦'&&field.find(u=>faces(lead,u));
      for(const pact of tide.tagsAt(s,c.round)){
        if(!stackable.has(pact)||blocked.get(c.mode)?.has(pact))continue;
        s.paired[pact]=!!partner&&match.tags(partner).includes(pact);
        const r=tide.run(s,c.round,pact);
        const {permanent,temporary,count}=c.bonds[pact];
        const enabled=r.enabled&&active.includes(pact);
        const aim=distinct(r.applied.map(a=>a.name).filter(n=>n!=='Mon3tr'&&n!=='薇薇安娜'));
        const positions=[];
        if(aim.length)positions.push(aim.join('、')+'相邻朝向'+name);
        if(r.applied.some(a=>a.name==='Mon3tr'))positions.push('Mon3tr 放周围八格');
        if(r.applied.some(a=>a.name==='薇薇安娜'))positions.push('薇薇安娜共享盟约');
        if(name==='空弦'&&r.rest)positions.push(s.paired[pact]?'身前'+partner.name+'同属'+pact:'身前放同盟约可再 +'+r.rest);
        const leadHint=r.max?'按开技 '+casts+' 次试算，'+r.max+' 次封顶':r.rest?'进入休整时叠层':name==='空弦'?'按末轮无休整计算':'需要华法琳转授开技叠层';
        const hint=enabled?leadHint+(s.coach&&r.max?'，假设已用正直教官':''):
          pact+' '+count+'/'+r.need+'，再补 '+Math.max(0,r.need-count)+' 名不同干员激活';
        rows.push({...empty,lead:name,pact,permanent,temporary,enabled,hint,
          placement:enabled&&positions.length?'按建议站位 · '+positions.join(' · '):'',
          battle:enabled?r.battle:0,rest:enabled?r.rest:0,total:enabled?r.total:0,max:enabled?r.max:0});
      }
    }
    const weight=r=>(r.enabled?16:0)+(r.total>0?8:0)+(c.goals.includes(r.pact)?4:0)+(r.lead===c.target?2:0);
    rows.sort((a,b)=>weight(b)-weight(a)||b.total-a.total);
    if(rows[0]?.enabled)return rows[0];

    // Other squads can still use the board ledger's default event counts.
    if(field.length&&active.length){
      const bill=planner.settle(c,{inputs:{terminal:c.level||1}});
      const gains=bill.rows.filter(r=>active.includes(r.tag)&&!r.temporary&&r.amount>0)
        .sort((a,b)=>Number(c.goals.includes(b.tag))-Number(c.goals.includes(a.tag))||b.amount-a.amount);
      const r=gains[0];
      if(r){
        const {permanent,temporary}=c.bonds[r.tag];
        const battle=r.phase.startsWith('战斗')?r.amount:0;
        return {...empty,enabled:true,lead:r.name,pact:r.tag,permanent,temporary,battle,rest:r.amount-battle,total:r.amount,
          hint:r.phase+' · '+r.why,placement:'按棋盘默认事件估算，仅列这一笔'};
      }
    }
    if(rows.length)return rows[0];
    for(const u of field){
      const record=match.ops.get(u.name);
      const trait=record?.[u.elite?'elite':'normal']?.traits.find(t=>t.traitType==='持续叠加');
      if(!trait)continue;
      const tags=match.tags(u).filter(k=>stackable.has(k)&&!blocked.get(c.mode)?.has(k));
      const pact=tags.find(k=>active.includes(k))||tags.find(k=>c.goals.includes(k))||
        tags.sort((a,b)=>(pacts.get(a).activateCount-c.bonds[a].count)-(pacts.get(b).activateCount-c.bonds[b].count))[0];
      if(!pact)continue;
      const {count,permanent,temporary}=c.bonds[pact];
      const trigger=trait.traitDescription.split('\n')[0].replaceAll('<','【').replaceAll('>','】');
      const condition=active.includes(pact)?'在棋盘填入触发次数':pact+' '+count+'/'+pacts.get(pact).activateCount+' 人';
      return {...empty,lead:u.name,pact,permanent,temporary,hint:u.name+' · '+condition+' '+trigger};
    }
    const advice=[
      ['空弦','搭配另一名精准干员，空弦朝向该干员，进入休整时叠层'],
      ['霍尔海雅','用霍尔海雅激活奥术，开技叠层'+(c.bans.includes('华法琳')?'':'，华法琳相邻朝向她')],
      ['陨星','用陨星激活迅捷，开技叠层'+(c.bans.includes('阿米娅')?'':'，阿米娅相邻朝向她')]
    ].find(([name])=>!c.bans.includes(name));
    return {...empty,hint:advice?.[1]||'三名专项启动干员均被禁用，请在站位棋盘查看其他叠层特质'};
  }

  // Price and supply change on each refresh. Parse the fixed traits only once.
  const supply=new Map();
  for(const op of db.ops){
    if(op.inShopPool===false||op.obtain)continue;
    const trait=op.normal.traits.find(t=>/叠加/.test(t.traitType));
    const effect=(trait?.traitDescription||'').split('\n')[0].replaceAll('<','【').replaceAll('>','】');
    const tags=match.tags(op).filter(k=>stackable.has(k));
    const named=tags.filter(k=>effect.includes('【'+k+'】'));
    supply.set(op.name,{op,tags,effect,named,instant:effect.includes('获得时')});
  }
  function buying(c,field,stack,shop){
    const excluded=new Set([...c.bans,...c.skip]), unavailable=blocked.get(c.mode);
    const full=field.length>=c.capacity, level=c.level||0;
    const deployed=new Set(field.map(u=>u.name)), roster=new Set(c.lineup.map(u=>u.name));
    const seen=new Set(shop.map(card=>card.name));
    const focus=new Set(c.goals);
    if(stack.pact)focus.add(stack.pact);
    const target=field.find(u=>u.name===c.target)||field[0];
    if(target)for(const k of match.tags(target))if(stackable.has(k))focus.add(k);
    const leader=field.find(u=>u.name===stack.lead&&tide.starts.includes(u.name));
    const starter=leader&&stack.enabled;
    const budget=c.money==null?null:Math.max(0,c.money-c.spend);
    const listed=[],missing=[];
    function evaluate(spec,card){
      const {op,tags,effect,named,instant}=spec, name=op.name;
      if(excluded.has(name)||(!card&&(op.diy||seen.has(name))))return;
      const copies=Math.max(c.owned[name]||0,c.lineup.reduce((n,u)=>n+(u.name===name?(u.elite?3:1):0),0));
      const duplicate=roster.has(name)||copies>0;
      if(!card&&duplicate)return;
      const upgrade=copies%3===2;
      if(duplicate&&!instant&&!upgrade)return;
      const benchCard=roster.has(name)&&!deployed.has(name);
      const price=Number.isFinite(card?.price)?card.price:op.price;
      const affordable=budget==null?null:price<=budget;
      const options=tags.filter(k=>!unavailable?.has(k)).map(k=>{
        const p=pacts.get(k), bond=c.bonds[k];
        const added=duplicate?0:1+Number(!bond.count&&p.bondType==='SEASON'&&c.bonds.调和.active);
        const gap=Math.max(0,p.activateCount-bond.count);
        const closes=gap>0&&added>=gap;
        const applies=!!effect&&(!named.length||named.includes(k));
        const score=(focus.has(k)?35:0)+(c.goals.includes(k)?20:0)+(closes?50:bond.active?23:bond.count?9:0)+
          (applies?(instant?24:18):0);
        return {k,gap,added,closes,applies,score};
      }).sort((a,b)=>b.score-a.score);
      const benefit=options[0];
      let combo='';
      if(starter&&!duplicate){
        const tags=match.tags(leader);
        if(name==='华法琳')combo='相邻朝向'+leader.name+'，其开技额外叠层';
        if(stack.max>0){
          if(name==='阿米娅')combo='相邻朝向'+leader.name+'，每次有效触发额外 +1';
          if(name==='Mon3tr')combo='放在'+leader.name+'周围八格，战斗叠层上限 +30%';
          if(name==='薇薇安娜'&&tags.some(k=>spec.tags.includes(k)))combo='与'+leader.name+'共享盟约，战斗叠层上限 +7';
          if(name==='凛御银灰'&&tags.some(k=>k==='灵巧'||k==='谢拉格'))combo='相邻朝向'+leader.name+'，战斗叠层上限 +75%';
        }
        if(name==='空弦'&&c.round<15)combo='相邻朝向'+leader.name+'，休整时为其激活盟约 +3';
      }
      const relevant=benefit&&(benefit.closes||benefit.applies||focus.has(benefit.k));
      if(!combo&&!relevant)return;
      const pact=combo?stack.pact:benefit.k;
      let score=combo?108:benefit.score;
      const reasons=[];
      if(combo)reasons.push(combo);
      else{
        if(duplicate)reasons.push((benchCard?'已在整备区':deployed.has(name)?'已上场':'已有')+'，同名不重复计数');
        else if(benefit.closes)reasons.push((full?'不拆队可开':'上阵激活')+pact+'（差 '+benefit.gap+' 人）');
        else if(benefit.gap)reasons.push(pact+'还差 '+benefit.gap+' 人，上阵后差 '+(benefit.gap-benefit.added)+' 人');
        else reasons.push(pact+'已激活');
        if(effect)reasons.push(effect);
        else if(!benefit.closes)reasons.push('凑人数，不能单叠');
      }
      // Compare just the specialised trigger at the same cast count. The result
      // is conditional on the ledger's suggested positions, never a screen read.
      let gain=null;
      if(!full&&!duplicate&&(combo||tide.starts.includes(name))&&(combo||benefit.closes||!benefit.gap)){
        const added={...c,lineup:[...c.lineup,{name,elite:false,bench:false,equipment:[]}]};
        added.bonds=match.bonds(added);
        const setup=tide.fromDesk(added,combo?leader.name:name);
        setup.times=stack.casts;
        if(strategies.get(c.strategy)?.inactiveModes.includes(c.mode))setup.coach=false;
        if(leader?.name==='空弦'&&setup.lead==='空弦'){
          setup.paired[pact]=field.some(u=>faces(leader,u)&&match.tags(u).includes(pact));
        }
        const test=tide.run(setup,c.round,pact);
        if(test.enabled){
          gain=test.total-(stack.enabled&&stack.pact===pact?stack.total:0);
          if(gain>0){
            score+=Math.min(25,2*gain);
            reasons.unshift('按推荐站位，'+setup.lead+'开技 '+setup.times+' 次，'+pact+'多 '+gain+' 层');
          }else if(combo){
            score-=55;
            reasons.push('按当前开技次数无额外收益');
          }
        }
      }
      if(upgrade){score+=26;reasons.push('已有两张，可合成精锐')}
      if(full&&!duplicate){score-=instant?0:18;reasons.push('满员，留意断羁绊')}
      if(!card&&level&&op.tier>level){score-=32;reasons.push('高于当前调度等级')}
      if(affordable===false){score-=180;reasons.push('还差 '+(price-budget)+' 资金')}
      if(c.marked.includes(name))score+=8;
      if(tide.starts.includes(name)&&!leader)score+=12;
      score-=price;
      const action=affordable===false?'资金不足':upgrade?'合成精锐':instant?'获得叠层':full?'换人前核对':card?'优先上阵':'留意补位';
      (card?listed:missing).push({name,price,affordable,reason:reasons.join(' · '),pact,slot:card?.slot??null,action,score,gain});
    }
    for(const card of shop)if(card.kind!=='equipment'&&supply.has(card.name))evaluate(supply.get(card.name),card);
    for(const spec of supply.values())evaluate(spec);
    const rank=(a,b)=>Number(a.affordable===false)-Number(b.affordable===false)||b.score-a.score||a.price-b.price||a.slot-b.slot;
    const hint=(shop.length?(listed.length?'按单张算钱':'这波没刷到叠层牌'):'下次刷店留意')+
      (budget==null?' · 资金未知':' · 可用 '+budget+' 资金')+' · 缺员按参考价';
    return {shop:listed.sort(rank),missing:missing.sort(rank).slice(0,5),hint};
  }

  function bossAdvice(c,field,seconds,core){
    const boss=db.bosses.find(b=>b.name===c.boss||b.enemyId===c.boss||b.aliases?.includes(c.boss));
    const assumed=!c.boss;
    const hpByMode=boss?.hp.find(h=>h.mode===c.mode);
    const hp=(core?hpByMode?.coreHp:hpByMode?.hp)||null;
    const empty={ready:false,assumed,name:assumed?'标准单体靶':boss?.name||c.boss,hp,seconds,
      damage:null,dps:null,percent:null,def:null,res:null,carry:'',top:'',detail:'',rows:[]};
    if(!boss&&!assumed)return {...empty,hint:'请重新选择本局领袖'};
    if(!hp&&!assumed)return {...empty,hint:core?'该模式或领袖无隐秘核心数据':'当前模式无领袖血量，请切换难度'};
    if(!field.length)return {...empty,hint:'先加入上场干员，也可选择领袖试算'};
    if(!engine)return {...empty,hint:failure?'无法载入 data/damage.json，请核对资料包':'正在读取伤害面板…'};
    const enemy=assumed?{id:'',panel:damage.defaults(),airborne:false}:enemies.get(boss.enemyId+(core?'_2':'')+':0');
    if(!enemy)return {...empty,hint:'未收录这名领袖的双抗面板'};
    const {def,res,weight}=enemy.panel;
    const lineup=c.lineup.map(u=>({...u,tier:u.tier||match.ops.get(u.name)?.tier}));
    const {team,env}=engine.init({...c,lineup,difficulty:c.mode});
    const deployed=team.filter(u=>!u.bench);
    if(!deployed.length)return {...empty,hint:'当前上场干员缺少伤害面板'};
    // Request unbounded output to measure the squad's margin. HP-dependent
    // attacks still receive the actual mode HP through burstHp.
    Object.assign(env,{enemy:enemy.id,def,res,seconds,weight,air:enemy.airborne,eliteEnemy:!assumed,hp:0,burstHp:hp||0});
    const rows=deployed.map(unit=>{
      const near=deployed.some(ally=>adjacent(unit,ally)&&engine.tags(ally).has('skillfulShip'));
      const m=engine.compute(unit,{...env,near},[unit,...team.filter(t=>t!==unit)],true);
      return {name:m.op.name,damage:m.cumulative,skill:m.skill?.name||'普攻',equipment:m.items.map(i=>i.name),warnings:m.warnings};
    }).sort((a,b)=>b.damage-a.damage);
    const total=rows.reduce((sum,r)=>sum+r.damage,0);
    for(const row of rows){
      row.dps=Math.round(row.damage/seconds);
      row.share=total?Math.round(row.damage/total*1000)/10:0;
    }
    const missing=field.length-rows.length;
    const detail=[assumed?'假设地面单体':hpByMode.name+' · '+(core?'隐秘核心':'普通形态'),'防御 '+def,'法抗 '+res,rows.length+' 人'].join(' · ');
    const hint=[assumed?'未选领袖，按标准靶全程单体集火试算':'假设全程单体集火，未模拟转阶段和走位'];
    if(missing)hint.push(missing+' 人缺面板未计入');
    if(rows.some(r=>r.warnings.some(w=>w.includes('技能无法启动'))))hint.push('部分技能未启动');
    if(rows.some(r=>r.warnings.some(w=>w.includes('策略仅作记录'))))hint.push('策略未直接计入');
    return {...empty,ready:true,def,res,detail,hint:hint.join('，'),rows,damage:Math.round(total),
      dps:Math.round(total/seconds),percent:hp?Math.round(total/hp*1000)/10:null,
      carry:total>0?rows[0].name:'',top:total>0?rows[0].name+' · '+fmt(rows[0].damage):'暂无直接输出'};
  }

  // A map selects the route geometry. A mode + round selects the candidate
  // groups. An enemy name alone never establishes a live head count.
  function waveAdvice(c,observed,group){
    const board=maps?.boards.find(b=>b.id===c.map||b.name===c.map);
    const mode=db.modes.find(m=>m.id===c.mode)?.name||c.mode;
    const identify=value=>{
      const label=value?.name||value;
      if(typeof label!=='string'||label.startsWith('特训敌人'))return '';
      return (enemyById.get(label)||enemyByName.get(label))?.name||'';
    };
    const seen=distinct(observed.map(identify).filter(Boolean));
    const remembered=c.enemies.map(identify).filter(Boolean);
    const wave={ready:false,map:board?.name||'地图未识别',mapId:board?.id||'',mode,modeId:c.mode,round:c.round,
      group:'',groupId:'',boss:false,source:'等待信息',hint:'',groups:[],rows:[],total:null,observed:seen};
    const row=(id,count=null,buff=null)=>{
      const item=enemyById.get(id), stat=maps?.enemies[id]||item;
      const traits=stat.traits||{};
      const flying=stat.flying??(item.motion==='FLY');
      const lead=db.bosses.find(b=>id===b.enemyId||id===b.enemyId+'_2');
      const hpRow=lead?.hp.find(x=>x.mode===c.mode);
      const bossHp=hpRow?.[id===lead?.enemyId?'hp':'coreHp'];
      const profile=lead&&bosses.read(lead.name,c.mode,id!==lead.enemyId);
      const detail=[flying?'飞行':'地面',item?.damage?.join('/')||'',
        traits.invisible?'隐匿':'',traits.minBlock?'阻挡需 '+traits.minBlock:'',
        traits.blockCost?'占 '+traits.blockCost+' 阻挡':'',traits.regen?'再生':'',
        traits.refraction?'折射':'',traits.unblockedTaken?'未阻挡减伤':'',item?.abilities?.[0]||''].filter(Boolean);
      return {id,name:stat.name,count,hp:bossHp||Math.round(stat.hp*(buff?.[1]??1)),
        atk:profile?.atk??Math.round(stat.atk*(buff?.[0]??1)),def:profile?.def??stat.def,res:profile?.res??stat.res,flying,
        trait:profile?profile.type+' · '+profile.skill:detail.join(' · '),observed:seen.includes(stat.name),leader:!!lead};
    };
    function standalone(hint){
      if(!seen.length)return {...wave,hint};
      const rows=seen.map(name=>row(enemyByName.get(name).id));
      return {...wave,ready:true,source:'屏幕识别',rows,boss:rows.some(r=>r.leader),
        hint:'仅确认敌名，数量未知，属性来自图鉴。'+hint};
    }
    if(!maps)return standalone(mapFailure?'地图资料加载失败。':'正在读取地图资料。');
    if(c.map&&!board)return standalone('未找到这张地图，请核对地图选择。');
    if(!maps.battles[c.mode]?.[c.round])return standalone('该模式没有这一回合的波次数据。');
    const scene=planner.battle(maps,{mode:c.mode,round:c.round,map:c.map});
    if(!scene.groups.length)return standalone('该回合没有可用怪组。');
    const key=g=>g.id||g.key;
    const acts=g=>g.actions||g.acts||[];
    wave.groups=scene.groups.map(g=>({id:key(g),name:g.name}));
    wave.boss=scene.boss;
    let chosen=scene.groups.find(g=>key(g)===group);
    let source='手动推演';
    if(!chosen&&seen.length){
      // In early rounds a group can be named after a unit that does not spawn.
      // Only actual spawn records may match an enemy seen on the screen.
      const matches=scene.groups.filter(g=>seen.every(n=>acts(g).some(a=>maps.enemies[a.enemy]?.name===n)));
      if(matches.length===1)chosen=matches[0];
      else return standalone(matches.length?'多个怪组均含这些敌人，可手选怪组。':'本轮怪组与屏幕读数不符，请核对回合。');
      source='屏幕匹配推演';
    }
    if(!chosen){
      chosen=scene.groups.find(g=>scene.boss?g.name===c.boss:remembered.includes(g.name));
      source=chosen?'本局匹配推演':'候选推演';
    }
    if(!chosen&&scene.boss&&c.boss)return standalone('所选领袖未列入本轮怪组。');
    chosen??=scene.groups[0];
    const counts=new Map();
    for(const a of acts(chosen))counts.set(a.enemy,(counts.get(a.enemy)||0)+a.count);
    const buff=maps.buffs[c.mode]?.[c.round-1];
    const rows=[...counts].map(([id,count])=>row(id,count,buff))
      .sort((a,b)=>Number(b.leader)-Number(a.leader)||Number(b.observed)-Number(a.observed)||b.count-a.count);
    const info=source==='候选推演'?'仅预览 '+scene.groups.length+' 组中的一组':
      source==='屏幕匹配推演'?'按屏幕敌名匹配，数量为推演值':'按所选怪组推演，数量未经屏幕确认';
    const hint=[info,!board?'未确认地图路线':'',buff?'按回合修正攻血':'小怪为图鉴基础面板'].filter(Boolean).join(' · ');
    return {...wave,ready:rows.length>0,source,hint,rows,group:chosen.name,groupId:key(chosen),
      total:rows.reduce((sum,r)=>sum+r.count,0)};
  }

  function read(ctx,options={}){
    const {casts=10,seconds=30,candidates=[],core=false,shop=[],observed=[],group=''}=options;
    const cards=shop.map(({name,kind,price,slot})=>({name,kind,price,slot}));
    const waveState=JSON.stringify([ctx.map,ctx.mode,ctx.round,ctx.boss,ctx.enemies,observed,group]);
    const buyState=JSON.stringify([ctx.lineup,ctx.bonds,ctx.layers,ctx.strategy,ctx.target,ctx.round,ctx.goals,ctx.bans,
      ctx.mode,ctx.money,ctx.spend,ctx.level,ctx.capacity,ctx.owned,ctx.skip,ctx.marked,cards,casts]);
    const key=waveState+buyState+JSON.stringify([ctx.equipment,seconds,candidates,core]);
    if(key===previous)return projection;
    const c={...match.blank(),...ctx,db};
    c.bonds=ctx.bonds||match.bonds(c);
    const field=c.lineup.filter(u=>!u.bench);
    const active=Object.keys(c.bonds).filter(k=>c.bonds[k].active&&!blocked.get(c.mode)?.has(k));
    const stack=stackAdvice(c,field,active,clamp(casts,0,999));
    const strategy=strategyAdvice(c,field,active,stack,candidates);
    const signature=JSON.stringify([c.lineup,c.bonds,c.strategy,c.mode,c.boss,seconds,core]);
    if(signature!==bossKey){
      bossResult=bossAdvice(c,field,clamp(seconds,1,600),core);
      bossKey=signature;
    }
    if(buyState!==buyKey){
      buyResult=buying(c,field,stack,cards);
      buyKey=buyState;
    }
    if(waveState!==waveKey){
      waveResult=waveAdvice(c,observed,group);
      waveKey=waveState;
    }
    previous=key;
    return projection={strategy,stack,boss:bossResult,buy:buyResult,wave:waveResult};
  }
  return {read,load,loadMaps};
}
if(node)module.exports={create};
else root.Insight={create};
})(globalThis);
