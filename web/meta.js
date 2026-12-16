/* The guide sample records three anchors per route. It contains no match outcomes. */
(function(root){
'use strict';
const tiers=['夯','顶级','人上人','NPC','拉完了'];
// Name, main pact, three anchors, flex picks, opening strategies, game plan, prerequisites.
const routes=[
  ['二本谢叙','叙拉古','复奏 忍冬 铃兰','奥斯塔 伺夜 耶拉','团伙行动 御守之力','二本刷复奏，碰三找忍冬。四本凑六叙，铃兰到手后对着忍冬。'],
  ['角峰永续二本','谢拉格','角峰 雪猎 承曦格雷伊','初雪 青枳 哈洛德','全场聚焦 精巧设计 私募基金 最佳品味 人才锁定 集结指示 正直教官 重点监护','留二本买角峰叠谢，三阶牌靠碰。电狗清杂，雪猎收精英。'],
  ['大变伊','伊比利亚','海沫 旅骨 棘刺','霍尔海雅 华法琳 流明','变形同构','三本先抓海沫、旅骨。第一颗转职球给海沫转精准，四本碰棘刺。','锁策略'],
  ['叙拉古走地','叙拉古','贝洛内 斥罪 忍冬','复奏 铃兰 W','团伙行动','二本拿复奏攒层，四本追斥罪。贝洛内带一技能，优先凑精锐。'],
  ['坚雷转维','精准','空弦 华法琳 烛煌','云迹 阿米娅 Mon3tr','正直教官','华法琳朝空弦，开战前把坚雷拖给叠层手。后排留位置接烛煌。','锁策略'],
  ['灵迅炎维','炎','仇白 烛煌 魔王','风絮 涤火杰西卡 陨星','二重奏 打包速递 御守之力 变形同构','前期灵巧过渡，仇白撑到六本。魔王补炎、维两边人数，烛煌接输出。','灵巧'],
  ['大变莫菲丝','维多利亚','莫菲丝 涤火杰西卡 塞雷娅','水灯心 霍尔海雅 哈洛德','变形同构 精巧设计 集结指示 人才盲盒','自选带莫菲丝，拿转职补奥术。塞雷娅朝着异杰，多给队友分装备。'],
  ['大丑速本','协防干员','暴躁铁皮 镜匠 拉普兰德','霍尔海雅 华法琳 海沫','暴躁铁皮','开局找镜匠凑双协防。大丑撑场，省钱跳五本再搜主 C。','锁策略'],
  ['洛洛维','维多利亚','莫菲丝 涤火杰西卡 白铁','凯瑟琳 水灯心 塞雷娅','自发制造','自选带莫菲丝。开六维后把她放中间，周围五人带装备开技能。','锁策略'],
  ['灵巧棘刺','伊比利亚','棘刺 海沫 流明','艾丽妮 蓝毒 溯光星源','人才锁定 二重奏 强制休整','三本先找海沫，四本碰棘刺。补奥术，休整吃全队身价，留蓝毒或艾丽妮打输出。','灵巧'],
  ['佩佩四合院','灵巧','佩佩 凛御银灰 阿米娅','Mon3tr 华法琳 霍尔海雅','二重奏','佩佩身后放异银，阿米娅朝佩佩，Mon3tr 贴边抬上限。'],
  ['罗素精灵','精准','渡桥 空弦 华法琳','阿米娅 承曦格雷伊 云迹','统御号令','渡桥和空弦对脸，华法琳贴空弦。有对子就碰，把罗素的精锐加成吃满。','灵巧'],
  ['玛恩纳六卡','卡西米尔','玛恩纳 砾 瑕光','野鬃 耀骑士临光 史尔特尔','意志鼓舞 二重奏 不稳定要素','砾顶前排刷不屈。叔叔到场凑六卡，后期再补突袭。'],
  ['锏丑','协防干员','暴躁铁皮 云迹 锏','星极 魔王 缪尔赛思','暴躁铁皮','二本云迹配星极开奇迹，钱够就冲六。锏先打输出，转职留给大丑。','锁策略 奇迹'],
  ['六维 6222','维多利亚','涤火杰西卡 塞雷娅 烛煌','水灯心 慕斯 隐德来希','二重奏 替身娃娃 集结指示 好多委托！ 不稳定要素 变形同构','异杰多带队友吃装备，塞雷娅抄特质。六维配双坚守、双灵巧，末档补迅捷。','灵巧'],
  ['二本练功','卡西米尔','砾 玛恩纳 风丸','宴 摆渡人 瑕光','食腐之蝶 全场聚焦 加急调派 意志鼓舞','二本先 D 砾，配风丸、宴开不屈。别抢着升本，等砾叠起来再找叔叔。'],
  ['迅捷大姨','萨尔贡','佩佩 鸿雪 卡涅利安','W 莎草 泡泡','沙洲梦魇','先拿三萨省升本费。W 叠迅捷，凑六萨后靠频繁开技加攻速。','锁策略'],
  ['小羊精奥','莱塔尼亚','艾雅法拉 空弦 霍尔海雅','纯烬艾雅法拉 薇薇安娜 华法琳','正直教官 集结指示','三莱先够用，小羊优先精锐。空弦和霍尔海雅开双精准，薇薇安娜抬上限。'],
  ['铃兰走地炎','炎','仇白 华法琳 赤刃明霄陈','风絮 奥斯塔 诗怀雅','御守之力','自选火陈。前期点奥斯塔拿刷新，缺钱点诗怀雅，中期补仇白。','锁策略'],
  ['奶羊六莱','莱塔尼亚','纯烬艾雅法拉 霍尔海雅 逻各斯','薇薇安娜 折光 车尔尼','不稳定要素 人才锁定','奶羊先拿击杀叠层，四本追精锐。后期把转职球和小鼓留给逻各斯。'],
  ['精灵谢','谢拉格','凛御银灰 耶拉 雪猎','佩佩 阿米娅 空弦','以己之长 正直教官','耶拉和雪猎先叠谢，四本碰异银。佩佩来了，异银站她身后。','灵巧'],
  ['萨谢','萨尔贡','鸿雪 佩佩 凛御银灰','霍尔海雅 雪猎 耶拉','集结指示','鸿雪、雪猎先开精准，凑三谢再补六萨。寻呼模块优先找缺的户口。']
].map(([name,pact,anchors,flex,bands,tip,need=''],id)=>({
  id,name,pact,anchors:anchors.split(' '),flex:flex.split(' '),bands:bands.split(' '),tip,
  fixed:need.includes('锁策略'),needs:[pact,...need.split(' ').filter(n=>n&&n!=='锁策略')]
}));
const uniq=rows=>Array.from(new Set(rows));
const hits=(array,set)=>array.filter(x=>set.has(x)).length;
const onBoard=rows=>new Set((Array.isArray(rows)?rows:[]).filter(u=>u&&!u.bench).map(u=>u.name));
const countBy=(rows,key)=>rows.filter(x=>x.pact===key).length;
const frequency=new Map(uniq(routes.flatMap(r=>r.anchors)).map(n=>[n,routes.filter(r=>r.anchors.includes(n)).length]));
const appearances=r=>r.anchors.reduce((n,name)=>n+frequency.get(name),0);
const peak=Math.max(...routes.map(appearances));
function completed(history,mode){
  const unique=new Set(),rows=[];
  for(const row of history){
    if(!row||row.mode!==mode||!['win','lose'].includes(row.outcome))continue;
    if(row.time!=null){
      if(unique.has(row.time))continue;
      unique.add(row.time);
    }
    rows.push({field:onBoard(row.lineup),strategy:row.strategy,win:row.outcome==='win'});
  }
  return rows;
}
function stats(rows,match){
  let games=0,wins=0;
  for(const row of rows)if(match(row)){games++;if(row.win)wins++}
  const local=(wins+1)/(games+2);
  return {games,wins,local,bonus:games>=3?(local-.5)*20:0};
}
function rank(rows,scope){
  const waiting=[],out=[];
  for(const row of rows){
    if(scope==='match'&&row.blocked.length){waiting.push(row);continue}
    if(scope==='history'&&row.games<3){if(row.games)waiting.push(row);continue}
    const score=scope==='history'?row.local:scope==='sample'?row.sample:row.fit;
    out.push({...row,score});
  }
  out.sort((a,b)=>b.score-a.score||b.sample-a.sample||a.name.localeCompare(b.name,'zh'));
  const groups=tiers.map(label=>({label,rows:[]}));
  const next=new Map(out.map((x,i)=>[x.score,i+1]));
  let above=0;
  out.forEach((x,i)=>{
    if(i&&out[i-1].score!==x.score)above=i;
    const mid=(above+next.get(x.score)-1)/2;
    const pos=scope==='history'?[.75,.6,.45,.3].filter(min=>x.score<min).length:
      above===0?0:Math.round(4*mid/(out.length-1));
    groups[pos].rows.push(x);
  });
  return {groups,waiting,rows:out};
}
function board(db,damage,state,history=[],scope='match',candidates=[]){
  const disabled=new Set(damage.modes.find(m=>m.id===state.mode)?.inactiveBonds||[]);
  const inactive=new Set(damage.bonds.filter(b=>disabled.has(b.id)).map(b=>b.name));
  const field=onBoard(state.lineup);
  const banned=new Set(state.bans),h=completed(history,state.mode);
  const support=new Set((state.support||[]).map(x=>x.name));
  const optional=new Set(db.ops.filter(x=>x.diy).map(x=>x.name));
  const bands=new Map(db.strategies.map(t=>[t.name,t]));
  const offers=new Set(candidates);
  const current=db.strategies.find(t=>t.id===state.strategy)?.name;
  const teams=routes.map(r=>{
    const used=hits(r.anchors,field),flex=hits(r.flex,field);
    const unavailable=r.anchors.filter(n=>banned.has(n)),locked=r.needs.filter(n=>inactive.has(n));
    const choices=r.bands.map(n=>bands.get(n)).filter(Boolean);
    const possible=choices.filter(t=>!t.inactiveModes.includes(state.mode));
    const blocked=[];
    if(unavailable.length)blocked.push('被禁 · '+unavailable.join('、'));
    if(locked.length)blocked.push('未开放 · '+locked.join('、'));
    if(!possible.length)blocked.push('对应策略未开放');
    else if(r.fixed&&current&&!r.bands.includes(current))blocked.push('需 '+r.bands[0]);
    const custom=r.anchors.find(n=>optional.has(n)&&!field.has(n)&&!support.has(n));
    const compatible=r.bands.includes(current);
    const seen=possible.some(t=>offers.has(t.id));
    const personal=stats(h,x=>hits(r.anchors,x.field)===r.anchors.length);
    const family=countBy(routes,r.pact);
    const sample=family*10+appearances(r)*10/peak;
    const fit=sample+used*15+flex*3+(compatible?18:seen?9:0)+personal.bonus-(custom?16:0);
    return {...r,...personal,family,sample,fit,used,flexCount:flex,possible,blocked,compatible,seen,custom};
  });
  const strategies=[];
  for(const t of db.strategies){
    const personal=stats(h,x=>x.strategy===t.id);
    const links=teams.filter(r=>r.bands.includes(t.name));
    if(!links.length&&!(scope==='history'&&personal.games))continue;
    const available=links.filter(r=>!r.blocked.length);
    const blocked=t.inactiveModes.includes(state.mode)?['本模式未开放']:!available.length?['对应阵容受限']:[];
    const count=links.filter(r=>r.bands[0]===t.name).length;
    const supported=available.sort((a,b)=>b.used-a.used||b.flexCount-a.flexCount||b.sample-a.sample)[0];
    const seen=offers.has(t.id);
    const sample=links.length*5+count;
    const fit=available.length*5+available.filter(r=>r.bands[0]===t.name).length+
      (supported?supported.used*10+supported.flexCount*2:0)+(seen?12:0)+personal.bonus-
      (available.length&&available.every(x=>x.custom)?8:0);
    strategies.push({...t,...personal,sample,fit,blocked,seen,links,count,available,supported});
  }
  return {team:rank(teams,scope),strategy:rank(strategies,scope),total:h.length,
    match:db.modes.find(m=>m.id===state.mode)?.name||'当前难度',current,field};
}

function targets(r,state,db){
  const marked=new Set([...state.marked,...state.skip,...state.bans,...state.lineup.map(u=>u.name)]);
  return r.anchors.filter(n=>n!=='暴躁铁皮'&&!marked.has(n)&&db.ops.some(o=>o.name===n&&!o.diy));
}
const record=row=>row.games?row.wins+' 通 / '+row.games+' 局':'暂无战绩';
async function open(){
  const damage=await Damage.load();
  let view='team',scope='match',report;
  const tab=(id,name)=>`<button data-meta="${id}" class="${view===id||scope===id?'chosen':''}" aria-pressed="${view===id||scope===id}">${name}</button>`;
  function draw(){
    const state=snapshot().state;
    report=board(DB,damage,state,historyLog,scope,selection);
    const list=report[view],isTeam=view==='team',isLive=scope==='match',personal=scope==='history';
    const intro=personal?report.match+' · '+report.total+' 局已结算 · 满 3 局入榜':isLive?
      report.match+' · '+(report.current||'待选策略')+' · 上场 '+report.field.size+' 人':
      'SquadPool · 12 月 2 日更新后 · '+routes.length+' 篇攻略';
    const caption=personal?'战绩按本机同难度统计，关键牌都在场才计入阵容。':isLive?
      '看禁牌、已选策略、场上牌和本机战绩。':'按攻略覆盖排，未收录的打法不评级。';
    const line=item=>{
      let icon,sub,detail;
      if(isTeam){
        const cards=item.anchors.map(n=>`<span class="${report.field.has(n)?'metaOwned':''}">${face(n)}${str(n)}</span>`).join('');
        const useful=isLive?item.possible.map(x=>x.name):item.bands;
        const show=targets(item,state,DB).length&&!item.blocked.length;
        icon=face(item.anchors[0]);
        sub=isLive?'在场 '+item.used+'/3'+(item.custom?' · 需自选':item.compatible?' · 策略对口':item.seen?' · 有候选':''):
          personal?record(item):item.pact+' · 同系 '+item.family+' 篇';
        detail=`<div class="metaCards">${cards}</div><p>${str(item.tip)}</p>
          <small>补位　${str(item.flex.filter(n=>!isLive||!state.bans.includes(n)).join('、')||'都被禁了')}</small>
          <small>策略　${str(useful.join('、')||'这把没开，换个打法')}</small>
          <div class="metaLine"><small>${str(item.pact)} · 同系 ${item.family} 篇　${record(item)}</small>
          ${show?'<button class="softbtn" data-track-route="'+item.id+'">追关键牌</button>':''}</div>`;
      }else{
        icon=face(item.id,'strategies');
        sub=(personal?record(item):isLive?'可配 '+item.available.length+' 套':'收录 '+item.links.length+' 篇')+
          (report.current===item.name?' · 已选':item.seen?' · 候选':'');
        const linked=isLive?item.available:item.links;
        detail=`<p>${text(item.description)}</p><small>搭配　${str(linked.map(x=>x.name).join('、')||'样本未收录')}</small>
          <div class="metaLine"><small>${item.links.length} 篇攻略 · ${record(item)}</small>
          ${b('strategy','看策略',item.id,'softbtn')}</div>`;
      }
      return `<details class="metaCard"><summary>${icon}<span><b>${str(item.name)}</b>
        <small>${isTeam?'':str(item.initiator)+' · '}${str(sub)}</small></span></summary>
        <div class="metaDetail">${detail}${item.blocked.length?'<small class="bad">'+str(item.blocked.join(' / '))+'</small>':''}</div></details>`;
    };
    const groups=list.groups.filter(g=>g.rows.length).map(g=>`<section class="metaGroup">
      <strong class="metaTier tier${tiers.indexOf(g.label)}">${g.label}</strong><div class="metaItems">${g.rows.map(line).join('')}</div></section>`).join('');
    const empty=personal?'同难度还没攒够 3 局。先看攻略榜，打完记得结算。':'这把能开的套路太少，切到攻略榜看看别的。';
    dialog('从夯到拉',`<div class="metaBoard"><div class="metaLine">
      <div class="metaTabs">${tab('team','阵容')+tab('strategy','策略')}</div>
      <div class="metaTabs">${tab('match','这把')+tab('sample','攻略榜')+tab('history','本机战绩')}</div></div>
      <div class="metaLine metaIntro"><b>${str(intro)}</b><button data-meta="refresh" class="plain">刷新</button></div>
      <details class="metaHelp"><summary>怎么排的？　攻略样本，非全服胜率</summary><p>${caption}
      阵容按主盟约篇数、关键牌复用次数排，策略按可搭配的攻略数排。前两榜分五档，同分同档。战绩榜按通关情况排，小样本往中间靠。点卡看抓位。</p>
      <small>来源　规程序列Ⅰ · V3_1_1 · PRTS · SquadPool 22 篇 · 详见 tools/meta.md</small></details>
      ${groups||'<p class="metaEmpty">'+empty+'</p>'}
      ${list.waiting.length?`<details class="metaWait"><summary>${personal?'不足 3 局':'这把受限'} · ${list.waiting.length}</summary>
      ${list.waiting.map(x=>'<p>'+str(x.name)+'　'+(personal?record(x):str(x.blocked.join(' / ')))+'</p>').join('')}</details>`:''}
    </div>`,true);
    const panel=dlg.querySelector('.metaBoard');
    panel.addEventListener('click',ev=>{
      const button=ev.target.closest('button');
      if(!button)return;
      if(button.dataset.meta){
        const key=button.dataset.meta;
        if(key==='team'||key==='strategy')view=key;
        else if(key!=='refresh')scope=key;
        draw();
      }else if(button.dataset.trackRoute!=null){
        const route=routes[+button.dataset.trackRoute];
        const fresh=snapshot().state;
        const now=board(DB,damage,fresh,[], 'match').team.rows.find(r=>r.id===route.id);
        if(!now){toast('这把缺关键牌或策略，先刷新榜单。');return}
        const names=targets(route,fresh,DB).filter(n=>!currentWatch().some(x=>x.name===n));
        if(names.length)apply({marked:uniq([...s.marked,...names])});
        button.disabled=true;button.textContent='已追踪';
        toast(names.length?'已追踪 '+names.join('、'):'这些牌已经上场或在追踪了。');
      }
    });
  }
  draw();
}
const meta={board,routes,tiers,targets,open};
if(typeof module==='object'&&module.exports)module.exports=meta;else root.Meta=meta;
})(globalThis);
