/* Thorns: local squad search, board geometry and round accounting. */
(function(root){
'use strict';
const clamp=(n,min=0,max=99999)=>Math.max(min,Math.min(max,Math.trunc(+n||0)));
const vec={right:[1,0],down:[0,1],left:[-1,0],up:[0,-1]};
const arrows={right:'→',down:'↓',left:'←',up:'↑'};
const unit=name=>({name,elite:false,bench:false,equipment:[],facing:'right'});
const copy=u=>({...unit(u.name),...u,equipment:[...(u.equipment||[])]});
const isPlaced=u=>Number.isInteger(u.x)&&Number.isInteger(u.y)&&!u.bench;
const at=(u,n=1)=>{const [dx,dy]=vec[u.facing]||vec.right;return [u.x+dx*n,u.y+dy*n]};
const near=(a,b)=>isPlaced(a)&&isPlaced(b)&&Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))===1;
const price=u=>({温蒂:3,铸铁:2}[u.name]||0)*(u.elite?2:1)||1;
const roleLabel={damage:'输出',tank:'阻挡',support:'支援',stack:'叠层',economy:'经济'};
const cap=u=>u.name==='暴躁铁皮'?(u.elite?6:4):2;
const secondTier={精准:3,助力:3,坚守:3,不屈:3,聚合:3,奥术:3,绝技:5};
function catalog(db){
  const index=new Map(db.ops.map(o=>[o.name,o]));
  const pairs=new Map(Object.entries(db.pairs).flatMap(([k,gear])=>gear.map(n=>[n,k])));
  const core=db.pacts.filter(p=>p.bondType==='SEASON').map(p=>p.name);
  const deck=new Set(db.pacts.filter(p=>p.condition==='BOARD_AND_DECK').map(p=>p.name));
  const tags=u=>{
    const row=index.get(u.name);
    const ids=new Set([...(row?.coreCovenants||[]),...(row?.additionalCovenants||[])]);
    if(u.equipment?.includes('变形同构体'))for(const g of u.equipment)if(pairs.has(g))ids.add(pairs.get(g));
    return [...ids];
  };
  const roles=u=>db.roles[u.name]?.roles||[];
  const tier=u=>index.get(u.name)?.tier||1;
  const tally=list=>{
    const seen=Object.fromEntries(db.pacts.map(p=>[p.name,new Set()]));
    const elite=new Set();
    for(const u of list){
      if(u.elite&&!u.bench)elite.add(u.name);
      for(const k of tags(u))if(!u.bench||deck.has(k))seen[k]?.add(u.name);
    }
    return Object.fromEntries(db.pacts.map(p=>{
      const name=p.name, count=name==='绝技'?elite.size:seen[name].size;
      const n=count+(core.includes(name)&&seen['调和']?.size&&count?1:0);
      const active=name==='独行'?n===1:n>=p.activateCount;
      return [name,{name,n,count,active,need:p.activateCount,second:core.includes(name)?6:secondTier[name]}];
    }));
  };
  return {index,tags,tier,roles,tally,core};
}

// Bounded beam search. Every expansion keeps one distinct name and costs one slot.
function plan(ctx,opt={}){
  const {db}=ctx,c=catalog(db),list=ctx.lineup||[],ban=new Set(ctx.bans||[]);
  const goals=opt.goals||ctx.goals||[],max=opt.capacity||ctx.capacity||8;
  const existing=new Map(list.map(u=>[u.name,u]));
  const pinned=new Set(opt.fixed||[]);
  const base=[...pinned].filter(n=>!ban.has(n)&&c.index.has(n));
  if(base.length>max)return [];
  const gift={band_mech:'暴躁铁皮',band_pith:'Pith（优等生）'}[ctx.strategy];
  const names=db.pacts.map(x=>x.name),ix=n=>names.indexOf(n);
  const harmony=ix('调和'),solo=ix('独行'),skill=ix('绝技');
  const cores=new Set(c.core),target=new Set(goals),isCore=names.map(n=>cores.has(n));
  const req=db.pacts.map(x=>x.activateCount);
  const high=new Set(opt.high??goals.filter(n=>ctx.goalLevels?.[n]===2));
  const needs=names.map((n,i)=>target.has(n)&&high.has(n)?(cores.has(n)?6:secondTier[n]||req[i]):req[i]);
  const weights=names.map(n=>target.has(n)?145:ctx.incomplete?.includes(n)?1:9);
  const select=o=>!ban.has(o.name)&&(pinned.has(o.name)||o.name===gift||
    (o.inShopPool!==false&&!o.obtain&&(!o.diy||opt.diy||existing.has(o.name))));
  const pool=db.ops.filter(select).map(o=>{
    const u=copy(existing.get(o.name)||unit(o.name));
    u.bench=false;
    const roles=c.roles(u),ids=c.tags(u).map(ix);
    if(u.elite&&!ids.includes(skill))ids.push(skill);
    if(!u.elite&&ids.includes(skill))ids.splice(ids.indexOf(skill),1);
    let strength=(roles.includes('damage')?1.9:0)+(roles.includes('stack')?1.4:0)+o.tier*.45;
    if(existing.has(o.name))strength+=opt.repair?65:2;
    if(o.name===gift)strength+=9;
    return {u,ids,strength,roles};
  });
  const start={ids:[],counts:names.map(()=>0),traits:{},strength:0,score:0};
  function add(state,id){
    const ent=pool[id], counts=state.counts.slice(), traits={...state.traits};
    for(const i of ent.ids)counts[i]++;
    for(const k of ent.roles)traits[k]=(traits[k]||0)+1;
    const strength=state.strength+ent.strength;
    let score=strength;
    for(let i=0;i<counts.length;i++)if(counts[i]){
      const n=counts[i]+(isCore[i]&&counts[harmony]?1:0);
      if(i===solo&&n>1){score-=3;continue;}
      score+=weights[i]*(Math.min(n/needs[i],1)*.62+(n>=needs[i] ? .38 : 0));
      if(n>=req[i]+1)score+=.45;
    }
    for(const k in roleLabel)if(traits[k])score+=({tank:9,support:9,damage:8,stack:6,economy:2})[k];
    return {ids:[...state.ids,id],counts,traits,strength,score};
  }
  let initial=start;
  for(const name of base)initial=add(initial,pool.findIndex(o=>o.u.name===name));
  let beam=[initial];
  for(let i=initial.ids.length;i<max;i++){
    const next=[],seen=new Set();
    for(const state of beam){
      for(let j=0;j<pool.length;j++){
        if(state.ids.includes(j))continue;
        const key=[...state.ids,j].sort((a,b)=>a-b).join(',');
        if(seen.has(key))continue;
        seen.add(key);next.push(add(state,j));
      }
    }
    if(!next.length)break;
    next.sort((a,b)=>b.score-a.score);
    beam=next.slice(0,18);
  }
  const results=beam.map(b=>{
    const field=b.ids.map(i=>copy(pool[i].u)), changes=[];
    const bench=list.filter(u=>u.bench&&!ban.has(u.name)&&!field.some(o=>o.name===u.name)).map(copy);
    const lineup=[...field,...bench];
    if(target.has('绝技')){
      let gap=needs[skill]-field.filter(u=>u.elite).length;
      for(const u of field.filter(u=>!u.elite).sort((a,b)=>c.tier(a)-c.tier(b))){
        if(gap--<=0)break;
        u.elite=true;
      }
    }
    const transferBudget=clamp(opt.transfers,0,4);
    for(let i=0;i<transferBudget;i++){
      const counts=c.tally(lineup);
      const wish=goals.filter(n=>db.pairs[n]?.length&&counts[n]?.n<needs[ix(n)])
        .sort((a,b)=>(needs[ix(a)]-counts[a].n)-(needs[ix(b)]-counts[b].n));
      let found;
      for(const k of wish){
        const candidates=field.filter(u=>!c.tags(u).includes(k)).map(u=>{
          const req=['变形同构体',db.pairs[k].find(n=>u.equipment.includes(n))||db.pairs[k][0]];
          return {u,extra:req.filter(n=>!u.equipment.includes(n))};
        }).filter(p=>p.extra.length+p.u.equipment.length<=cap(p.u));
        found=candidates.sort((a,b)=>a.extra.length-b.extra.length||c.tier(a.u)-c.tier(b.u))[0];
        if(found){
          found.u.equipment.push(...found.extra);
          changes.push({name:found.u.name,tag:k,items:found.extra});break;
        }
      }
      if(!found)break;
    }
    const counts=c.tally(lineup),active=Object.values(counts).filter(p=>p.active);
    const missing=goals.filter(n=>!counts[n]?.active||counts[n].n<needs[ix(n)]);
    const keep=list.filter(u=>!u.bench&&field.some(v=>v.name===u.name)).length;
    return {lineup,changes,active,counts,missing,keep,score:b.score};
  });
  return results.sort((a,b)=>a.missing.length-b.missing.length||b.score-a.score).slice(0,4);
}
function stages(ctx,roster){
  const c=catalog(ctx.db);
  const rows=roster.filter(u=>!u.bench);
  const ordered=[],left=[...rows];
  const rank=u=>{
    const tally=c.tally([...ordered,u]);
    return (7-c.tier(u))*3 + (c.roles(u).includes('economy')?3:0)+
      Object.values(tally).reduce((s,p)=>s+(p.active?(ctx.goals.includes(p.name)?8:4):0),0);
  };
  while(left.length){left.sort((a,b)=>rank(b)-rank(a));ordered.push(left.shift())}
  return [['起步',1,3,4],['过渡',4,7,6],['成型',8,12,8],['决战',13,15,rows.length]]
    .map(([name,from,to,n])=>({name,from,to,lineup:ordered.slice(0,n).map(copy)
      .concat(to===15?roster.filter(u=>u.bench).map(copy):[])}));
}

