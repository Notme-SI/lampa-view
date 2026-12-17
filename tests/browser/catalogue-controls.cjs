const assert=require('node:assert/strict'),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright'),{setup}=require('../fixtures/native-browser.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true});try{for(const mode of ['desktop','tv','mobile']){
 const r=await setup(browser,{viewport:mode==='tv'?{width:960,height:540}:mode==='mobile'?{width:390,height:844}:{width:1440,height:1000},mode}),{page}=r;
 try{
  await page.evaluate(()=>{Lampa.Params.init();Lampa.Layer.init();Lampa.DeviceInput.init();Lampa.Controller.observe();Lampa.Keypad.init();Lampa.Keypad.enable();Navigator.follow('focus',e=>Lampa.Controller.focus(e.elem));window.qaCards=[{id:81,title:'Unknown',poster_path:'/a.jpg'},{id:82,title:'HD',quality:'720p',poster_path:'/b.jpg'},{id:83,title:'UHD',quality:'4K',poster_path:'/c.jpg'}];Lampa.Api.list=(p,ok)=>ok({results:qaCards,total_pages:2,page:p.page || 1});Lampa.Api.sources.tmdb.get=(url,p,ok)=>ok({results:qaCards,total_pages:1,page:1});Lampa.Api.company=(p,ok)=>ok({company:{id:7,name:'Test studio',logo_path:'/studio.png'},lines:[{title:'Films',results:qaCards}]});window.qaFull=kind=>{Lampa.Api.full=(p,ok)=>ok({movie:{id:91,name:'Series',original_name:'Series',overview:'A description that can open in a dialog. '.repeat(100),backdrop_path:'/background.jpg',first_air_date:'2025-01-01',production_countries:[],production_companies:kind==='company'?[{id:7,name:'Test studio',logo_path:'/studio.png'}]:[],networks:kind==='network'?[{id:9,name:'Test network',logo_path:'/network.png'}]:[],spoken_languages:[],genres:[],source:'tmdb'},persons:{crew:[],cast:Array.from({length:10},(_,i)=>({id:100+i,name:'Actor '+i,profile_path:'/person.jpg'}))},images:{logos:[]},videos:{results:[{site:'YouTube',key:'qa',name:'Trailer'}]},simular:{results:[]},recomend:{results:[]}});Lampa.Activity.push({component:'full',id:91,method:'tv',source:'tmdb',card:{id:91,name:'Series'}});};});
  for(const kind of ['company','network']){
   await page.evaluate(kind=>qaFull(kind),kind);await page.waitForSelector('.activity--active .minimal-detail-studio:not([hidden])');await page.locator('.activity--active .minimal-detail-studio').click();await page.waitForSelector('.activity--active .minimal-project-title');
   assert.equal(await page.locator('.activity--active .minimal-project-title').innerText(),kind==='network'?'Test network':'Test studio');assert.equal(await page.locator('.activity--active .minimal-project-tabs button').count(),2);
   await page.evaluate(()=>Lampa.Activity.backward());await page.waitForSelector('.activity--active .minimal-detail-studio');
  }
  if(mode!=='mobile'){
   await page.mouse.move(0,0);await page.evaluate(()=>{Lampa.Controller.toggle('full_start');Lampa.Controller.collectionFocus(document.querySelector('.activity--active .button--play'),document.querySelector('.activity--active .minimal-detail-header'));});await page.waitForTimeout(350);
   const overview=page.locator('.activity--active .minimal-overview-action'),box=await overview.boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.evaluate(()=>Lampa.Controller.collectionFocus(document.querySelector('.activity--active .minimal-overview-action'),document.querySelector('.activity--active .minimal-detail-header')));await page.waitForTimeout(280);assert.notEqual(await overview.evaluate(n=>getComputedStyle(n).textShadow),'none');assert.equal(await overview.locator('.minimal-overview-focus').count(),0);
   await page.keyboard.press('ArrowDown');await page.locator('.activity--active .full-person.focus').waitFor();assert.equal(await page.locator('.activity--active .full-person.focus').count(),1,'Down leaves the description for cast');
   await page.mouse.move(0,0);
   await overview.evaluate(async node=>{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    await Promise.all(node.getAnimations().map(animation=>animation.finished));
   });
   assert.equal(await overview.evaluate(n=>getComputedStyle(n).textShadow),'none','Leaving the description clears its glow after the transition');
   await page.evaluate(()=>{Lampa.Controller.toggle('full_start');Lampa.Controller.collectionFocus(document.querySelector('.activity--active .minimal-overview-action'),document.querySelector('.activity--active .minimal-detail-header'));});await page.keyboard.press('Enter');await page.waitForSelector('.minimal-overview-full');await page.keyboard.press('Escape');await page.waitForTimeout(150);await page.waitForTimeout(280);assert.equal(await overview.evaluate(n=>n.classList.contains('focus')),true,'Dialog Back restores the native description focus');assert.notEqual(await overview.evaluate(n=>getComputedStyle(n).textShadow),'none');
  }
  assert.equal(await page.locator('.menu__item[data-action="minimal_filters"]').count(),0);
  assert.deepEqual(r.errors,[]);
  console.log(engine.name()+' '+mode+': studio heading and native focus cleanup passed');
 }finally{await r.context.close();}
}}finally{await browser.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
