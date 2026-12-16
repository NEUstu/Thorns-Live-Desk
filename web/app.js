'use strict';
const q=s=>document.querySelector(s), desk=q('#desk'),dlg=q('#popup'),bridge=window.chrome?.webview;
const api=createMatch(DB),{ops,gear}=api,send=(action,p={})=>bridge?.postMessage({action,...p});
const str=x=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const text=x=>str(String(x??'').replace(/<[$@][^>]*>|<\/>/g,''));
const b=(action,label,v='',cls='',title='')=>`<button data-go="${action}" data-v="${str(v)}" title="${str(title)}" class="${cls}">${label}</button>`;
const fmt=n=>n==null?'—':n;
const pick=(key,v,options)=>`<select aria-label="${key}" data-field="${key}">${options.map(o=>{
  const [id,name]=Array.isArray(o)?o:[o,o];return `<option value="${str(id)}" ${String(id)===String(v)?'selected':''}>${str(name)}</option>`;
}).join('')}</select>`;
const label=(name,f)=>`<label class="control">${name}${f}</label>`;
const flag=(key,on,name)=>`<label class="check"><input type="checkbox" data-field="${key}" ${on?'checked':''}> ${name}</label>`;
const num=(key,v,max=999,min=0)=>`<input type="number" min="${min}" max="${max}" value="${v??''}" placeholder="—" data-field="${key}" aria-label="${key}">`;
const face=(name,dir=gear.has(name)?'equipment':'operators')=>{
  const skin=dir==='operators'&&prefs.outfits?.[name];
  return `<img class="face" loading="lazy" draggable="false" alt="${str(name)}" src="/assets/${skin?'skins':dir}/${encodeURIComponent(skin||name)}.webp">`;
};
document.addEventListener('error',e=>{
  const el=e.target;
  if(el instanceof HTMLImageElement&&el.classList.contains('face')){
    if(el.src.includes('/skins/'))el.src='/assets/operators/'+encodeURIComponent(el.alt)+'.webp';
    else{const tile=document.createElement('span');tile.className='face unknown';tile.textContent='◇';el.replaceWith(tile)}
  }
},true);
const names=(s,n)=>s.includes(n)?s.filter(x=>x!==n):[...s,n];
const tabs={home:'本局',library:'图鉴',plan:'阵容规划',board:'站位棋盘',tide:'叠层计算器',damage:'查DPS',training:'养成',history:'战绩',help:'设置'};
const descriptions={
  home:['卫戍协议助手','追踪商店、核对禁用，随回合切换目标编队。'],
  library:['盟约档案','查看普通和精锐特质、转职配方、策略与敌人。'],
  training:['干员养成档案','登记练度、技能和模组，套用到本局编队。'],
  plan:['阵容规划','设置关键干员和目标盟约，搜索当前局的可用路线。'],
  board:['站位棋盘','按地图和回合推演敌人路线，调整面向与站位。'],
  tide:['盟约叠层计算器','空弦、霍尔海雅、陨星　/　逐笔核对战斗与休整收益。'],
  damage:['查DPS','对比主 C、技能循环和装备收益。'],
  history:['对局记录','查看各回合资金、阵容和近期通关表现。'],
  help:['助手设置','快捷键、窗口、识别选项与数据来源。']
};
const types={ops:'干员',gear:'装备',strategies:'策略',pacts:'盟约',bosses:'领袖',enemies:'敌人'};
const roleNames={damage:'输出',tank:'承伤',support:'辅助',economy:'经济',stack:'叠层'};
const initial=()=>({q:'',pact:'',tier:0,role:'',only:false,marked:false,ban:false});
let s=api.blank(),book=[],historyLog=[],prefs={hideKey:83,scanKey:66,delay:350,liveVersion:2,watchLive:true,follow:true,casts:10,horizon:30,core:false,zoom:100,overlay:false,continuousPanel:false,autoRoster:false,autoRecord:false,autoBuy:false,attention:[],tracked:[],theme:'thorns',autoDock:true},savedUndo=[];
let tab='home',kind='ops',filter=initial(),sys={},latest=null,staged=null,toastTimer,attached=false,stable=null,readCount=0,previewTeam=null,day='0',filterMode='all';
const storeKey='thorns.s2',clone=x=>structuredClone(x);