function battle(data,prefs){
  const mode=data.modes[prefs.mode]||(Object.hasOwn(data.battles,prefs.mode)?prefs.mode:'mode_multi_normal');
  const sets=data.battles[mode];
  const round=clamp(prefs.round,1,Object.keys(sets).length), choices=sets[round];
  const board=data.boards.find(m=>m.id===prefs.map||m.name===prefs.map)||data.boards[0];
  const level=choices[0].level, boss=!!choices[0].bossId;
  const groups=boss?Object.values(data.endgame).flat().filter(g=>choices.some(r=>r.bossId===g.id))
    :(data.rounds[Number(level.startsWith('h')?level.slice(1):level)+(level.startsWith('h')?7:0)]||[])
    .filter(g=>!data.inactive[mode]?.includes(g.key));
  const group=groups.find(g=>(g.id||g.key)===prefs.group)||groups[0];
  const path=board.paths[choices.find(r=>r.bossId===group?.id)?.level||level]||[];
  const acts=group?.actions||group?.acts||[];
  const lanes=new Set(acts.map(a=>a.gate));
  const routes=path.filter(r=>boss||(r.kind===(group?.flying?'fly':'walk')&&
    r.lines.some(l=>lanes.has(l[0]?.[1]>2?'lower':'upper'))));
  return {mode,round,choices,board,boss,groups,group,acts,routes:routes.length?routes:path,
    limit:Object.keys(sets).length};
}
function footprint(ranges,u,facing=u.facing,skill=false){
  const state=ranges.units[u.name]?.[u.elite?'elite':'normal'];
  const tiles=ranges.ranges[(skill&&state?.skill)||state?.base]||[[0,0]];
  const [dx,dy]=vec[facing]||vec.right;
  return tiles.map(([x,y])=>[u.x+dx*x-dy*y,u.y+dy*x+dx*y]);
}
function spots(board){
  const out=[];
  board.cells.forEach((row,y)=>[...row].forEach((type,i)=>{
    if('GHT'.includes(type))out.push({x:i-2,y,type});
  }));
  return out;
}
const key=(x,y)=>x+','+y;
function cleanPositions(lineup,board,data){
  const taken=new Set();
  return lineup.map(u=>{
    if(u.x==null&&u.y==null)return u;
    const tile=board.cells[u.y]?.[u.x+2],pos=key(u.x,u.y);
    if(isPlaced(u)&&!taken.has(pos)&&['G','T','H'].includes(tile)&&
      (tile!=='H'||data.units[u.name]?.position!=='近战')){
      taken.add(pos);
      return u;
    }
    const next={...u};delete next.x;delete next.y;
    return next;
  });
}
function propose(ctx,data,scene,opt){
  const lineup=ctx.lineup.map(copy),c=catalog(ctx.db);
  const opened=spots(scene.board),heat=new Map(),occupied=new Set();
  const strength=(x,y)=>heat.get(key(x,y))||0;
  for(const route of scene.routes)for(const line of route.lines){
    const visited=new Set();
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[a,b]=line[i],steps=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)*3));
      for(let n=0;n<=steps;n++)visited.add(key(Math.floor(x+(a-x)*n/steps),Math.floor(y+(b-y)*n/steps)));
    }
    for(const p of visited)heat.set(p,(heat.get(p)||0)+(route.kind==='boss'?3:1));
  }
  const order=u=>c.roles(u).includes('tank')?0:c.roles(u).includes('damage')?1:2;
  const team=lineup.filter(u=>!u.bench);
  if(opt.reverse)team.reverse();
  const priority=u=>opt.first&&order(u)===1?-1:order(u);
  for(const u of team.sort((a,b)=>priority(a)-priority(b))){
    const profile=data.units[u.name]||{},block=order(u)===0,healer=profile.class==='医疗';
    let best=-Infinity,move;
    for(const {x,y,type} of opened){
      if(occupied.has(key(x,y))||(type==='H'&&profile.position==='近战'))continue;
      for(const facing in vec){
        const hits=footprint(data,{...u,x,y},facing);
        let score=hits.reduce((t,[a,b])=>t+(healer&&occupied.has(key(a,b))?10:strength(a,b)),0)*opt.reach;
        score+=(block?6*opt.tank:profile.position==='远程'?-1.3:1)*strength(x,y);
        if(block)score-=Math.abs(x-(opt.back?1:3))*(opt.back?2:.5);
        if(type==='H'&&profile.position==='远程')score+=1.5;
        if(facing==='right')score+=.15;
        if(score>best){best=score;move={x,y,facing}}
      }
    }
    if(move){Object.assign(u,move);occupied.add(key(u.x,u.y))}
    else{delete u.x;delete u.y}
  }
  // Re-evaluate directional buffs once all neighbours have a real cell.
  const tally=c.tally(lineup);
  const offset={空弦:1,青枳:-1,佩佩:-1,旅骨:1,阿米娅:1,华法琳:1,凛御银灰:1,渡桥:1,帕拉斯:1};
  for(const u of lineup.filter(t=>isPlaced(t)&&offset[t.name])){
    let best=0;
    for(const facing in vec){
      const [x,y]=at({...u,facing},offset[u.name]);
      const target=lineup.find(v=>isPlaced(v)&&v.x===x&&v.y===y);
      if(!target)continue;
      const tags=c.tags(target),active=tags.filter(k=>tally[k]?.active&&!noLayers.has(k));
      if(!active.length)continue;
      if(u.name==='凛御银灰'&&!tags.some(k=>k==='谢拉格'||k==='灵巧'))continue;
      let value=active.length+active.filter(n=>ctx.goals?.includes(n)).length;
      if(u.name==='旅骨')value*=price(target);
      if((u.name==='阿米娅'||u.name==='凛御银灰')&&combat[target.name])value+=3;
      if(value>best){best=value;u.facing=facing}
    }
  }
  return lineup;
}

