const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE);
const {setup}=require('../fixtures/native-browser.cjs');

async function run(browser,engine,mode,theme){
 const phone=mode==='mobile',tv=mode==='tv';
 const profile=phone?(engine==='chromium'?devices['Pixel 7']:devices['iPhone 15 Pro']):{viewport:tv?{width:960,height:540}:{width:1400,height:840}};
 const fixture=await setup(browser,{...profile,mode},{url:'https://lampa.example.invalid/',beforePlugin:page=>page.evaluate(()=>{
  window.SpeechRecognition=class extends EventTarget{start(){window.qaSpeech=this;this.dispatchEvent(new Event('start'));}abort(){this.dispatchEvent(new Event('end'));}};
 })});
 const {page}=fixture;
 page.setDefaultTimeout(7500);
 try{
  await page.evaluate(theme=>{
   const L=Lampa;
   for(const name of ['Params','Layer','DeviceInput','Search'])L[name].init();
   L.Controller.observe();L.Keypad.init();L.Keypad.enable();L.Menu.ready();
   Navigator.follow('focus',event=>L.Controller.focus(event.elem));
   L.Storage.set('lampa_view_theme',theme==='minimal'?'minimal':'glass');
   L.Storage.set('lampa_view_glass_tone',theme==='light'?'light':'dark');
   L.Storage.set('lampa_view_hero',false);
   const item=id=>({id,title:'Fixture '+id,media_type:'movie',source:'tmdb',genre_ids:[35],release_date:'2021-01-01',poster_path:'/p.jpg',popularity:101-id});
   const backed=item(1),known={...backed,release_quality:'WEB-DL'};
   window.qaPages=[];
   L.Api.sources.tmdb.list=(params,ok)=>{const page=Number(params.page || 1);qaPages.push(page);setTimeout(()=>{
    const ids=page===1?[1,2,3,4]:page===2?[1,5,6,7,8,9,10,11,12]:Array.from({length:8},(_,index)=>page*10+index);
    const data={results:ids.map(item),page,total_pages:4};
    ok(data);
   },page===1?10:100);};
   L.Api.sources.tmdb.get=(url,p,ok)=>ok({results:Array.from({length:20},(_,i)=>item(i+101)),page:1,total_pages:1});
   L.Api.main=(object,ok)=>ok([{title:'Quality audit',url:'fixture/polish',results:[known,item(2),item(3),item(4)]}]);
   window.qaGroup=()=>L.Activity.push({component:'category_full',url:'fixture/polish',source:'tmdb',title:'Fixture group',page:1});
   window.qaMovie=()=>L.Activity.push({component:'category',url:'movie',source:'tmdb',title:'Fixture movies',page:1});
   window.qaHome=()=>L.Activity.push({component:'main',url:'',source:'tmdb',title:'Home',page:1});
   const note=L.Noty.render(true);
   const node=note.nodeType?note:note[0];
   if(!node.isConnected)document.body.appendChild(node);
   qaMovie();
  },theme);
  const header=page.locator('.pt-head-catalogue');
  await header.waitFor();
  const geometry=async()=>await header.evaluate(button=>{
   const search=document.querySelector('.head .open--search'),settings=document.querySelector('.head .open--settings'),mic=document.querySelector('.head .pt-head-mic');
   const rect=node=>node.getBoundingClientRect();
   const style=getComputedStyle(button);
   return {w:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
    shell:style.backgroundColor,border:style.borderTopWidth,micShell:getComputedStyle(mic).backgroundColor,
    x:rect(button).x,settings:rect(settings).right,settingsWidth:rect(settings).width,
    search:rect(search).width,inside:rect(mic).left<rect(search).right,
    count:button.querySelector('.pt-head-catalogue-count')?.hidden,txt:button.textContent.trim()};
  });
  for(const width of phone?[profile.viewport.width]:[profile.viewport.width,740,410]){
   if(!phone)await page.setViewportSize({width,height:600});
   const box=await geometry();
   assert.equal(box.shell,'rgba(0, 0, 0, 0)',JSON.stringify(box));
   assert.equal(box.micShell,'rgba(0, 0, 0, 0)',JSON.stringify(box));
   assert.equal(box.border,'0px');
   assert.ok(box.search>35 && box.settingsWidth>=20 && box.settings<=box.w+1 && box.scrollWidth<=box.w+1,JSON.stringify(box));
   assert.equal(box.inside,phone);
   assert.equal(box.count,true);
   assert.equal(box.txt,'');
  }
  await header.evaluate(button=>button.classList.add('focus'));
  assert.equal(await header.evaluate(node=>getComputedStyle(node).outlineWidth),'2px');
  await header.click();
  const row=page.locator('.minimal-catalogue-filter-field').first();
  assert.equal(await row.evaluate(node=>getComputedStyle(node).borderBottomWidth),'0px');
  assert.equal(await row.locator('.minimal-catalogue-filter-chevron').count(),1);
  await page.locator('.minimal-catalogue-filter-close').click();
  if(!phone)await page.setViewportSize({width:profile.viewport.width,height:profile.viewport.height});
  await page.evaluate(()=>qaHome());
  await page.locator('.activity--active .card .pt-quality').first().waitFor();
  await page.evaluate(()=>qaGroup());
  await page.waitForFunction(()=>Lampa.Activity.active()?.activity?.component?.items?.length>=8);
  const loaded=await page.evaluate(()=>{
   const c=Lampa.Activity.active().activity.component;
   return {ids:c.items.map(item=>item.data.id),scroll:c.scroll.render(true).scrollTop,requests:qaPages};
  });
  assert.equal(loaded.scroll,0);
  assert.equal(loaded.ids.filter(id=>id===1).length,1);
  assert.equal((await page.locator('.activity--active .card .pt-quality').first().textContent()).trim(),'WEB-DL');
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.activity--active .card')).some(n=>n.card_data?.id===2 && !n.querySelector('.pt-quality')));
  const notice=page.locator('.noty');
  await page.evaluate(()=>Lampa.Noty.show('Fixture message '.repeat(24),{style:'error',time:2000}));
  await notice.waitFor();
  const alert=await notice.evaluate(node=>{
   const bounds=node.getBoundingClientRect(),css=getComputedStyle(node);
   return {left:bounds.left,right:bounds.right,width:bounds.width,viewport:document.documentElement.clientWidth,pointer:css.pointerEvents,role:node.querySelector('.noty__text').getAttribute('role')};
  });
  assert.equal(alert.pointer,'none');assert.equal(alert.role,'status');
  assert.ok(alert.left>=0 && alert.right<=alert.viewport && alert.width<alert.viewport,JSON.stringify(alert));
  if(!phone)await page.setViewportSize({width:profile.viewport.width,height:390});
  const widths=await page.evaluate(phone=>{
   const L=Lampa;
   const box=element=>element.getBoundingClientRect();
   L.Controller.toggle('settings');
   const settingsPanel=document.querySelector('.settings__content'),settings=box(settingsPanel).width;
   const describe=node=>{const style=getComputedStyle(node);return {width:style.width,max:style.maxWidth,box:style.boxSizing,scale:style.transform,font:style.fontSize};};
   L.Controller.toggle('content');
   L.Storage.set('menu_always',false);
   L.Controller.toggle('menu');
   const panel=document.querySelector('.modal:has(.menu-modal) .modal__content') || document.querySelector('.wrap__left');
   const visible=[...document.querySelectorAll('.menu .menu__item')].filter(node=>node.getClientRects().length && getComputedStyle(node).visibility!=='hidden');
   const initial={width:box(panel).width,settings,bottom:box(panel).bottom,viewport:innerHeight,total:visible.length,panelCss:describe(panel),settingsCss:describe(settingsPanel)};
   if(!phone)for(let index=0;index<=visible.length;index++)L.Controller.enabled().controller.down?.();
   const focused=document.querySelector('.menu .menu__item.focus');
   const last=visible.at(-1);
   return {...initial,last:last?.dataset.action,focus:focused?.dataset.action};
  },phone);
  assert.ok(Math.abs(widths.width-widths.settings)<2,JSON.stringify(widths));
  assert.ok(widths.bottom<=widths.viewport+1,JSON.stringify(widths));
  if(!phone)assert.equal(widths.focus,widths.last,JSON.stringify(widths));
  else assert.ok(widths.total>10,JSON.stringify(widths));
  console.log(engine,mode,theme,JSON.stringify({loaded,alert,widths}));
  assert.deepEqual(fixture.errors,[]);
 }finally{await fixture.context.close();}
}
(async()=>{
 for(const [engine,browserType,executablePath] of [['chromium',chromium,process.env.CHROMIUM_EXECUTABLE],['webkit',webkit,process.env.WEBKIT_EXECUTABLE]]){
  const browser=await browserType.launch({headless:true,executablePath});
  try{for(const [mode,theme] of [['desktop','minimal'],['tv','glass'],['mobile','light']])await run(browser,engine,mode,theme);}
  finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
