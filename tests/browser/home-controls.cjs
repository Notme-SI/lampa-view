const assert=require('node:assert/strict'),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright'),{setup}=require('../fixtures/native-browser.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true});try{for(const theme of ['minimal','glass'])for(const mode of ['desktop','tv']){const r=await setup(browser,{viewport:mode==='tv'?{width:960,height:540}:{width:1440,height:900},mode},{beforePlugin:async page=>{await page.evaluate(({theme})=>{const L=Lampa;L.Search.init();L.Storage.set('lampa_view_theme',theme);L.Params.init();L.Layer.init();L.Storage.set('lampa_view_hero',true);L.Api.main=(o,ok)=>ok([{title:'Сейчас смотрят',url:'qa/0',results:Array.from({length:20},(_,i)=>i+1).map(id=>({id,name:'Сериал '+id,first_air_date:'2025-01-01',vote_average:8.6,title:'Фильм '+id,overview:'Overview',poster_path:'/p.jpg',backdrop_path:'/b.jpg',source:'tmdb'}))}]);const get=L.Api.sources.tmdb.get;L.Api.sources.tmdb.get=(url,p,ok,fail)=>url.includes('append_to_response=images')?ok({images:{logos:[]},production_companies:[{id:7,name:'Test studio',logo_path:'/s.png'}]}):get.call(L.Api.sources.tmdb,url,p,ok,fail);L.Activity.push({component:'main',source:'tmdb'});},{theme});await page.waitForSelector('.activity--active .card');}}),{page}=r;try{
 await page.evaluate(()=>{Lampa.DeviceInput.init();Lampa.Controller.observe();Lampa.Keypad.init();Lampa.Keypad.enable();Navigator.follow('focus',e=>Lampa.Controller.focus(e.elem));});await page.waitForSelector('.activity--active .pt-hero');assert.equal(await page.locator('.activity--active .pt-hero').count(),1,'Late plugin startup decorates the existing home without rebuilding it');await page.waitForTimeout(450);
 for(const pinned of [false,true]){
  await page.evaluate(pinned=>Lampa.Storage.set('menu_always',pinned),pinned);
  const edges=await page.evaluate(()=>{const header=document.querySelector('.head__body').getBoundingClientRect();const hero=document.querySelector('.activity--active .pt-hero').getBoundingClientRect(),search=document.querySelector('.head .head__body').getBoundingClientRect();const row=document.querySelector('.activity--active .pt-hero').nextElementSibling.getBoundingClientRect();return [hero.left-header.left,hero.right-header.right,hero.left-row.left,hero.right-row.right,(hero.left+hero.right)/2-innerWidth/2];});
  assert.ok(Math.abs(edges[0]+edges[1])<2 && Math.abs(edges[2]+edges[3])<2 && Math.abs(edges[4])<1,'Header capsule and rows stay centered within the full-width hero '+JSON.stringify({mode,pinned,edges}));
 }
 await page.evaluate(()=>Lampa.Storage.set('menu_always',false));
 const dots=await page.locator('.pt-hero__dots').evaluate(n=>{const s=getComputedStyle(n);return {background:s.backgroundColor,image:s.backgroundImage,border:s.borderColor,shadow:s.boxShadow,blur:s.backdropFilter};});
 if(theme==='minimal'){assert.equal(dots.background,'rgba(0, 0, 0, 0)');assert.equal(dots.image,'none');assert.equal(dots.border,'rgba(0, 0, 0, 0)');assert.equal(dots.shadow,'none');assert.equal(dots.blur,'none');}
 if(theme==='minimal')for(const dot of await page.locator('.pt-hero__dot').all()){const round=await dot.evaluate(n=>{const s=getComputedStyle(n,'::after');return Math.abs(parseFloat(s.width)-parseFloat(s.height))<.1 && s.borderRadius==='50%';});assert.ok(round,'All dark carousel indicators, including the active one, are circles');}
 const inactiveDot=page.locator('.pt-hero__dot:not(.active)').first();await inactiveDot.hover();
 const glow=await inactiveDot.evaluate(n=>({border:getComputedStyle(n).borderColor,shadow:getComputedStyle(n,'::after').boxShadow,color:getComputedStyle(n,'::after').backgroundColor}));
 assert.equal(glow.border,'rgba(0, 0, 0, 0)');assert.equal(glow.color,'rgb(255, 255, 255)');assert.notEqual(glow.shadow,'none');await page.mouse.move(1,1);
 if(theme==='glass')await page.locator('.activity--active .pt-hero').evaluate(hero=>{const logo=hero.querySelector('.pt-hero__logo');logo.classList.remove('pt-hidden');logo.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1990" height="449"><rect width="1990" height="449" fill="white"/></svg>');hero.querySelector('.pt-hero__title').classList.add('pt-hidden');hero.querySelector('.pt-hero__overview').textContent='A long synopsis with several wrapped lines in the glass information pane. '.repeat(15);});
 if(theme==='glass')for(const size of ['small','normal','bigger']){
  await page.evaluate(size=>Lampa.Storage.set('interface_size',size),size);await page.waitForTimeout(550);
  const material=await page.evaluate(()=>{const hero=document.querySelector('.activity--active .pt-hero'),pane=hero.querySelector('.pt-hero__body'),row=hero.nextElementSibling,viewport=row.querySelector('.scroll--horizontal').getBoundingClientRect(),cards=[...row.querySelectorAll('.card')].filter(n=>{const b=n.getBoundingClientRect();return b.left>=viewport.left-1 && b.right<=viewport.right+1;}),h=hero.getBoundingClientRect(),p=pane.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,canvas:getComputedStyle(document.querySelector('.wrap')).backgroundColor,headerRadius:parseFloat(getComputedStyle(document.querySelector('.head .open--search')).borderRadius),headerHeight:document.querySelector('.head .open--search').getBoundingClientRect().height,paneTop:p.top-h.top,paneBottom:p.bottom-h.top,heroHeight:h.height,cardBottom:Math.max(...cards.map(n=>(document.body.classList.contains('pt-tv')?n:n.querySelector('.card__age')).getBoundingClientRect().bottom)),viewport:innerHeight,posterBlur:getComputedStyle(cards[0].querySelector('.card__view')).backdropFilter};});
  assert.equal(material.overflow,false);assert.ok(['rgb(10, 10, 10)','rgba(0, 0, 0, 0)'].includes(material.canvas),'The stage uses the neutral glass canvas');assert.ok(material.headerRadius>=material.headerHeight/2-1);assert.ok(material.paneTop>=-1 && material.paneBottom<=material.heroHeight+1,'Glass hero information fits: '+JSON.stringify({mode,size,material}));assert.ok(material.cardBottom<=material.viewport-1,'Glass still fits posters and captions: '+JSON.stringify({mode,size,material}));assert.equal(material.posterBlur,'none','No per-poster blur on a scrolling row');
 }
 // Native settings rebuild the activity after a 1 s debounce and 400 ms delay.
 // Finish that rebuild before exercising remote focus in the same activity.
 await page.evaluate(()=>Lampa.Storage.set('interface_size','normal'));await page.waitForTimeout(1800);
 await page.waitForSelector('.activity--active .pt-hero');
 await page.evaluate(()=>{Lampa.Controller.toggle('lampa_view_hero');});assert.ok(await page.locator('.pt-hero__action.focus').count());
 const slide=()=>page.locator('.pt-hero__dot[aria-pressed="true"]').evaluate(n=>[...n.parentElement.children].indexOf(n));
 const initialSlide=await slide(),slideCount=await page.locator('.pt-hero__dot').count();assert.ok(slideCount>1);
 await page.keyboard.press('ArrowRight');assert.equal(await slide(),initialSlide,'Right from Details enters carousel controls');assert.ok(await page.locator('.pt-hero__dot.focus').count());await page.keyboard.press('ArrowRight');await page.waitForTimeout(80);assert.equal(await slide(),(initialSlide+1)%slideCount,'Right within the carousel advances the slide');
 await page.keyboard.press('ArrowLeft');await page.waitForTimeout(80);assert.equal(await slide(),initialSlide,'Left returns to the previous slide');
 await page.waitForFunction(()=>{
  const hero=document.querySelector('.activity--active .pt-hero');
  return hero && hero.style.height && !document.body.classList.contains('pt-tv-busy');
 });
 const heroHeight=await page.locator('.activity--active .pt-hero').evaluate(hero=>new Promise((resolve,reject)=>{
  let previous,stable=0;const deadline=performance.now()+3000;
  function check(){
   const row=hero.nextElementSibling,value=hero.offsetHeight+':'+row.offsetHeight+':'+row.querySelector('.card').offsetWidth;
   if(value===previous && !document.body.classList.contains('pt-tv-busy'))stable++;else stable=0;
   previous=value;
   if(stable>=8)resolve(hero.offsetHeight);
   else if(performance.now()>deadline)reject(new Error('Hero layout did not settle'));
   else requestAnimationFrame(check);
  }
  check();
 }));
 const posterWidth=await page.locator('.minimal-home-first-row .card').first().evaluate(n=>parseFloat(getComputedStyle(n).width));
 await page.keyboard.press('ArrowDown');await page.waitForTimeout(100);assert.ok(await page.locator('.minimal-home-first-row .card.focus').count(),'Down goes directly to Now watching');
 if(mode==='desktop'){
  await page.waitForFunction(()=>{const card=document.querySelector('.minimal-home-first-row .card.focus');return card && card.getBoundingClientRect().bottom<=innerHeight+1;},null,{timeout:2000});const footer=await page.locator('.minimal-home-first-row .card.focus').evaluate(n=>({bottom:n.getBoundingClientRect().bottom,viewport:innerHeight}));assert.ok(footer.bottom<=footer.viewport+1,'Native focus scroll reveals the full card and its watch footer: '+JSON.stringify(footer));
 }
 if(mode==='tv'){
  await page.waitForFunction(()=>!document.body.classList.contains('pt-tv-busy'));
  const corners=await page.locator('.minimal-home-first-row .card').first().evaluate(card=>{
   const view=card.querySelector('.card__view'),r=view.getBoundingClientRect(),scale=r.width/view.offsetWidth;
   return [...view.querySelectorAll('.pt-kind,.card__vote')].map(n=>{const b=n.getBoundingClientRect();return {insetScale:innerWidth/1920,kind:n.classList.contains('pt-kind'),left:(b.left-r.left)/scale,right:(r.right-b.right)/scale,bottom:(r.bottom-b.bottom)/scale};});
  });
  assert.equal(corners.length,2);for(const b of corners){if(b.kind){assert.ok(Math.abs(b.left-4*b.insetScale)<1,'Type badge leaves space for its rounded corners');}else{assert.ok(Math.abs(b.right-8*b.insetScale)<1,'Rating stays anchored to the right');assert.ok(Math.abs(b.bottom-8*b.insetScale)<1,'Rating stays above the lower corner');}}
  assert.equal(await page.locator('.pt-hero').evaluate(n=>n.offsetHeight),heroHeight,'Entering the row keeps the banner layout');
  assert.ok(Math.abs(await page.locator('.minimal-home-first-row .card').first().evaluate(n=>parseFloat(getComputedStyle(n).width))-posterWidth)<.1,'Entering the row keeps the shared poster width');
  await page.keyboard.press('ArrowUp');await page.waitForFunction(()=>Lampa.Controller.enabled().name==='lampa_view_hero');
  assert.ok(Math.abs(await page.locator('.minimal-home-first-row .card').first().evaluate(n=>parseFloat(getComputedStyle(n).width))-posterWidth)<.1,'Returning to the banner keeps poster width');}

 await page.locator('.pt-hero__studio').evaluate(n=>n.dispatchEvent(new Event('load')));const studio=await page.locator('.pt-hero__studio').evaluate(n=>({selector:n.classList.contains('selector'),role:n.getAttribute('role'),pointer:getComputedStyle(n).pointerEvents,alt:n.alt}));assert.equal(studio.selector,mode!=='tv');assert.equal(studio.role,mode==='tv'?null:'button');assert.equal(studio.pointer,mode==='tv'?'none':'auto');assert.equal(studio.alt,'Test studio');
 if(mode==='desktop'){
  const logo=page.locator('.pt-hero__studio');
  await page.evaluate(()=>{Lampa.Api.company=(p,ok)=>ok({company:{id:7,name:'Test studio',logo_path:'/s.png'},lines:[]});});
  await logo.focus();
  const focus=()=>logo.evaluate(node=>{const css=getComputedStyle(node);return {color:css.outlineColor,offset:css.outlineOffset,shadow:css.boxShadow,outline:css.outlineStyle};});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.pt-hero__studio')).outlineStyle==='solid');
  assert.deepEqual(await focus(),{color:theme==='glass'?'rgb(244, 244, 246)':'rgb(216, 195, 154)',offset:'4px',shadow:'none',outline:'solid'});
  if(theme==='minimal'){
   await page.evaluate(()=>Lampa.Storage.set('lampa_view_dark_accent','#6dcfff'));
   assert.equal((await focus()).color,'rgb(109, 207, 255)');
   if(process.env.LAMPA_QA_OUTPUT)await logo.locator('..').screenshot({path:require('node:path').join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-home-studio.png')});
  }
  await logo.click();await page.waitForSelector('.activity--active .minimal-project-title');assert.equal(await page.evaluate(()=>Lampa.Activity.active().component),'company');await page.evaluate(()=>Lampa.Activity.backward());await page.waitForSelector('.activity--active .pt-hero');
 }
 assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+' '+theme+': decorative studio and distinct Right/Down navigation passed');
 }finally{await r.context.close();}}}finally{await browser.close();}}})().catch(error=>{console.error(error);process.exitCode=1;});