// Local pressure model. Evaluate the displayed wave only. Time is sampled every
// 250 ms and attacks are averaged. A blocked enemy keeps its slot until one dies.
const traitLabels={invisible:'隐匿',minBlock:'阻挡门槛',blockCost:'占用多个阻挡位',regen:'再生',refraction:'折射',unblockedTaken:'未阻挡时减伤'};
function pressure(ctx,data,scene,options={}){
  const c=catalog(ctx.db),lineup=cleanPositions(ctx.lineup,scene.board,data),team=lineup.filter(isPlaced);
  const tally=c.tally(lineup.filter(u=>u.bench||isPlaced(u)));
  const scale=(key,base=100)=>clamp(options[key]??base,1,500)/100;
  const wave=data.buffs[scene.mode]?.[scene.round-1]||[1,1,0,1];
  const steps=.25,profile=scene.board,crew=[],tokens=[],unknown=[];
  const ratio=scale('power'),hpFactor=wave[1]*scale('health'),enemyAttack=wave[0]*scale('hostile');
  const limits=clamp(options.budget??99,0,999),income=clamp(options.recovery??1,1,10);
  const layers=k=>(+ctx.layers?.[k]?.permanent||0)+(+ctx.layers?.[k]?.temporary||0);
  const safe=(v,d=0)=>Number.isFinite(v)?v:d;
  let totalCost=0;
  for(const u of team){
    const op=c.index.get(u.name),meta=data.units[u.name];
    if(!op||!meta)continue;
    const stat=op[u.elite?'eliteStats':'normalStats']||{};
    const card=op[u.elite?'eliteSkill':'normalSkill']||{};
    const cost=meta.cost?.[u.elite?1:0];
    if(cost==null)unknown.push(u.name);
    totalCost+=cost||0;
    const ready=options.costs?Math.max(0,(totalCost-limits)/income):0;
    const ground=profile.cells[u.y]?.[u.x+2]!=='H';
    const cells=(skill)=>new Set(footprint(data,u,u.facing,skill).map(([x,y])=>key(x,y)));
    const tags=c.tags(u),active=n=>tally[n]?.active&&tags.includes(n);
    const eq=(u.equipment||[]).map(n=>data.equipment[n]||{});
    const gear=k=>eq.reduce((s,v)=>s+(+v[k]||0),0);
    const duty=card.duration>0?card.duration/(card.duration+Math.max(0,card.spCost||0)):.2;
    const skillDps=stat.skillFactor||1;
    let atk=1+gear('atk'),hp=1+gear('hp'),def=1+gear('def'),aspd=gear('aspd'),amp=1;
    if(tally.坚守?.active)hp+=.25+.012*layers('坚守');
    if(tally.助力?.active)def+=.15+.012*layers('助力');
    if(active('炎'))atk+=.23+.009*layers('炎');
    if(active('莱塔尼亚'))atk+=.3+.01*layers('莱塔尼亚');
    if(active('精准'))atk+=.1+.012*layers('精准');
    if(active('阿戈尔'))hp+=.35+.01*layers('阿戈尔');
    if(active('乌萨斯')){atk+=.35+.0075*layers('乌萨斯');hp+=.10+.003*layers('乌萨斯')}
    if(active('叙拉古'))aspd+=25+.8*layers('叙拉古');
    if(active('维多利亚')&&eq.length)amp*=1.25+.008*layers('维多利亚');
    if(active('谢拉格'))amp*=1.25;
    if(active('独行')){atk+=.6;hp+=.6}
    if(u.elite&&tally.绝技?.active)atk+=.3;
    if(tally.灵巧?.active&&team.some(v=>c.tags(v).includes('灵巧')&&(v===u||(Math.abs(v.x-u.x)+Math.abs(v.y-u.y)===1))))aspd+=10+layers('灵巧');
    if(tally.协防干员?.active&&tags.includes('协防干员'))amp*=u.elite?1.4:1.2;
    const tank=stat.hp*(hp+safe(stat.skillHp)*duty),hit=stat.atk*atk;
    const rate=Math.max(.2,(stat.aspd+aspd||100)/100)/Math.max(.1,stat.interval||1);
    const healer=op.profession==='医疗'&&op.subProfession!=='咒愈师';
    const magic=['辅助','术师'].includes(op.profession)||op.subProfession==='咒愈师';
    const block=ground?Math.max(0,(stat.block??meta.block)+(u.equipment?.includes('乌萨斯呼吸器')?1:0)):0;
    crew.push({name:u.name,x:u.x,y:u.y,ready,cost,block,free:block,hp:tank,max:tank,def:stat.def*(def+safe(stat.skillDef)*duty),
      res:stat.res||0,base:cells(false),skill:cells(true),duty,hit,rate,amp:amp*ratio,aims:clamp(stat.skillTargets||1,1,8),
      canFly:op.position==='远程'||['领主','教官','剑豪'].includes(op.subProfession),magic,healer,
      skillType:stat.skillDamage,bonus:skillDps,art:gear('extraArts'),trueHit:gear('extraTrue'),
      regen:gear('regenFlat'),heals:op.subProfession==='咒愈师',dealt:0,blocked:0});
  }
  const taken=new Set(crew.map(t=>key(t.x,t.y)));
  for(const u of team){
    const summons=data.summons.filter(a=>a.owners.includes(u.name));
    if(!summons.length)continue;
    tokens.push(...summons.map(a=>a.name));
    if(!options.tokens)continue;
    const t=summons.find(a=>a.baseBlock>0||a.dynamicBlock);
    if(!t)continue;
    const pref=options.summons?.[t.name]||{};
    const block=t.dynamicBlock?clamp(pref.block,0,9):t.baseBlock;
    if(!block||pref.dir==='off')continue;
    const parent=crew.find(v=>v.x===u.x&&v.y===u.y);
    if(!parent)continue;
    const sides=Object.hasOwn(vec,pref.dir)?[pref.dir]:[u.facing||'right','right','left','up','down'];
    for(const dir of sides){
      const [x,y]=at({...u,facing:dir});
      if(!['G','T'].includes(profile.cells[y]?.[x+2])||taken.has(key(x,y)))continue;
      taken.add(key(x,y));
      crew.push({token:true,name:t.name,owner:u.name,x,y,ready:parent.ready,block,free:block,
        hp:t.hp,max:t.hp,def:t.defense,res:t.resistance,blocked:0,dealt:0});
      break;
    }
  }
  const schedule=[],cache={};
  function lane(gate,kind){
    const id=gate+kind;
    if(cache[id])return cache[id];
    const from=gate==='upper'?0:3;
    const candidates=scene.routes.filter(r=>r.kind===kind).flatMap(r=>r.lines);
    let pts=candidates.find(l=>Math.floor(l[0][1])===from);
    if(!pts&&kind==='boss')pts=candidates[0];
    if(!pts)pts=profile.routes.find(r=>r.spawn[1]===from).cells.map(([x,y])=>[x+.5,y+.5]);
    const segments=[];let length=0;
    for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[a,b]=pts[i],d=Math.hypot(a-x,b-y);
      if(d>0){segments.push({x,y,dx:(a-x)/d,dy:(b-y)/d,begin:length,end:length+d});length+=d}
    }
    return cache[id]={segments,length};
  }
  for(const action of scene.acts){
    const e=data.enemies[action.enemy],tr={...e.traits};
    for(const k of options.mutedTraits||[])delete tr[k];
    const route=lane(action.gate,e.rank==='BOSS'?'boss':e.flying?'fly':'walk');
    for(let j=0;j<action.count;j++)schedule.push({
      start:(action.pre||0)+j*(action.interval||0),gate:action.gate,route,hp:e.hp*hpFactor,top:e.hp*hpFactor,
      speed:Math.max(.1,e.speed*wave[3]),tr,def:e.def,res:e.res+(tr.refraction||0),fly:e.flying,points:e.lifePoints||1,
      demand:tr.blockCost||1,range:e.range,atk:e.atk*enemyAttack,rate:(1+wave[2]/100)/(e.interval||1),magic:e.arts,
      progress:0,segment:0,stop:null,finished:false
    });
  }
  schedule.sort((a,b)=>a.start-b.start);
  const totalHp=schedule.reduce((n,e)=>n+e.hp,0),last=schedule.at(-1)?.start||0;
  const duration=Math.min(240,last+90);
  const field=[],gates={upper:0,lower:0};
  let pos=0,leaks=0,kills=0,points=0,peak=0,held=0,remaining=0;
  const impact=(hit,magic,e)=>magic?hit*Math.max(.05,1-e.res/100):Math.max(hit*.05,hit-e.def);
  function finish(e,escaped){
    if(e.stop)e.stop.free+=e.demand;
    e.finished=true;
    if(escaped){leaks++;points+=e.points;remaining+=e.hp;gates[e.gate]++}
    else kills++;
  }
  for(let now=0;now<=duration;now+=steps){
    while(pos<schedule.length&&schedule[pos].start<=now)field.push(schedule[pos++]);
    if(!field.length&&pos===schedule.length)break;
    const able=crew.filter(u=>u.ready<=now&&u.hp>0);
    peak=Math.max(peak,field.length);
    for(const e of field){
      if(e.stop?.hp<=0)e.stop=null;
      if(!e.stop){
        e.progress+=steps*e.speed;
        if(e.progress>=e.route.length){finish(e,true);continue}
        while(e.route.segments[e.segment].end<=e.progress)e.segment++;
        const p=e.route.segments[e.segment];
        e.x=p.x+(e.progress-p.begin)*p.dx;
        e.y=p.y+(e.progress-p.begin)*p.dy;
        e.cell=key(Math.floor(e.x),Math.floor(e.y));
        if(!e.fly){
          const tank=able.find(u=>u.free>=e.demand&&u.block>=(e.tr.minBlock||1)&&u.x===Math.floor(e.x)&&u.y===Math.floor(e.y));
          if(tank){e.stop=tank;tank.free-=e.demand;tank.blocked++;held++}
        }
      }
      const target=e.stop||(e.range>0&&able.findLast(u=>Math.hypot(u.x+.5-e.x,u.y+.5-e.y)<=e.range));
      if(target)target.hp-=impact(e.atk,e.magic,target)*e.rate*steps*(tally.协防干员?.active ? .8 : 1);
      if(e.tr.regen)e.hp=Math.min(e.top,e.hp+e.tr.regen*steps);
    }
    field.sort((a,b)=>a.route.length-a.progress-(b.route.length-b.progress));
    for(const u of able){
      if(u.token||u.hp<=0)continue;
      u.hp=Math.min(u.max,u.hp+steps*u.regen);
      if(u.healer||u.heals){
        const patient=able.filter(t=>t.hp>0&&t.hp<t.max&&u.base.has(key(t.x,t.y))).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
        if(patient)patient.hp=Math.min(patient.max,patient.hp+u.hit*u.rate*steps*(u.heals ? .5 : 1));
        if(u.healer)continue;
      }
      let primary=true,slots=u.aims;
      for(const e of field){
        if(e.finished||(e.fly&&!u.canFly)||(e.tr.invisible&&!e.stop))continue;
        const near=e.stop===u,base=near||u.base.has(e.cell),skill=near||u.skill.has(e.cell);
        if(!base&&!skill)continue;
        let damage=0;
        if(primary&&base)damage+=impact(u.hit,u.magic,e)*(1-u.duty);
        if(skill&&slots>0){
          const special=u.skillType==='true'?u.hit:impact(u.hit,u.skillType==='arts'||u.magic,e);
          damage+=special*u.duty*u.bonus;
          slots--;
        }
        if(primary)damage+=u.hit*(u.art*Math.max(.05,1-e.res/100)+u.trueHit);
        damage*=steps*u.rate*u.amp*(e.stop?1:e.tr.unblockedTaken??1);
        u.dealt+=Math.min(damage,e.hp);e.hp-=damage;
        if(e.hp<=0)finish(e,false);
        primary=false;
        if(!slots)break;
      }
    }
    for(let i=field.length-1;i>=0;i--)if(field[i].finished)field.splice(i,1);
  }
  const extra=field.reduce((a,b)=>a+b.hp,0);
  const wounded=crew.filter(u=>u.hp<=0&&!u.token).length;
  const unresolved=schedule.length-leaks-kills;
  const residual=(remaining+extra)/Math.max(1,totalHp);
  const loss=leaks*100+unresolved*60+wounded*4+residual*12+points*2;
  return {leaks,kills,unresolved,gates,loss,points,totalCost,totalHp,peak,held,wounded,crew,unknown,tokens,
    count:schedule.length,block:crew.reduce((s,t)=>s+t.block,0),damage:crew.reduce((s,t)=>s+t.dealt,0)};
}

function compare(ctx,data,scene,opt={}){
  ctx={...ctx,lineup:cleanPositions(ctx.lineup,scene.board,data)};
  const current=pressure(ctx,data,scene,opt);
  const full=ctx.lineup.every(u=>u.bench||isPlaced(u));
  const profile={tank:clamp(opt.tank??100,0,300)/100,reach:clamp(opt.reach??100,0,300)/100};
  const tests=[
    profile,
    {...profile,tank:profile.tank*1.5,first:true},
    {...profile,reach:profile.reach*1.5,back:true},
    {...profile,reverse:true}
  ];
  let best;
  for(const set of tests){
    const lineup=propose(ctx,data,scene,set),result=pressure({...ctx,lineup},data,scene,opt);
    const moves=lineup.reduce((n,t,i)=>{
      const old=ctx.lineup[i];
      return n+(!t.bench&&(old.x!==t.x||old.y!==t.y||old.facing!==t.facing)?1:0);
    },0);
    const rank=result.loss+moves*clamp(opt.moving??1,0,10);
    if(!best||rank<best.rank)best={lineup,result,rank,moves};
  }
  if(full&&current.loss<=best.rank)best={lineup:ctx.lineup.map(copy),result:current,rank:current.loss,moves:0};
  return {current,...best};
}
function recommend(ctx,data,scene,options){return compare(ctx,data,scene,options).lineup}

