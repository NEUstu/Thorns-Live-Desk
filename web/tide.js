'use strict';
// The stack ledger is independent from the simulator. One item per proc source,
// with integer arithmetic for the percentage stage of the cap.
function makeTide(db) {
  const starts=['空弦','霍尔海雅','陨星'], helpers=['华法琳','阿米娅','凛御银灰','Mon3tr','薇薇安娜'];
  const base=Object.fromEntries(db.ops.map(o=>[o.name,o.coreCovenants.concat(o.additionalCovenants)]));
  const threshold=Object.fromEntries(db.pacts.map(p=>[p.name,p.activateCount]));
  const defaults=()=>({lead:starts[0],pact:'精准',grade:[1,1,1],start:1,end:15,round:10,times:10,
    crew:helpers.map(name=>({name,lv:1,on:true})),equip:'',piece:'',since:1,check:false,vivi:false,
    coach:true,keep:true,aim:true,endRest:false,group:false,whole:false,single:false,rounding:'ceil',
    more:{},seed:{},paired:{},turn:{}});
  function team(s){
    const cards=s.crew.map((c,i)=>({...c,i,tags:base[c.name]}));
    const v=cards.find(c=>c.name==='薇薇安娜');
    if(v&&s.vivi)v.tags=[...v.tags,'精准'];
    if(s.keep&&s.lead!=='空弦')cards.push({i:-1,name:'空弦',lv:s.grade[0],on:s.aim,tags:base['空弦']});
    return cards;
  }
  function arrange(s,cards=team(s)){
    const grid=Array(9).fill(null),free=[1,3,5,7],active=new Set();
    const place=(card,spot)=>{if(spot!=null){grid[spot]=card;active.add(card.i)}};
    for(const c of cards)if(c.on){
      if(c.name==='薇薇安娜')active.add(c.i);
      else if(c.name!=='Mon3tr')place(c,free.shift());
    }
    const open=[0,2,6,8,...free];
    for(const c of cards)if(c.on&&c.name==='Mon3tr')place(c,open.shift());
    return {grid,active,cards};
  }
  const tagsAt=(s,r)=>[...new Set([...base[s.lead],...(r>=s.since&&db.pairs[s.equip]?.includes(s.piece)?[s.equip]:[])])];
  function run(s,round=s.round,p=s.pact,board=arrange(s)){
    const tags=tagsAt(s,round), my=tags.includes(p), uniq=new Set(my?[s.lead]:[]);
    const applied=[], used=new Set(), value=n=>applied.reduce((v,c)=>v+(c.name===n?c.lv:0),0);
    for(const c of board.cards){
      if(c.tags.includes(p))uniq.add(c.name);
      if(!board.active.has(c.i))continue;
      if(s.check&&c.name==='薇薇安娜'&&!c.tags.some(t=>tags.includes(t)))continue;
      if(s.check&&c.name==='凛御银灰'&&!tags.some(t=>t==='谢拉格'||t==='灵巧'))continue;
      const k=c.name+c.lv;
      if(s.group&&used.has(k))continue;
      applied.push(c);used.add(k);
    }
    const extra=s.more[p]||0,count=uniq.size+extra, need=threshold[p];
    const enabled=my&&(!s.check||count>=need);
    const settings=s.turn[round]||{}, casts=settings.times??s.times, coach=settings.coach??s.coach;
    const multiplier=100+30*value('Mon3tr')+75*value('凛御银灰');
    const add=7*value('薇薇安娜')+(coach?round:0),ami=value('阿米娅');
    const account=[];
    function entry(name,step,limit,flexible=false){
      const scaled=limit*multiplier/100,rounded=Math[s.rounding](scaled),top=rounded+add;
      const remainder=top%step;
      const reachable=s.whole||(!flexible&&rounded<=scaled)?top-remainder:top;
      const stop=Math.ceil(reachable/step), hits=Math.min(casts,stop);
      const amount=Math.min(hits*step,reachable);
      account.push({name,step,limit,rounded,top,reachable,stop,hits,amount,bonus:hits*ami});
    }
    const grade=s.grade[starts.indexOf(s.lead)];
    let rest=0;
    if(enabled){
      if(s.lead==='霍尔海雅')entry(s.lead,4*grade,8*grade,true);
      if(s.lead==='陨星'&&base['陨星'].includes(p))entry(s.lead,grade,2*grade);
      for(const c of applied)if(c.name==='华法琳')entry('华法琳 #'+(c.i+1),c.lv,c.lv*7);
      const copies=s.lead==='空弦'?grade:value('空弦');
      const double=s.lead==='空弦'?s.paired[p]:base['空弦'].includes(p);
      if(round<s.end||s.endRest)rest=copies*3*(double&&!s.single?2:1);
    }
    const battle=account.reduce((a,x)=>a+x.amount+x.bonus,0);
    const max=Math.max(0,...account.map(x=>x.stop));
    return {round,casts,coach,count,need,enabled,my,account,battle,rest,total:battle+rest,ami,multiplier,add,max,applied};
  }
  function ledger(s,p=s.pact){
    const board=arrange(s), rows=[];
    let sum=s.seed[p]||0;
    for(let r=s.start;r<=s.end;r++){
      const line=run(s,r,p,board);sum+=line.total;rows.push({...line,sum});
    }
    return rows;
  }
  function optimize(s){
    // Enumerate distinct cardinal seat allocations. Each class contains interchangeable copies.
    const cards=team(s), groups=new Map(),mobs=[];
    for(const c of cards){
      if(c.name==='薇薇安娜')continue;
      if(c.name==='Mon3tr'){mobs.push(c);continue;}
      const key=c.name+c.lv;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(c);
    }
    mobs.sort((a,b)=>b.lv-a.lv);
    const ranked=mobs.filter((c,i)=>!s.group||!mobs.slice(0,i).some(m=>m.lv===c.lv));
    const kinds=[...groups.values()],best={score:run(s).total};
    function search(i,choice){
      if(i<kinds.length&&choice.length<4){
        const pool=kinds[i];
        for(let n=0;n<=Math.min(4-choice.length,s.group?1:pool.length);n++)search(i+1,choice.concat(pool.slice(0,n)));
        return;
      }
      const wanted=new Set(choice.concat(ranked.slice(0,8-choice.length)).map(c=>c.i));
      const changed=cards.map(c=>({...c,on:c.name==='薇薇安娜'?c.on:wanted.has(c.i)}));
      const score=run(s,s.round,s.pact,arrange(s,changed)).total;
      if(score>best.score)Object.assign(best,{score,changed});
    }
    search(0,[]);
    for(const c of best.changed||[]){if(c.i===-1)s.aim=c.on;else s.crew[c.i].on=c.on}
    return best.score;
  }
  function fromDesk(ctx,preferred){
    const units=ctx.lineup.filter(u=>!u.bench), first=units.find(u=>u.name===preferred&&starts.includes(u.name))||units.find(u=>starts.includes(u.name));
    if(!first)throw Error('编队中需要上场空弦、霍尔海雅或陨星。');
    const s=defaults();s.check=true;s.lead=first.name;s.keep=false;s.crew=[];
    s.start=s.round=ctx.round;s.end=Math.max(15,s.start);
    s.coach=db.strategies.find(t=>t.id===ctx.strategy)?.name==='正直教官';
    for(const u of units){
      const lv=u.elite?2:1;
      if(u===first)s.grade[starts.indexOf(s.lead)]=lv;
      else if(helpers.includes(u.name))s.crew.push({name:u.name,lv,on:true});
      else if(u.name==='空弦'){s.keep=true;s.grade[0]=lv}
      if(u.equipment?.includes('变形同构体')){
        if(u===first)for(const [p,names] of Object.entries(db.pairs)){
          const item=u.equipment.find(n=>names.includes(n));if(item){s.piece=item;s.equip=p;break}
        }
        if(u.name==='薇薇安娜'&&u.equipment.includes('精准狙击镜'))s.vivi=true;
      }
    }
    s.pact=s.lead==='陨星'?'灵巧':'精准';
    for(const p of tagsAt(s,Infinity)){
      s.seed[p]=ctx.layers[p]?.permanent||0;
      s.more[p]=Math.max(0,(ctx.bonds[p]?.count||0)-run(s,s.round,p).count);
    }
    return s;
  }
  return {starts,helpers,base,defaults,run,ledger,arrange,tagsAt,optimize,fromDesk};
}
if(typeof module!=='undefined')module.exports=makeTide;