try{
  const data=JSON.parse(localStorage.getItem(storeKey));
  if(data){
    s=api.sanitize(data.match);book=data.book;historyLog=data.history;prefs={...prefs,...data.prefs};
    if(!data.prefs?.liveVersion&&prefs.delay===2400)prefs.delay=350;
    if((data.prefs?.liveVersion||0)<2){prefs.overlay=false;prefs.liveVersion=2}
  }
}catch{}
prefs.watchLive=true;
if(!Object.hasOwn(portraits,prefs.theme))prefs.theme="thorns";
function save(){
  try{localStorage.setItem(storeKey,JSON.stringify({match:s,book,history:historyLog,prefs}))}
  catch{toast('本地空间不足，请导出备份')}
}
function toast(t){
  const box=(dlg.open&&dlg.querySelector('.feedback'))||q('#notice');
  clearTimeout(toastTimer);box.textContent=t;box.hidden=false;
  toastTimer=setTimeout(()=>box.hidden=true,4200);
}
function dialog(title,html,large=false){
  if(photo&&!html.includes('class="photoPreview"'))discardPhoto();
  q('#notice').hidden=true;
  dlg.className=large?'large':'';
  dlg.innerHTML=`<div class="fl modal-top"><h2>${str(title)}</h2>${b('close','×','','plain')}</div><div class="modal-body">${html}</div><div class="feedback" hidden></div>`;
  if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
function download(name,content){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),18000);
}
function apply(patch,repaint=true,remember=true){
  const n=api.sanitize({...s,...patch});
  if(remember){savedUndo.push(s);if(savedUndo.length>35)savedUndo.shift()}
  s=n;save();if(repaint)render();
  refreshBossPanel();
}
const currentWatch=()=>api.watch(s,book.filter(x=>prefs.tracked.includes(x.id)));
const lookup=(id,cat)=>DB[cat].find(o=>o.name===id||o.id===id);
function overlay(payload){
  if(!sys.game)return toast('未发现游戏窗口，请先打开明日方舟。');
  send('overlay',{overlay:api.project(payload)});toast('切回游戏可查看 28 秒站位投影。');
}
function damageContext(){
  const {state}=snapshot();
  return {...ctx(),...state,bonds:api.bonds(state),bossProfile:Boss.read(state.boss,state.mode,prefs.core),latestMatch:damageContext};
}
function ctx(){
  return {...clone(s),db:DB,bonds:api.bonds(s),toast,download,overlay,apply:patch=>{
    apply(patch);if(patch.stages)toast('阶段已同步到本局追踪。可在「本局」保存阵容。');
  }};
}
function go(id){
  if(!tabs[id])return;
  tab=id;dlg.close();render();q('#scroll').scrollTop=0;
}
function host(){
  const key=[sys.top,sys.compact].join();
  if(q('#native').dataset.key!==key){
    q('#native').dataset.key=key;
    q('#native').innerHTML=`<span class="signal" id="signal"></span>`+b('pin',sys.top?'已置顶':'置顶','',sys.top?'lit':'')+b('toggle',sys.compact?'展开':'侧栏');
  }
  updateConnection();
}
function render(){
  document.body.dataset.page=tab;viewKey="";
  paintTheme();
  q('#nav').innerHTML=Object.entries(tabs).map(([k,v])=>b('page',v,k,tab===k?'selected':'')).join('');
  q('#nav .selected')?.scrollIntoView({inline:'nearest',block:'nearest'});
  const [title,caption]=descriptions[tab];
  q('#hero').innerHTML=`<div class="wrap mast">
    <div class="hero-copy"><div class="eyebrow">卫戍协议　 /　规程　序列 Ⅰ</div>
      <h1>${title}</h1><p>${caption}</p></div>
    <div class="marine"><i></i><i></i><i></i><i></i><img src="${avatar(prefs.theme)}" alt="${portraits[prefs.theme][0]}"></div></div>`;
  desk.innerHTML='<div id="page"></div>';
  const el=q('#page');
  if(tab==='home')el.innerHTML=home();
  if(tab==='library'){el.innerHTML=library();cards()}
  if(tab==='history')el.innerHTML=records();
  if(tab==='help')el.innerHTML=settings();
  if(tab==='tide')Ledger.mount(el,ctx());
  if(tab==='training')Training.mount(el,ctx());
  if(tab==='plan'||tab==='board')Planner.mount(el,ctx(),tab);
  if(tab==='damage')Promise.resolve(Damage.mount(el,damageContext())).catch(e=>toast(e.message));
  host();
}
function activeRow(bonds){
  return DB.pacts.filter(p=>bonds[p.name].count||s.goals.includes(p.name)||bonds[p.name].permanent||bonds[p.name].temporary)
    .sort((a,b)=>Number(bonds[b.name].active)-Number(bonds[a.name].active)||Number(s.goals.includes(b.name))-Number(s.goals.includes(a.name)))
    .map(p=>{const x=bonds[p.name];return b('pact',`${s.goals.includes(p.name)?'★ ':''}${p.name} <b>${x.count}/${p.activateCount}</b>　${x.permanent+x.temporary} 层`,p.name,x.active?'chosen':'')}).join('');
}
function tracking(){
  const watch=currentWatch(),done=watch.filter(x=>x.have>=x.total).length;
  return `<section class="panel"><div class="fl"><h2>购买追踪　<small>${done} / ${watch.length}</small></h2>${b('page','＋ 选卡','library')}</div>
    ${s.stages.length?flag('autoStage',s.autoStage,'按回合切换阶段')+`<p>当前　${str(s.autoStage?s.stages.find(t=>s.round>=t.from&&s.round<=t.to)?.name||'成型阵容':'当前阵容')}</p>`:''}
    <div class="progress"><i style="width:${100*done/Math.max(1,watch.length)}%"></i></div>
    <div class="tracklist">${watch.map(x=>`<div class="fl track ${x.have>=x.total?'done':''}">
      ${b('info',face(x.name),x.name,'facebtn')}<div class="grow"><strong>${x.key?'★ ':''}${x.name}</strong><small>${s.bans.includes(x.name)?'本局禁用':str(x.source)}</small></div>
      ${b('minus','−',x.name)}<span>${x.have}/${x.total}</span>${b('plus','＋',x.name)}${b('skip','×',x.name,'plain','取消追踪')}</div>`).join('')||'<p class="empty">将干员加入编队，或在图鉴单独追踪干员和装备。商店刷到时在助手里高亮。</p>'}</div>
    <div class="fl">${b('markAll','恢复追踪','','plain')}${b('options','候选与升本')}${b('phases','回合阶段')}</div></section>`;
}
function matchFields(){
  const income=api.forecast(s,historyLog),alerts=[...s.bans,...s.incomplete].filter(n=>prefs.attention.includes(n)||s.goals.includes(n)||s.lineup.some(u=>u.name===n));
  return `<section class="panel"><div class="fl"><h2>本局信息</h2>${b('new','开新局','','plain')}</div>
    <div class="fields">${label('当前回合',num('round',s.round,30,1))}${label('剩余资金',num('money',s.money))}${label('终端等级',num('level',s.level,6,1))}</div>
    ${s.upgrades.filter(x=>x.round===s.round&&x.level>s.level).map(x=>b('options','第 '+x.round+' 回合提醒　升级至 '+x.level+' 级','','chosen')).join('')}
    <div class="forecast"><div><small>下回合预计资金</small><strong>${fmt(income.total)}</strong></div><div>${b('economy','资金明细','','plain')}<small>${income.source}</small></div></div>
    ${label('本局策略',pick('strategy',s.strategy,[['','未选择策略'],...DB.strategies.map(x=>[x.id,x.name+' · '+x.initiator])]))}
    ${s.strategy?b('strategy','查看策略效果',s.strategy,'plain'):''}
    <div class="fl">${b('bans','禁用 '+s.bans.length+' 人 · 缺席 '+s.incomplete.length+' 组','','softbtn')}${b('boss',str(s.boss||'选择领袖'))}</div>
    ${s.map||s.enemies.length?`<div class="flex">${str(s.map)} ${s.enemies.map(n=>lookup(n,'enemies')?b('enemy',str(n),n):str(n)).join(' ')}</div>`:''}
    ${alerts.length?`<p class="bad">重点关注受限　${str(alerts.join('、'))}</p>`:''}
    </section>`;
}
function home(){
  const deployed=s.lineup.filter(u=>!u.bench),other=s.lineup.filter(u=>u.bench);
  const bonds=api.bonds(s);
  const loc=s.lineup;
  const cells=Array.from({length:Math.max(s.capacity,deployed.length)},(_,i)=>{
    const u=deployed[i];
    if(!u)return b('page',`<b>＋</b><small>${String(i+1).padStart(2,'0')}</small>`,'library','slot free','选择干员');
    return b('unit',face(u.name)+`<strong>${u.name}</strong>${u.elite?'<em>精锐</em>':''}${s.bans.includes(u.name)?'<em class="red">禁用</em>':''}${u.key?'<i>★</i>':''}`,loc.indexOf(u),'slot '+(s.target===u.name?'chosen':''),'点击设置，右键移除');
  }).join('');
  return `${dashboard()}<div class="matchLayout">
  <div id="observations">${observations()}</div>
  <div id="sideRail"><div id="tracking">${tracking()}</div><div id="notes">${notes()}</div></div>
  <div id="roster"><section class="panel"><div class="fl"><div class="fl"><h2>${str(s.name)}</h2>${b('rename','编辑','','plain')}${b('capacity',deployed.length+' / '+s.capacity,'','softbtn','切换人数上限')}</div>
      <div class="flex">${savedUndo.length?b('undo','撤销','','plain'):''}${b('saved','我的阵容')}${b('save','保存')}${b('share','分享 / 导入','','primary')}</div></div>
      <div class="slots" style="--n:${s.capacity}">${cells}</div>
      ${other.length?'<div class="flex">整备区'+other.map(u=>b('unit',u.name,loc.indexOf(u))).join('')+'</div>':''}
      <div class="fl"><small>${deployed.length?'点击头像调整精锐、装备及主算对象':'选择空位上阵，或载入一套示例'}</small><div class="flex">${!deployed.length?b('demo','叠层示例','','plain'):b('page','站位与朝向','board')}${b('page','规划阵容 →','plan','primary')}</div></div>
      <hr><div class="fl"><h3>盟约进度</h3>${b('goals','＋ 设定目标','','plain')}</div>
      <div class="flex badges">${activeRow(bonds)||'<small>上阵后显示激活人数。点盟约可编辑层数。</small>'}</div>
      <div class="fl"><small>${Object.values(bonds).filter(p=>p.active).length} 个已激活</small><div class="flex">${b('page','叠层计算器','tide')}${b('page','查DPS →','damage')}</div></div>
    </section>
    </div>
  <div id="matchFields">${matchFields()}</div>
  <div class="fl" id="finish">${b('end','结算本局','','primary')}<small>记录保存在本机，可导出备份</small></div>
  </div>`;
}
function library(){
  return `<section class="panel"><div class="fl"><div class="flex">${Object.entries(types).map(([k,n])=>b('kind',n,k,kind===k?'primary':'')).join('')}<small id="count"></small></div>${b('page','返回编队 '+s.lineup.length+' 人','home')}</div>
    <div class="flex tools"><input id="query" type="search" value="${str(filter.q)}" placeholder="名称、拼音首字母、技能或效果">
    ${['ops','gear'].includes(kind)?pick('tier',filter.tier,['全部等阶',1,2,3,4,5,6].map((v,i)=>[i,i?i+' 阶':v])):''}
    ${kind==='ops'?pick('pact',filter.pact,[['','全部盟约'],...DB.pacts.map(p=>p.name)])+pick('role',filter.role,[['','全部定位'],...Object.entries(roleNames)])+flag('only',filter.only,'本局可选')+flag('ban',filter.ban,'标记禁用'):''}
    ${kind==='gear'?pick('role',filter.role,[['','装备类型'],'攻击','防御','生存','技力','经济','盟约','其他','转职']):''}
    ${['gear','ops'].includes(kind)?flag('marked',filter.marked,'追踪中'):''}${b('reset','重置','','plain')}</div>
    <div id="grid" class="${kind}"></div></section>`;
}
function cards(){
  const rows=DB[kind],term=filter.q.trim().toLowerCase(),watch=currentWatch();
  const grid=q('#grid');if(!grid)return;
  let n=0;
  grid.innerHTML=rows.map((o,i)=>{
    const name=o.name,hero=kind==='ops',item=kind==='gear',bad=s.bans.includes(name);
    const tags=hero?api.tags({name}):item?o.categories:[];
    const tracked=watch.some(x=>x.name===name);
    if(filter.tier&&o.tier!==filter.tier||filter.only&&(bad||o.inShopPool===false)||filter.pact&&!tags.includes(filter.pact)||filter.marked&&!tracked)return '';
    if(filter.role&&!(item?(filter.role==='转职'?o.transformBond:tags.includes(filter.role)):DB.roles[name]?.roles.includes(filter.role)))return '';
    if(term&&!JSON.stringify([name,DB.initials[name],tags,o.profession,o.initiator,o.normal,o.elite,o.skills,o.description,o.normalSkill,DB.effects[name]]).toLowerCase().includes(term))return '';
    n++;
    const desc=hero?tags.join(' · '):item?o.normal.effectDescription:kind==='pacts'?DB.effects[name][0].text:kind==='strategies'?o.initiator:o.description;
    const key=hero||item?name:kind==='bosses'?o.enemyId:o.id;
    return `<article class="dex ${bad&&hero?'banned':''}">${b('detail',`${kind==='pacts'?'':face(key,hero?'operators':item?'equipment':kind)}<b>${str(name)}</b><small>${text(desc)}</small>${o.tier?'<em>'+o.tier+'阶'+(o.diy?' · 自选':o.inShopPool===false?' · 轮替':bad?' · 禁用':'')+'</em>':''}`,i,'dexcard',name+'　'+desc)}
    ${hero||item?`<div>${b('mark',tracked?'已追踪':'追踪',name,tracked?'chosen':'plain')}${hero?b(filter.ban?'ban':'add',filter.ban?(bad?'解禁':'禁用'):'＋ 上阵',name,'plain'):b('equipTo','装备',name,'plain')}</div>`:''}</article>`;
  }).join('')||'<p>无匹配项，请调整筛选条件。</p>';
  q('#count').textContent=n+' 项';
}