// Values below are the normal-state trait numbers. Elite variants double unless noted.
// Event counts are entered by the player. A "cap" is a per-round bound, not a prediction.
const flat={
  折光:['莱塔尼亚 精准',3],引星棘刺:['伊比利亚 迅捷',16],慕斯:['维多利亚',3],
  'Miss.Christine':['维多利亚 奥术',3],迷迭香:['精准 助力',10],W:['迅捷',12],
  隐德来希:['',12],深靛:['伊比利亚',3],卡达:['奥术 灵巧',1],蛇屠箱:['坚守',4],
  复奏:['莱塔尼亚 叙拉古',3],寒檀:['远见',3]
};
const combat={
  黑键:['范围击倒','莱塔尼亚',1,14],纯烬艾雅法拉:['范围击倒','莱塔尼亚 聚合',2,20],
  赫拉格:['部署','乌萨斯 突袭',4,12],余:['元素爆发','',1,8],烛煌:['元素爆发','炎 维多利亚',1,12],
  艾丝黛尔:['开技','萨尔贡',3,3],泡泡:['开技','萨尔贡 坚守',5,5],森蚺:['部署','萨尔贡 不屈',6,12],
  初雪:['冻结','谢拉格',1,16],圣聆初雪:['冻结','谢拉格',1,24],幽灵鲨:['部署','阿戈尔',1,1],
  斯卡蒂:['部署','阿戈尔',4,8],浊心斯卡蒂:['范围部署','阿戈尔',2,20],砾:['部署','卡西米尔 不屈',2,12],
  野鬃:['部署','卡西米尔',1,2],瑕光:['部署','',3,9],伺夜:['击倒','叙拉古 精准',2,8],
  荒芜拉普兰德:['击倒','叙拉古',2,20],妮芙:['恐惧','迅捷',4,20],霍尔海雅:['开技','',4,8],
  云迹:['开技','',3,6],遥:['范围击倒','聚合 奇迹',1,12],史尔特尔:['部署','突袭 不屈',4,16],
  锏:['部署','',8,24],赫德雷:['部署','突袭',4,16],风丸:['退场或替换','不屈',2,10],
  鸿雪:['开技','萨尔贡 精准',4,16],陨星:['开技','迅捷 灵巧',1,2],地灵:['范围击倒','莱塔尼亚',2,4],
  安哲拉:['击倒','阿戈尔 助力',3,9]
};
const gains={
  黍:{炎:8,远见:4},雪猎:{谢拉格:4,精准:4},忍冬:6,角峰:{谢拉格:1},哈洛德:4,
  逻各斯:{奥术:10,远见:5},灰喉:{精准:2},摆渡人:{坚守:1,不屈:1},锡人:{投资人:4},
  锏:8,霜叶:{灵巧:2},矩:{炎:1},拜松:{炎:2,坚守:2},仇白:{炎:6,灵巧:6},拉普兰德:{叙拉古:3},截云:{炎:1}
};
const noLayers=new Set(['独行','协防干员','调和','绝技']);
function settle(ctx,opt={}){
  const c=catalog(ctx.db),all=ctx.lineup,field=all.filter(u=>!u.bench),bench=all.filter(u=>u.bench);
  const tally=c.tally(all),active=Object.values(tally).filter(p=>p.active&&!noLayers.has(p.name)).map(p=>p.name);
  const base=ctx.layers||{},rows=[],inputs=[],layers={},notes=[];
  for(const p of ctx.db.pacts){
    const old=base[p.name]||{};
    layers[p.name]={permanent:clamp(old.permanent),temporary:clamp(old.temporary)};
  }
  const total=p=>layers[p].permanent+layers[p].temporary;
  const idx=u=>all.indexOf(u);
  const neighbor=(u,step=1)=>{
    if(!isPlaced(u))return;
    const [x,y]=at(u,step);
    return field.find(t=>t.x===x&&t.y===y);
  };
  function input(id,label,value,max=999){
    if(!inputs.some(i=>i.id===id))inputs.push({id,label,value,max});
    return clamp(opt.inputs?.[id]??value,0,max);
  }
  const event=(u,k,n=0,m=999)=>input(idx(u)+'-'+k,
    u.name+(all.filter(v=>v.name===u.name).length>1?' #'+(idx(u)+1):'')+' · '+k,n,m);
  const scale=u=>u.elite?2:1;
  const sales=u=>event(u,'售价',price(u),99);
  const names=(u,s)=>s?s.split(' '):c.tags(u);
  const startCount=total('投资人');
  const investor=tally.投资人.active?(startCount>=100?3:2):1;
  const phases=['休整开始','获得与刷新','休整结束','战斗开始','战斗中','战斗结束'];
  const add=(u,to,amount,why,phase,{temporary=false,free=false,limit=0,times=1}={})=>{
    for(const k of to){
      if(!layers[k]||noLayers.has(k)||(!free&&!active.includes(k)))continue;
      const gain=Math.min(limit||Infinity,amount*times);
      if(!gain)continue;
      layers[k][temporary?'temporary':'permanent']+=gain;
      rows.push({phase:phases[phase],name:u.name,tag:k,amount:gain,why,temporary,limit,times});
    }
  };
  const own=(u,other,amt,why,phase)=>{if(other)add(u,c.tags(other),amt,why+' · '+other.name,phase)};
  const inCombat=(u,to,per,limit,why,count,source=u)=>{
    let pct=100,extra=0,amiya=0;
    for(const a of field){
      if(a.name==='Mon3tr'&&near(a,u))pct+=30*scale(a);
      if(a.name==='凛御银灰'&&(a===u||neighbor(a)===u)&&c.tags(u).some(k=>['谢拉格','灵巧'].includes(k)))pct+=75*scale(a);
      if(a.name==='薇薇安娜'&&a!==u&&c.tags(u).some(k=>c.tags(a).includes(k)))extra+=7*scale(a);
      if(a.name==='阿米娅'&&neighbor(a)===u)amiya+=scale(a);
    }
    if(ctx.strategy==='band_limit'&&opt.strategyTarget===idx(u))extra+=ctx.round;
    const scaled=limit*pct/100;
    const rounded=opt.rounding==='floor'?Math.floor(scaled):opt.rounding==='round'?Math.round(scaled):Math.ceil(scaled);
    const max=rounded+extra;
    const fullStep=opt.whole||((u.name==='陨星'||why==='华法琳 · 开技')&&rounded<=scaled);
    const reachable=fullStep?max-max%per:max;
    const times=opt.full?Math.ceil(reachable/per):Math.min(count,Math.ceil(reachable/per));
    add(source,to,per,why+' × '+times,4,{limit:reachable,times});
    if(amiya)add(u,to,amiya,'阿米娅额外提升',4,{times});
  };
  for(const u of field){
    const n=u.name,m=scale(u);
    if(['折桠','乌啾'].includes(n)){
      const converted=Math.min(layers.乌萨斯.temporary,m*(n==='折桠'?2:tally.乌萨斯.count));
      layers.乌萨斯.temporary-=converted;
      add(u,['乌萨斯'],converted,'临时转固定',0,{free:true});
    }
    if(n==='寒檀')add(u,['远见'],3*m,'进入休整',0);
    if(n==='空弦'||n==='青枳'){
      for(const t of [u,neighbor(u,n==='空弦'?1:-1)])own(u,t,3*m,'进入休整',0);
    }
  }
  for(const u of all){
    const n=u.name,m=scale(u);
    if(gains[n]){
      const qty=event(u,'本轮获得',0,30)*investor;
      const values=typeof gains[n]==='number'?Object.fromEntries(c.tags(u).map(k=>[k,gains[n]])):gains[n];
      for(const [tag,value] of Object.entries(values)){
        let sum=qty*m*value;
        if(n==='矩'||n==='截云')sum*=input('terminal','调度中心等级',4,6);
        if(n==='角峰'){
          const prev=event(u,'此前触发',0,8);
          sum=Array.from({length:qty},(_,i)=>Math.min(prev+i+1,8)).reduce((s,v)=>s+v,0);
        }
        add(u,[tag],sum,'获得 × '+qty,1,{free:true});
      }
    }
    if(n==='复奏'&&input('refresh','主动刷新',0))add(u,names(u,flat[n][0]),3*m,'首次刷新',1);
    for(const e of u.equipment||[])if(e==='随身身份牌')
      add(u,c.tags(u),3*m,e,1,{free:true,times:event(u,'使用身份牌',0,1)});
  }
  for(const u of all){
    const n=u.name,m=scale(u);
    if(u.bench&&!(n==='镜匠'&&u.elite))continue;
    if(flat[n]&&n!=='复奏')add(u,names(u,flat[n][0]),flat[n][1]*m,'休整结束',2);
    const pre=(to,count,amount,why,limit=0)=>add(u,to,m*amount,why+' × '+count,2,{times:count,limit:m*limit});
    if(['渡桥','帕拉斯','旅骨'].includes(n)){
      for(const t of [u,neighbor(u)])if(t)own(u,t,(n==='旅骨'?sales(t):n==='帕拉斯'?9:2)*m,'休整结束',2);
    }
    if(n==='棘刺')pre(['伊比利亚','奥术'],field.reduce((s,t)=>s+sales(t),0),1,'全场售价',16);
    if(['可露希尔','风絮','夕'].includes(n))pre(names(u,{'可露希尔':'投资人','风絮':'炎 聚合','夕':'炎 奥术'}[n]),input('new','本轮获得干员数',0),2,'获得干员',n==='夕'?24:16);
    if(n==='安洁莉娜'){
      const r=input('refresh','主动刷新',0);
      pre(['叙拉古'],r,2,'刷新',8);pre(['奇迹'],r,1,'刷新',4);
    }
    if(n==='溯光星源')pre(['奥术'],Math.floor(input('spent','消耗资金',0)/3),2,'每 3 资金',18);
    if(n==='涤火杰西卡')pre(['维多利亚','坚守'],field.filter(t=>t.equipment?.length).length,2,'已装备');
    if(n==='维娜·维多利亚')pre(['维多利亚','奇迹'],new Set(field.filter(t=>c.tags(t).includes('维多利亚')).map(c.tier)).size,2,'不同等阶');
    if(n==='罗比菈塔')pre(['坚守','助力'],isPlaced(u)?field.filter(t=>t.y===u.y).length:1,2,'同一行');
    if(n==='魔王'||n==='镜匠')pre(active.filter(k=>c.core.includes(k)===(n==='魔王')),1,n==='魔王'?10:1/m,'激活盟约');
    if(n==='淬羽赫默')for(const t of bench)own(u,t,m,'整备区',2);
    if(n==='焰尾'){pre(['卡西米尔'],bench.length,2,'整备区');pre(['迅捷'],bench.length,1,'整备区')}
    for(const e of u.equipment||[])if(e==='卫戍推荐信')add(u,c.tags(u),m,e,2);
  }
  for(const u of all)if(['夏栎','星源'].includes(u.name)&&active.length){
    const k=active.reduce((a,b)=>total(a)>=total(b)?a:b);
    add(u,[k],scale(u)*(u.name==='星源'?2:1),'当前最高层数',2);
  }
  const target=all[opt.strategyTarget];
  if(target&&ctx.strategy==='band_jenga'&&ctx.round>=4)own({name:'策略'},target,9,'指定干员',2);
  if(target&&ctx.strategy==='band_sell')add({name:'策略'},active,c.tier(target),'出售',2);
  if(ctx.strategy==='band_takecare'){
    const level=input('terminal','调度中心等级',4,6);
    for(const tier of new Set(field.map(c.tier))){
      const list=field.filter(t=>c.tier(t)===tier);
      const t=list[Math.max(0,input('pick'+tier,tier+' 阶抽中序号',1,list.length)-1)];
      own({name:'策略'},t,1+(level>=3)+(level>=5),'随机目标估算',3);
    }
  }
  for(const u of field)if(u.name==='烈夏')add(u,['乌萨斯'],4*scale(u),'开战',3,{temporary:true});
  if(active.includes('乌萨斯')){
    const tall=field.find(u=>u.name==='塔露拉');
    add({name:'乌萨斯'},['乌萨斯'],2+(tall?scale(tall)*2:0)+(tally.乌萨斯.n>=6?2:0),
      '乌萨斯击倒',4,{temporary:true,times:input('ursus','乌萨斯击倒总数',0)});
  }
  for(const u of field){
    const n=u.name,m=scale(u);
    if(combat[n]){
      const [why,tags,per,limit]=combat[n];
      const sources=n==='荒芜拉普兰德'&&u.elite?field.filter(t=>c.tags(t).includes('叙拉古')):[u];
      for(const t of sources)inCombat(t,names(u,tags),per*m,limit*m,why,event(t,why,why==='部署'?1:0));
    }
    if(n==='冻河')for(const [k,max] of [['乌萨斯',16],['迅捷',8]])
      inCombat(u,[k],m,max*m,'范围击倒',event(u,'范围击倒'));
    if(n==='佩佩'||n==='耀骑士临光'){
      const st=n==='佩佩',why=st?'沉睡或眩晕':'被击倒召唤';
      const other=st?neighbor(u,-1):bench.slice().reverse().find(t=>c.tags(t).some(k=>['卡西米尔','突袭'].includes(k)));
      for(const t of [u,other])if(t)inCombat(u,c.tags(t),m*(st?1:6),m*(st?9:12),why+' · '+t.name,event(u,why));
    }
    if(n==='华法琳'&&neighbor(u)){
      const t=neighbor(u);inCombat(t,c.tags(t),m,7*m,'华法琳 · 开技',event(t,'开技'));
    }
    for(const e of u.equipment||[])if(e==='多功能补剂')
      add(u,c.tags(u),m,e,4,{limit:12*m,temporary:true,times:opt.full?12:event(u,'造成伤害')});
    if(ctx.strategy==='band_clementia'&&c.tags(u).includes('阿戈尔'))
      add(u,['阿戈尔'],c.tier(u),'策略 · 被击倒',4,{times:event(u,'被击倒')});
  }
  for(const u of field)if(['流明','夜莺'].includes(u.name))
    add(u,u.name==='流明'?['伊比利亚','聚合']:c.tags(u),scale(u),'战斗后存活',5,{times:input('alive','存活干员',field.length,field.length)});
  if(field.some(u=>!isPlaced(u)))notes.push('未落位干员仍计入激活，方向效果需摆放后计算。');
  if(ctx.strategy==='band_takecare'||field.some(u=>['夏栎','星源'].includes(u.name)))notes.push('随机与并列目标按顺序估算。');
  if(field.some(u=>['阿米娅','薇薇安娜','凛御银灰','Mon3tr'].includes(u.name)))notes.push('上限按百分比相加并取整，再加固定值。额外提升按有效触发次数估算。');
  return {layers,rows,inputs,notes,tally,active,phases};
}

