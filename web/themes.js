'use strict';
const portraits={
  thorns:['近卫棘刺','锋潮','黑金 · 金色锋线','#e5ad44'],
  lappland:['荒芜拉普兰德','月下狼影','紫晶 · 菱形切角','#a47bea'],
  texas:['缄默德克萨斯','叙拉古雨夜','靛蓝 · 绯红细边','#dd6679'],
  yato:['麒麟R夜刀','雪岭雷光','冰蓝 · 电光折角','#62cfe8'],
  hongxue:['鸿雪','雪原来信','玫瑰 · 双线信笺','#de7a98']
};
const avatar=name=>name==='thorns'?'/assets/thorns.png':'/assets/themes/'+name+'.png';
let authorInfo={},photo=null,eggCounter=0;
function paintTheme(){
  const id=Object.hasOwn(portraits,prefs.theme)?prefs.theme:'thorns';
  document.body.dataset.theme=id;
  for(const img of document.querySelectorAll('.brand img,.marine img')){
    if(img.getAttribute('src')!==avatar(id))img.src=avatar(id);
    img.alt=portraits[id][0]+' · '+portraits[id][1];
  }
  const ico=q('link[rel=icon]');
  if(ico.getAttribute('href')!==avatar(id))ico.href=avatar(id);
  if(window.nativeTheme!==id){window.nativeTheme=id;send('theme',{text:id})}
}
function setTheme(id){
  if(!Object.hasOwn(portraits,id))return;
  prefs.theme=id;save();paintTheme();
  if(q('#palette'))showPalette();
  if(q('#themesHere'))q('#themesHere').innerHTML=themeStrip();
  refreshNotes();
}
function themeStrip(){
  return `<div class="swatches">${Object.entries(portraits).map(([id,[name,subtitle,desc,c]])=>
    b('theme',`<img src="${avatar(id)}" alt=""><strong>${name}</strong><small>${subtitle}</small><i style="background:${c}"></i>`,id,prefs.theme===id?'chosen':'',desc)).join('')}</div>`;
}
function showPalette(){
  dialog('角色主题',`<div class="fl"><p>点击头像切换角色与配色，自动保存在本机。</p>${b('theme','恢复棘刺','thorns','primary')}</div>
    <div id="palette">${themeStrip()}</div>
    <div class="themeFocus"><img src="${avatar(prefs.theme)}" alt=""><div><h2>${portraits[prefs.theme][0]}</h2><b>${portraits[prefs.theme][1]}</b><p>${portraits[prefs.theme][2]}</p></div></div>
    <div class="fl"><small>ver3.2.5　·　棘刺是一直在C的</small>${b('close','完成','','softbtn')}</div>`,true);
}
function messageData(){
  const data=prefs.localMessage||authorInfo;
  const trim=(v,n)=>String(v||'').trim().slice(0,n);
  return {name:trim(data.name,30)||'NEUstu',note:trim(data.note,280),promo:trim(data.promo,64),url:trim(data.url,320)};
}
function trustedLink(url){
  try{const u=new URL(url);if(u.protocol==='https:'&&['github.com','www.bilibili.com','space.bilibili.com'].includes(u.hostname)&&!u.username&&!u.password)return u.href}catch{}
  return '';
}
function notes(){
  const {name,note,promo,url}=messageData(),link=trustedLink(url);
  return `<aside class="panel notebook"><div class="fl"><h3>作者留言　<small>${str(name)}</small></h3>${b('editNotes','编辑','','plain')}</div>
    <p>${str(note||'今天的稿纸还空着。')}</p>
    ${promo?`<div class="promotion"><small>推广</small>${link?`<a target="_blank" rel="noopener noreferrer" href="${str(link)}">${str(promo)} ↗</a>`:str(promo)}</div>`:''}</aside>`;
}
function refreshNotes(){if(q('#notes'))q('#notes').innerHTML=notes()}
function editNotes(){
  const v=messageData();
  dialog('编辑留言与推广',`<p>保存到本机即可预览。作者可导出 author.json，替换软件 web 目录中的同名文件，随版本分发。</p>
   ${label('署名',`<input id="authorName" maxlength="30" value="${str(v.name)}">`)}
   ${label('碎碎念 / 小彩蛋',`<textarea id="authorNote" maxlength="280" rows="4">${str(v.note)}</textarea>`)}
   ${label('推广文案（留空隐藏）',`<input id="authorPromo" maxlength="64" value="${str(v.promo)}">`)}
   ${label('链接（可选，支持 GitHub 和哔哩哔哩 HTTPS）',`<input id="authorUrl" type="url" maxlength="320" value="${str(v.url)}">`)}
   <div class="flex">${b('saveNotes','本机保存','save','primary')}${b('saveNotes','导出配置','export')}${b('saveNotes','恢复随包内容','reset','plain')}</div>`);
}
function saveNotes(mode){
  if(mode==='reset'){delete prefs.localMessage}
  else{
    const entry={name:q('#authorName').value,note:q('#authorNote').value,promo:q('#authorPromo').value,url:q('#authorUrl').value.trim()};
    if(entry.url&&!trustedLink(entry.url))return toast('请输入支持的 HTTPS 地址，或留空。');
    if(mode==='export')return download('author.json',JSON.stringify(entry,null,2));
    prefs.localMessage=entry;
  }
  save();refreshNotes();dlg.close();
}
function whoCarries(){
  const {boss,state}=projections();
  const thorn=boss.rows.find(x=>x.name==='棘刺'), main=boss.carry;
  const lines=main==='棘刺'?['这份输出表我就截第一行，后面的留给弹幕发挥。','你说把把带？我这叫尊重统计结果。']:
    thorn?['输出榜是按伤害排的。要是按感情排，第一名还用问？','这波我只解释一次。别人负责打伤害，棘刺负责让大家放心。']:
    state.lineup.some(u=>u.name==='棘刺')?['人还在整备区呢。导播，把统计表先收一下。']:
    ['谁把棘刺从购物清单里划掉了？我说的是优先，不是唯一。','弹幕先别急，精一棘刺还在赶来紧急共生的路上。'];
  const line=lines[eggCounter++%lines.length];
  dialog('谁在 C？',`<div class="meme"><img src="/assets/thorns.png" alt="锋潮棘刺"><h2>棘刺是一直在 C 的</h2>
   <p>${str(line)}</p></div><div class="fl"><b>本次试算</b><strong>${main?str(main)+'　'+amount(boss.rows[0].damage)+' 伤害':'等一位上场干员'}</strong></div>
   <small>玩家自制弹幕梗，灵感来自逗比寒MillerRHan 的棘刺直播集锦。仅供一乐，不改变试算。</small>
   <div class="fl">${b('egg','再来一句','','softbtn')}${b('burst','看真实试算','','primary')}</div>`);
}
function sharePhoto(data){
  photo=data;
  dialog('截图分享',`<img class="photoPreview" alt="游戏客户区预览" src="${str(data.preview)}">
    <small>${data.width} × ${data.height}　·　${str(data.time)}　·　复制和保存使用原始分辨率。</small>
    <p>先检查昵称、编号等信息。复制后可自行粘贴到聊天窗口，助手不会自动上传图片。</p>
    <div class="flex">${b('copyPhoto','复制图片','','primary')}${b('savePhoto','保存 PNG')}${b('snapshot','重拍')}${b('close','丢弃','','plain')}</div>`,true);
}
function discardPhoto(){if(photo){send('dropPhoto',{delay:photo.id});photo=null}}
function extraAction(a,v){
  switch(a){
    case 'themes':showPalette();break;
    case 'theme':setTheme(v);break;
    case 'egg':whoCarries();break;
    case 'editNotes':editNotes();break;
    case 'saveNotes':saveNotes(v);break;
    case 'snapshot':send('snapshot');break;
    case 'copyPhoto':case 'savePhoto':if(photo)send(a,{delay:photo.id});break;
    default:return false;
  }
  return true;
}
