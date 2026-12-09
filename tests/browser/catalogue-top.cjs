const assert=require('node:assert/strict'),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE),{setup}=require('../fixtures/native-browser.cjs'),response=require('../fixtures/discovery-response.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM_EXECUTABLE:process.env.WEBKIT_EXECUTABLE});try{for(const mode of ['desktop','tv']){
 const r=await setup(browser,{mode,viewport:mode==='tv'?{width:960,height:540}:{width:1440,height:900}}),{page}=r;
 try{
  await page.evaluate(fixture=>{
   const L=Lampa;for(const api of ['Params','Layer','DeviceInput','Search'])L[api].init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();Navigator.follow('focus',e=>L.Controller.focus(e.elem));
   const data=eval('('+fixture+')');L.Api.sources.tmdb.get=(url,p,ok)=>setTimeout(()=>ok(url.includes('_credits')?{cast:Array.from({length:67},(_,i)=>({id:i+1,title:'Проект '+i,popularity:100-i,poster_path:'/p.jpg'})),crew:[]}:/^(person|company)\//.test(url)?{id:690,name:'Проверка',profile_path:'/p.jpg',logo_path:'/p.jpg'}:{...data(url,p.page),total_pages:12}),10);
  },response.toString());
  for(const kind of ['movie','tv','cartoon','tvshow','actor','company']){
   await page.evaluate(kind=>Lampa.Activity.push({component:['actor','company'].includes(kind)?kind:'category',url:kind,id:690,source:'tmdb',title:'Проверка '+kind,page:1}),kind);
   await page.waitForSelector('.activity--active .card');await page.waitForTimeout(300);
   await page.evaluate(()=>{const c=Lampa.Activity.active().activity.component;Lampa.Controller.toggle('content');Lampa.Controller.collectionFocus(c.items[0].render(true),c.scroll.render(true));});
   await page.keyboard.press('ArrowUp');await page.waitForTimeout(260);
   const bar=page.locator(['actor','company'].includes(kind)?'.activity--active .minimal-project-tabs':'.pt-head-catalogue'),initial=await bar.boundingBox();
   for(let i=0;i<4;i++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(100);}
   const grid=page.locator('.activity--active .pt-browser-catalogue');
   assert.ok(await grid.evaluate(n=>n.scrollTop)>20,kind+': remote moves below the header '+JSON.stringify(await page.evaluate(()=>{const c=Lampa.Activity.active().activity.component;return {active:c.active,count:c.items.length,last:c.last?.textContent,controller:Lampa.Controller.enabled().name};})));
   for(let i=0;i<20;i++){if(await bar.evaluate(node=>node.matches('.focus') || !!node.querySelector('.focus')))break;await page.keyboard.press('ArrowUp');await page.waitForTimeout(85);}
   assert.ok(await bar.evaluate(node=>node.matches('.focus') || !!node.querySelector('.focus')),kind+': remote reaches catalogue controls');
   await page.waitForFunction(()=>document.querySelector('.activity--active .pt-browser-catalogue').scrollTop<1);
   const restored=await bar.boundingBox();assert.ok(Math.abs(restored.y-initial.y)<2,kind+': filters return to their original visible position '+JSON.stringify({initial,restored}));
  }
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
  const reading=await page.evaluate(()=>{
   const host=document.createElement('div');host.id='qa-reading';host.innerHTML='<div class="settings__content"></div><div class="selectbox__content"></div><div class="extensions"></div><div class="main-search"><div class="search"></div></div>';
   document.body.appendChild(host);
   const selectors=['.wrap__left','.settings__content','.selectbox__content','.extensions','.search'];
   const result=Object.fromEntries(selectors.map(selector=>{
    const node=host.querySelector(selector) || document.querySelector(selector),style=getComputedStyle(node);
    return [selector,{fill:style.backgroundColor,filter:style.backdropFilter || style.webkitBackdropFilter}];
   }));host.remove();return result;
  });
  const opacity=surface=>Number(surface.fill.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/)?.[1] || 1);
  const navigation=opacity(reading['.settings__content']);
  assert.equal(opacity(reading['.wrap__left']),navigation,'Sidebar and settings share density');
  assert.ok(mode==='tv'?navigation>=.68:navigation<.8,JSON.stringify({mode,reading}));
  assert.equal(opacity(reading['.selectbox__content']),.9,'Dialog surface remains readable above other panels');
  assert.equal(opacity(reading['.extensions']),opacity(reading['.search']),'Full-page panels share density');
  if(mode==='tv')for(const [selector,surface] of Object.entries(reading))assert.equal(surface.filter,'none',selector+' has no filter while closed');
  assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': six catalogues return to original top; panel density PASS');
 }finally{await r.context.close();}
}}finally{await browser.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
