const assert=require('node:assert/strict'),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright'),{setup}=require('../fixtures/native-browser.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true});try{for(const mode of ['desktop','tv','mobile']){
 const r=await setup(browser,{viewport:mode==='tv'?{width:960,height:540}:mode==='mobile'?{width:390,height:844}:{width:1440,height:900},mode}),{page}=r;
 try{
  await page.evaluate(()=>{Lampa.Params.init();Lampa.Layer.init();Lampa.DeviceInput.init();Lampa.Controller.observe();Lampa.Keypad.init();Lampa.Keypad.enable();Navigator.follow('focus',e=>Lampa.Controller.focus(e.elem));Lampa.Api.full=(p,ok)=>ok({movie:{id:91,name:'Series',original_name:'Series',overview:'A readable series description.',backdrop_path:'/background.jpg',first_air_date:'2025-01-01',production_countries:[],production_companies:[{id:7,name:'Test studio',logo_path:'/studio.png'}],spoken_languages:[],runtime:60,number_of_seasons:3,number_of_episodes:25,seasons:[{season_number:1,name:"Сезон 1",episode_count:10},{season_number:2,name:"Часть 3",episode_count:7},{season_number:3,name:"Часть 4",episode_count:8}],vote_average:8,genres:[],source:'tmdb'},persons:{crew:[{id:90,name:'Native director',profile_path:'/director.jpg',job:'Director'}],cast:Array.from({length:18},(_,i)=>({id:100+i,name:'Native actor '+i,profile_path:'/person.jpg',character:'Role'}))},discuss:{result:[]},images:{logos:[]},videos:{results:[{site:'YouTube',key:'qa',name:'Trailer'}]},simular:{results:[]},recomend:{results:[]}});Lampa.Activity.push({component:'full',id:91,method:'tv',source:'tmdb',card:{id:91,name:'Series'}});});
  await page.waitForSelector('.minimal-detail-columns');
  if(mode==='desktop'){
   await page.waitForSelector('.minimal-detail-side-panels');
   const alignment=await page.evaluate(()=>{
    Lampa.Storage.set('menu_always',true);
    const header=document.querySelector('.minimal-detail-header'),columns=header.querySelector('.minimal-detail-columns');
    const gallery=document.createElement('div');gallery.className='items-line minimal-detail-screenshots';columns.appendChild(gallery);
    const cast=columns.querySelector('.minimal-cast-native').getBoundingClientRect();
    const facts=columns.querySelector('.minimal-detail-facts').getBoundingClientRect();
    const rail=gallery.getBoundingClientRect(),gap=parseFloat(getComputedStyle(columns).columnGap);
    const bg=header.closest('.activity').querySelector('.full-start__background').getBoundingClientRect();
    gallery.remove();
    Lampa.Storage.set('menu_always',false);
    return {left:cast.left-rail.left,right:facts.right-rail.right,gap:facts.left-cast.right-gap,detailsTop:cast.top-facts.top,backdropLeft:bg.left,backdropRight:bg.right-innerWidth};
   });
   assert.ok(Object.values(alignment).every(delta=>Math.abs(delta)<1),'Pinned menu preserves the detail grid: '+JSON.stringify(alignment));
  }
  const counters=await page.locator('.activity--active .minimal-episode-counts').textContent();assert.ok(counters.includes('4 сезона') && counters.includes('25 серий'),counters);assert.ok((await page.locator('.activity--active .minimal-detail-facts').textContent()).includes('01:00'),'Season counter does not replace native runtime');

  for(const theme of ['minimal','glass']){
   await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);await page.waitForTimeout(450);
   const overview=page.locator('.activity--active .full-start-new__description,.activity--active .minimal-detail-overview').first();
   assert.equal(await overview.evaluate(n=>getComputedStyle(n).webkitLineClamp),'5');
   if(mode!=='mobile'){
    const panels=await page.locator('.activity--active .minimal-detail-columns').evaluate(node=>({
     gap:node.getBoundingClientRect().top-node.previousElementSibling.getBoundingClientRect().bottom+parseFloat(getComputedStyle(node).paddingTop),
     font:parseFloat(getComputedStyle(node).fontSize),
     stacked:matchMedia('(max-width:900px)').matches,
     bottom:node.getBoundingClientRect().bottom,
     viewport:innerHeight,
     header:node.parentElement.getBoundingClientRect().toJSON(),
     minimum:getComputedStyle(node.parentElement).minHeight,
     classes:document.body.className,
     art:node.parentElement.querySelector('.full-start__background')?.className,
     scroll:Lampa.Activity.active().activity.component.scroll.position(),
     bottomDelta:node.firstElementChild.getBoundingClientRect().bottom-node.lastElementChild.getBoundingClientRect().bottom
    }));
    assert.ok(panels.gap>=0,JSON.stringify(panels));
    if(mode==='desktop')assert.ok(panels.bottom<=panels.viewport,JSON.stringify(panels));
   }
   const value=await page.locator('.activity--active').evaluate(root=>{const background=root.querySelector('.full-start__background');if(!background)return {nativeBackground:false};const b=background.getBoundingClientRect(),cast=root.querySelector('.minimal-detail-columns').getBoundingClientRect(),head=root.querySelector('.minimal-detail-header'),header=head.getBoundingClientRect(),floor=document.createElement('div');floor.style.cssText='position:absolute;visibility:hidden;width:0;height:var(--pt-detail-art-floor,0px)';head.appendChild(floor);const minimum=floor.getBoundingClientRect().height;floor.remove();return {backgroundTop:b.top,backgroundBottom:b.bottom,backgroundWidth:b.width,backgroundHeight:b.height,castTop:cast.top,castBottom:cast.bottom,headerBottom:header.bottom,headerTop:header.top,minimum,first:root.querySelector('.full-person__name').textContent,mask:getComputedStyle(background).maskImage};});
   if(value.nativeBackground===false){assert.equal(mode,'mobile','Only the native mobile template may omit its backdrop');continue;}
   assert.ok(Math.abs(value.backgroundTop)<=1,'Artwork starts at the upper edge: '+JSON.stringify(value));
   const fill=await page.locator('.head').evaluate(n=>getComputedStyle(n).backgroundColor);
   assert.equal(fill,'rgba(0, 0, 0, 0)','Header leaves the top of the picture visible');
   if(mode==='mobile'){
    assert.ok(Math.abs(value.backgroundWidth*9/16-value.backgroundHeight)<2,'Mobile cover keeps its 16:9 ratio: '+JSON.stringify(value));
    assert.ok(value.backgroundBottom<value.castTop,'Mobile cover is above credits, with no background behind them');
    assert.equal(value.first,'Native director');assert.ok(value.mask.includes('gradient'));
    assert.equal(await page.locator('.activity--active .minimal-detail-shade').evaluate(n=>getComputedStyle(n).display),'none');
    continue;
   }
   const artworkBottom=Math.max(value.headerBottom,value.backgroundTop+value.minimum);
   assert.ok(value.backgroundTop<=1,'Detail artwork reaches the top of the viewport');assert.ok(Math.abs(value.backgroundBottom-artworkBottom)<2 && value.backgroundBottom>value.castTop,'Artwork follows the header or the fullscreen floor behind the cast: '+JSON.stringify({mode,theme,value}));assert.equal(value.first,'Native director');assert.equal(await page.locator('.activity--active .full-start-new__description,.activity--active .minimal-detail-overview').first().evaluate(n=>getComputedStyle(n).color),'rgb(255, 255, 255)','Detail overview remains readable white');assert.ok(value.mask.includes('gradient'));const shade=await page.locator('.activity--active .minimal-detail-shade').evaluate(n=>({display:getComputedStyle(n).display,pointer:getComputedStyle(n).pointerEvents,bg:getComputedStyle(n).backgroundImage,height:n.getBoundingClientRect().height,imageHeight:n.previousElementSibling.getBoundingClientRect().height}));if(theme==='glass'){assert.ok(shade.bg.includes('gradient'));assert.equal(shade.pointer,'none');assert.ok(Math.abs(shade.height-shade.imageHeight)<2,'Contrast shade tracks the complete backdrop');}else assert.equal(shade.display,'none');
  }
  if(mode!=='mobile'){
   await page.waitForSelector('.activity--active .minimal-detail-studio:not([hidden])');
   await page.evaluate(()=>{Lampa.Controller.toggle('full_start');Lampa.Controller.collectionFocus(document.querySelector('.activity--active .button--play'),document.querySelector('.activity--active .minimal-detail-header'));});
   assert.equal(await page.locator('.activity--active .button--play.focus').count(),1,'Native Watch action is the navigation starting point');await page.keyboard.press('ArrowRight');await page.waitForTimeout(100);assert.equal(await page.locator('.activity--active .minimal-detail-studio.focus').count(),1,'Right from Watch reaches the studio: '+JSON.stringify(await page.evaluate(()=>({controller:Lampa.Controller.enabled().name,focus:[...document.querySelectorAll('.activity--active .focus')].map(n=>n.className),header:Lampa.Controller.enabled().controller?.link?.render(true)?.className}))));
   const studio=page.locator('.activity--active .minimal-detail-studio');
   const studioFocus=()=>studio.evaluate(n=>{const s=getComputedStyle(n);return {outline:s.outlineColor,width:s.outlineWidth,offset:s.outlineOffset,shadow:s.boxShadow,background:s.backgroundColor};});
   const focus=await studioFocus();
   assert.equal(focus.outline,'rgb(244, 244, 246)');assert.equal(focus.width,'2px');
   assert.equal(focus.offset,'4px');
   assert.equal(focus.shadow,'none');
   assert.equal(focus.background,'rgba(0, 0, 0, 0)');
   await page.evaluate(()=>{Lampa.Storage.set('lampa_view_theme','minimal');Lampa.Storage.set('lampa_view_dark_accent','#6dcfff');});
   assert.equal((await studioFocus()).outline,'rgb(109, 207, 255)');
   if(process.env.LAMPA_QA_OUTPUT)await page.locator('.activity--active .full-start-new__head').screenshot({path:require('node:path').join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+mode+'-detail-studio.png')});
   await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
   await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('.activity--active .button--play.focus').count(),1);await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>Lampa.Activity.active().component),'company');assert.equal(String(await page.evaluate(()=>Lampa.Activity.active().id)),'7');await page.evaluate(()=>Lampa.Activity.backward());await page.waitForSelector('.activity--active .minimal-detail-studio.focus');
  }
  await page.evaluate(()=>{const root=document.querySelector('.activity--active'),sample=document.createElement('div');sample.className='minimal-detail-header';sample.innerHTML='<div class="full-start-new__reactions"><div class="reaction">Reaction</div></div><div class="mapping--line"><div class="full-review">Comment</div><div class="full-review-add">Add</div></div><div class="minimal-torrent-banner__meta">8.6 2025</div>';root.appendChild(sample);});
  const readMaterial=locator=>locator.evaluate(node=>{
   const style=getComputedStyle(node);
   return {bg:style.backgroundColor,blur:style.backdropFilter || style.webkitBackdropFilter};
  });
  const header=await readMaterial(page.locator('.head .head__body').first());
  for(const selector of ['.full-review','.full-review-add','.reaction','.minimal-torrent-banner__meta']){
   const material=await readMaterial(page.locator('.activity--active '+selector).last());
   const alpha=Number(material.bg.match(/[\d.]+/g)[3]);
   assert.ok(alpha>0 && alpha<1,selector+JSON.stringify(material));
   if(selector==='.reaction')assert.deepEqual(material,{...header,blur:mode==='tv'?'none':header.blur},'Detail reactions use the navigation material in Glass');
   else assert.equal(material.blur,'none',selector+' keeps its lightweight surface');
  }
  assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': native credits and '+(mode==='mobile'?'separate 16:9 cover':'full-height fading backdrop')+' in both themes');
 }finally{await r.context.close();}
}}finally{await browser.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