function inspect(cat,o,i=-1){
  if(!o)return;
  const n=o.name,u=s.lineup[i];
  const follow=b('attention',prefs.attention.includes(n)?'取消关注':'特别关注',n);
  let html='';
  if(cat==='ops'){
    html=`<div class="flex profile">${face(n)}<div><b>${o.tier} 阶 · ${o.profession||''} / ${o.subProfession||''}</b><p>${api.tags(u||o).join(' · ')}</p>${str(o.obtain||'')}</div>${follow}</div>
      ${o.skins?.length?label('助手头像',pick('skin:'+n,prefs.outfits?.[n]||'',[['','默认头像'],...o.skins.map(x=>[x.id,x.name])])):''}
      <div class="pair">${['normal','elite'].map((key,j)=>{
        const stat=o[key+'Stats'],skill=o[key+'Skill'];
        return `<div><h3>${j?'精锐':'普通'}</h3><p>${text(o[key].traits.map(t=>t.traitDescription).join(' / ')||'无额外特质')}</p>
        ${stat?`<small>攻击 ${stat.atk}　防御 ${stat.def}　生命 ${stat.hp}</small>`:''}
        ${skill?`<p><b>${str(skill.name)}</b> · ${skill.spCost} 技力</p><small>${text(skill.description)}</small>`:''}</div>`
      }).join('')}</div>`;
    if(u){
      const binding=(k,v,records)=>pick(k+':'+i,v??'default',[['default','默认'],...(k==='module'?[['','不携带']]:[]),...(records||[]).map(t=>[t.id,t.name])]);
      html+=`<div class="fields">${label('技能',binding('skill',u.skill,o.skills))}${label('模组',binding('module',u.module,o.modules))}${label('潜能',pick('potential:'+i,u.potential||1,[1,2,3,4,5,6]))}</div>
      <div class="flex">${u.equipment.map((n,j)=>b('removeEq',face(n)+n+' ×',i+':'+j)).join('')}</div>
      ${label('携带装备',pick('gear:'+i,'',[['','＋ 选择装备'],...DB.gear.map(x=>x.name)]))}
      <div class="flex">${b('elite',u.elite?'还原普通':'升为精锐',i)}${b('bench',u.bench?'上阵':'转入整备',i)}${b('key',u.key?'取消关键':'关键干员',i)}
      ${!u.bench?b('lead','设为主算',i):''}${b('remove','移除',i,'bad')}</div>`;
    }else html+=`<div class="flex">${b('ban',s.bans.includes(n)?'解禁':'本局禁用',n)}${b('mark','切换追踪',n)}${b('reserve','加入整备',n)}${b('add','上阵',n,'primary')}</div>`;
  }
  if(cat==='gear'){
    const p=Object.keys(DB.pairs).find(k=>DB.pairs[k].includes(n));
    html=`<div class="flex profile">${face(n)}${o.tier} 阶 · ${o.categories.join(' / ')}</div>
      <h3>普通</h3><p>${text(o.normal.effectDescription)}</p><h3>精锐</h3><p>${text(o.elite?.effectDescription||'没有额外说明')}</p>
      <p>${p?'与变形同构体搭配可获得「'+p+'」':''}${o.sources?'　来源 '+o.sources.join('、'):''}</p>
      ${n==='变形同构体'?Object.entries(DB.pairs).map(([p,items])=>'<p>'+p+'　'+items.join(' / ')+'</p>').join(''):''}
      <div class="flex">${b('mark','切换追踪',n)}${b('equipTo','分配给干员',n,'primary')}</div>`;
  }
  if(cat==='strategies')html=`<p>${str(o.initiator)}　初始生命 ${o.initialHp}</p><p>${text(o.description)}</p><small>${str(o.unlockRequirement)}</small>${b('useStrategy','设为本局策略',o.id,'primary')}`;
  if(cat==='pacts'){
    html=DB.effects[n].map(v=>`<h3>${str(v.condition||'激活效果')}</h3><p>${text(v.text)}</p>`).join('')+
      `<div class="fields">${label('永久层数',num('perm',s.layers[n]?.permanent||0,99999))}${label('临时层数',num('temp',s.layers[n]?.temporary||0,99999))}</div>
      <div class="flex">${follow}${b('filterPact','查看干员',n)}${b('layer','保存层数',n,'primary')}</div>`;
  }
  if(cat==='enemies'||cat==='bosses'){
    html=`<p>${text(o.description)}</p>${(o.abilities||o.abilityList||[]).map(x=>'<p>'+text(x)+'</p>').join('')}`;
    if(cat==='bosses')html=bossControls(n)+Boss.panel(n,s.mode,prefs.core)+b('setBoss','设为本局领袖',n,'primary')+
      `<details><summary>技能详情</summary>${html}</details><details><summary>各难度血量 / 隐秘核心</summary>${(o.hp||[]).map(x=>`<div class="fl"><span>${str(x.name)}</span><b>${x.hp?.toLocaleString()}　${Boss.canCore(n,x.mode)?x.coreHp.toLocaleString():''}</b></div>`).join('')}</details>`;
    else html=`<strong>生命 ${o.hp}　攻击 ${o.atk}　防御 ${o.def}　法抗 ${o.res}</strong>`+html;
  }
  dialog(n,html,cat==='ops');
}
function options(){
  dialog('候选干员与升本提醒',`<h3>可替换候选组</h3><p>每组选够指定人数后自动停止追踪其他候选，禁用干员自动排除。已设置回合阶段时优先使用阶段内的候选。</p>
    ${s.groups.map((g,i)=>`<div class="fl item"><span>${g.lineup.map(o=>o.name).join('、')}　选 ${g.need}</span>${b('dropGroup','删除',i)}</div>`).join('')}
    <textarea id="gNames" rows="2" placeholder="输入候选干员，以空格或顿号分隔，如棘刺、空弦、陨星"></textarea>
    <div class="fl">${label('选取人数',num('need',1,26,1))}${b('addGroup','加入候选组','','primary')}</div>
    <hr><h3>终端升级提醒</h3><p>到达指定回合且终端等级不足时，会在本局页和识别标记层提示。</p>
    ${s.upgrades.map((x,i)=>`<div class="fl item"><b>第 ${x.round} 回合 · ${x.level} 级</b>${b('dropReminder','删除',i)}</div>`).join('')}
    <div class="fields">${label('回合',num('atRound',s.round,30,1))}${label('目标等级',num('atLevel',Math.min(6,(s.level||1)+1),6,1))}</div>${b('addReminder','设置提醒','','primary')}`);
}
function editShop(){
  const items=[...ops.keys(),...gear.keys()];
  dialog('核对商店',`<p>按从左到右的顺序填写干员或装备名，空位留空。价格以游戏画面为准。</p>
    <datalist id="stock">${items.map(x=>`<option value="${str(x)}"></option>`).join('')}</datalist>
    ${Array.from({length:6},(_,i)=>{
      const card=latest?.shop.find(x=>x.slot===i);
      return `<div class="fl"><b>${i+1}</b><input class="grow" list="stock" autocomplete="off" id="product${i}" value="${str(card?.name)}" placeholder="商品名称">${num('price'+i,card?.price,99)}</div>`;
    }).join('')}${b('setShop','应用并查看建议','','primary')}`);
}
function shopTips(){
  const targets=currentWatch(),bonds=api.bonds(s);
  const list=(latest?.shop||[]).map(card=>{
    const name=card.name,needed=targets.find(x=>x.name===name&&x.have<x.total),reasons=[];
    let score=0;
    if(needed){score+=needed.key?95:65;reasons.push((needed.key?'关键目标':'追踪目标')+' · 还缺 '+(needed.total-needed.have))}
    if(ops.has(name)){
      if(!s.lineup.some(u=>!u.bench&&u.name===name)){
        for(const p of api.tags(card)){
          const next=bonds[p].count+1;
          if(!bonds[p].active&&next===lookup(p,'pacts').activateCount){score+=22;reasons.push('可激活'+p)}
          if(s.goals.includes(p)){score+=9;reasons.push('目标'+p)}
        }
      }
      if((s.owned[name]||0)%3===2){score+=30;reasons.push('可合成精锐')}
    }else for(const u of s.lineup){
      for(const p of s.goals)if((name==='变形同构体'&&u.equipment.some(item=>DB.pairs[p]?.includes(item)))||(DB.pairs[p]?.includes(name)&&u.equipment.includes('变形同构体'))){
        score+=28;reasons.push(u.name+' 转职'+p);
      }
    }
    if(s.money!=null&&card.price>s.money){score-=200;reasons.push('资金不足')}
    if(s.bans.includes(name)){score-=300;reasons.push('本局禁用，请检查识别')}
    return {name,score,price:card.price,reasons};
  }).sort((a,b)=>b.score-a.score);
  dialog('本轮选购建议',`<p>依次考虑关键追踪、一般追踪、合成和盟约。假定新干员可直接上阵，未计入换人损失。购买后点「已购」更新进度，资金由识别或手动录入。</p>
  ${list.map(x=>`<div class="fl item">${face(x.name)}<div class="grow"><b>${x.name}　${fmt(x.price)} 资金</b><small>${x.reasons.join(' · ')||'无直接收益'}</small></div>${b('bought','已购 '+(s.owned[x.name]||0),x.name,x.score>0?'primary':'')}</div>`).join('')||'<p>请先读取商店，或手动录入商品。</p>'}${b('editShop','录入或修正商店')}`);
}
function phases(){
  dialog('回合阶段',`<p>把当前编队存为指定回合的追踪目标。自动切换只影响购买清单，点击「载入」可替换当前编队。</p>
  ${s.stages.map((t,i)=>`<div class="fl item"><div>R${t.from}–${t.to}　${str(t.name)}<small>${str(t.lineup.map(u=>u.name).join(' / '))}</small></div>${b('loadPhase','载入',i)}${b('delPhase','删除',i)}</div>`).join('')}
  <div class="fields">${label('阶段名称','<input id="phaseName" maxlength="36" value="过渡">')}${label('从',num('from',s.round))}${label('到',num('to',Math.min(s.round+2,30)))}</div>${b('addPhase','保存当前阵容到阶段','','primary')}`);
}
function showBook(){
  const conflict=t=>t.lineup.filter(u=>s.bans.includes(u.name)).length;
  dialog('我的阵容',`<p>按本局禁用人数排序。勾选后可同时追踪多套阵容，重复需求合计。</p>
    <input type="search" id="findTeam" placeholder="搜索阵容或干员">
    ${[...book].sort((a,b)=>conflict(a)-conflict(b)).map(t=>`<div class="item stored">
      <div class="fl">${flag('track:'+t.id,prefs.tracked.includes(t.id),str(t.name))}<small>${conflict(t)?'禁用 '+conflict(t)+' 人':'可用'}　${t.stages.length} 阶段</small></div>
      <p>${str(t.lineup.map(u=>u.name).join('、'))}</p>
      <div class="flex">${b('restore','载入',t.id,'primary')}${b('repair','载入并规划修补',t.id)}${b('delSave','删除',t.id,'bad')}</div></div>`).join('')||'<p>暂无存档。先在本局编辑编队，再点保存。</p>'}`);
}
function saveForm(){
  dialog('保存新阵容',`<input id="saveName" maxlength="48" value="${str(s.name)}"><textarea id="note" placeholder="配队或运营笔记" rows="4" maxlength="2000">${str(s.note)}</textarea>${b('saveOK','存入我的阵容','','primary')}`);
}
function showShare(){
  dialog('阵容分享与攻略导入',`<p>支持 SA1–SA4 分享码、鸿雪 JSON、本助手阵容、攻略文字和森空岛公开攻略链接。粘贴链接后点预览才会联网读取。</p>
    <textarea id="transfer" rows="6" maxlength="450000" placeholder="粘贴内容，或点击下方格式生成分享内容"></textarea>
    <div class="flex">${b('out','SA 分享码','sa')}${b('out','鸿雪 JSON','hx')}${b('out','本机阵容','json')}${b('copy','复制')}</div>
    <hr><div class="fl"><label class="file">读取 JSON<input type="file" id="loadJson" accept=".json,.txt"></label>
    ${b('export','下载阵容')}${b('parse','预览导入','','primary')}</div>`);
}
function prepareInput(raw,guide=false){
  let data;
  if(guide)data=ThornsGuide.parse(raw,DB);
  else if(raw.trim().startsWith('{')){
    const val=JSON.parse(raw);
    if(val.format==='THORNS/2')data=val.team;
    else if(val.slots||val.members)data=TShare.parse(raw);
    else data=ThornsGuide.parse(raw,DB);
  }else if(/\bSA\d+-/.test(raw))data=TShare.parse(raw);
  else data=ThornsGuide.parse(raw,DB);
  const draft=api.sanitize({...data,equipment:data.items||data.equipment||[]});
  if(!draft.lineup.length&&!draft.stages.length&&!draft.groups.length)throw Error('未匹配到本期干员。');
  previewTeam=draft;
  dialog('预览 · '+draft.name,`<p>${str(draft.lineup.map(u=>u.name).join(' / '))}</p><p>${draft.stages.length} 个阶段　${draft.goals.join(' · ')}</p>
    <p>${str(draft.note)}</p><p class="bad">${str(data.warnings?.join(' / '))}</p>${b('applyTeam','保留本局禁用并采用','','primary')}`);
}
function applyTeam(t){
  const keys=['name','lineup','capacity','target','strategy','goals','goalLevels','support','layers','stages','groups','upgrades','equipment','marked','note'];
  apply({...Object.fromEntries(keys.map(k=>[k,clone(t[k])])),skip:[]});dlg.close();go('home');
}
function summary(d){
  return ({opening:'开局',shop:'商店',board:'战场',unknown:'未确定场景'})[d.scene]+' · '+(d.covenants?.length||0)+' 个盟约，'+(d.banned?.length||0)+' 名禁用干员，'+(d.shop?.length||0)+' 件商品，'+(d.units?.length||0)+' 名场上及整备区干员';
}
function showRead(){
  const r=latest;if(!r)return;
  const words=rows=>str((rows||[]).map(x=>x.name||x).join('、')||'未识别');
  const choices=Live.readFrame(DB,r).candidates.map(id=>lookup(id,'strategies')?.name).filter(Boolean);
  dialog((r.source==='example'?'演示 · ':'')+'识别结果',`<p>${str(summary(r))}</p>
    ${r.strategy?'<p>已选策略　'+str(lookup(r.strategy,'strategies')?.name||'未识别')+'</p>':choices.length?'<p>策略候选　'+words(choices)+'</p>':''}
    ${r.visiblePacts?.length?'<p>顶栏盟约　'+words(r.visiblePacts)+'</p>':''}
    <strong>${str(r.boss||'未识别领袖')}</strong>${r.boss?Boss.panel(r.boss,s.mode,prefs.core,true):''}<p>敌人　${words([...new Set([...(r.enemies||[]),...(r.enemyNames||[])])])}</p>
    <h3>不完整盟约</h3><p>${words(r.covenants.filter(x=>x.incomplete))}</p>
    <h3>禁用干员</h3><p>${words(r.banned)}</p>
    <p>回合 ${fmt(r.round)}　资金 ${fmt(r.money)}　等级 ${fmt(r.level)}　升级价 ${fmt(r.upgrade)}　${str(r.map)}</p>
    ${r.shop.length?'<p>商店　'+words(r.shop)+'</p>':''}${r.units.length?'<p>场上　'+words(r.units.filter(x=>!x.bench))+'　整备区　'+words(r.units.filter(x=>x.bench))+'</p>':''}
    <div class="flex">${r.units.length?b('readUnits','核对成员与购买进度'):''}${Object.keys(r.counts||{}).length?b('readCounts','核对顶栏层数'):''}</div>
    ${r.notes?.length?`<p class="bad">${str(r.notes.join('。'))}</p>`:''}
    <small>未读到的字段保留原值。不完整盟约仍有可用干员。导入前请核对名称和金额。</small>
    <details><summary>识别原文</summary><p>${str(r.lines.map(x=>x.text).join('　'))}</p></details>
    <div class="flex">${b('applyRead','合并进本局','merge','primary')}${b('applyRead','按本次结果更新','replace')}${b('bans','手动修正')}</div>`);
}
let liveMaps,liveView;
async function realBoard(data,projectNow){
  if(!data?.units?.length)throw Error('尚未读到场上成员，请在休整期重新识别。');
  if(!liveMaps)liveMaps=await insights.loadMaps();
  const state=ctx(),rest=state.lineup.slice();
  state.lineup=data.units.filter(x=>ops.has(x.name)&&x.confidence).map(x=>{
    const j=rest.findIndex(t=>t.name===x.name),record=j>=0?rest.splice(j,1)[0]:{};
    return {...record,name:x.name,elite:!!x.elite,bench:!!x.bench,equipment:record.equipment||[],x:x.bench?undefined:x.x,y:x.bench?undefined:x.y,facing:'right'};
  });
  if(!state.lineup.some(u=>!u.bench))throw Error('当前截图没有可靠的场上格位。');
  const wave={map:data.map||s.map,mode:s.mode,round:data.round||s.round};
  let scene=Planner.battle(liveMaps,wave);
  const group=scene.groups.find(x=>x.name===s.boss||s.enemies.includes(x.name));
  if(group)scene=Planner.battle(liveMaps,{...wave,group:group.id||group.key});
  state.lineup=Planner.cleanPositions(state.lineup,scene.board,liveMaps);
  state.bonds=api.bonds(state);
  const result=Planner.compare(state,liveMaps,scene);
  const payload={expanded:data.scene==='shop',units:result.lineup.filter(x=>!x.bench&&Number.isInteger(x.x)),paths:scene.routes.flatMap(x=>x.lines.map(line=>line.map(([x,y])=>({x,y}))))};
  if(projectNow){
    if(data!==latest||!sys.continuous||!prefs.continuousPanel||!data.map)return;
    send('overlay',{overlay:{...api.project(payload),board:false}});return;
  }
  liveView=payload;
  const cells=roster=>`<div class="snapshot">${Array.from({length:24},(_,i)=>{
    const u=roster.find(t=>!t.bench&&t.x===i%6&&t.y===Math.floor(i/6));
    return u?`<div>${face(u.name)}<small>${str(u.name)}${({left:'←',right:'→',up:'↑',down:'↓'})[u.facing]}</small></div>`:'<div>·</div>';
  }).join('')}</div>`;
  dialog('实况棋盘与站位建议',`<p>${str(scene.board.name)}　R${scene.round}　${str(scene.group?.name||'')}　${group?'':'使用候选怪组'}　${wave.map?'':'地图未知，使用第一张地图'}</p>
    <h3>识别结果 · 预计漏 ${result.current.leaks} / ${result.current.count}</h3>${cells(state.lineup)}
    <h3>建议调整 ${result.moves} 人 · 预计漏 ${result.result.leaks} / ${result.result.count}</h3>${cells(result.lineup)}
    <p>格位按画面估计，朝向按向右、品质按普通计算。沿用同名成员的已录装备。建议只用于参考，切换地图、怪组或品质请到站位棋盘。</p>
    <div class="flex">${b('liveProject','投影推荐与路线','','primary')}${b('readUnits','核对并同步成员')}${b('page','站位棋盘','board')}</div>`,true);
}
function receive(r,source,info={}){

  const prior=lastObservation;
  let reading;
  if(source==='auto'||source==='scan'){
    reading=Live.processFrame(DB,api,s,r,prior);
    lastObservation={...r,source};
    metric={...reading,time:Date.now(),frame:info.frame||0,ms:info.ms||0,captureMs:info.captureMs||0,
      hint:Math.abs(r.width/r.height-16/9)>.06?'建议改用 16∶9 窗口，保持客户区完整':'请打开商店或对局信息 · '+(info.ms||0)+' ms'};
    updateConnection();
    if(reading.useful){
      if(reading.newGame){
        savedUndo=[];lastLive=prior;enemyFrame=waveChoice=queuedRead=lastField=null;stable=staged=null;readCount=0;
      }
      selection=reading.candidates;
      lastLive=Live.merge(lastLive,r);
      if(r.units?.some(u=>!u.bench&&u.confidence>=85))lastField={round:r.round||s.round,units:r.units};
      if(r.enemyNames?.length)enemyFrame={round:r.round||lastLive?.round||s.round,names:r.enemyNames};
      if(r.round&&enemyFrame?.round!==r.round)enemyFrame=null;
    }
  }
  if(source!=='auto'||reading.useful&&!dlg.open)latest={...r,source};
  if(source==='auto'&&reading.useful&&dlg.open)queuedRead={...r,source};
  if(source!=='auto')showRead();
  const wants=currentWatch();
  if(['scan','auto'].includes(source)&&prefs.overlay&&r.width&&r.height){
    const boxes=[];
    for(const reminder of s.upgrades.filter(x=>x.round===(r.round||s.round)&&x.level>(r.level||s.level))){
      boxes.push({x:.02,y:.13,w:0,h:0,key:true,text:'终端提醒 · 升至 '+reminder.level+' 级'});
    }
    for(const card of r.shop){
      const desired=wants.find(x=>x.name===card.name&&x.have<x.total);
      if(!desired||s.skip.includes(card.name))continue;
      boxes.push({x:card.x/r.width,y:card.y/r.height,w:card.w/r.width,h:card.h/r.height,key:!!desired.key,text:card.name});
    }
    send('overlay',{overlay:{board:false,paths:[],boxes}});
  }
  if(source!=='auto'){
    if(tab==='home')render();return;
  }
  if(!dlg.open&&prefs.autoRecord&&prior?.source==='auto'&&(s.round>1||Object.keys(s.bank).length)){
    const outcome=api.settlement(r);
    if(outcome&&outcome===api.settlement(prior)){startNew(outcome);toast('已记录对局，请在战绩页核对。');return}
  }
  if(!reading.useful){stable=null;readCount=0;staged=null;return}
  if(!dlg.open&&prefs.continuousPanel&&r.scene==='board'&&r.map&&r.units.length)realBoard(latest,true).catch(()=>{});
  const sig=[r.scene,r.round,r.money,r.level,r.boss,...r.shop.map(x=>x.slot+':'+x.name)].join('|');
  readCount=stable===sig?readCount+1:1;stable=sig;
  const patch=reading.patch;
  if(prefs.autoRoster&&prior?.source==='auto'&&r.units.length)patch.owned=api.progress(s,r,prior);
  if(readCount<2){
    staged=null;
    if(prefs.autoBuy&&prior?.source==='auto'&&prior.round&&r.round===prior.round&&r.shop.length&&r.money!=null&&prior.money>r.money){
      const gone=prior.shop.filter(x=>gear.has(x.name)&&!r.shop.some(y=>y.slot===x.slot)&&wants.some(w=>w.name===x.name&&w.have<w.total));
      if(gone.length===1&&gone[0].price===prior.money-r.money&&r.shop.every(x=>prior.shop.some(a=>a.slot===x.slot&&a.name===x.name)))staged={sig,name:gone[0].name};
    }
  }
  if(readCount===2&&staged?.sig===sig){patch.owned={...(patch.owned||s.owned),[staged.name]:(s.owned[staged.name]||0)+1};staged=null}
  if(Object.keys(patch).some(k=>JSON.stringify(s[k])!==JSON.stringify(patch[k])))apply(patch,false,false);
  presentLive();
  if(dlg.open&&q('#burstStats'))updateBurst();
}
function records(){
  const rows=historyLog.filter(x=>(day==='0'||Date.now()-x.time<86400000*(+day))&&(filterMode==='all'||x.mode.includes(filterMode)));
  const wins=rows.filter(x=>x.outcome==='win').length,played=rows.filter(x=>x.outcome!=='unknown').length;
  const top=key=>{
    const counts=new Map();
    for(const x of rows)for(const n of new Set(key(x).filter(Boolean)))counts.set(n,(counts.get(n)||0)+1);
    return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([n,k])=>str(n)+' × '+k).join('　')||'—';
  };
  return `<div class="panel"><div class="fl"><h2>对局统计</h2><div class="flex">${pick('day',day,[['0','全部日期'],['7','近 7 天'],['30','近 30 天']])}${pick('filterMode',filterMode,[['all','所有模式'],['single','单人'],['multi','联机']])}${b('logCSV','导出 CSV')}</div></div>
    <div class="ts-sums">${[['对局',rows.length],['通关',wins],['通关率',played?Math.round(wins*100/played)+'%':'—'],['平均回合',rows.length?(rows.reduce((n,x)=>n+x.round,0)/rows.length).toFixed(1):'—']].map(([t,n])=>`<div><small>${t}</small><strong>${n}</strong></div>`).join('')}</div>
    <p>常用干员　${top(x=>x.lineup.map(u=>u.name))}</p><p>常用策略　${top(x=>[lookup(x.strategy,'strategies')?.name])}</p>
    ${rows.map(x=>`<div class="fl item"><div><b>${str(x.name)}　R${x.round} · ${({win:'通关',lose:'未通关',unknown:'未结算'})[x.outcome]}</b><small>${new Date(x.time).toLocaleString()} · ${str(x.boss)}　${str(lookup(x.mode,'modes')?.name)}</small></div>${b('replay','查看详情',x.time)}</div>`).join('')||'<p>在本局页结算后，这里会显示历史。</p>'}</div>`;
}
function settings(){
  const alpha=Array.from({length:26},(_,i)=>[65+i,String.fromCharCode(65+i)]);
  return `<div class="cols help"><div class="panel"><h2>窗口与识别</h2>
    ${label('侧栏收放 · Alt',pick('hideKey',prefs.hideKey,alpha))}${label('读取游戏 · Ctrl + Alt',pick('scanKey',prefs.scanKey,alpha))}
    ${!sys.reviewing&&(!sys.hideOK||!sys.scanOK)?'<p class="bad">有快捷键注册失败，请更换按键。</p>':''}
    ${label('采集最短间隔',pick('delay',prefs.delay,[[180,'180 ms · 快速'],[350,'350 ms · 推荐'],[700,'700 ms · 节能'],[1200,'1.2 秒'],[2400,'2.4 秒'],[5000,'5 秒'],[10000,'10 秒']]))}
    ${label('界面大小',pick('zoom',prefs.zoom,[80,90,100,110,125].map(v=>[v,v+'%'])))}
    <div class="fl"><h3>角色主题</h3>${b('theme','恢复棘刺','thorns','softbtn')}</div>
    <div id="themesHere">${themeStrip()}</div>
    <div class="fl">${b('themes','主题预览')}${b('editNotes','留言与推广')}</div>
    <p>截图分享　Ctrl + Shift + S　${sys.snapKey?'已注册':'可使用本局页按钮'}</p>
    ${flag('watchLive',prefs.watchLive,'自动同步（重启助手时开启）')}
    ${flag('autoDock',prefs.autoDock,'首次切回游戏时自动展开置顶侧栏')}
    ${flag('follow',prefs.follow,'用实况阵容和顶栏读数试算，保留手动编队')}
    ${flag('overlay',prefs.overlay,'游戏内标记追踪卡和升本提醒')}
    ${flag('continuousPanel',prefs.continuousPanel,'休整期按识别阵容投影建议与候选路线')}
    ${flag('autoRoster',prefs.autoRoster,'连续两次识别一致时增加干员购买进度')}
    ${flag('autoBuy',prefs.autoBuy,'按资金和卡位变化推测装备购买（实验）')}
    ${flag('autoRecord',prefs.autoRecord,'连续两次读到结算胜负后记录并开新局（实验）')}
    <hr><h3>特别关注</h3><p>${prefs.attention.map(n=>b('attention',n+' ×',n)).join('')||'从图鉴中选择干员或盟约添加。'}</p>
    ${b('backup','导出本机数据')}<label class="file">恢复备份<input type="file" id="backupFile" accept=".json"></label>
    </div><div class="panel guide"><h2>边玩边用</h2>
    <h3>开局</h3><p>进入「确认本局信息」就会同步。禁用名单太长时往下滚。点顶部状态看最近一帧。</p>
    <h3>抓牌</h3><p>看本局的选购清单，想追的牌点「追踪」。阵容没定就看「从夯到拉」。数字旁有小点表示还在等第二帧。</p>
    <h3>决战</h3><p>点领袖看机制，查 DPS 看主 C。打完记胜负，战绩榜按本机记录统计。</p>
    <h3>数据与隐私</h3><p>本机保存阵容、追踪和历史。截图识别使用 Windows 中文 OCR 和本地图像特征。连续识别在内存内处理游戏截图。助手不连游戏进程，不自动购买或移动干员。导入公开攻略链接时才请求森空岛，外部资料链接由浏览器打开。</p>
    <div class="flex">${[['PRTS 规程','https://prts.wiki/w/卫戍协议·规程'],['路标档案馆','https://www.lubiao.wiki/'],['专项叠层参考','https://soillayer.github.io/garrison-stack-calculator/muguizifenxiao/#sources'],['活动表','https://github.com/Kengxxiao/ArknightsGameData/blob/master/zh_CN/gamedata/excel/activity_table.json']].map(([n,url])=>`<a target="_blank" href="${url}">${n} ↗</a>`).join('')}</div></div></div>`;
}

