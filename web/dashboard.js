'use strict';
const insights=Insight.create(DB);
let metric=null,lastLive=null,viewKey='',selection=[],lastObservation=null;
let enemyFrame=null,waveChoice=null,queuedRead=null,lastField=null;
const waveKey=c=>[c.map,c.mode,c.round].join('|');
const amount=n=>Number.isFinite(n)?Math.round(n).toLocaleString('zh-CN'):'—';
const liveStatus=()=>Live.status(sys,metric,Date.now());
function clearFeed(){
  if(['auto','scan'].includes(latest?.source))latest=null;
  enemyFrame=waveChoice=queuedRead=lastField=null;
  metric=lastLive=lastObservation=stable=staged=null;viewKey='';selection=[];readCount=0;
}
function snapshot(){
  const frame=prefs.follow?lastLive:null;
  const {state,seen}=Live.project(api,s,frame);
  return {state,seen,frame};
}
function projections(){
  const {state,seen,frame}=snapshot();
  const observed=prefs.follow&&enemyFrame?.round===state.round?enemyFrame.names:[];
  const group=waveChoice?.key===waveKey(state)?waveChoice.id:'';
  const shop=latest?.source==='manual'?latest.shop:(lastLive||latest)?.shop||[];
  return {...insights.read(state,{seconds:prefs.horizon,casts:prefs.casts,candidates:selection,core:prefs.core&&Boss.canCore(state.boss,state.mode),shop,observed,group}),state,seen,frame};
}
function diagnostic(){
  const status=liveStatus(),r=lastObservation;
  dialog('识别诊断',`<div class="fl"><h3>${str(status.title)}</h3>${b('close','返回本局','','softbtn')}</div>
    <p>${str(status.detail)}</p>
    <table><tbody>${[
      ['窗口',sys.game?(sys.size||'已找到，暂不可见'):'没有找到游戏主窗口'],
      ['焦点',sys.front?'游戏在前台':sys.available?'游戏在后台':'等待游戏'],
      ['采集方式',({window:'Windows 窗口采集',screen:'可见客户区截图'})[sys.method]||'等待取帧'],
      ['自动识别',sys.continuous?'开启 · 最短间隔 '+sys.interval+' ms':'已暂停'],
      ['最近一帧',metric?new Date(metric.time).toLocaleTimeString()+' · '+metric.scene:'未采集'],
      ['采集 / 识别',metric?metric.captureMs+' / '+Math.max(0,metric.ms-metric.captureMs)+' ms':'—'],
      ['有效画面',r?r.width+' × '+r.height:'—'],
      ['读数',r?summary(r):'—'],
      ['上次失败',sys.problem||'无']
    ].map(([k,v])=>`<tr><th>${k}</th><td style="white-space:normal">${str(v)}</td></tr>`).join('')}</tbody></table>
    <p>优先按游戏窗口取帧。最小化会暂停，降级为可见客户区截图时请移开遮挡。若持续无读数，请在游戏中打开商店或对局信息，检查系统简中 OCR 和游戏界面缩放。</p>
    ${r?.notes?.length?'<p class="bad">'+str(r.notes.join('。'))+'</p>':''}
    ${r?'<details><summary>最近一帧识别原文</summary><p>'+str(r.lines.map(l=>l.text).join('　')||'没有可读文字')+'</p></details>':''}
    <div class="flex">${b('page','识别设置','help') }${latest?b('result','核对结果','','primary'):''}</div>`);
}
function statusBar(){
  return `<section class="connection"><button data-go="diagnose" data-v="" id="connection"><i></i><span><strong id="scanner"></strong><small id="scanInfo"></small></span></button>
      <div class="flex actions">${b('themes','换主题')}${b('egg','谁在 C','','plain')}${b('snapshot','截图分享','','softbtn','Ctrl + Shift + S')}${b('example','试读样图','','plain') }${b('file','导入截图') }${b('scan','单次读取') }${b('watch','自动识别','','primary')}</div></section>`;
}
function updateConnection(){
  const status=liveStatus();
  const put=(sel,msg)=>{const e=q(sel);if(e&&e.textContent!==msg)e.textContent=msg};
  put('#scanner',status.title);put('#scanInfo',status.detail);
  const shortcut=q('.connection [data-go="example"],.connection [data-go="returnGame"]');
  if(shortcut){
    const back=sys.game&&!sys.front&&!sys.available;
    shortcut.dataset.go=back?'returnGame':'example';
    shortcut.textContent=back?'返回游戏':'试读样图';
  }
  put('#signal',status.good?'正在同步':status.title);
  q('#signal')?.classList.toggle('online',status.good);
  q('#connection')?.classList.toggle('synced',status.good);
  if(q('#sourceTag'))put('#sourceTag',prefs.follow&&lastLive?(status.good?'实况':'上次读数'):'本局编队');
  const watch=q('[data-go="watch"]');
  if(watch){put('[data-go="watch"]',sys.continuous?'暂停识别':'开启自动识别');watch.classList.toggle('watching',!!sys.continuous)}
}
function liveSummary(proj){
  const {state,seen,frame,boss:d,stack:t}=proj,forecast=api.forecast(state,historyLog),unsettled=metric?.pending||[];
  const labels=[['round','回合',state.round],['money','资金',state.money],['level','终端',state.level?'Lv.'+state.level:'—'],['upgrade','升级',state.upgrade],['','下轮预计',forecast.total]];
  return `<div class="readouts">${labels.map(([k,l,v])=>`<button data-go="${k?'editRound':'economy'}" data-v="" title="${k?'手动校正':'资金明细'}"><small>${l}</small><strong>${fmt(v)}${frame&&unsettled.includes(k)?'<i title="首帧，待确认">·</i>':''}</strong></button>`).join('')}
  <div class="follow">${b('follow','<span id="sourceTag">'+(frame?'实况':'本局编队')+'</span> ⇄','','','切换实况和本局编队')}<small>${seen?'识别上场 '+seen+' 人':frame?'沿用本局编队':'已上场 '+state.lineup.filter(u=>!u.bench).length+' 人'}</small></div>
  ${d.ready?'<button class="quickDamage" data-go="burst"><span>'+str(d.carry||'全队')+' · '+d.seconds+' 秒估算</span><b>'+amount(d.damage)+'</b><span>'+(t.enabled?'叠层 +'+t.total:amount(d.dps)+' DPS')+' ↗</span></button>':''}</div>`;
}
function callouts(proj){
  const {state,strategy:g,stack:t,boss:d}=proj;
  const curr=g.current||g.choices[0],enemy=DB.bosses.find(x=>x.name===d.name);
  const current=g.current?'已选':selection.length?'候选建议':'编队建议';
  return `<section class="intel strategyPick"><div class="intelTitle"><h3>本局策略</h3>${b('chooseStrategy','选择策略','', 'plain')}</div>
    <div class="feature">${curr?face(curr.id,'strategies'):''}<div><small>${current}</small><strong>${str(curr?.name||'待选择')}</strong></div></div>
    <p>${text(curr?.reason||g.hint)}</p>
    <div class="intelActions">${curr?b('strategy','效果',curr.id):''}${g.choices.length?b('recommend','对比建议','','softbtn'):''}${b('meta','从夯到拉','','primary')}</div></section>
  <section class="intel stackPick"><div class="intelTitle"><h3>叠层方法</h3>${b('page','计算器 ↗','tide','plain')}</div>
    <div class="feature">${t.lead&&ops.has(t.lead)?face(t.lead):''}<div><small>${t.pact?str(t.lead)+' · '+str(t.pact)+'　当前 '+(t.permanent+t.temporary)+' 层':'本轮预计'}</small><strong>${t.enabled?'+'+t.total+' 层':t.pact?'待激活':'选择启动干员'}</strong></div></div>
    <p>${t.enabled?'<b>战斗 +'+t.battle+'　休整 +'+t.rest+'</b>　':''}${text(t.hint)}</p>
    ${t.placement?'<p class="placement">'+text(t.placement)+'</p>':''}
    <div class="intelActions">${t.pact?b('pact','校正层数',t.pact):''}${!state.lineup.length?b('demo','叠层示例','','softbtn'):b('stackDetails','改开技数','','softbtn')}</div></section>
  <section class="intel bossPick"><div class="intelTitle"><h3>Boss 伤害</h3>${b('boss',d.name&&!d.assumed?'领袖面板':'选择领袖','','plain')}</div>
    <div class="feature">${enemy?face(enemy.enemyId,'bosses'):''}<div><small>${str(d.name||'未选领袖')} · ${d.seconds} 秒估算</small><strong>${d.ready?amount(d.damage):d.hp?'HP '+amount(d.hp):'等待上场干员'}</strong></div></div>
    ${d.ready?`${d.assumed?'':'<div class="scale"><i style="width:'+Math.min(100,d.percent)+'%"></i></div>'}<p><b>${amount(d.dps)} DPS</b>　${d.assumed?'防 '+d.def+' / 法抗 '+d.res:'预计打掉 '+d.percent+'% HP'}</p>
    <div class="carry">${d.carry?face(d.carry)+'主 C <b>'+str(d.carry)+'</b>　'+d.rows[0].share+'%':'暂无直接输出'}</div>`:'<p>'+text(d.hint)+'</p>'}
    <div class="intelActions">${b('page','查DPS','damage') }${b('burst','伤害明细','','softbtn')}</div></section>`;
}
function observations(){
  const r=latest,watch=currentWatch(),units=r?.units||[],cards=r?.shop||[];
  const sources={example:'演示',file:'导入',manual:'手录',scan:'单帧',auto:'最近有效帧'};
  const chips=Object.entries(r?.counts||{}).map(([p,v])=>b('pact',str(p)+' '+v+' 层',p,'softbtn')).join('');
  const card=x=>b('info',face(x.name)+'<b>'+str(x.name)+'</b><small>'+fmt(x.price)+' 资金</small>',x.name,watch.some(w=>w.name===x.name&&w.have<w.total)?'chosen':'');
  return `<section class="panel observations">
    <div class="fl"><h2>商店与场上</h2><div class="flex"><small>${r?str(sources[r.source]||'样图')+' · '+str(Live.readFrame(DB,r).scene):'等待读取'}</small>${r?b('result','核对结果'):b('diagnose','识别诊断')}</div></div>
    ${cards.length?'<div class="shop">'+cards.map(card).join('')+'</div>':''}
    ${units.length?`<div class="flex fieldUnits">${units.map(x=>b('info',face(x.name)+' '+(x.bench?'备 · ':'')+str(x.name),x.name,'','置信度 '+fmt(x.confidence)+'%')).join('')}</div>`:''}
    ${chips?'<div class="flex">'+chips+'</div>':''}
    ${!cards.length&&!units.length?'<p>'+str(r?summary(r):'打开商店查看商品、追踪目标和上场干员。读数不准时点上方状态查看诊断。')+'</p>':''}
    ${r?.notes?.length?'<p class="bad">'+str(r.notes.join('。'))+'</p>':''}
    <div class="flex">${b('editShop','修正商店') }${b('shopTips','选购建议') }${units.length?b('liveBoard','站位建议','','chosen')+b('readUnits','核对成员'):''}${chips?b('readCounts','核对层数'):''}</div>
    <div class="fl">${flag('overlay',prefs.overlay,'在游戏里标记追踪卡')}${b('clearOverlay','清除投影','','plain')}</div></section>`;
}
function dashboard(){
  const proj=projections();
  return `${statusBar()}<section id="readouts">${liveSummary(proj)}</section><section id="priorities">${priority(proj)}</section><div class="intelGrid" id="intel">${callouts(proj)}</div><div id="tactical">${tactical(proj)}</div>`;
}
function presentLive(force=false){
  if(tab!=='home'||!q('#intel')||dlg.open)return;
  const key=JSON.stringify([s,lastLive?.units,lastLive?.counts,lastLive?.round,lastLive?.money,lastLive?.level,lastLive?.upgrade,
    selection,waveChoice,enemyFrame,lastLive?.covenants,lastLive?.visiblePacts,metric?.pending,latest?.shop,latest?.source,latest?.notes,latest?.scene,prefs.follow]);
  if(!force&&key===viewKey)return;
  const proj=projections();
  const patch=(sel,markup)=>{const node=q(sel);if(!node)return;
    if(node.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
    if(node.dataset.fresh!==markup){node.innerHTML=markup;node.dataset.fresh=markup}};
  patch('#readouts',liveSummary(proj));patch('#intel',callouts(proj));
  patch('#priorities',priority(proj));patch('#tactical',tactical(proj));
  patch('#observations',observations());patch('#tracking',tracking());
  const fields=q('#matchFields');
  if(fields&&!fields.contains(document.activeElement))patch('#matchFields',matchFields());
  viewKey=key;updateConnection();
}
function showAdvice(){
  const {strategy:g}=projections();
  const scores=[...new Set(g.choices.map(x=>x.score))];
  const cup=x=>['超大杯','大杯','中杯'][scores.indexOf(x.score)];
  dialog('这把选什么',`<p>${str(g.hint)}</p>${g.choices.map((x,i)=>`<section class="advice"><div class="fl"><h3>${cup(x)}　${face(x.id,'strategies')} ${str(x.name)}</h3>${b('useStrategy','记为已选',x.id,i?'':'primary')}</div><p>${text(x.reason)}</p><small>${text(x.description)}</small></section>`).join('')}${b('chooseStrategy','查看全部策略')}`);
}
function bossControls(name=''){
  return `<div class="fields bossControls" data-name="${str(name)}">${label('模拟难度',pick('mode',s.mode,DB.modes.map(m=>[m.id,m.name])))}<span class="coreToggle">${Boss.canCore(name||s.boss,s.mode)?flag('bossCore',prefs.core,'隐秘核心'):''}</span></div>`;
}
function refreshBossPanel(){
  if(!dlg.open)return;
  Boss.refresh(s.boss,s.mode,prefs.core,dlg);
  const controls=dlg.querySelector('.bossControls');
  if(controls){
    const mode=controls.querySelector('select'),core=controls.querySelector('.coreToggle');
    if(mode!==document.activeElement)mode.value=s.mode;
    const on=Boss.canCore(controls.dataset.name||s.boss,s.mode);
    if(on!==!!core.querySelector('input'))core.innerHTML=on?flag('bossCore',prefs.core,'隐秘核心'):'';
    else if(on)core.querySelector('input').checked=prefs.core;
  }
  for(const btn of dlg.querySelectorAll('.bossList button'))btn.classList.toggle('chosen',btn.dataset.v===s.boss);
  if(q('#burstStats'))updateBurst();
}
function showBossPanel(){
  dialog('本局领袖',bossControls()+Boss.panel(s.boss,s.mode,prefs.core,false,true)+
    '<div class="bossList">'+DB.bosses.map(o=>b('bossDetails',face(o.enemyId,'bosses')+str(o.name),o.name,s.boss===o.name?'chosen':'')).join('')+'</div>'+
    '<div class="fl">'+b('setBoss','清除领袖','','plain')+b('burst','查伤害','','primary')+'</div>');
}
function showBurst(){
  dialog('伤害明细',bossControls()+Boss.panel(s.boss,s.mode,prefs.core,false,true)+
    '<div class="fl">'+label('输出时间',pick('horizon',prefs.horizon,[10,15,20,30,45,60,90].map(n=>[n,n+' 秒'])))+b('boss','换领袖')+
    '</div><section id="burstStats"></section><div class="flex">'+b('page','查DPS','damage','primary')+b('meta','从夯到拉')+'</div>');
  updateBurst();
}
function updateBurst(){
  const {boss:d}=projections();
  const node=q('#burstStats');
  const markup=`${d.ready?`<p>${text(d.detail)} ${d.hp?' · HP '+amount(d.hp):''}</p><h2>${amount(d.damage)} 伤害　${amount(d.dps)} DPS</h2>
      ${d.hp?`<div class="scale"><i style="width:${Math.min(100,d.percent)}%"></i></div>
      <p>${d.damage<d.hp?'还差 '+amount(d.hp-d.damage)+' 伤害':'理论溢出 '+amount(d.damage-d.hp)+' 伤害'}</p>`:''}
      ${d.rows.map(x=>`<div class="fl">${face(x.name)}<div class="grow">${str(x.name)}　<small>${str(x.skill)}</small></div><b>${amount(x.damage)}　${x.share}%</b></div>`).join('')}`:''}
    <p>${text(d.hint)}</p>`;
  if(node&&node.dataset.markup!==markup){node.innerHTML=markup;node.dataset.markup=markup}

}
function showStack(){
  const t=projections().stack;
  dialog('本轮叠层试算',`<h3>${str(t.lead||'未选择启动干员')}　${str(t.pact)}</h3>
    ${label('假设本轮开技次数',num('casts',prefs.casts,999,0))}
    <p>${text(t.hint)}</p><p>${text(t.placement)}</p>
    ${t.enabled?'<h3>战斗 +'+t.battle+'　休整 +'+t.rest+'　合计 +'+t.total+'</h3>':''}
    <small>按推荐站位计算。</small>${b('page','逐回合计算','tide','primary')}`);
}
function priority({buy}){
  const pick=buy.shop.find(x=>x.affordable!==false),x=pick||buy.missing[0]||buy.shop[0];
  return `<div class="priorityRow">${x?face(x.name):''}<div class="grow">
    <strong>${x?(pick?'先抓 ':buy.missing.length?'缺牌看 ':'钱不够，先等 ')+str(x.name):'叠层选购'}${x?.price!=null?'　<small>'+x.price+' 资金</small>':''}</strong>
    <p>${text(x?.reason?.split(' · ').slice(0,2).join(' · ')||buy.hint)}</p></div>${b('suggest','选购清单','','softbtn')}</div>`;
}
function tactical({state,seen,frame,wave}){
  const active=Object.entries(api.bonds(state)).filter(([n,p])=>p.active);
  const visible=frame?.visiblePacts||[];
  const opening=frame?.covenants||[],incomplete=opening.filter(p=>p.incomplete).map(p=>p.name);
  const row=wave.rows[0];
  const matches=visible.length?visible:active.map(([n])=>n);
  return `<section class="panel pactFeed"><div class="fl"><h3>${visible.length?'顶栏盟约':'盟约激活估算'}　${matches.length}</h3>
    <small>${visible.length?'屏幕可见':seen?'按已识别成员':'按本局编队'}</small></div>
    <div class="flex">${matches.map(n=>b('pact',str(n)+(frame?.counts?.[n]!=null?' '+frame.counts[n]+'层':''),n,'softbtn')).join('')||'<small>还未检测到已激活的盟约</small>'}</div>
    ${opening.length?`<div class="fl"><small>开局盟约 ${opening.length} · 不完整 ${incomplete.length}</small>${b('bans','禁用 '+state.bans.length+' 人','','plain')}</div>${incomplete.length?'<small>'+str(incomplete.join('、'))+'</small>':''}`:''}</section>
    <section class="panel waveFeed"><div class="fl"><h3>本轮敌情　<small>${str(wave.source)}</small></h3>${b('wave','怪物特性','','plain')}</div>
    <strong>${str(wave.map)} · ${str(wave.group||wave.mode)}</strong>
    ${state.enemies.length?'<strong class="reported">'+str(state.enemies.join(' · '))+'</strong>':''}
    <p>${row?str(row.name)+'　'+text(row.trait).slice(0,80):text(wave.hint)}</p>
    <small>${wave.observed?.length?'读到 '+str(wave.observed.join('、')):row?str(wave.hint):''}</small></section>`;
}
function showBuy(){
  const {buy}=projections(),wanted=currentWatch();
  const rows=items=>items.map((x,i)=>`<article class="advice"><div class="fl">${face(x.name)}<div class="grow"><b>${i+1}　${str(x.name)}</b> <small>${x.price??'—'} 资金 · ${str(x.action)}</small></div>
    ${b('mark',wanted.some(w=>w.name===x.name)?'取消追踪':'追踪',x.name,'softbtn')}</div><p>${text(x.reason)}</p></article>`).join('');
  dialog('叠层选购清单',`<h3>商店优先级</h3>${rows(buy.shop)||'<p>这波没刷到合适的牌。</p>'}
    <h3>下次刷新留意</h3>${rows(buy.missing)||'<p>暂时不缺牌。</p>'}
    <small>${text(buy.hint)}　折扣看商店。</small>${b('editShop','修正商店')}`);
}
function showWave(){
  const w=projections().wave;
  dialog('怪物种类与特性',`<div class="fl"><strong>${str(w.map)} · 第 ${w.round} 回合</strong><small>${str(w.source)}</small></div>
    <p>${str(w.mode)}　${text(w.hint)}</p><div class="flex">${b('group','自动匹配','',w.source!=='手动推演'?'chosen':'')}
    ${w.groups.map(g=>b('group',str(g.name),g.id,g.id===w.groupId?'chosen':'')).join('')}</div>
    ${w.rows.map(x=>`<article class="advice"><div class="fl"><h3>${str(x.name)} ${x.count==null?'':'× '+x.count}</h3><small>${x.observed?'已读到敌名':'推演'}</small></div>
      <div>生命 ${amount(x.hp)}　攻击 ${amount(x.atk)}　防御 ${x.def}　法抗 ${x.res}</div><p>${text(x.trait)}</p></article>`).join('')||'<p>打开局内敌情，或在棋盘选地图和难度。</p>'}
    ${b('page','前往站位棋盘','board','primary')}`);
}
