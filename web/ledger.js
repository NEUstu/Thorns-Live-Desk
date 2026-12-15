'use strict';
window.Ledger=(()=>{
  const engine=makeTide(DB),{starts,helpers,base}=engine;
  const storage='thorns.tide.1';
  let c=engine.defaults(),msg='',adding=helpers[0],level=1,ctx,root;
  try{const v=JSON.parse(localStorage.getItem(storage));if(v?.crew&&starts.includes(v.lead))c=v}catch{}
  const icon=n=>`<img class="face" src="/assets/operators/${encodeURIComponent(n)}.webp" alt="">`;
  const button=(key,text,val='',style='')=>`<button type="button" data-tide="${key}" data-id="${val}" class="${style}">${text}</button>`;
  const num=(k,v,hi=30,lo=1)=>`<input type="number" data-t="${k}" aria-label="${k}" min="${lo}" max="${hi}" value="${v}">`;
  const select=(k,v,opts)=>`<select data-t="${k}" aria-label="${k}">${opts.map(x=>{
    const [key,label]=Array.isArray(x)?x:[x,x];
    return `<option value="${key}" ${key===v?'selected':''}>${label}</option>`;
  }).join('')}</select>`;
  const check=(k,v,label)=>`<label class="ts-tick"><input type="checkbox" data-t="${k}" ${v?'checked':''}>${label}</label>`;
  const label=(l,input)=>`<label class="ts-label">${l}${input}</label>`;
  const grades=[[1,'普通'],[2,'精锐']];
  const attr=(n,key)=>DB.ops.find(o=>o.name===n)[key].traits.map(t=>t.traitDescription.replaceAll('<','【').replaceAll('>','】')).join(' ');
  function draw(){
    const open=[...root.querySelectorAll('details[open]')].map(e=>e.id);
    c.start=Math.min(c.start,c.end);
    c.round=Math.max(c.start,Math.min(c.round,c.end));
    const pacts=engine.tagsAt(c,Infinity);
    if(!pacts.includes(c.pact))c.pact=c.lead==='陨星'?'灵巧':'精准';
    const p=c.pact,rows=engine.ledger(c),now=rows[c.round-c.start],plan=engine.arrange(c),peak=Math.max(1,...rows.map(x=>x.total));
    const last=rows.at(-1);
    const setup=`<div class="panel">
      <div class="fl"><h2>启动干员</h2>${button('reset','重置参数')}</div>
      <div class="ts-trio">${starts.map((n,i)=>button('lead',icon(n)+'<strong>'+n+'</strong><small>'+base[n].join(' · ')+'</small>',i,c.lead===n?'chosen':'')).join('')}</div>
      <div class="fl">${label('品质',select('grade',c.grade[starts.indexOf(c.lead)],grades))}${label('试算盟约',select('pact',p,pacts))}</div>
      <hr><div class="fl"><h3>变形同构体</h3>${select('equip',c.equip,[['','不转职'],...Object.keys(DB.pairs)])}</div>
      ${c.equip?`<div class="fl">${label('配件',select('piece',c.piece,DB.pairs[c.equip]))}${label('生效回合',num('since',c.since))}</div>`:'<small>选择盟约后可设置配件和开始携带的回合。</small>'}
      <hr><div class="fl"><h3>加成判定</h3><div class="ts-group">${button('rule','全加成',0,!c.check?'chosen':'')}${button('rule','按盟约条件',1,c.check?'chosen':'')}</div></div>
      ${c.check?label(p+'额外人数',num('more',c.more[p]||0,30,0))+check('vivi',c.vivi,'首名薇薇安娜转职精准'):'<small>假定所有加成适用，启动位仍需拥有目标盟约。</small>'}
      <div class="fl">${label('查看回合',select('round',c.round,rows.map(r=>[r.round,'第 '+r.round+' 回合'])))}${label('默认开技次数',num('times',c.times,999,0))}</div>
      ${check('coach',c.coach,'每回合使用坚雷「正直教官」') }
      ${c.lead!=='空弦'?check('keep',c.keep,'空弦仍在场上'):''}
      <details id="turnrange"><summary>回合、初始层数与休整</summary>
        <div class="fl">${label('从',num('start',c.start))}${label('到',num('end',c.end))}${label('已有层数',num('seed',c.seed[p]||0,99999,0))}</div>
        ${check('endRest',c.endRest,'结束回合后还有休整期')}
        ${c.lead==='空弦'?check('paired',c.paired[p],'身前干员也属于'+p):''}
      </details>
      <div class="fl">${button('read','读取当前编队')}${button('jump','编辑九宫格 ↓')}</div></div>`;
    const details=now.account.map(v=>`<div class="ts-row"><span>${v.name} <small>每次 +${v.step} · 上限 ${v.top}</small></span><b>+${v.amount}</b></div>`).join('');
    const summary=`<div class="panel ts-summary">
      <div class="fl"><div><small>第 ${now.round} 回合　/　${c.lead}　/　${p}</small><h2>本回合新增</h2></div>${button('write','写回累计层数','','primary')}</div>
      <div class="ts-total">+${now.total}<span> 层</span> <small>${!now.my?'转职尚未生效':c.check?`激活人数 ${now.count} / ${now.need}${now.enabled?'':' · 未激活'}`:'按全部加成计算'}</small></div>
      <div class="ts-sums">${[['战斗','+'+now.battle],['休整','+'+now.rest],['当前累计',now.sum],['全程累计',last.sum]].map(([t,n])=>`<div><small>${t}</small><strong>${n}</strong></div>`).join('')}</div>
      <div class="ts-group">${pacts.map(t=>button('switch',t+'　+'+engine.run(c,c.round,t).total,t,t===p?'chosen':'')).join('')}</div>
      <div class="fl"><h3>逐回合产出</h3><small><span style="color:#117458">■</span> 战斗　<span style="color:#dfab50">■</span> 休整</small></div>
      <div class="ts-bars">${rows.map(x=>button('view',`<small>${x.total}</small><i style="height:${100*x.rest/peak}px"></i><b style="height:${100*x.battle/peak}px"></b><small>${x.round}</small>`,x.round,x.round===c.round?'chosen':'')).join('')}</div>
      <div class="fl"><h3>逐笔结算</h3><small>开技 ${now.casts} 次　·　封顶需 ${now.max} 次</small></div>
      ${details}
      <div class="ts-row">阿米娅额外叠层 <b>+${now.account.reduce((a,x)=>a+x.bonus,0)}</b></div>
      <div class="ts-row">空弦休整 <b>+${now.rest}</b></div>
      <div class="fl"><small>基础上限 × ${now.multiplier}%　取整后 +${now.add}</small>${button('cap','本回合填到上限')}</div>
      <details id="steps"><summary>展开每次开技的增量</summary>${now.account.map(v=>`<p>${v.name}　${v.limit} → ${v.rounded} → ${v.top}，可用 ${v.reachable}</p><div class="ts-steps">${Array.from({length:v.stop},(_,i)=>`<span class="${i<v.hits?'chosen':''}">${Math.min(v.step,v.reachable-i*v.step)}${now.ami?' + '+now.ami:''}</span>`).join('')}</div>`).join('')||'无战斗来源'}</details>
      </div>`;
    const crew=`<div class="panel" id="ts-crew">
      <div class="fl"><h2>阵容与对位</h2>${button('double','双华法琳预设')}</div>
      <p>取消勾选只停用特质，盟约人数照算。四个正邻格朝向启动位，Mon3tr 还可利用斜角，薇薇安娜在全场生效。</p>
      <div class="ts-dual"><div>
      <div class="fl">${select('adding',adding,helpers)}${select('quality',level,grades)}${button('add','＋ 加入','','primary')}</div>
      ${plan.cards.map(a=>`<div class="ts-row">${icon(a.name)}${check('use.'+a.i,a.on,a.name)} <small>${now.applied.some(b=>b.i===a.i)?'生效':a.on?'未覆盖':'停用'}</small>${select('lv.'+a.i,a.lv,grades)}${button('del','×',a.i)}</div>`).join('')}
      <div class="fl">${button('all','全员普通',1)}${button('all','全员精锐',2)}</div>
      </div><div><div class="ts-grid">${plan.grid.map((unit,i)=>i===4?`<div class="chosen">${icon(c.lead)}${c.lead}</div>`:unit?`<div>${icon(unit.name)}${unit.name} ${unit.name==='Mon3tr'?'':({1:'↓',3:'→',5:'←',7:'↑'})[i]}</div>`:'<div>·</div>').join('')}</div>
      <div class="fl">${check('group',c.group,'同名同品质只计一次')}${button('best','优化本回合对位','','primary')}</div>
      <p>${msg}</p></div></div>
      <details id="tshelp"><summary>普通与精锐的特质数值</summary>${[...starts,...helpers].map(n=>`<h3>${n}</h3><p>${attr(n,'normal')}<br>${attr(n,'elite')}</p>`).join('')}</details>
      </div>`;
    const table=`<div class="panel"><div class="fl"><h2>回合账本</h2><div class="ts-group">${button('csv','导出 CSV')}${button('clean','清除单轮修改')}</div></div>
      <div style="overflow:auto"><table><thead><tr>${['回合','开技次数','坚雷','战斗','休整','新增','累计'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(x=>`<tr class="${x.round===c.round?'chosen':''}"><td>${button('view','R'+x.round,x.round)}</td><td>${num('times.'+x.round,x.casts,999,0)}</td>
        <td>${check('coach.'+x.round,x.coach,'')}</td><td>${x.battle}</td><td>${x.rest}</td><td>+${x.total}</td><td>${x.sum}</td></tr>`).join('')}</tbody></table></div></div>`;
    root.innerHTML=`<div class="ts"><div class="ts-cols">${setup}${summary}</div>${crew}${table}
      <div class="panel" id="ts-rules"><h2>计算口径与来源</h2>
      <div class="fl">${label('上限取整',select('rounding',c.rounding,[['ceil','向上'],['round','四舍五入'],['floor','向下']]))}
        ${check('whole',c.whole,'只结算完整末笔')}${check('single',c.single,'空弦同盟约只计一份')}</div>
      <p>每份转授和自身特质各有独立额度。凛御银灰与 Mon3tr 提供的百分比相加，乘以基础上限取整，再加入薇薇安娜和坚雷。默认允许霍尔海雅或百分比取整进位时用剩余额度补末笔。每次有效触发都会额外结算阿米娅。</p>
      <p>按盟约条件时，薇薇安娜需和目标共享盟约，凛御银灰需目标属于谢拉格或灵巧。陨星自带叠层仅作用于迅捷和灵巧。空弦的休整效果单独结算。回合范围为 1–30。</p>
      <a target="_blank" href="https://soillayer.github.io/garrison-stack-calculator/muguizifenxiao/#sources">口径参考 ↗</a>　<a target="_blank" href="https://prts.wiki/w/卫戍协议·规程/PRTS盟约记录/盟约报告">PRTS 盟约报告 ↗</a></div></div>`;
    for(const id of open){const el=root.querySelector('#'+id);if(el)el.open=true}
    localStorage.setItem(storage,JSON.stringify(c));
  }
  function edit(e){
    const t=e.target;if(!t.dataset.t)return;
    const [k,i]=t.dataset.t.split('.');
    const v=t.type==='checkbox'?t.checked:t.type==='number'?Math.min(+t.max,Math.max(+t.min,Math.trunc(+t.value))):t.value;
    msg='';
    if(k==='adding'){adding=v;return}
    if(k==='quality'){level=+v;return}
    if(k==='grade')c.grade[starts.indexOf(c.lead)]=+v;
    else if(k==='lv'||k==='use'){
      if(i==='-1'){if(k==='lv')c.grade[0]=+v;else c.aim=v}
      else if(k==='lv')c.crew[i].lv=+v;else c.crew[i].on=v;
    }else if(i!=null){c.turn[i]??={};if(k==='times'&&t.value==='')delete c.turn[i][k];else c.turn[i][k]=v}
    else if(['more','seed','paired'].includes(k))c[k][c.pact]=v;
    else if(k==='equip'){c.equip=v;c.piece=DB.pairs[v]?.[0]||'';if(v)c.pact=v}
    else if(k==='round')c.round=+v;
    else {c[k]=v;if(k==='start')c.end=Math.max(c.end,v)}
    draw();
  }
  function act(e){
    const b=e.target.closest('[data-tide]');if(!b)return;
    const k=b.dataset.tide,n=b.dataset.id;
    msg='';
    switch(k){
      case 'lead':c.lead=starts[n];break;
      case 'rule':c.check=!!+n;break;
      case 'reset':c=engine.defaults();break;
      case 'switch':c.pact=n;break;
      case 'view':c.round=+n;break;
      case 'cap':(c.turn[c.round]??={}).times=engine.run(c).max;break;
      case 'all':c.grade.fill(+n);c.crew.forEach(a=>a.lv=+n);break;
      case 'clean':c.turn={};break;
      case 'add':if(c.crew.length>=30)return ctx.toast('试算最多支持 30 个辅助副本');c.crew.push({name:adding,lv:level,on:true});break;
      case 'del':if(+n===-1)c.keep=false;else c.crew.splice(+n,1);break;
      case 'best':{const before=engine.run(c).total;msg=`第 ${c.round} 回合　${before} → ${engine.optimize(c)} 层`;break}
      case 'double':c.crew=[{name:'华法琳',lv:2,on:true},...engine.defaults().crew];c.aim=false;break;
      case 'jump':root.querySelector('#ts-crew').scrollIntoView({behavior:'smooth'});return;
      case 'write':{
        const r=engine.ledger(c)[c.round-c.start];
        if(confirm(`把第 ${c.round} 回合末的 ${c.pact} 累计 ${r.sum} 层写入本局永久层数？临时层数保持不变。`)){
          ctx.apply({layers:{...ctx.layers,[c.pact]:{permanent:r.sum,temporary:ctx.layers[c.pact]?.temporary||0}}});ctx.toast('已更新本局永久层数');
        }return;
      }
      case 'read':try{c=engine.fromDesk(ctx,ctx.target);ctx.toast('已读取编队，请核对身前格和开技次数')}catch(e){ctx.toast(e.message)}break;
      case 'csv':ctx.download(c.pact+'逐轮叠层.csv','\ufeff回合,开技,坚雷,战斗,休整,新增,累计\r\n'+engine.ledger(c).map(x=>[x.round,x.casts,+x.coach,x.battle,x.rest,x.total,x.sum].join(',')).join('\r\n'));return;
    }
    draw();
    if(k==='view')root.querySelector('.ts-summary').scrollIntoView({block:'start'});
  }
  return {mount(el,context){root=el;ctx=context;el.onchange=edit;el.onclick=act;draw()}};
})();