function choices(k){
  const goal=k==='goals',list=goal?s.goals:s.incomplete;
  dialog(goal?'目标盟约':'本局禁用与缺席',`<p>${goal?'点击选择主攻方向，规划页可指定档位。':'以下盟约有部分成员缺席，仍可使用其他成员。点盟约切换标记。'}</p>
  <div class="flex">${DB.pacts.filter(p=>!goal||p.name!=='绝技').map(p=>b(goal?'goal':'missing',p.name,p.name,list.includes(p.name)?'chosen':'')).join('')}</div>
  ${goal?'':`<h3>禁用干员 · ${s.bans.length}</h3><div class="flex">${s.bans.map(n=>b('free',n+' ×',n,'bad')).join('')}</div>
    <div class="fl">${b('toBan','在图鉴中标记')}${b('clearBan','清空标记')}</div>`}
  <hr>${b('close','完成','','primary')}`);
}
function startNew(outcome){
  if(outcome!=='drop'){
    const field=prefs.follow&&lastField?.round===s.round?lastField:null;
    const record=Live.project(api,s,field).state;
    historyLog.unshift({...clone(record),outcome,time:Date.now()});
  }
  savedUndo=[];latest=null;clearFeed();s=api.blank();
  prefs.tracked=[];send('clear');save();go('home');toast('新局已就绪');
}
const readValue=id=>q('[data-field="'+id+'"]').value;
function addUnit(n,bench){
  if(s.bans.includes(n))throw Error('本局已禁用，请先解禁。');
  if(s.lineup.length>=26)throw Error('最多保存 26 条阵容记录');
  const reserve=bench||s.lineup.filter(u=>!u.bench).length>=s.capacity;
  if(reserve&&s.lineup.filter(u=>u.bench).length>=10)throw Error('整备区已满');
  dlg.close();apply({lineup:[...s.lineup,{name:n,bench:reserve}],skip:s.skip.filter(v=>v!==n)});
  toast(n+(reserve?' 已加入整备区':' 已上阵'));
}
function updateUnit(i,delta){
  const lineup=clone(s.lineup);Object.assign(lineup[i],delta);apply({lineup});
}
function fail(err){toast(err instanceof SyntaxError?'文件格式有误，请核对 JSON':err.message||String(err))}
async function act(a,v=''){
  if(extraAction(a,v))return;
  const i=+v,u=s.lineup[i],idx=v.split(':'),t=book.find(x=>x.id===v);
  switch(a){
    case 'page':go(v);break;
    case 'pin':case 'toggle':case 'returnGame':case 'file':case 'scan':case 'example':send(a);break;
    case 'watch':
      prefs.watchLive=!sys.continuous;save();metric=lastObservation=null;
      stable=staged=null;readCount=0;
      send('watch',{enabled:prefs.watchLive,delay:prefs.delay});break;
    case 'follow':prefs.follow=!prefs.follow;save();render();toast(prefs.follow?'优先用实况推算，未识别时使用本局编队':'仅按本局编队推算');break;
    case 'diagnose':diagnostic();break;
    case 'editRound':q('#matchFields').scrollIntoView({behavior:'smooth',block:'center'});q('#matchFields input')?.focus({preventScroll:true});break;
    case 'recommend':showAdvice();break;
    case 'meta':await Meta.open();break;
    case 'wave':showWave();break;
    case 'suggest':showBuy();break;
    case 'group':waveChoice={key:waveKey(snapshot().state),id:v};showWave();presentLive(true);break;
    case 'burst':showBurst();break;
    case 'stackDetails':showStack();break;
    case 'chooseStrategy':dialog('本局策略',label('已选策略',pick('strategy',s.strategy,[['','未选择'],...DB.strategies.map(x=>[x.id,x.name+' · '+x.initiator])]))+'<div class="flex">'+b('recommend','按编队对比建议','','softbtn')+b('close','完成','','primary')+'</div>');break;
    case 'clearOverlay':send('clear');break;
    case 'result':showRead();break;
    case 'liveBoard':await realBoard(latest,false);break;
    case 'liveProject':overlay(liveView);break;
    case 'enemy':inspect('enemies',lookup(v,'enemies'));break;
    case 'close':discardPhoto();dlg.close();break;
    case 'applyRead':apply(api.readPatch(s,latest,v==='merge'));go('home');break;
    case 'readCounts':{
      const rows=Object.entries(latest.counts).filter(([n])=>DB.pacts.some(x=>x.name===n));
      dialog('核对顶栏盟约',`<p>顶栏可能同时含有临时和永久层数。请填写要记录的总数，写入时保留不超过总数的已有临时层，余下记为永久层。</p>
        ${rows.map(([n,count])=>`<div class="fl">${flag('keep:'+n,true,n)}<small>当前　${(s.layers[n]?.permanent||0)+(s.layers[n]?.temporary||0)}</small>${num('count:'+n,count,99999)}</div>`).join('')}${b('saveCounts','写入勾选的盟约','','primary')}`);break}
    case 'saveCounts':{
      const layers=clone(s.layers);
      for(const p of DB.pacts){
        const n=p.name;
        if(!q('[data-field="keep:'+n+'"]')?.checked)continue;
        const total=+readValue('count:'+n),temporary=Math.min(total,layers[n]?.temporary||0);
        layers[n]={temporary,permanent:total-temporary};
      }
      apply({layers});dlg.close();break}
    case 'readUnits':{
      dialog('实况棋盘与整备区',`<p>先核对名称、是否精锐与整备状态。只同步购买进度会保留既有编队和更高的手动计数。替换编队会采用识别格位及默认朝向，已匹配成员沿用装备。</p>
        ${latest.units.map((x,k)=>`<div class="fl item" data-seen="${k}" data-x="${x.x}" data-y="${x.y}" data-valid="${!!x.confidence}">
          ${pick('unit:'+k,x.name,[['','忽略'],...ops.keys()])}${flag('back:'+k,x.bench,'整备')}${flag('star:'+k,x.elite,'精锐')}<small>${fmt(x.confidence)}%</small></div>`).join('')}
        <div class="flex">${b('syncUnits','仅同步购买进度','progress','primary')}${b('syncUnits','替换本局编队','team')}</div>`,true);break}
    case 'syncUnits':{
      const roster=[],owned={...s.owned},counts={},pending=clone(s.lineup);
      for(const el of dlg.querySelectorAll('[data-seen]')){
        const k=el.dataset.seen,n=readValue('unit:'+k);
        if(!n)continue;
        const bench=q('[data-field="back:'+k+'"]').checked,elite=q('[data-field="star:'+k+'"]').checked;
        const j=pending.findIndex(t=>t.name===n),old=j<0?{}:pending.splice(j,1)[0];
        const pos=el.dataset.valid==='true'&&!bench?{x:+el.dataset.x,y:+el.dataset.y}:{};
        roster.push({...old,name:n,bench,elite,...pos});
        counts[n]=(counts[n]||0)+(elite?3:1);
      }
      if(!roster.length)throw Error('请至少选择一名识别成员。');
      if(v==='team'&&roster.filter(x=>!x.bench).length>s.capacity)throw Error('场上人数超出上限，请核对整备区和当前人口。');
      for(const [n,num] of Object.entries(counts))owned[n]=Math.max(owned[n]||0,num);
      if(v==='team'&&!confirm('确定使用核对后的成员替换编队？'))return;
      apply(v==='progress'?{owned}:{lineup:roster});dlg.close();toast('已更新，可在本局撤销');break}
    case 'undo':if(savedUndo.length){s=savedUndo.pop();save();render()}break;
    case 'demo':apply({name:'精准 · 转授叠层',lineup:['空弦','华法琳','薇薇安娜','阿米娅','Mon3tr','凛御银灰','霍尔海雅','折光'].map((name,j)=>({name,elite:j<2,key:j===0})),target:'空弦',goals:['精准','远见'],stages:[]});break;
    case 'kind':kind=v;filter=initial();render();break;
    case 'reset':filter=initial();render();break;
    case 'rename':dialog('编队名称',`<input id="newName" maxlength="48" value="${str(s.name)}">${b('renameOK','确认','','primary')}`);break;
    case 'renameOK':apply({name:q('#newName').value});dlg.close();break;
    case 'add':case 'reserve':addUnit(v,a==='reserve');break;
    case 'detail':inspect(kind,DB[kind][i]);break;
    case 'unit':inspect('ops',ops.get(u.name),i);break;
    case 'lead':apply({target:u.name});dlg.close();break;
    case 'key':case 'elite':case 'bench':
      if(a==='bench'&&u.bench&&s.lineup.filter(z=>!z.bench).length>=s.capacity)throw Error('上阵位已满');
      updateUnit(i,{[a]:!u[a]});inspect('ops',ops.get(u.name),i);break;
    case 'remove':dlg.close();apply({lineup:s.lineup.filter((_,j)=>j!==i)});break;
    case 'removeEq':{
      const j=+idx[0],z=s.lineup[j];updateUnit(j,{equipment:z.equipment.filter((_,k)=>k!==+idx[1])});inspect('ops',ops.get(z.name),j);break}
    case 'equipTo':dialog('分配 '+v,`<div class="flex">${s.lineup.map((r,j)=>b('assign',face(r.name)+r.name,j+':'+v)).join('')||'请先上阵干员。'}</div>`);break;
    case 'assign':addGear(+idx[0],idx[1]);break;
    case 'info':inspect(ops.has(v)?'ops':'gear',ops.get(v)||gear.get(v));break;
    case 'capacity':if(s.capacity===9&&s.lineup.filter(x=>!x.bench).length>8)throw Error('请先将一名成员移入整备区。');apply({capacity:s.capacity===8?9:8});break;
    case 'free':case 'ban':dlg.close();apply({bans:names(s.bans,v)});if(a==='free')choices('bans');break;
    case 'clearBan':apply({bans:[],incomplete:[]});choices('bans');break;
    case 'toBan':kind='ops';filter={...initial(),ban:true};go('library');break;
    case 'bans':case 'goals':choices(a);break;
    case 'missing':apply({incomplete:names(s.incomplete,v)});choices('bans');break;
    case 'goal':apply({goals:names(s.goals,v)});choices('goals');break;
    case 'pact':inspect('pacts',lookup(v,'pacts'));break;
    case 'filterPact':kind='ops';filter={...initial(),pact:v};go('library');break;
    case 'layer':apply({layers:{...s.layers,[v]:{permanent:+readValue('perm'),temporary:+readValue('temp')}}});dlg.close();break;
    case 'attention':prefs.attention=names(prefs.attention,v);save();dlg.close();render();break;
    case 'useStrategy':apply({strategy:v});dlg.close();break;
    case 'strategy':inspect('strategies',lookup(v,'strategies'));break;
    case 'setBoss':apply({boss:v});dlg.close();break;
    case 'boss':showBossPanel();break;
    case 'bossDetails':inspect('bosses',lookup(v,'bosses'));break;
    case 'economy':{
      const f=api.forecast(s,historyLog);
      dialog('资金明细',`<div class="fields">${label('计划支出',num('spend',s.spend))}${label('升级价格',num('upgrade',s.upgrade))}</div>
        ${s.upgrade!=null&&s.money!=null?`<strong>${s.money>=s.upgrade?'现在升级后余 '+(s.money-s.upgrade)+' 资金':'升级还差 '+(s.upgrade-s.money)+' 资金'}</strong>`:''}
        <p>下一回合预计 ${fmt(f.total)} 资金　·　${f.source}</p>
        <p>普通局按下一轮基础资金估计。利滚利计入计划支出后的余额，至少 5 额外加 1。得闲饮茶把前两轮移到第三轮。其他额外收入需手动核对。</p>
        <h3>各轮首笔识别资金</h3><p>${Object.entries(s.bank).map(([r,n])=>'R'+r+'　'+n).join(' / ')||'暂无记录'}</p><small>同模式无策略的历史样本满 3 条后取中位数，首次读数可能已发生消费。</small>`);break}
    case 'markAll':apply({skip:[]});break;
    case 'options':options();break;
    case 'addGroup':{
      const pool=[...new Set(q('#gNames').value.trim().split(/[，、,\s]+/).filter(Boolean))],need=+readValue('need');
      const bad=pool.filter(n=>!ops.has(n));
      if(bad.length)throw Error('未收录 '+bad.join('、'));
      if(!Number.isInteger(need)||need<1||need>pool.length||pool.length>26||s.groups.length>=26)throw Error('请核对选取人数，每组最多 26 人，最多 26 组。');
      apply({groups:s.groups.concat({need,lineup:pool.map(name=>({name}))})});options();break}
    case 'dropGroup':apply({groups:s.groups.filter((_,j)=>i!==j)});options();break;
    case 'addReminder':{
      const round=+readValue('atRound'),level=+readValue('atLevel');
      if(round<1||level<1||round>30||level>6)throw Error('请核对回合和终端等级。');
      apply({upgrades:s.upgrades.filter(x=>x.round!==round).concat({round,level})});options();break}
    case 'dropReminder':apply({upgrades:s.upgrades.filter((_,j)=>i!==j)});options();break;
    case 'editShop':editShop();break;
    case 'shopTips':shopTips();break;
    case 'bought':apply({owned:{...s.owned,[v]:(s.owned[v]||0)+1}});shopTips();break;
    case 'setShop':{
      const shop=[];
      for(let slot=0;slot<6;slot++){
        const name=q('#product'+slot).value.trim(),amount=readValue('price'+slot);
        if(!name)continue;
        if(!ops.has(name)&&!gear.has(name))throw Error('未识别 '+name+'，请从候选中选择。');
        shop.push({slot,name,price:amount!==''?Math.max(0,+amount):ops.get(name)?.price??gear.get(name)?.price??null});
      }
      latest={source:'manual',scene:'shop',shop,units:[],lines:[],covenants:[],enemies:[],banned:[]};render();shopTips();break}
    case 'mark':case 'skip':{
      const exists=currentWatch().some(x=>x.name===v);
      apply({skip:exists?[...s.skip,v]:s.skip.filter(n=>n!==v),marked:exists?s.marked.filter(x=>x!==v):s.marked.concat(v)});dlg.close();break}
    case 'minus':case 'plus':apply({owned:{...s.owned,[v]:(s.owned[v]||0)+(a==='minus'?-1:1)}});break;
    case 'phases':phases();break;
    case 'addPhase':{
      const from=+readValue('from'),to=+readValue('to');
      if(from<1||to<from||to>30||s.stages.some(t=>t.from<=to&&t.to>=from))throw Error('请检查回合范围，不能与已保存阶段重叠。');
      apply({stages:[...s.stages,{from,to,name:q('#phaseName').value,lineup:clone(s.lineup),groups:clone(s.groups),equipment:clone(s.equipment)}].sort((a,b)=>a.from-b.from)});phases();break}
    case 'loadPhase':apply({lineup:s.stages[i].lineup,round:s.stages[i].from});dlg.close();break;
    case 'delPhase':apply({stages:s.stages.filter((_,j)=>j!==i)});phases();break;
    case 'saved':showBook();break;
    case 'save':saveForm();break;
    case 'saveOK':{
      if(!s.lineup.length&&!s.groups.length&&!s.stages.length)throw Error('请先添加干员。');
      apply({name:q('#saveName').value,note:q('#note').value});book.unshift({...clone(s),id:crypto.randomUUID()});save();dlg.close();toast('已另存到我的阵容');break}
    case 'restore':case 'repair':applyTeam(t);if(a==='repair')go('plan');break;
    case 'delSave':if(confirm('删除这份存档？')){book=book.filter(x=>x.id!==v);save();showBook()}break;
    case 'share':showShare();break;
    case 'out':q('#transfer').value=v==='json'?JSON.stringify({format:'THORNS/2',team:s}):TShare.encode(s,v);break;
    case 'copy':{
      const x=q('#transfer');x.select();if(!x.value)throw Error('请先选择导出格式');
      try{await navigator.clipboard.writeText(x.value)}catch{if(!document.execCommand('copy'))throw Error('请按 Ctrl+C 复制所选内容。')}
      toast('已复制');break}
    case 'parse':{
      const raw=q('#transfer').value.trim();
      if(!raw.startsWith('{')&&raw.includes('game.skland.com/arknights/stronghold-guide/detail')){
        send('guide',{text:raw});toast('正在读取公开攻略…');
      }else prepareInput(raw);break}
    case 'applyTeam':applyTeam(previewTeam);break;
    case 'export':download('卫戍编队.json',JSON.stringify({format:'THORNS/2',team:s},null,2));break;
    case 'backup':download('棘刺助手备份.json',localStorage.getItem(storeKey)||'{}');break;
    case 'new':case 'end':dialog('结束当前对局',`<p>保存本局结果并开始新的一局，已保存的阵容不受影响。</p><div class="flex">${b('finish','通关','win','primary')}${b('finish','未通关','lose')}${b('finish','未结算','unknown')}${b('finish','放弃本局','drop','bad')}</div>`);break;
    case 'finish':startNew(v);break;
    case 'replay':{
      const row=historyLog.find(x=>x.time===i);
      dialog(row.name,`<p>${row.lineup.map(t=>str(t.name)+(t.elite?'★':'')).join(' · ')}</p><p>禁用　${str(row.bans.join('、'))}</p><p>资金　${Object.entries(row.bank).map(([j,n])=>'R'+j+' '+n).join(' / ')}</p>${b('applyTeam','复用编队','','primary')}`);
      previewTeam=row;break}
    case 'logCSV':download('卫戍战绩.csv','\ufeff日期,阵容,回合,结果,领袖,成员\r\n'+historyLog.map(r=>[new Date(r.time).toLocaleDateString(),r.name,r.round,r.outcome,r.boss,r.lineup.map(u=>u.name).join(' ')].map(x=>'"'+String(x).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'));break;
  }
}
function addGear(i,v){
  if(!v)return;
  const u=s.lineup[i],info=ops.get(u.name);
  const cap=u.name==='暴躁铁皮'?(u.elite?6:4):(info.equipSlots?.[u.elite?'elite':'normal']??2);
  if(u.equipment.length>=cap)throw Error('该干员的装备位已满。');
  updateUnit(i,{equipment:[...u.equipment,v]});inspect('ops',info,i);
}
function change(t){
  const [k,j]=(t.dataset.field||'').split(':'),v=t.type==='checkbox'?t.checked:t.value;
  if(k==='bossCore'){prefs.core=v;save();refreshBossPanel();render();return}
  if(k==='skin'){
    (prefs.outfits??={})[j]=v;save();render();
    const img=dlg.querySelector('.profile img');if(img)img.outerHTML=face(j);return;
  }
  if(['tier','only','marked','pact','role','ban'].includes(k)){filter[k]=k==='tier'?+v:v;cards();return}
  if(['round','strategy','mode','money','level','autoStage','upgrade','spend'].includes(k)){
    const patch={[k]:v===''&&t.type==='number'?null:v};
    if(k==='money'&&v!==''&&s.bank[s.round]==null)patch.bank={...s.bank,[s.round]:+v};
    apply(patch);if(k==='strategy'&&dlg.open)dlg.close();if(['spend','upgrade'].includes(k))act('economy','');return;
  }
  if(k==='track'){prefs.tracked=names(prefs.tracked,j);save();render();return}
  if(k==='gear')return addGear(+j,v);
  if(['potential','skill','module'].includes(k))return updateUnit(+j,{[k]:v==='default'?undefined:k==='potential'?+v:v});
  if(k==='day'||k==='filterMode'){if(k==='day')day=v;else filterMode=v;render();return}
  if(Object.hasOwn(prefs,k)){
    prefs[k]=['hideKey','scanKey','zoom','delay','horizon','casts'].includes(k)?+v:v;
    if(k==='casts')prefs.casts=Math.min(999,Math.max(0,Math.round(+v||0)));
    if(k==='watchLive'){
      metric=lastObservation=stable=staged=null;readCount=0;
      send('watch',{enabled:v,delay:prefs.delay});
    }
    if(k==='autoDock')send('autoDock',{enabled:v});
    if(k==='hideKey'||k==='scanKey')send('keys',{hideKey:prefs.hideKey,scanKey:prefs.scanKey});
    if(k==='zoom')send('zoom',{zoom:+v});
    if(k==='delay'&&sys.continuous)send('watch',{enabled:true,delay:+v});
    if((k==='overlay'||k==='continuousPanel')&&!v)send('clear');
    save();render();
    if(k==='casts')showStack();
    if(k==='horizon'||k==='core')showBurst();
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-go]');if(el)act(el.dataset.go,el.dataset.v).catch(fail);
});
document.addEventListener('contextmenu',e=>{
  const el=e.target.closest('[data-go="unit"]');if(el){e.preventDefault();act('remove',el.dataset.v).catch(fail)}
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='query'){filter.q=t.value;cards()}
  if(t.id==='findTeam')dlg.querySelectorAll('.stored').forEach(el=>el.hidden=!el.textContent.includes(t.value));
});
document.addEventListener('change',async e=>{
  const t=e.target;
  try{
    if(t.dataset.field)change(t);
    if(['loadJson','backupFile'].includes(t.id)&&t.files[0]){
      if(t.files[0].size>5000000)throw Error('文件过大。');
      const raw=await t.files[0].text();
      if(t.id==='loadJson')prepareInput(raw);
      else{
        const d=JSON.parse(raw);
        if(!d.match?.lineup||!Array.isArray(d.book)||!Array.isArray(d.history))throw Error('无效备份');
        const match=api.sanitize(d.match),teams=d.book.map(x=>({...api.sanitize(x),id:crypto.randomUUID()})),records=d.history.map(x=>({...api.sanitize(x),time:+x.time}));
        if(confirm('将备份的编队和战绩追加到本机，并载入备份的当前对局？')){
          s=match;book.push(...teams);historyLog.push(...records);save();go('home');
        }
      }
    }
  }catch(err){fail(err)}
});
bridge?.addEventListener('message',e=>{
  const {kind:k,data}=e.data;
  try{
    if(k==='status'){const hot=sys.hideOK!==data.hideOK||sys.scanOK!==data.scanOK;sys=data;host();if(hot&&tab==='help'&&!dlg.open)render()}
    if(k==='session'){clearFeed();presentLive(true)}
    if(k==='guide')prepareInput(data,true);
    if(k==='error'||k==='notice')toast(data);
    if(k==='photo')sharePhoto(data);
    if(k==='result')receive(data.result,data.source,data);
  }catch(err){fail(err)}
});
dlg.addEventListener('close',()=>{if(!dlg.open){
  discardPhoto();
  if(queuedRead){latest=queuedRead;queuedRead=null}
  presentLive(true)
}});
render();save();
fetch('/web/author.json',{cache:'no-store'}).then(r=>r.json()).then(v=>{authorInfo=v;refreshNotes()}).catch(()=>{});
insights.load().then(()=>presentLive(true)).catch(fail);
setInterval(updateConnection,1000);
send('ready');send('autoDock',{enabled:!!prefs.autoDock});send('watch',{enabled:!!prefs.watchLive,delay:prefs.delay});send('keys',{hideKey:prefs.hideKey,scanKey:prefs.scanKey});send('zoom',{zoom:prefs.zoom});
window.booted=true;
