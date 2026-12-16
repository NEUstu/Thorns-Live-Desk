(async()=>{
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const checks=[],errors=[],widths={};
 const check=(k,v)=>{if(!v)errors.push(k);else checks.push(k)};
 const click=sel=>{if(!q(sel))throw Error(sel);q(sel).click()};
 window.addEventListener('error',e=>errors.push(e.message||e.target.src),true);
 window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 window.displayQA=async name=>{
   if(name==='meta'){go('home');await act('meta');return}
   if(name==='boss'){go('home');await act('boss');return}
   if(name==='themes'){prefs.theme='thorn2';go('home');showPalette();return}
   if(name==='mini')prefs.theme='thorns';
   go(name==='mini'?'home':name);
   if(name==='tide')click('[data-tide="reset"]');
   if(name==='library')await act('kind','ops');
   q('#notice').hidden=true;
 };
 try{
  check('启动',window.booted);s=api.blank();prefs.theme='thorns';prefs.follow=true;prefs.core=false;prefs.casts=10;prefs.horizon=30;prefs.tracked=[];book=[];historyLog=[];latest=null;
  await insights.load();
  check('六个主题',Object.keys(portraits).length===6);
  check('启动即同步',prefs.watchLive&&prefs.overlay===false);
  for(const id of Object.keys(portraits)){
    await act('themes');await act('theme',id);
    const img=q('.themeFocus img');await img.decode();
    const outfit=q('.themeFocus .outfit');await outfit.decode();
    check('图鉴服装 '+id,outfit.naturalWidth>0&&ops.get(portraits[id][0]).skins.some(o=>o.id===portraits[id][4]&&o.name===portraits[id][1]));
    check('主题 '+id,img.naturalWidth>0&&document.body.dataset.theme===id&&q('.brand img').src===img.src);
  }
  click('#popup [data-v="thorns"]');
  check('一键恢复',prefs.theme==='thorns');dlg.close();
  await act('editNotes');q('#authorNote').value='回归测试 <script>test</script>';await act('saveNotes','save');
  check('留言转义',q('#notes p').textContent.includes('<script>')&&!q('#notes script'));
  await act('saveNotes','reset');check('恢复随包内容',!prefs.localMessage);
  await act('snapshot');
  for(let i=0;i<100&&!q('.photoPreview');i++)await delay(60);
  await q('.photoPreview')?.decode();
  check('截图预览',q('.photoPreview')?.naturalWidth>0&&photo?.width>0&&q('[data-go="copyPhoto"]')&&q('[data-go="savePhoto"]'));
  click('#popup [data-go="close"]');
  check('丢弃截图',!dlg.open&&photo===null);
  check('作者碎碎念',q('#notes p').textContent==='请关注米拉日寒喵，关注米拉日寒攻略组谢谢喵！');
  go('home');check('空位',document.querySelectorAll('.free').length===8);
  await act('demo','');check('示例',s.lineup.length===8);
  await act('options','');q('#gNames').value='棘刺、蓝毒';await act('addGroup','');await act('addReminder','');
  check('候选组',currentWatch().some(x=>x.name==='棘刺')&&s.upgrades.length===1);
  await act('editShop','');q('#product0').value='棘刺';await act('setShop','');await act('bought','棘刺');
  check('选购',s.owned['棘刺']===1&&!currentWatch().some(x=>x.name==='蓝毒'));
  latest=null;apply({groups:[],upgrades:[],owned:{}});
  await act('unit','0');check('资料',dlg.open&&!!q('.pair'));dlg.close();
  await act('share','');
  for(const fmt of ['sa','hx','json']){
    await act('out',fmt);
    let raw=q('#transfer').value;
    prepareInput(raw);
    check(fmt,previewTeam.lineup.length===8);
    await act('applyTeam','');await act('share','');
  }
  dlg.close();
  go('tide');click('[data-tide="reset"]');click('[data-tide="double"]');click('[data-tide="best"]');
  check('叠层',!!q('.ts-grid')&&!!q('.ts-total')&&q('.ts-grid').children.length===9);
  click('[data-tide="read"]');
  for(const page of Object.keys(tabs)){
    go(page);await delay(300);
    widths[page]=[q('#scroll').clientWidth,q('#scroll').scrollWidth];
    check(page,q('#page').innerText.length>40&&widths[page][1]<=widths[page][0]+2);
  }
  go('library');
  for(const type of Object.keys(types)){
    await act('kind',type);
    check(type,document.querySelectorAll('.dex').length===DB[type].length);
    for(const [i,info] of DB[type].entries()){inspect(type,info);dlg.close()}
  }
  await act('kind','ops');go('home');send('example');
  for(let i=0;i<220&&!latest;i++)await delay(100);
  check('开局识别',latest?.covenants?.length===26);
  if(latest){
    await act('applyRead','merge');
    check('识别写入',s.incomplete.length===10);
    const start=structuredClone(latest);
    s=api.blank();dlg.close();go('home');receive(start,'auto',{frame:12,ms:90});
    check('开局自动同步',s.boss===start.boss&&s.incomplete.length===10&&s.enemies.length>0&&q('.pactFeed').innerText.includes('开局盟约 26'));
    clearFeed();
  }
  latest=null;send('checkField');
  for(let i=0;i<220&&!latest;i++)await delay(100);
  check('场上重复识别',latest?.units.filter(x=>x.name==='蓝毒').length===2);
  check('地图和商店',latest?.map==='m06'&&latest?.shop.length===5);
  check('资金和回合',latest?.money===6&&latest?.round===7&&latest?.level===3);
  check('升级价格',latest?.upgrade===9);
  if(latest?.notes?.length)errors.push(...latest.notes);
  await act('liveBoard','');check('实况建议与投影',liveView?.units?.length>=5&&!!q('.snapshot'));
  if(latest?.units.length){await act('readUnits','');await act('syncUnits','progress');check('整备与购买',s.owned['罗比菈塔']===1&&s.owned['蓝毒']===2)}
  await act('readCounts','');await act('saveCounts','');check('保存层数',s.layers['坚守']?.permanent===10);
  dlg.close();await delay(80);
  const r=structuredClone(latest);
  s=api.blank();go('home');
  receive(r,'auto',{frame:1,ms:100});
  check('首帧显示',q('.readouts strong').textContent.startsWith('7')&&s.round===1);
  check('实况策略',s.strategy==='band_prepfin'&&q('.strategyPick strong').innerText===lookup(s.strategy,'strategies').name);
  check('顶栏盟约',q('#tactical').innerText.includes('坚守')&&r.visiblePacts.length>=7);
  check('实况未改编队',!s.lineup.length&&projections().seen>0);
  receive({...r,shop:r.shop.slice(1)},'auto',{frame:2,ms:90});
  check('商店变化仍确认资金',s.round===7&&s.money===6&&q('.shop').children.length===4);
  check('未选领袖按靶估算',projections().boss.assumed&&q('.carry')&&!q('.bossPick').innerText.includes('null%'));
  await act('diagnose');check('诊断',dlg.innerText.includes('采集方式'));
  receive({...r,money:4},'auto',{frame:3,ms:92});
  check('对话框期间采集且不替换核对对象',lastLive.money===4&&latest.money===6);
  dlg.close();await delay(100);check('回到实况',latest.money===4);
  startNew('win');
  check('结算记录实况阵容',historyLog[0].lineup.filter(x=>x.name==='蓝毒').length===2&&!lastField);
  historyLog=[];
  clearFeed();latest=null;s=api.blank();await act('demo','');apply({round:6,money:12,level:4,boss:'矩兽',map:'m06',strategy:'band_amiya'});go('home');
  check('主力输出',!!projections().boss.carry&&q('.carry').innerText.includes(projections().boss.carry));
  await act('boss');check('领袖简报',q('.bossList').children.length===10&&q('#popup .bossBrief').innerText.includes('基础攻击')&&q('#popup .bossBrief').innerText.includes('矩兽'));
  apply({boss:'假想敌：胄',mode:'mode_single_10'},false,false);
  check('领袖弹窗跟随',q('#popup .bossBrief').innerText.includes('假想敌：胄')&&q('.coreToggle input'));
  click('.coreToggle input');check('隐秘核心',q('#popup .bossBrief').innerText.includes('隐秘核心'));
  prefs.core=false;dlg.close();apply({boss:'矩兽',mode:'mode_single_1'});
  await act('burst');check('伤害明细',dlg.innerText.includes('DPS')&&dlg.innerText.includes('HP'));dlg.close();
  await act('wave');check('推演敌情',dlg.innerText.includes('防御'));dlg.close();
  await act('suggest');check('补位建议',dlg.innerText.includes('下次刷新')&&!!q('#popup .advice'));dlg.close();
  await act('egg');check('弹幕彩蛋',!!q('.meme')&&dlg.innerText.includes('本次试算'));dlg.close();
  await act('stackDetails');check('叠层设置',!!q('[data-field="casts"]'));dlg.close();
  await act('recommend');check('策略比较',!!q('#popup .advice')&&dlg.innerText.includes('超大杯'));dlg.close();
  await act('meta');check('攻略榜入口',q('#popup .metaBoard')&&q('.metaGroup'));
  click('[data-meta="sample"]');check('阵容榜',dlg.querySelectorAll('.metaCard').length===22);
  click('[data-meta="strategy"]');check('策略榜',dlg.querySelectorAll('.metaCard').length===26);
  click('[data-meta="history"]');check('战绩空态',!!q('.metaEmpty'));dlg.close();
  go('damage');await delay(350);
  check('查DPS与领袖联动',tabs.damage==='查DPS'&&q('#page [data-go="meta"]')&&q('[data-key="env.enemy"]')?.value==='enemy_2124_dyjsfg:0');
  go('home');
  await delay(200);
  check('头像',q('.slot .face')?.naturalWidth>0&&q('.marine img')?.naturalWidth>0);
 }catch(e){errors.push(String(e)+' '+e.stack)}
 window.resultQA={ok:!errors.length,checks,errors:errors.slice(0,15),widths};
})();
