'use strict';
// Frames are observations. The user's plan and equipment must survive a missed read.
(function(root){
const numeric=['round','money','level','upgrade'];
const clean=t=>String(t||'').replace(/[\s·：:【】「」。，]/g,'');
const choosing=/选择策略|策略选择|可选策略|挑选策略|更换策略|策略候选/;
const choosingCard=r=>r.lines?.some(l=>choosing.test(clean(l.text).replace('已选择策略','已选策略')));
function strategies(db,lines){
  const words=(lines||[]).map(l=>clean(l.text));
  if(!words.some(t=>/策略/.test(t)))return [];
  return db.strategies.filter(s=>words.some(t=>t.replace(/^(?:本局|当前|已选|选择)?策略(?:为)?/,'')===clean(s.name))).map(s=>s.id);
}
function readFrame(db,r){
  const candidates=r.strategy?[]:r.strategyCandidates?.length?r.strategyCandidates:strategies(db,r.lines);
  const observed=!!(r.round||r.level||r.money!=null||r.upgrade!=null||r.map||r.boss||r.covenants?.length||
      r.banned?.length||r.shop?.length||r.units?.length||r.enemies?.length||Object.keys(r.counts||{}).length);
  const enemy=r.lines?.some(l=>/敌人列表|敌方情报|本回合敌人|敌人信息/.test(l.text));
  const useful=observed||!!candidates.length||!!r.strategy||!!r.enemyNames?.length||!!r.visiblePacts?.length;
  const scene=candidates.length>1||choosingCard(r)?'策略选择':({opening:r.starting?'开局':'本局信息',shop:'商店',board:'战场'})[r.scene]||
    (candidates.length||r.strategy?'策略':enemy||r.enemyNames?.length?'敌情':useful?'对局':'未识别');
  return {candidates,scene,useful};
}
function merge(last,r){
  if(!last)return r;
  const current={...r};
  const samePanel=r.starting&&last.starting;
  if(r.starting&&!samePanel)return current;
  if(!current.boss)current.boss=last.boss;
  if(!current.strategy&&!choosingCard(r)&&!r.strategyCandidates?.length)current.strategy=last.strategy;
  for(const k of ['banned','enemies'])current[k]=[...new Set([...(last[k]||[]),...(r[k]||[])])];
  const pacts=new Map((last.covenants||[]).map(p=>[p.name,p]));
  for(const pact of r.covenants||[])pacts.set(pact.name,pact);
  current.covenants=Array.from(pacts.values());
  // Overlays can hide the board while still showing fresh enemy or pact details.
  // Never reuse a previous shop, or a previous round's positions.
  if(!samePanel&&!['shop','board'].includes(r.scene)&&(!r.round||r.round===last.round)){
    for(const k of [...numeric,'counts','map'])if(current[k]==null||current[k]==='')current[k]=last[k];
    for(const k of ['units','visiblePacts','enemyNames'])if(!current[k]?.length)current[k]=last[k]||[];
  }
  return current;
}
function processFrame(db,api,s,r,prior){
  const info=readFrame(db,r);
  const progressed=s.round>1||Object.keys(s.bank).length>0||Object.keys(s.owned).length>0;
  const fresh=r.starting&&r.scene==='opening'&&progressed;
  const newGame=!!(fresh&&prior?.starting&&prior.scene==='opening'&&
    (prior.covenants?.length||r.covenants?.length||prior.boss||r.boss)&&(!prior.boss||!r.boss||prior.boss===r.boss));
  if(fresh&&!newGame)return {...info,newGame:false,patch:{},pending:[]};
  let patch=info.useful?api.readPatch(s,r,true):{};
  if(newGame){
    const blank=api.blank();
    const reset={};
    for(const k of [...numeric,'spend','boss','strategy','map','bank','bans','incomplete','enemies','layers','owned','started'])reset[k]=blank[k];
    patch={...reset,...api.readPatch(blank,merge(prior,r),true)};
    return {...info,newGame,patch,pending:[]};
  }
  if(!r.strategy&&(info.candidates.length>1||choosingCard(r)))delete patch.strategy;
  const pending=[];
  // Do not couple round and currency confirmation to an unchanged six-slot shop.
  for(const k of numeric){
    if(k==='upgrade'&&patch[k]===null&&prior?.level===r.level)continue;
    if(!(k in patch))continue;
    if(prior?.[k]!==r[k]||r[k]==null){
      if(patch[k]!=null&&patch[k]!==s[k])pending.push(k);
      delete patch[k];
    }
  }
  delete patch.bank;
  if(patch.money!=null&&(r.round==null||patch.round!=null)){
    const round=patch.round||s.round;
    if(s.bank[round]==null)patch.bank={...s.bank,[round]:patch.money};
  }
  if(patch.round!=null&&patch.round!==s.round&&!r.enemyNames?.length&&!r.enemies?.length&&s.enemies.some(x=>!x.startsWith('特训敌人')))
    patch.enemies=s.enemies.filter(x=>x.startsWith('特训敌人'));
  return {...info,newGame,patch,pending};
}
function project(api,s,r){
  if(!r)return {state:s,seen:0};
  const pool=s.lineup.slice();
  const roster=(r.units||[]).filter(u=>api.ops.has(u.name)&&u.confidence>=85).map(u=>{
    const j=pool.findIndex(x=>x.name===u.name&&x.bench===!!u.bench);
    const idx=j<0?pool.findIndex(x=>x.name===u.name):j;
    const m=idx<0?{}:pool.splice(idx,1)[0];
    return {...m,name:u.name,elite:!!(u.elite??m.elite),bench:!!u.bench,x:u.x,y:u.y,equipment:m.equipment||[]};
  });
  const seen=roster.filter(u=>!u.bench).length;
  const layers={...s.layers};
  for(const [key,value] of Object.entries(r.counts||{})){
    if(!Number.isFinite(value)||value<0)continue;
    const temporary=Math.min(value,layers[key]?.temporary||0);
    layers[key]={permanent:value-temporary,temporary};
  }
  const snapshot={...s,lineup:seen?roster:s.lineup,layers};
  for(const k of numeric)if(r[k]!=null)snapshot[k]=r[k];
  return {state:api.sanitize(snapshot),seen};
}
function status(sys,metric,now){
  const age=metric?Math.max(0,now-metric.time):Infinity;
  const last=metric?'第 '+metric.frame+' 帧 · '+metric.ms+' ms · '+(age<1000?'刚刚':Math.floor(age/1000)+' 秒前'):'等待首帧';
  const result=(title,detail,good=false)=>({title,detail,last,good});
  if(!sys.continuous)return result('识别已暂停','开启自动识别，或用快捷键单次读取');
  if(!sys.game)return result('等待游戏','启动明日方舟 PC 客户端后自动读取');
  if(!sys.available)return result(({minimized:'游戏已最小化',background:'等待游戏前台',covered:'窗口被遮挡',hidden:'游戏不可见',size:'窗口尺寸异常',offscreen:'窗口超出屏幕'})[sys.code]||'等待画面',sys.reason);
  if(sys.problem)return result('读取失败',sys.problem+' · 自动重试中');
  if(!metric)return result(sys.busy?'正在读取首帧':'等待首帧',sys.size+' · 已找到窗口，尚未读到对局');
  if(age>Math.max(2500,(sys.interval||350)*2+metric.ms))return result('等待新帧',last);
  if(!metric.useful)return result('未读到数据',metric.hint||'切到开局信息、商店或休整画面');
  return result('同步中 · '+metric.scene,last,true);
}
const live={processFrame,readFrame,merge,project,status};
if(typeof module!=='undefined')module.exports=live;else root.Live=live;
})(globalThis);
