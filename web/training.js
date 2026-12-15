/* Local operator profiles. Match state is changed only by explicit application. */
(function(root){
'use strict';
const key='thorns.training.v1', format='thorns-training/1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const phaseNames=['未精英化','精英一','精英二'], caps=[50,80,90];
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const progress=r=>r.phase<2?r.phase:(r.level>=60?3:2);
const summary=r=>'精 '+r.phase+' · Lv.'+r.level+'　潜能 '+r.potential;
function draft(o){
  return {phase:2,level:60,potential:1,trust:100,skillLevel:7,
    skill:o.skills.find(x=>x.id===o.defaultSkill)?.id||o.skills[0]?.id||'',
    module:'',masteries:Object.fromEntries(o.skills.map(x=>[x.id,0])),
    ranks:Object.fromEntries(o.modules.map(x=>[x.id,1]))};
}
function normalize(o,r){
  if(!r||!integer(r.phase,0,2)||!integer(r.level,1,caps[r.phase])||
    !integer(r.potential,1,6)||!integer(r.trust,0,200)||!integer(r.skillLevel,1,7)||
    !(o.skills.some(x=>x.id===r.skill)||!o.skills.length&&r.skill==='')||
    !(r.module===''||o.modules.some(x=>x.id===r.module)))throw Error('请检查 '+o.name+' 的等级、技能和模组');
  const v={phase:r.phase,level:r.level,potential:r.potential,trust:r.trust,skillLevel:r.skillLevel,
    skill:r.skill,module:r.module,masteries:{},ranks:{}};
  for(const {id} of o.skills){
    const m=r.masteries?.[id]??0;
    if(!integer(m,0,3))throw Error('专精等级应在 0 至 3 之间');
    v.masteries[id]=m;
  }
  for(const {id} of o.modules){
    const lv=r.ranks?.[id]??1;
    if(!integer(lv,1,3))throw Error('模组等级应在 1 至 3 之间');
    v.ranks[id]=lv;
  }
  return v;
}
function create(db){
  const cards=new Map(db.ops.map(o=>[o.name,o]));
  const encode=records=>JSON.stringify({format,season:db.season,records},null,2);
  function decode(text){
    if(typeof text!=='string'||text.length>2*1024*1024)throw Error('档案应小于 2 MB');
    const doc=JSON.parse(text.replace(/^\uFEFF/,''));
    if(doc?.format!==format||!doc.records||typeof doc.records!=='object'||Array.isArray(doc.records))
      throw Error('请选择养成档案页面导出的 JSON');
    const records={},skipped=[];
    for(const [name,row] of Object.entries(doc.records)){
      const o=cards.get(name);
      if(!o){skipped.push(name);continue}
      try{records[name]=normalize(o,row)}catch{skipped.push(name)}
    }
    return {records,skipped};
  }
  function project(rows,records){
    const applied=[],missing=[];
    const lineup=rows.map(u=>{
      const o=cards.get(u.name);
      if(!o||!own(records,u.name)){missing.push(u.name);return u}
      const r=normalize(o,records[u.name]);
      applied.push(u.name);
      return {...u,phase:r.phase,level:r.level,cult:progress(r),potential:r.potential,trust:r.trust,
        skill:r.skill,skillIndex:o.skills.findIndex(s=>s.id===r.skill),skillLevel:r.skillLevel,
        mastery:r.masteries[r.skill]||0,module:r.module,rank:r.ranks[r.module]||0};
    });
    return {lineup,applied,missing};
  }
  return {cards,encode,decode,project};
}
function mount(el,ctx){
  const {cards,encode,decode,project}=create(ctx.db), rows=ctx.lineup||[];
  const notify=ctx.toast||((s)=>root.alert(s));
  const team=new Set(rows.map(x=>x.name));
  const ops=[...cards.values()].sort((a,b)=>Number(team.has(b.name))-Number(team.has(a.name))||
    b.tier-a.tier||a.name.localeCompare(b.name,'zh'));
  const options=(values,v)=>values.map(x=>{
    const [k,t]=Array.isArray(x)?x:[x,x];
    return '<option value="'+esc(k)+'"'+(String(k)===String(v)?' selected':'')+'>'+esc(t)+'</option>';
  }).join('');
  const face=o=>'<img class="face" loading="lazy" alt="" src="/assets/operators/'+encodeURIComponent(o.name)+'.webp">';
  let records={},warning='';
  try{
    const text=root.localStorage.getItem(key);
    if(text){
      const data=decode(text);records=data.records;
      if(data.skipped.length)warning='已跳过 '+data.skipped.length+' 条无效或未收录的记录。';
    }
  }catch{warning='未能读取本机存档，请先检查浏览器存储或重新导入备份。'}
  let selected=cards.get(el.dataset.training)||ops.find(o=>o.name===ctx.target)||ops[0];
  let current,dirty=false;
  el.innerHTML='<div class="tr-shell"><section class="panel"><div class="fl"><div><h2>本机档案</h2>'+
    '<p data-tr-stat></p></div><div class="flex"><button data-tr="import">导入 JSON</button>'+
    '<input type="file" accept=".json,application/json" hidden data-tr-file><button data-tr="export">导出 JSON</button>'+
    '<button class="primary" data-tr="apply">套用至本局</button></div></div>'+
    '<p class="bad" data-tr-warning hidden></p></section><div class="tr-columns">'+
    '<section class="panel tr-index"><input type="search" placeholder="搜索干员名、拼音首字母或分支" aria-label="搜索干员" data-tr-query maxlength="48">'+
    '<div class="tr-filters"><select aria-label="档案筛选" data-tr-scope>'+
    options([['all','全体干员'],['team','本局编队'],['saved','已录入'],['empty','未录入']],'all')+
    '</select><select aria-label="职业" data-tr-prof>'+options([['','全部职业'],...new Set(ops.map(o=>o.profession).filter(Boolean))],'')+
    '</select></div><div class="fl"><small data-tr-count></small><button class="plain" data-tr="reset">重置筛选</button></div>'+
    '<div data-tr-list></div></section><section class="panel tr-editor" data-tr-editor></section></div></div>';
  const q=selector=>el.querySelector(selector);
  const search=q('[data-tr-query]'),scope=q('[data-tr-scope]'),prof=q('[data-tr-prof]'),file=q('[data-tr-file]');
  const status=q('[data-tr-warning]');
  if(warning){status.hidden=false;status.textContent=warning}
  function list(){
    const term=search.value.trim().toLowerCase();
    const visible=ops.filter(o=>(scope.value==='all'||(scope.value==='team'?team.has(o.name):!!records[o.name]===(scope.value==='saved'))) &&
      (!prof.value||prof.value===o.profession)&&[o.name,o.profession,o.subProfession,ctx.db.initials?.[o.name]].join(' ').toLowerCase().includes(term));
    const count=rows.filter(u=>records[u.name]).length;
    q('[data-tr-stat]').textContent='已录入 '+Object.keys(records).length+' / '+ops.length+' 名　·　本局可套用 '+count+' / '+rows.length+' 个位置';
    q('[data-tr-count]').textContent='筛选结果　'+visible.length+' 名';
    q('[data-tr-list]').innerHTML=visible.map(o=>{
      const r=records[o.name];
      return '<button data-tr="pick" data-name="'+esc(o.name)+'" aria-pressed="'+(o===selected)+'" class="'+(o===selected?'chosen':'')+'">'+face(o)+
        '<span><b>'+esc(o.name)+'</b> '+(team.has(o.name)?'<em>本局</em>':'')+'<small>'+(r?summary(r):esc(o.profession+' · '+o.subProfession))+'</small></span>'+
        (r?'<i title="已录入">✓</i>':'')+'</button>';
    }).join('')||'<p>没有找到匹配的干员。</p>';
  }
  function edit(o){
    selected=o;el.dataset.training=o.name;
    const r=current=records[o.name]?normalize(o,records[o.name]):draft(o);
    dirty=false;
    const select=(text,k,values,v=r[k])=>'<label>'+text+'<select data-tr-field="'+esc(k)+'">'+options(values,v)+'</select></label>';
    const num=(text,k,min,max)=>'<label>'+text+'<input required type="number" data-tr-field="'+k+'" min="'+min+'" max="'+max+'" value="'+r[k]+'"></label>';
    q('[data-tr-editor]').innerHTML='<div class="fl"><div class="flex">'+face(o)+'<div><h2>'+esc(o.name)+'</h2><small>'+
      esc(o.profession+' · '+o.subProfession)+'</small></div></div><span data-tr-state>'+(records[o.name]?'已录入':'待录入')+'</span></div>'+
      '<form><div class="tr-grid">'+select('精英化','phase',phaseNames.map((v,i)=>[i,v]))+num('等级','level',1,caps[r.phase])+
      select('潜能','potential',[1,2,3,4,5,6])+num('信赖度 (%)','trust',0,200)+'</div><hr>'+
      '<div class="tr-grid">'+select('携带技能','skill',o.skills.map(s=>[s.id,s.name]))+select('技能等级','skillLevel',[1,2,3,4,5,6,7])+'</div>'+
      '<div class="tr-grid tr-skills">'+o.skills.map((s,i)=>select('技能 '+(i+1)+' 专精','masteries/'+s.id,[[0,'未专精'],[1,'专一'],[2,'专二'],[3,'专三']],r.masteries[s.id])).join('')+'</div>'+
      (o.modules.length?'<hr><div class="tr-grid">'+select('携带模组','module',[['','不携带'],...o.modules.map(m=>[m.id,m.name])])+
      '<label>模组等级<select data-tr-field="rank">'+options([1,2,3],r.ranks[r.module])+'</select></label></div>':'<small>此干员没有可选模组。</small>')+
      '<div class="fl"><button type="button" class="plain bad" data-tr="delete" '+(!records[o.name]?'disabled':'')+'>删除档案</button>'+
      '<div class="flex"><button type="button" data-tr="revert">还原</button><button type="submit" class="primary">保存练度</button></div></div></form>'+
      '<aside><b data-tr-effect></b><p>套用后，伤害试算会读取养成档位、潜能、信赖（最高计入 100%）、所选技能和模组。技能等级与专精仅存档，试算倍率按赛季数据。</p></aside>';
    const form=q('.tr-editor form'),rank=form.querySelector('[data-tr-field="rank"]');
    function hints(){
      if(rank){
        rank.disabled=!r.module;
        rank.value=r.module?r.ranks[r.module]:'1';
      }
      q('[data-tr-effect]').textContent='养成加成　'+['暂无','攻击与防御 +5%','攻击 +10% · 生命与防御 +5%','攻击、生命与防御 +10%'][progress(r)];
    }
    hints();
    form.oninput=e=>{
      const t=e.target,k=t.dataset.trField;if(!k)return;
      if(k.startsWith('masteries/'))r.masteries[k.slice(10)]=+t.value;
      else if(k==='rank')r.ranks[r.module]=+t.value;
      else if(k==='module'||k==='skill')r[k]=t.value;
      else r[k]=+t.value;
      if(k==='phase'){
        const level=q('[data-tr-field="level"]');
        level.max=caps[r.phase];level.value=r.level=Math.min(caps[r.phase],r.level);
      }
      dirty=true;q('[data-tr-state]').textContent='未保存';hints();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        const saved=normalize(o,current);
        if(commit({...records,[o.name]:saved}))notify(o.name+' 的练度已保存');
      }catch(err){notify(err.message)}
    };
  }
  function commit(next){
    try{root.localStorage.setItem(key,encode(next))}
    catch{notify('本机存储不可用或空间不足，保存失败。');return false}
    records=next;status.hidden=true;edit(selected);list();return true;
  }
  const clean=()=>!dirty||root.confirm('当前修改尚未保存，放弃修改？');
  const ready=()=>{if(!dirty)return true;notify('请先保存或还原当前修改。');return false};
  file.onchange=async()=>{
    const f=file.files[0];file.value='';if(!f)return;
    try{
      if(f.size>2*1024*1024)throw Error('档案应小于 2 MB');
      const data=decode(await f.text()),names=Object.keys(data.records);
      if(!el.isConnected||!ready())return;
      if(!names.length)throw Error('未找到可导入的干员记录。');
      const conflicts=names.filter(n=>records[n]).length;
      if(root.confirm('导入 '+names.length+' 名干员的练度？其中 '+conflicts+' 名同名干员将被覆盖，跳过 '+data.skipped.length+' 条无效记录。其他档案保留。')&&
        commit({...records,...data.records}))notify('已导入 '+names.length+' 名干员的练度');
    }catch(e){notify(e instanceof SyntaxError?'JSON 格式无效，请检查文件。':e.message)}
  };
  el.onclick=e=>{
    const b=e.target.closest('[data-tr]');if(!b)return;
    switch(b.dataset.tr){
      case 'pick': if(b.dataset.name!==selected.name&&clean()){edit(cards.get(b.dataset.name));list()}break;
      case 'revert':edit(selected);break;
      case 'reset':search.value=prof.value='';scope.value='all';list();break;
      case 'delete':
        if(root.confirm('删除 '+selected.name+' 的本机养成档案？已套用的编队保持原样。')){
          const next={...records};delete next[selected.name];commit(next);
        }break;
      case 'export':if(ready())ctx.download('棘刺养成档案.json',encode(records));break;
      case 'import':if(ready())file.click();break;
      case 'apply':{
        if(!ready())return;
        if(!rows.length)return notify('请先在本局编队中添加干员。');
        const {lineup,applied,missing}=project(rows,records);
        if(!applied.length)return notify('本局干员尚未录入练度。');
        const note=missing.length?'\n跳过未录入的 '+missing.join('、'):'';
        if(root.confirm('为本局 '+applied.length+' 个位置套用养成档案？\n'+applied.join('、')+note+
          '\n将更新技能、模组与练度，保留精锐状态、装备及站位。')){
          ctx.apply({lineup});notify('已套用 '+applied.length+' 个位置，跳过 '+missing.length+' 个位置。');
        }break;
      }
    }
  };
  search.oninput=scope.onchange=prof.onchange=list;
  edit(selected);list();
}
const api={create,draft,normalize,progress,mount};
root.Training=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
