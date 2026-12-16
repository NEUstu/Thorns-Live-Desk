(function(root){
'use strict';

// Only the mode-specific overrides differ from the general enemy catalogue.
const profile={
  enemy_9013_acstmk:{
    normal:'随机法伤，点名最高攻。集火打掉刺胄之弹，别让主 C 吃群晕。',
    core:'剑锤点名最低攻。飞行时用高频攻击打落，再集火，伤害会传给本体。'
  },
  enemy_9017_achunt:{
    normal:'锁最高防，叠攻速、打侵蚀。让重装单吃，奶跟紧。',
    core:'本体物法减伤。转火碎铳之簧传伤，干员避开连线。'
  },
  enemy_9021_acduml:{
    normal:'对余音打范围三连，附带凋亡。高台和奶分开站。',
    core:'假想敌：弦一同登场。余音周围有范围法伤，注意分散。'
  },
  enemy_1521_dslily:{
    atk:480,res:40,
    normal:'点名防御最高的两人。大潮打全场法伤和神经损伤，及时清掉缠人的子代。'
  },
  enemy_9032_aclionk:{
    normal:'王权号令砸十字五格。半血后双抗提升，一次活化两件装备。'
  },
  enemy_9033_acdeer:{
    atk:650,def:500,res:35,
    normal:'冰凌打整列，别排成一条线。半血后物法减伤 30%，冰凌和眩晕都多点一人。'
  },
  enemy_9029_acfnc:{
    normal:'盯阻挡数最高的干员召小怪。半血后出冲击之械，避开它那一侧打本体。',
    core:'普攻会跳，开局出冲击之械。两械之间大幅减攻速，打回去撞本体就能清掉。'
  },
  enemy_9035_acspider:{
    normal:'点名当前血量最高的三人。掉血会伪装、闪避，优先破茧救人。',
    core:'点名增至四人，普攻带毒。酸雨降攻速、打持续真伤，留好群奶。'
  },
  enemy_9037_aceel:{
    range:'近战',
    normal:'没接住时有减伤盾，接住后下一击更疼。留奶应对神经损伤。',
    core:'攻击会跳，连打同一人更疼。雷暴劈扎堆的位置，尽量散开。'
  },
  enemy_2124_dyjsfg:{
    atk:655,range:'无普攻',
    normal:'初始占 2 阻挡，半血加阻挡。停下时物法减伤从 50% 降到 20%，留奶接退场全屏。'
  }
};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num=n=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
const coreMode=mode=>/^mode_single_([5-9]|1[0-9]|20)$|^mode_multi_(normal|hard|abyss)$/.test(mode);
function create(db){
  const bosses=new Map(), enemies=new Map(db.enemies.map(e=>[e.id,e]));
  for(const b of db.bosses)for(const key of [b.name,b.enemyId,...(b.aliases||[])])bosses.set(key,b);
  function canCore(name,mode){
    const b=bosses.get(name);
    return !!(b?.hidingCore&&coreMode(mode)&&b.hp.some(r=>r.mode===mode&&r.coreHp>0));
  }
  function read(name,mode,wantCore=false){
    const b=bosses.get(name);
    if(!b)return null;
    const row=b.hp.find(h=>h.mode===mode),core=wantCore&&canCore(name,mode);
    const e=enemies.get(b.enemyId+(core?'_2':''));
    const p=profile[b.enemyId]||{};
    const attack=e?.damage?.join(' + ')||'—';
    const note=!row?'暂无该难度血量':wantCore&&!core?(b.hidingCore?'该难度未开放隐秘核心':'该领袖无隐秘核心'):'';
    return {name:b.name,id:b.enemyId,mode:row?.name||db.modes.find(m=>m.id===mode)?.name||'未知难度',core,note,
      hp:core?row.coreHp:row?.hp,atk:p.atk??e?.atk,def:p.def??e?.def,res:p.res??e?.res,
      type:(p.range||'远程')+' · '+attack,skill:(core?p.core:p.normal)||'暂无机制资料'};
  }
  function body(d,compact){
    if(!d)return '';
    if(compact)return `<span>血量上限 <b>${num(d.hp)}</b>　基础攻击 <b>${num(d.atk)}</b></span><span>${escape(d.type)}　${d.core?'隐秘核心':''}</span><span>${escape(d.skill)}</span>`;
    const stats=[['血量上限',d.hp],['基础攻击',d.atk],['防御',d.def],['法抗',d.res]];
    return `<div class="bossHead"><strong>${escape(d.name)}</strong><small>${escape(d.mode)} · ${d.core?'隐秘核心':'最终攻势'}</small></div>
      <div class="bossStats">${stats.map(([label,value])=>'<div><small>'+label+'</small><b>'+num(value)+'</b></div>').join('')}</div>
      <div class="bossTrait"><b>${escape(d.type)}</b><span>${escape(d.skill)}</span></div>
      ${d.note?'<small>'+escape(d.note)+'</small>':''}`;
  }
  function panel(name,mode,core,compact=false,follow=false){
    const d=read(name,mode,core);
    if(!d&&!follow)return '';
    return `<div class="bossBrief${compact?' bossCompact':''}" data-boss="${escape(d?.id)}" data-mode="${escape(mode)}" data-core="${+!!core}"${follow?' data-follow':''}${d?'':' hidden'}>${body(d,compact)}</div>`;
  }
  function refresh(name,mode,core,container=document){
    for(const box of container.querySelectorAll('.bossBrief')){
      const data=box.dataset;
      const id=data.follow!==undefined?bosses.get(name)?.enemyId||'':data.boss;
      if(data.boss===id&&data.mode===mode&&data.core===String(+!!core))continue;
      const d=read(id,mode,core);
      box.hidden=!d;
      box.innerHTML=body(d,box.classList.contains('bossCompact'));
      Object.assign(data,{boss:id,mode,core:String(+!!core)});
    }
  }
  return {canCore,read,panel,refresh};
}
if(typeof module==='object'&&module.exports)module.exports=create;
else root.Boss=create(DB);
})(globalThis);