const esc=x=>String(x??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const img=name=>'<img loading="lazy" draggable="false" alt="" src="/assets/operators/'+encodeURIComponent(name)+'.webp">';
const opts=(arr,value)=>arr.map(([id,name])=>`<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(name)}</option>`).join('');
const btn=(text,action,id='',cls='',title='')=>`<button type="button" class="tp-btn ${cls}" data-a="${action}" data-id="${esc(id)}" title="${esc(title)}">${text}</button>`;
const select=(id,items,current)=>`<select data-k="${id}">${opts(items,current)}</select>`;
const pill=(name,active=true)=>`<span class="tp-tag ${active?'tp-on':''}">${esc(name)}</span>`;
const tip=t=>`<p class="tp-note">${t}</p>`;
const section=(title,actions,body)=>`<section class="tp-card"><div class="tp-head"><strong>${title}</strong><div class="tp-line">${actions}</div></div>${body}</section>`;
const line=body=>'<div class="tp-line">'+body+'</div>';
const toggle=(list,n)=>list.includes(n)?list.filter(q=>q!==n):[...list,n];
const portrait=(u,action='',id='',cls='')=>btn(img(u.name)+'<span>'+esc(u.name)+(u.elite?' ★':'')+'</span>',action,id,'tp-face '+cls,u.name+' '+(u.equipment||[]).join(' · '));
const quick=(input,box,db,render)=>{
  const q=input.value.trim().toLowerCase();
  const hits=db.ops.filter(o=>o.name.toLowerCase().includes(q)||db.initials?.[o.name]?.toLowerCase().includes(q));
  box.innerHTML=hits.slice(0,32).map(render).join('')||tip('没有匹配的干员');
};
const preferences={fixed:[],diy:false,transfers:0,repair:true};
function nextGoal(ctx,name){
  const active=ctx.goals.includes(name);
  const promote=active&&ctx.goalLevels?.[name]!==2&&
    (catalog(ctx.db).core.includes(name)||secondTier[name]);
  const goals=promote?[...ctx.goals]:toggle(ctx.goals,name);
  const goalLevels=Object.fromEntries(goals.map(n=>[n,n===name?(promote?2:1):ctx.goalLevels?.[n]===2?2:1]));
  return {goals,goalLevels};
}
function planning(el,ctx){
  const {db}=ctx,c=catalog(db),p=preferences;
  const support=(ctx.support||[]).filter(u=>c.index.has(u.name)).map(copy);
  let candidate=0,results=[],showBan=false,optsOpen=false,term='';
  const update=patch=>ctx.apply(patch);
  const alert=s=>ctx.toast?.(s);
  const recalc=()=>{results=plan(ctx,p);candidate=0};
  const stamp=JSON.stringify([ctx.started,ctx.name]);
  p.fixed=p.stamp===stamp?p.fixed.filter(n=>!ctx.bans.includes(n)):[];
  p.stamp=stamp;
  function draw(){
    const entry=results[candidate];
    const goals=db.pacts.map(k=>{
      const n=k.name, active=ctx.goals.includes(n);
      const stage2=c.core.includes(n)?6:secondTier[n];
      const high=active&&stage2&&ctx.goalLevels?.[n]===2;
      return btn(esc(n)+' <small>'+(high?stage2:k.activateCount)+'</small>'+(ctx.incomplete.includes(n)?' · 缺':''),
        'goal',n,(active?'tp-picked ':'')+(high?'tp-high':''),stage2?'依次切换Ⅰ档、Ⅱ档、取消':'切换目标');
    });
    const controls=section('目标盟约',btn('重置','clearGoals')+select('capacity',[[8,'8 人'],[9,'9 人']],ctx.capacity),
      line(goals.slice(0,10).join(''))+'<div class="tp-space"></div>'+line(goals.slice(10).join(''))+
      tip('数字为激活人数。再次点击可切换更高人数档，标「缺」的盟约仍可规划。')+
      line(`<label>转职预算 ${select('transfers',[0,1,2,3,4].map(i=>[i,i+' 次']),p.transfers)}</label>
        <label><input data-k="diy" type="checkbox" ${p.diy?'checked':''}> 含自选候选</label>
        <label><input data-k="repair" type="checkbox" ${p.repair?'checked':''}> 优先保留当前成员</label>`));
    const list=section('固定与禁用',btn('固定场上','pin')+btn('清除固定','clear'),
      line(p.fixed.map(n=>btn(esc(n)+' ×','fixed',n,'tp-picked')).join('')||tip('未固定干员'))+
      line(ctx.bans.map(n=>btn(esc(n)+' ×','ban',n,'tp-danger')).join('')||tip('没有禁用干员'))+
      line(btn(optsOpen?'收起名单':'选择固定 / 禁用','showList'))+
      (optsOpen?`<div class="tp-search">${line(btn('固定','filter','fixed',showBan?'':'tp-picked')+btn('禁用','filter','ban',showBan?'tp-picked':'')+
        '<input data-find value="'+esc(term)+'" placeholder="姓名 / 拼音首字母">')}<div class="tp-pick" data-pick></div></div>`:''));
    const available=db.ops.filter(o=>!support.some(u=>u.name===o.name));
    const extras=section('挂件',pill(support.length+' / 26',false),
      line(select('addSupport',[['','＋ 选择任意干员'],...available.map(o=>[o.name,o.name])],''))+
      tip('挂件会随阵容保存，不占上阵名额。移至整备区后，符合条件的盟约会计入该干员。')+
      support.map((u,i)=>'<div class="tp-support">'+
        line('<b>'+esc(u.name)+'</b>'+btn(u.elite?'精锐':'普通','supportElite',i,u.elite?'tp-picked':'')+
        btn('移至整备区','supportBench',i)+btn('移除','supportRemove',i,'tp-danger'))+
        '<div class="tp-equips">'+Array.from({length:cap(u)},(_,j)=>select('supportGear-'+i+'-'+j,
          [['','装备 '+(j+1)],...db.gear.map(g=>[g.name,g.name])],u.equipment[j]||'')).join('')+'</div></div>').join(''));
    let headline=btn('重新规划','again','','tp-primary');
    let body=tip('固定人数超过上阵容量，请解除部分固定。');
    if(entry){
      const team=entry.lineup.filter(u=>!u.bench);
      const draft=stages(ctx,entry.lineup);
      const replaced=ctx.lineup.filter(u=>!u.bench&&!team.some(v=>v.name===u.name));
      const newPeople=team.filter(u=>!ctx.lineup.some(v=>v.name===u.name&&!v.bench));
      const card=u=>`<div class="tp-member">${portrait(u,'fixed',u.name,p.fixed.includes(u.name)?'tp-picked':'')}<small>${c.tier(u)} 阶 · ${c.roles(u).map(k=>roleLabel[k]).join(' / ')||'通用'}</small></div>`;
      body=line(results.map((r,i)=>btn('方案 '+(i+1),'choose',i,i===candidate?'tp-picked':'')).join(''))+
        `<div class="tp-metrics"><b>${team.length}<small>上阵</small></b><b>${entry.active.length}<small>激活盟约</small></b><b>${entry.keep}<small>保留</small></b><b>${entry.changes.length}<small>转职</small></b></div>
        <div class="tp-members">${team.map(card).join('')}</div>`+
        line(entry.active.map(t=>pill(t.name+' '+t.n)).join(''))+
        (entry.missing.length?tip('未达到目标档位 · '+entry.missing.map(n=>esc(n)+' '+(entry.counts[n]?.n||0)+' 人').join('、')):'')+
        (entry.changes.length?tip(entry.changes.map(t=>esc(t.name)+' 转 '+esc(t.tag)+'，补 '+esc(t.items.join(' + '))).join('<br>')):'')+
        (replaced.length?tip('替换 · '+esc(replaced.map(u=>u.name).join('、'))):'')+
        (newPeople.length?tip('补入 · '+esc(newPeople.map(u=>u.name).join('、'))):'')+
        line(btn('采用阵容与阶段','apply','','tp-primary')+btn('按禁用修补','repair'))+
        tip('点头像固定。优先满足目标档位，再按羁绊、职能和当前成员筛选。推荐只供选人参考。')+
        `<div class="tp-divider"></div><b>阶段路线</b>${draft.map((stage,i)=>`<div class="tp-step"><span>R${stage.from}–${stage.to} · ${stage.name}</span>
          <div>${stage.lineup.filter(u=>!u.bench).map(u=>esc(u.name)).join('、')}</div>${btn('应用','phase',i)}</div>`).join('')}`;
    }
    el.innerHTML=`<div class="tp-columns"><div class="tp-pane">${controls+list+extras}</div><div class="tp-pane">${section('本局推荐',headline,body)}</div></div>`;
    if(optsOpen){
      const input=el.querySelector('[data-find]');
      input.oninput=()=>{
        term=input.value;
        quick(input,el.querySelector('[data-pick]'),db,o=>portrait(o,showBan?'ban':'fixed',o.name,
          (showBan?ctx.bans:p.fixed).includes(o.name)?'tp-picked':''));
      };
      input.oninput();
    }
  }
  el.onchange=e=>{
    const k=e.target.dataset.k;
    if(!k)return;
    if(k==='capacity')return update({capacity:Number(e.target.value)});
    if(k==='addSupport'){
      const name=e.target.value;
      if(!c.index.has(name)||support.some(u=>u.name===name))return;
      if(support.length>=26){e.target.value='';return alert('挂件名单已满')}
      return update({support:[...support,unit(name)]});
    }
    if(k.startsWith('supportGear-')){
      const [,i,j]=k.split('-'),u=support[i];
      u.equipment[j]=e.target.value;u.equipment=u.equipment.filter(Boolean);
      return update({support});
    }
    p[k]=e.target.type==='checkbox'?e.target.checked:Number(e.target.value);
    recalc();draw();
  };
  el.onclick=e=>{
    const b=e.target.closest('[data-a]');
    if(!b)return;
    const {a,id}=b.dataset;
    if(a==='goal')return update(nextGoal(ctx,id));
    if(a==='clearGoals')return update({goals:[],goalLevels:{}});
    if(a==='supportElite'){
      const u=support[id];
      if(u.equipment.length>cap({...u,elite:!u.elite}))return alert('先卸下多出的装备');
      u.elite=!u.elite;
      return update({support});
    }
    if(a==='supportRemove')return update({support:support.filter((u,i)=>i!==+id)});
    if(a==='supportBench'){
      if(ctx.lineup.length>=26)return alert('编队已满');
      const u=support[id];
      if(ctx.bans.includes(u.name))return alert('请先解除该干员的禁用');
      return update({lineup:[...ctx.lineup,{...u,bench:true,x:undefined,y:undefined}],
        support:support.filter((v,i)=>i!==+id)});
    }
    if(a==='pin')p.fixed=[...new Set(ctx.lineup.filter(u=>!u.bench&&!ctx.bans.includes(u.name)).map(u=>u.name))];
    if(a==='clear')p.fixed=[];
    if(a==='fixed'){
      if(ctx.bans.includes(id))return alert('请先解除该干员的禁用');
      p.fixed=toggle(p.fixed,id);
    }
    if(a==='ban')return update({bans:toggle(ctx.bans,id)});
    if(a==='repair')p.repair=true;
    if(a==='apply'||a==='phase'){
      const entry=results[candidate],draft=stages(ctx,entry.lineup);
      return update({lineup:a==='apply'?entry.lineup:draft[+id].lineup,stages:draft});
    }
    if(a==='showList')optsOpen=!optsOpen;
    else if(a==='filter')showBan=id==='ban';
    else if(a==='choose')candidate=+id;
    else recalc();
    draw();
  };
  recalc();draw();
}

const session={
  map:'m01',mode:'险境模拟',group:'',selected:0,expanded:false,showRoutes:true,skill:false,weights:{},tuning:false,
  inputs:{},strategyTarget:-1,full:false,whole:false,rounding:'ceil',adding:false,search:'',round:0,lock:''
};
function drawBoard(el,ctx,data){
  const {db}=ctx,c=catalog(db),s=session;
  const alert=t=>ctx.toast?.(t);
  const stamp=JSON.stringify([ctx.started,ctx.name]),roster=JSON.stringify(ctx.lineup.map(u=>u.name));
  if(s.stamp!==stamp){
    s.stamp=stamp;s.weights={};s.tuning=false;s.selected=0;s.full=false;
    s.round=0;s.search='';s.adding=false;
  }
  if(s.round!==ctx.round||s.source!==ctx.mode){s.source=ctx.mode;s.round=ctx.round;s.group='';s.inputs={};s.lock=''}
  if(s.roster!==roster){s.roster=roster;s.inputs={};s.lock='';s.strategyTarget=-1}
  const givenMap=data.boards.find(m=>m.id===ctx.map||m.name===ctx.map);
  if(ctx.map!==undefined)s.map=givenMap?.id||data.boards[0].id;
  const givenMode=Object.keys(data.modes).find(m=>data.modes[m]===ctx.mode||m===ctx.mode);
  if(ctx.mode!==undefined)s.mode=givenMode||'险境模拟';
  const lineup=cleanPositions(ctx.lineup,battle(data,s).board,data);
  const invalid=lineup.filter((u,i)=>u!==ctx.lineup[i]);
  ctx={...ctx,lineup};
  s.selected=clamp(s.selected,0,Math.max(0,lineup.length-1));
  let scene,bill,preview;
  const selected=()=>lineup[s.selected];
  const commit=next=>ctx.apply({lineup:next});
  const edit=patch=>commit(lineup.map((u,i)=>i===s.selected?{...u,...patch}:u));
  const choose=(i)=>{s.selected=i;paint()};
  function place(x,y,i=s.selected){
    const u=lineup[i];
    if(!u)return alert('请先添加干员');
    const cell=scene.board.cells[y]?.[x+2];
    if(!cell||!'GHT'.includes(cell))return alert('这里不能部署');
    if(cell==='H'&&data.units[u.name]?.position==='近战')return alert('近战干员无法放置在高台');
    const next=lineup.map(copy),other=next.findIndex(v=>isPlaced(v)&&v.x===x&&v.y===y);
    if(other===i)return choose(i);
    if(other>=0){
      if(isPlaced(u)&&scene.board.cells[u.y]?.[u.x+2]==='H'&&data.units[next[other].name]?.position==='近战')
        return alert('交换后近战干员将落在高台');
      Object.assign(next[other],{x:u.x,y:u.y,bench:u.bench});
    }else if(u.bench&&lineup.filter(v=>!v.bench).length>=ctx.capacity)return alert('上阵人数已满，请拖到已有干员的格子交换');
    Object.assign(next[i],{x,y,bench:false});s.selected=i;commit(next);
  }
  const boardGrid=()=>{
    const u=selected(),marks=new Set();
    if(u&&isPlaced(u))for(const [a,b] of footprint(data,u,u.facing,s.skill))marks.add(key(a,b));
    const terrain={hide:'隐匿',mire:'沼泽',speedup:'加速',infection:'侵蚀'};
    const cells=scene.board.cells.flatMap((row,y)=>[...row].map((type,j)=>{
      const x=j-2;
      const i=lineup.findIndex(v=>isPlaced(v)&&v.x===x&&v.y===y),t=lineup[i];
      const token=preview.current.crew.find(v=>v.token&&v.x===x&&v.y===y);
      const special=Object.entries(scene.board.terrain||{}).find(([k,v])=>v.some(([a,b])=>x===a&&y===b));
      const desc=(special&&terrain[special[0]])||({G:'地面',T:'特殊',S:'入口',D:'防卫点',H:'高台',X:'禁放'})[type];
      const letter=type==='S'?'▷':type==='D'?'◈':type==='H'?'高':type==='T'?desc[0]:'';
      const label=token?token.owner+' · '+token.name+' · 阻挡 '+token.block+' · ':t?t.name+' · ':'';
      return `<button type="button" class="tp-cell tp-${type} ${marks.has(key(x,y))?'tp-range':''} ${i===s.selected?'tp-focus':''}" data-a="place" data-x="${x}" data-y="${y}" data-u="${i}" draggable="${!!t}" title="${esc(label+desc+' ('+x+','+y+')')}">
        ${t?img(t.name)+'<b>'+arrows[t.facing||'right']+'</b><small>'+esc(t.name)+'</small>':token?'<span class="tp-token">召</span>':letter}</button>`;
    })).join('');
    const svg=s.showRoutes?scene.routes.map(r=>r.lines.map(l=>`<polyline points="${l.map(([x,y])=>x+','+y).join(' ')}" class="tp-path tp-${r.kind} ${r.approx?'tp-approx':''}"/>`).join('')).join(''):'';
    return `<div class="tp-grid">${cells}<svg viewBox="-2 0 12 5" preserveAspectRatio="none" aria-hidden="true">${svg}</svg></div>`;
  };
  function waves(){
    const {mode,group,acts,groups,boss,round,limit,board}=scene;
    const name=Object.keys(data.modes).find(a=>data.modes[a]===mode);
    const groupOpts=groups.map(g=>[g.id||g.key,(g.flying?'空 · ':'')+g.name]);
    const selectors=line(select('map',data.boards.map(m=>[m.id,m.name]),board.id)+select('mode',Object.keys(data.modes).map(k=>[k,k]),name)+select('round',Array.from({length:limit},(_,i)=>[i+1,'R '+(i+1)]),round));
    const list=acts.slice().sort((a,b)=>a.pre-b.pre);
    const pathInfo=scene.routes.some(r=>r.approx)?' · 虚线为近似路径':'';
    const stats=data.buffs[mode]?.[round-1];
    return selectors+line(select('group',groupOpts,group?.id||group?.key)+
      pill((boss?'领袖组':'候选怪组')+' · '+groups.length,false)+
      btn(s.showRoutes?'隐藏路线':'显示路线','routes'))+
      (ctx.map&&!givenMap?tip('暂未匹配当前地图，正预览「'+esc(board.name)+'」。请确认地图后再采用站位。'):'')+
      (ctx.mode&&!givenMode?tip('该模式暂缺关卡数据，以下按「险境模拟」预览。'):'')+
      (invalid.length?tip('重叠或无法部署的干员暂列为待部署 · '+invalid.map(u=>esc(u.name)).join('、'))+
        line(btn('保存修正','clean')):'')+
      (round!==ctx.round?tip('当前模式至 R'+limit+'，以下按末回合预览。'):'')+
      boardGrid()+
      line(pill('▧ 攻击范围')+pill('▷ 敌人入口',false)+pill('◈ 防卫点',false)+pill('高 · 高台',false)+
        (s.showRoutes?pill(group?.flying?'紫 · 飞行':'橙 · 地面',false):''))+
      tip('选人后点击空格部署，拖动头像可交换位置。站位推荐考虑地形、路线、攻击范围和方向特质。地图显示所选关卡的路线参考'+pathInfo+'。')+
      line(btn('推荐站位','auto','','tp-primary')+btn('清空站位','reset')+
        btn(s.skill?'切回普攻范围':'查看技能范围','skill')+
        (ctx.overlay?btn('投到游戏','overlay')+'<label><input type="checkbox" data-k="expanded" '+(s.expanded?'checked':'')+'> 商店展开</label>':''))+
      `<details class="tp-waves"><summary>${esc(group?.name)} · ${list.reduce((n,a)=>n+a.count,0)} 只 · ${list.length} 批次</summary>
      ${tip((boss?'领袖模板，单人数量可能不同。':'按单人份额展示候选怪组，实际组合以局内为准。')+(stats?' 攻击 ×'+stats[0].toFixed(2)+'，生命 ×'+stats[1].toFixed(2)+'。':''))}
      <div class="tp-scroll"><table><thead><tr><th>首只</th><th>入口</th><th>敌人</th><th>数量</th><th>间隔</th></tr></thead><tbody>${list.map(a=>`<tr><td>${a.pre??'—'}s</td><td>${a.gate==='upper'?'上':'下'}</td><td>${esc(data.enemies[a.enemy]?.name||a.enemy)}</td><td>${a.count}</td><td>${a.count>1?a.interval+'s':'—'}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  function prediction(){
    const w=s.weights,{current,result,moves}=preview;
    const available=lineup.filter(u=>!u.bench).length;
    if(!available)return '';
    const row=(title,r,n)=>`<tr><td>${title}</td><td><b>${r.leaks}</b> / ${r.count}</td><td>${r.points}</td><td>${r.wounded}</td><td>${r.block}</td><td>${r.peak}</td><td>${n}</td></tr>`;
    const field=(name,label,k,min,max)=>`<label>${label}<input type="number" data-pressure="${name}" min="${min}" max="${max}" value="${w[name]??k}"></label>`;
    const flag=(name,label)=>`<label><input type="checkbox" data-pressure="${name}" ${w[name]?'checked':''}> ${label}</label>`;
    const metrics=`<div class="tp-scroll"><table><thead><tr><th>站位</th><th>漏怪</th><th>损失</th><th>退场</th><th>阻挡</th><th>峰值</th><th>调整</th></tr></thead><tbody>
      ${row('当前',current,'—')}${row('推荐',result,moves)}</tbody></table></div>`;
    const crew=result.crew.map(u=>`<tr><td>${esc(u.name)}<small>${u.token?'召唤 · ':''}(${u.x},${u.y})</small></td><td>${u.cost??'—'}</td><td>${u.ready.toFixed(1)}s</td><td>${u.block}</td><td>${u.blocked}</td><td>${u.base?.size??'—'}</td><td>${Math.round(u.dealt)}</td></tr>`).join('');
    const extras=result.tokens.length?'可召唤 · '+[...new Set(result.tokens)].map(esc).join('、')+'，纳入 '+result.crew.filter(t=>t.token).length+' 个阻挡位。':'';
    const known=new Set(scene.acts.flatMap(a=>Object.keys(data.enemies[a.enemy]?.traits||{})));
    const supported=[...known].filter(key=>traitLabels[key]);
    const traitPicker=supported.length?line('<b>敌方词条</b>'+supported.map(key=>`<label><input type="checkbox" data-trait="${key}" ${w.mutedTraits?.includes(key)?'':'checked'}> ${traitLabels[key]}</label>`).join('')):'';
    const omitted=known.size-supported.length;
    const directions=[['auto','可用邻格'],['right','右侧'],['left','左侧'],['up','上方'],['down','下方'],['off','停用']];
    const tokenPicker=w.tokens?data.summons.map((t,i)=>{
      if(!result.tokens.includes(t.name)||(!t.baseBlock&&!t.dynamicBlock))return '';
      const pref=w.summons?.[t.name]||{},where=r=>r.crew.filter(u=>u.token&&u.name===t.name).map(u=>'('+u.x+','+u.y+')').join('、')||'未部署';
      return line('<b>'+esc(t.name)+'</b>'+select('summonDir-'+i,directions,pref.dir||'auto')+
         (t.dynamicBlock?select('summonBlock-'+i,Array.from({length:10},(_,n)=>[n,'阻挡 '+n]),pref.block||0):pill('阻挡 '+t.baseBlock,false)))+
         tip('当前 '+where(current)+' · 推荐 '+where(result)+(t.dynamicBlock?'。动态阻挡需手动指定，默认不计入。':''));
    }).join(''):'';
    const heading=pill(moves?'变动 '+moves+' 人':'保留当前站位',false);
    return section('漏怪估算',heading,
      metrics+
      tip('选定怪组共 '+result.count+' 只，约 '+(result.totalHp/10000).toFixed(1)+' 万生命。推荐站位上路漏 '+result.gates.upper+'，下路漏 '+result.gates.lower+'。损失按敌人生命点计，峰值为同时在场敌人数。')+
      (lineup.some(u=>!u.bench&&!isPlaced(u))?tip('当前只计算已落位干员，推荐会尝试放置所有待部署干员。'):'')+
      (result.unresolved||current.unresolved?tip('时限内未结束 · 当前 '+current.unresolved+'，推荐 '+result.unresolved+'。未计入漏怪。'):'')+
      line(btn('采用推荐','auto','','tp-primary')+(ctx.overlay?btn('投影推荐站位','preview'):'')+btn('调整估算','weights'))+
      `<details class="tp-waves" ${s.tuning?'open':''}><summary>推荐分工与估算参数</summary>
        <div class="tp-scroll"><table><thead><tr><th>推荐成员</th><th>费用</th><th>到场</th><th>阻挡</th><th>拦截</th><th>范围格</th><th>估伤</th></tr></thead><tbody>${crew}</tbody></table></div>
        ${tip('已知部署费用合计 '+result.totalCost+'，取当前形态潜能一。'+(result.unknown.length?'缺失费用按零处理 · '+result.unknown.map(esc).join('、')+'。':'')+extras)}
        ${line(flag('costs','按队列扣除费用')+flag('tokens','模拟阻挡召唤物')+btn('还原默认','resetPressure'))}
        ${tokenPicker|| (w.tokens?tip('该阵容暂无可模拟的阻挡召唤物。'):'')}
        ${traitPicker}
        ${omitted?tip('本组另有 '+omitted+' 类特殊机制未纳入模拟。'):''}
        <div class="tp-inputs">
        ${field('power','我方输出 %',100,1,500)}${field('health','敌方生命 %',100,1,500)}
        ${field('hostile','敌方伤害 %',100,1,500)}${field('tank','阻挡权重 %',100,0,300)}
        ${field('reach','覆盖权重 %',100,0,300)}${field('moving','每人调整成本',1,0,10)}
        ${w.costs?field('budget','初始费用',99,0,999)+field('recovery','每秒回费',1,1,10):''}
        </div>
        ${tip('每 0.25 秒推进一轮，按关卡路径、出怪批次、已知回合倍率、阻挡、基础范围和技能平均输出估算。费用限制默认关闭。开启召唤后，每位召唤者尝试在邻格放置 1 个阻挡物。指定方向无可用地面格时跳过。棋盘「召」只表示估算位置。')}
        ${tip('只覆盖部分盟约与普通装备。未计算完整控制链、再部署、技能手动时机、召唤物输出、特殊复活及领袖转阶段。最后一批出现 90 秒后停止，最多 240 秒。结果用于比较站位。')}
      </details>`);
  }
  function inspector(){
    const u=selected();
    const team=lineup.map((v,i)=>`<div data-drag="${i}" draggable="true">${portrait(v,'select',i,i===s.selected?'tp-picked':'')}
      <small>${v.bench?'整备':isPlaced(v)?(arrows[v.facing||'right']+' '+v.x+','+v.y):'待部署'}</small></div>`).join('');
    const search=s.adding||!u?`<div class="tp-search"><input data-q value="${esc(s.search)}" placeholder="添加干员 · 姓名 / 拼音首字母"><div data-pick class="tp-pick"></div></div>`:'';
    if(!u)return tip('先从下方选择干员，或到阵容规划中采用一套方案。')+search;
    const equips=Array.from({length:cap(u)},(_,i)=>select('gear'+i,[['','装备 '+(i+1)],...db.gear.map(g=>[g.name,g.name])],u.equipment[i]||'')).join('');
    const traits=(c.index.get(u.name)?.[u.elite?'elite':'normal']?.traits||[]).map(t=>esc(t.traitDescription)).join('<br>');
    return `<div class="tp-members tp-small">${team}</div>`+search+
      `<div class="tp-divider"></div><div class="tp-line"><b>${esc(u.name)}</b>${pill(data.units[u.name]?.class,false)}${c.tags(u).map(k=>pill(k,bill.tally[k]?.active)).join('')}</div>`+
      line(Object.entries(arrows).map(([d,label])=>btn(label,'face',d,(u.facing||'right')===d?'tp-picked':'')).join('')+
        btn(u.elite?'精锐':'普通','elite','',u.elite?'tp-picked':'')+btn(u.bench?'上阵':'整备','bench')+btn('移除','remove','','tp-danger'))+
      `<div class="tp-equips">${equips}${select('transfer',[['','快捷转职'],...Object.keys(db.pairs).map(k=>[k,k+' · '+db.pairs[k][0]])],'')}</div>`+
      (traits?tip(traits):'')+tip('快捷转职会将前两格换成变形同构体与对应配件。');
  }
  const summary=()=>{
    const changed=Object.keys(bill.layers).filter(n=>bill.active.includes(n)||bill.rows.some(r=>r.tag===n));
    return `<div class="tp-lines">${changed.map(n=>{
      const l=bill.layers[n],base=ctx.layers[n]||{},before=(+base.permanent||0)+(+base.temporary||0);
      return `<div><b>${esc(n)}</b><small>${before} → ${l.permanent+(+l.temporary)} · 临 ${l.temporary}</small><strong>+${l.permanent+l.temporary-before}</strong></div>`;
    }).join('')}</div>`+(changed.length?'':tip('暂无可结算的盟约。请先上阵干员或填写本轮获得次数。'))+
      (bill.rows.length?`<div class="tp-scroll"><table><thead><tr><th>阶段</th><th>来源与条件</th><th>盟约</th><th>新增</th><th>上限</th></tr></thead><tbody>
      ${bill.rows.map(r=>`<tr><td>${r.phase}</td><td>${esc(r.name)}<small>${esc(r.why)}</small></td><td>${esc(r.tag)}</td><td>+${r.amount}${r.temporary?' 临':''}</td><td>${r.limit||'—'}</td></tr>`).join('')}</tbody></table></div>`:'')+
      bill.notes.map(tip).join('');
  };
  const saveKey=layers=>JSON.stringify([lineup.map(u=>[u.name,u.elite,u.bench,u.equipment,u.x,u.y,u.facing]),
    ctx.round,ctx.strategy,s.inputs,s.strategyTarget,s.full,s.rounding,s.whole,
    db.pacts.map(({name})=>[layers[name]?.permanent||0,layers[name]?.temporary||0])]);
  function account(){
    const hasTarget=['band_limit','band_sell','band_jenga'].includes(ctx.strategy);
    const controls=bill.inputs.map(p=>`<label>${esc(p.label)}<input data-event="${esc(p.id)}" type="number" min="0" max="${p.max}" value="${clamp(s.inputs[p.id]??p.value,0,p.max)}"></label>`).join('');
    return section('本轮叠层账单',btn('清除事件','resetEvents')+btn('回写层数','settle','','tp-primary'),
      line(select('full',[[0,'按事件次数'],[1,'战斗上限试算']],+s.full)+
        (hasTarget?select('strategyTarget',[[-1,'策略目标'],...lineup.map((u,i)=>[i,u.name])],s.strategyTarget):'')+
        btn('复制账单','bill'))+
      line(select('rounding',[['ceil','上限向上取整'],['round','上限四舍五入'],['floor','上限向下取整']],s.rounding)+
        '<label><input type="checkbox" data-k="whole" '+(s.whole?'checked':'')+'> 只计完整末笔</label>')+
      tip('以当前层数为基准，按上阵阵容模拟一轮。战斗上限假设有上限的事件全部触发，未设上限的事件仍需输入。')+
      (controls?`<div class="tp-inputs">${controls}</div>`:'')+
      '<div data-summary>'+summary()+'</div>');
  }
  function paint(){
    scene=battle(data,s);bill=settle(ctx,s);
    if(!s.group){
      const target=scene.groups.find(g=>g.name===ctx.boss||ctx.enemies?.includes(g.name));
      if(target){s.group=target.id||target.key;scene=battle(data,s)}
    }
    preview=compare(ctx,data,scene,s.weights);
    el.innerHTML=`<div class="tp-columns tp-board"><div class="tp-pane">${section('地图与怪组',pill('R'+scene.round),waves())}
      ${section('部署与装备',btn(s.adding?'收起':'＋ 添加','search')+pill(lineup.filter(u=>!u.bench).length+' / '+ctx.capacity),inspector())}</div>
      <div class="tp-pane">${prediction()}${account()}</div></div>`;
    const box=el.querySelector('[data-q]');
    if(box){
      box.oninput=()=>{
        s.search=box.value;
        quick(box,el.querySelector('[data-pick]'),db,o=>portrait(o,'insert',o.name,ctx.bans.includes(o.name)?'tp-danger':''));
      };
      box.oninput();
    }
  }
  el.onchange=e=>{
    const {k,event}=e.target.dataset,v=e.target.value;
    if(e.target.dataset.trait){
      const name=e.target.dataset.trait;
      const muted=new Set(s.weights.mutedTraits||[]);
      if(e.target.checked)muted.delete(name);else muted.add(name);
      s.weights.mutedTraits=[...muted];s.tuning=true;paint();return;
    }
    if(k?.startsWith('summon')){
      const [part,i]=k.split('-'),name=data.summons[i].name;
      const settings=s.weights.summons??={};
      const pref=settings[name]??={};
      if(part==='summonDir')pref.dir=v;
      else pref.block=clamp(v,0,9);
      s.tuning=true;paint();return;
    }
    if(e.target.dataset.pressure){
      const field=e.target;
      s.weights[field.dataset.pressure]=field.type==='checkbox'?field.checked:clamp(v,+field.min,+field.max);
      s.tuning=true;paint();return;
    }
    if(event){
      const n=clamp(v,0,+e.target.max);
      s.inputs[event]=n;e.target.value=n;bill=settle(ctx,s);
      el.querySelector('[data-summary]').innerHTML=summary();return;
    }
    if(!k)return;
    const u=selected();
    if(k==='round')return ctx.apply({round:+v});
    if(k.startsWith('gear')){
      const gear=u.equipment.slice();gear[+k[4]]=v;return edit({equipment:gear.filter(Boolean)});
    }
    if(k==='transfer'&&db.pairs[v])return edit({equipment:['变形同构体',db.pairs[v][0],...u.equipment.slice(2)]});
    if(k==='mode')s.group='';
    s[k]=e.target.type==='checkbox'?e.target.checked:k==='full'?!!+v:k==='strategyTarget'?+v:v;
    if(k==='mode'&&ctx.mode!==undefined)return ctx.apply({mode:data.modes[v]});
    if(k==='map'){
      const board=battle(data,s).board;
      const next=cleanPositions(lineup,board,data);
      if(next.some((u,i)=>u!==lineup[i])){
        alert('已将新地图上无法部署的干员移回待部署列表');
        return ctx.apply({lineup:next,map:v});
      }
      if(ctx.map!==undefined)return ctx.apply(invalid.length?{map:v,lineup:next}:{map:v});
    }
    paint();
  };
  el.onclick=async e=>{
    const b=e.target.closest('[data-a]');
    if(!b)return;
    const {a,id,x,y,u:i}=b.dataset,u=selected();
    if(a==='insert'){
      if(ctx.bans.includes(id))return alert('该干员已禁用');
      if(lineup.length>=26)return alert('编队已满');
      const t=unit(id);t.bench=lineup.filter(u=>!u.bench).length>=ctx.capacity;
      s.selected=lineup.length;s.search='';s.adding=false;return commit([...lineup,t]);
    }
    if(a==='place')return +i>=0?choose(+i):place(+x,+y);
    if(a==='select')return choose(+id);
    if(a==='face')return edit({facing:id});
    if(a==='elite'){
      if(u.name==='暴躁铁皮'&&u.elite&&u.equipment.length>4)return alert('先卸下多出的装备');
      return edit({elite:!u.elite});
    }
    if(a==='bench'){
      if(u.bench&&lineup.filter(v=>!v.bench).length>=ctx.capacity)return alert('上阵人数已满');
      return edit({bench:!u.bench,x:undefined,y:undefined});
    }
    if(a==='remove')return commit(lineup.filter((_,i)=>i!==s.selected));
    if(a==='reset')return commit(lineup.map(u=>({...u,x:undefined,y:undefined})));
    if(a==='clean')return commit(lineup);
    if(a==='auto'){
      if(!lineup.some(u=>!u.bench))return alert('先添加场上干员');
      return commit(preview.lineup);
    }
    if(a==='overlay'||a==='preview')return ctx.overlay({paths:s.showRoutes?scene.routes.flatMap(r=>r.lines.map(l=>l.map(([x,y])=>({x,y})))):[],
      units:(a==='preview'?preview.lineup:lineup).filter(isPlaced).map(({name,x,y,facing})=>({name,x,y,facing:facing||'right'})),expanded:s.expanded});
    if(a==='weights')s.tuning=!s.tuning;
    if(a==='resetPressure'){s.weights={};s.tuning=true}
    if(a==='settle'){
      if(!bill.rows.length)return alert('本轮暂无新增层数');
      if(s.lock===saveKey(ctx.layers))return alert('本轮已回写。修改事件或切换回合可重新计算。');
      s.lock=saveKey(bill.layers);
      alert('已回写本轮估算层数');return ctx.apply({layers:bill.layers});
    }
    if(a==='bill'){
      const t=['阶段\t干员\t条件\t盟约\t增加\t上限',...bill.rows.map(r=>[r.phase,r.name,r.why,r.tag,r.amount+(r.temporary?' 临时':''),r.limit||''].join('\t'))].join('\n');
      try{await navigator.clipboard.writeText(t);alert('账单已复制')}catch{alert('剪贴板不可用，请直接选中金额表复制')}
      return;
    }
    if(a==='skill')s.skill=!s.skill;
    if(a==='search')s.adding=!s.adding;
    if(a==='routes')s.showRoutes=!s.showRoutes;
    if(a==='resetEvents'){s.inputs={};s.full=false;s.strategyTarget=-1}
    paint();
  };
  el.ondragstart=e=>{
    const b=e.target.closest('[data-drag],[data-u]');
    const i=b?.dataset.drag??b?.dataset.u;
    if(i===undefined||+i<0)return;
    e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-thorns-unit',String(i));
  };
  el.ondragover=e=>{if(e.target.closest('[data-x]'))e.preventDefault()};
  el.ondrop=e=>{
    const b=e.target.closest('[data-x]'),i=e.dataTransfer.getData('application/x-thorns-unit');
    if(!b||!i||!lineup[+i])return;
    e.preventDefault();place(+b.dataset.x,+b.dataset.y,+i);
  };
  paint();
}
let maps;
async function mount(container,ctx,mode){
  const el=document.createElement('div');el.className='thorns-planner';container.replaceChildren(el);
  if(mode==='plan'){planning(el,ctx);return}
  el.innerHTML=tip('正在读取地图与敌人数据…');
  try{
    maps=maps||fetch('/data/maps.json').then(r=>{if(!r.ok)throw Error('地图读取失败');return r.json()});
    const data=await maps;
    if(container.contains(el))drawBoard(el,ctx,data);
  }catch(error){
    maps=null;el.innerHTML=tip('无法载入棋盘。请核对 data/maps.json。')+btn('重试','retry');
    el.querySelector('button').onclick=()=>mount(container,ctx,mode);
    console.error(error);
  }
}
const api={mount,plan,stages,settle,battle,footprint,recommend,pressure,compare,catalog,nextGoal,cleanPositions};
root.Planner=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
