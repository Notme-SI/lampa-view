const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs'),{stage}=require('../fixtures/online-browser.cjs');
const output=process.env.LAMPA_QA_OUTPUT;
if(output)fs.mkdirSync(output,{recursive:true});
async function holiday(page,name){
 await page.evaluate(()=>{document.querySelectorAll('.head .halloween__button,.head .black-friday__button,.head .new-year__button,.head .womens_day__button,.head>.garland').forEach(n=>n.remove());jQuery('.head__logo-icon').replaceWith('<div class="head__logo-icon"><span class="pt-brand">LAMPA</span></div>');});
 await page.evaluate(()=>{if(!document.querySelector('.head .open--search'))jQuery('<div class="head__action open--search selector"></div>').appendTo('.head__actions');});
 if(process.env.LAMPA_HOLIDAY_SCRIPT_DIR){
  if(name==='new-year'){
   // Each preview is independent; allow the original winter script to recreate its removed DOM.
   await page.evaluate(()=>{delete window.plugin_snow_ready;});
   await page.addScriptTag({content:fs.readFileSync(path.join(process.env.LAMPA_HOLIDAY_SCRIPT_DIR,'lampa-snow.js'),'utf8')});
  }
  await page.addScriptTag({content:fs.readFileSync(path.join(process.env.LAMPA_HOLIDAY_SCRIPT_DIR,'lampa-'+name+'.js'),'utf8')});
 }else await page.evaluate(name=>{
  const head=jQuery('.head');
  if(name==='snow'){
   head.find('.head__logo-icon').append('<div class="head__logo-cap"><svg viewBox="0 0 24 24"><path fill="red" d="M0 22 12 0l12 22z"/></svg></div>');head.prepend('<div class="garland"><svg viewBox="0 0 100 50"><circle cx="30" cy="15" r="5" fill="yellow"/></svg></div>');
   jQuery('<style>.head__logo-cap{position:absolute;top:-.95em;left:-1.25em}.head__logo-cap svg{width:3.2em!important;height:3.2em!important}.garland{position:absolute;width:7em!important;height:4.7em!important;z-index:-1}</style>').appendTo('head');
  }else{
   if(name==='halloween')head.find('.head__logo-icon').replaceWith('<div class="head__logo-icon head__logo-halloween"><div class="head__logo-halloween-fire"></div><div class="head__logo-halloween-svg"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="orange"/></svg></div></div>');
   const cls=name.replace('womens-day','womens_day');head.find('.open--search').after('<div class="head__action head__settings selector '+cls+'__button"><svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z" fill="currentColor"/></svg></div>');
   jQuery('<style>.head__logo-halloween{width:2.7em;height:2.7em}.head__logo-halloween-svg{position:absolute;width:2.7em;height:2.7em}.head__logo-halloween-svg svg{width:2.7em!important;height:2.7em!important}</style>').appendTo('head');
  }
 },name);
 await page.waitForTimeout(50);
 const box=await page.evaluate(name=>{
  const rect=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
  const head=document.querySelector('.head'),logo=head.querySelector('.head__logo-icon'),cap=head.querySelector('.head__logo-cap'),menu=head.querySelector('.head__menu-icon'),button=head.querySelector('.'+name.replace('womens-day','womens_day')+'__button');
  const art=logo.querySelector('.pt-holiday-art'),brand=logo.querySelector('.pt-brand');
  return {head:rect(head),logo:rect(logo),art:art&&rect(art),brand:brand&&rect(brand),word:brand&&brand.textContent,cap:cap&&getComputedStyle(cap).display!=='none'?rect(cap.querySelector('svg')):null,winter:head.querySelector('.pt-holiday-winter')&&rect(head.querySelector('.pt-holiday-winter')),menu:rect(menu),button:button&&rect(button),buttonDisplay:button&&getComputedStyle(button).display,garland:head.querySelector('.garland')&&getComputedStyle(head.querySelector('.garland')).pointerEvents,width:innerWidth};
 },name);
 // The search header deliberately has no wordmark or seasonal actions.
 assert.equal(box.logo.width,0,'Seasonal branding cannot shrink the search pill');
 if(box.button){
  assert.equal(box.button.width,0,'Seasonal actions reserve no header space');
  const row=page.locator('.pt-menu-seasonal').filter({hasText:await page.locator('.head .'+name.replace('womens-day','womens_day')+'__button').getAttribute('aria-label')});
  assert.equal(await row.count(),1,'Seasonal action stays available in the native sidebar');
  assert.equal(await row.locator('.pt-holiday-svg').count(),1);
 }

}
(async()=>{
 for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM_EXECUTABLE:process.env.WEBKIT_EXECUTABLE});try{
   for(const mode of ['desktop','tv','mobile']){
    const movie=await setup(browser,{mode,viewport:mode==='desktop'?{width:2560,height:1306}:mode==='tv'?{width:960,height:540}:{width:393,height:852}});
    try{
     await stage(movie.page,false,2,true,2,{card:{id:1368337,media_type:'movie',title:'Одиссея',original_title:'The Odyssey'}});
     const box=await movie.page.locator('.pt-watch-hero').evaluate(n=>{
      const r=n.getBoundingClientRect(),b=n.querySelector('.pt-film-play').getBoundingClientRect(),shell=n.closest('.nova__hero');
      return {width:r.width,height:r.height,em:parseFloat(getComputedStyle(shell).fontSize),x:(b.left+b.width/2-r.left)/r.width,y:(b.top+b.height/2-r.top)/r.height};
     });
     if(mode==='mobile')assert.ok(Math.abs(box.width/box.height-1.65)<.02,JSON.stringify(box));
     else assert.ok(Math.abs(box.width/box.em-48)<.15 && Math.abs(box.height/box.em-28)<.2,JSON.stringify(box));
     assert.ok(Math.abs(box.x-.5)<.01 && Math.abs(box.y-(mode==='mobile'?.48:.5))<.01,JSON.stringify(box));
     assert.deepEqual(movie.errors,[]);
    }finally{await movie.context.close();}
    const r=await setup(browser,mode==='mobile'?{viewport:{width:393,height:852},isMobile:true,hasTouch:true,mode}:{viewport:{width:1440,height:900},mode}),{page}=r;
    await page.evaluate(()=>{if(!document.getElementById('sprite-menu'))jQuery('body').append(Lampa.Template.get('icons_sprite'));});
    for(const event of ['snow','halloween','black-friday','new-year','womens-day']){
     await holiday(page,event);
     const widths=[];
     for(const size of ['small','normal','bigger']){
      await page.evaluate(size=>Lampa.Storage.set('interface_size',size),size);await page.waitForTimeout(30);
      widths.push(await page.locator('.head__logo-icon').evaluate(node=>{const head=node.closest('.head').getBoundingClientRect();for(const item of node.parentElement.querySelectorAll('.pt-holiday-icons>.head__action,.pt-holiday-winter,.head__logo-icon,.head__logo-cap svg')){if(!item.getClientRects().length)continue;const r=item.getBoundingClientRect();if(r.left<0 || r.right>innerWidth+1 || r.top< -1 || r.bottom>head.bottom+1)throw new Error('Seasonal artwork exceeds the header');}return node.getBoundingClientRect().width;}));
     }
     assert.deepEqual(widths,[0,0,0],'Hidden wordmark reserves no width at any scale');
     await page.evaluate(()=>Lampa.Storage.set('interface_size','normal'));
     if(output)await page.screenshot({path:path.join(output,name+'-'+mode+'-'+event+'.png'),clip:{x:0,y:0,width:mode==='mobile'?393:1440,height:100}});
    }
    // Native Activity refreshes 1 s + 400 ms after interface_size changes.
    // Let it settle before mounting the isolated online screen.
    await page.waitForTimeout(1600);
    await page.evaluate(()=>{Lampa.Api.sources.tmdb.get=(url,p,ok)=>setTimeout(()=>ok(url.includes('/season/')?{episodes:[{episode_number:1,name:'Название серии',overview:'Описание серии',vote_average:8.4,air_date:'2025-01-01'}]}:{logos:[]}),5);});
    await stage(page,true,2);
    const sheet=page.locator('.pt-watch-filter-sheet');
    const openFilters=async()=>{
     await page.locator('.pt-head-watch-controls').evaluate(node=>jQuery(node).trigger('hover:enter'));
     await sheet.waitFor({state:'visible'});
    };
    if(mode==='mobile'){
     await openFilters();
     const buttons=await sheet.locator('button').evaluateAll(nodes=>nodes.map(node=>{const b=node.getBoundingClientRect();return {inside:b.x>=0&&b.right<=innerWidth+1,valid:b.height>=43.5&&!!node.getAttribute('aria-label')};}));
     assert.ok(buttons.length>=5 && buttons.every(button=>button.inside && button.valid),'Mobile filter controls fit and keep 44px targets');
     await page.evaluate(()=>Lampa.Controller.back());
    }
    await page.evaluate(()=>{Lampa.DeviceInput.init();Lampa.Controller.observe();window.qaBacks=0;Lampa.Controller.add('content',{toggle(){Lampa.Controller.collectionSet(qaRoot[0]);},back(){qaBacks++;}});Lampa.Controller.toggle('content');});
    for(const theme of ['minimal','glass']){
     await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);
     await openFilters();
     const controls=await sheet.locator('button[data-pt-watch-command]').evaluateAll(nodes=>nodes.map(node=>{const a=node.getBoundingClientRect(),b=node.querySelector('svg')?.getBoundingClientRect(),s=getComputedStyle(node);return {key:node.dataset.ptWatchCommand,label:node.innerText.trim(),w:a.width,h:a.height,icon:b?.width,center:b?[Math.abs(a.x+a.width/2-b.x-b.width/2),Math.abs(a.y+a.height/2-b.y-b.height/2)]:[],radius:s.borderRadius,badges:node.querySelectorAll('.nova-chip__badge').length};}));
     const view=controls.find(n=>n.key==='view');
     for(const control of controls){if(control.key==='close')continue;if(['view','direction'].includes(control.key)){assert.ok(control.icon>=21 && Math.abs(control.icon-view.icon)<1);assert.ok(control.w>control.h && control.h>=43.5,JSON.stringify(control));assert.equal(control.label,control.key==='view'?'Вид':'Положение');assert.ok(control.center[1]<1,'Icon is vertically centered');}else assert.ok(control.icon>=12&&control.icon<control.h,'The filter row retains a visible glyph');}
     assert.equal(controls.find(n=>n.key==='source').badges,0,'The selected source omits quality');
     await page.evaluate(()=>Lampa.Controller.back());
    }
    await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));
    const quality=await page.evaluate(()=>{
     const poster=document.createElement('div');poster.className='card';poster.innerHTML='<span class="pt-quality">4K</span>';document.body.appendChild(poster);
     const material=n=>{const style=getComputedStyle(n);return [style.backgroundImage,style.backgroundColor,style.color,style.borderColor,style.fontWeight,style.backdropFilter];};
     const reference=material(poster.firstElementChild);poster.remove();
     return {reference,badges:[...document.querySelectorAll('.nova-chip__badge,.nova-card__quality')]
      .map(node=>({role:node.className,material:material(node)}))};
    });
    assert.ok(quality.badges.length>=1);
    for(const {role,material} of quality.badges){
     const expected=[...quality.reference];
     if(role.includes('nova-card__quality'))expected[3]='rgba(255, 255, 255, 0.12)';
     assert.deepEqual(material,expected,role+' uses the matching dark quality material');
    }
    const panel=await page.locator('.pt-season-controls').evaluate(root=>{
     const node=s=>root.querySelector(s),box=s=>node(s)?.getBoundingClientRect();
     const button=box('.pt-series-resume'),heading=box('.pt-season-heading'),readout=box('.pt-watch-season-readout'),bar=box('.nova-hero__progress');
     return {capsule:parseFloat(getComputedStyle(node('.pt-series-resume')).borderRadius)>=button.height/2,action:node('.pt-resume-copy')?.textContent,weight:getComputedStyle(node('.pt-resume-copy')).fontWeight,
      order:button && heading && readout && bar && button.bottom<=heading.top+1 && heading.bottom<=bar.top+1 && readout.right<=bar.right+1 && readout.left>=heading.right-1};
    });
    assert.match(panel.action,/^(Смотреть|Продолжить|Смотреть заново)$/);assert.ok(panel.capsule && panel.order && Number(panel.weight)<=500,JSON.stringify(panel));
    const rating=await page.locator('.pt-series-watch-hero .pt-watch-corners .card__vote[data-rating-source]').first().evaluate(n=>{
     const h=n.closest('.pt-series-watch-hero').getBoundingClientRect(),r=n.getBoundingClientRect();
     return [h.right-r.right,h.bottom-r.bottom,r.width,r.height];
    });
    assert.ok(rating[0]>=0&&rating[0]<25&&rating[1]>=0&&rating[1]<25&&rating[2]>0&&rating[3]>0,JSON.stringify(rating));
    const season=await page.locator('.nova-hero__season-label').evaluate(node=>{const hero=node.closest('.pt-season-controls').parentElement.querySelector('.nova-hero');return {hasSeason:!hero.querySelector('.nova-hero__season-label,.pt-series-resume,.pt-watch-season-readout'),hasTop:!!hero.querySelector('.pt-watch-banner-top .nova-hero__meta'),quality:!!hero.querySelector('[data-quality-level=video]')};});
    assert.ok(season.hasSeason&&season.hasTop&&!season.quality,'The season pill and upper metadata stay separate from episode quality');
    for(const key of ['source','voice']){
     await page.evaluate(key=>jQuery('[data-nova-focus='+key+']').last().trigger('hover:enter'),key);await page.waitForSelector('.selectbox--open');await page.waitForTimeout(320);
     if(key==='voice')assert.equal(await page.locator('.selectbox__title').textContent(),'Дубляж');
     if(key==='source'){
      assert.equal(await page.locator('.nova-source-option .selectbox-item__subtitle').count(),0);
      const badge=await page.locator('.nova-source-option__quality').evaluate(node=>{const a=node.getBoundingClientRect(),b=node.parentNode.getBoundingClientRect(),r=node.closest('.selectbox-item').getBoundingClientRect();return {text:node.textContent,top:a.top,bottom:a.bottom,rowTop:b.top,rowBottom:b.bottom,height:r.height,font:parseFloat(getComputedStyle(node.closest('.selectbox-item')).fontSize)};});
      assert.match(badge.text,/^(4K|FHD|HD|SD)$/);assert.ok(badge.top>=badge.rowTop-1 && badge.bottom<=badge.rowBottom+1);assert.ok(badge.height<badge.font*3.6,'source rows stay compact');
      if(output)await page.screenshot({path:path.join(output,name+'-'+mode+'-source-menu.png')});
     }
     await page.locator('.selectbox .minimal-back--overlay').click();assert.equal(await page.evaluate(()=>Lampa.Controller.enabled().name),'content');await page.evaluate(()=>Lampa.Controller.back());
    }
    assert.equal(await page.evaluate(()=>qaBacks),2);
    await page.evaluate(()=>jQuery('[data-nova-focus=view]').last().trigger('hover:enter'));await page.waitForTimeout(150);
    assert.equal(await page.locator('.nova-card__thumb .pt-episode-number').first().textContent(),'Серия 1');assert.equal(await page.locator('.nova-card__rate').first().textContent(),'8.4');
    const thumbnail=await page.locator('.nova-card__thumb').first().evaluate(node=>({opacity:getComputedStyle(node.querySelector('img')).opacity,width:node.getBoundingClientRect().width}));
    assert.equal(thumbnail.opacity,'1','list thumbnails keep original brightness');
    assert.equal(await page.locator('.nova-card__body .pt-episode-number').count(),0);
    if(mode==='mobile'){
     assert.ok(thumbnail.width<=136,'larger mobile preview still leaves room for title');
     const body=await page.locator('.nova-card__body').first().evaluate(node=>{const r=node.getBoundingClientRect();return {width:r.width,meta:getComputedStyle(node.querySelector('.nova-card__meta')).display};});
     assert.ok(body.width>=180,'List title retains readable width: '+JSON.stringify({body,thumbnail}));assert.equal(body.meta,'flex');
    }
    const marker=await page.locator('.nova-card--rowlist .pt-watch-percent--seen').first().evaluate(n=>[parseFloat(getComputedStyle(n).fontSize),n.querySelector('svg').getBoundingClientRect().width]);
    if(mode!=='mobile')assert.ok(marker[0]>=15&&marker[1]>=18,JSON.stringify(marker));
    const hero=await page.locator('.pt-watch-hero').first().evaluate(n=>({width:n.getBoundingClientRect().width,viewport:innerWidth,layout:document.body.getBoundingClientRect().width,left:n.getBoundingClientRect().left}));
    assert.ok(Math.abs(hero.width+2*hero.left-hero.layout)<3,JSON.stringify(hero));
    if(mode==='mobile')assert.ok(Math.abs(hero.left)<2,JSON.stringify(hero));
    else assert.ok(hero.left>=hero.layout*.12 && hero.width>=hero.layout*.5,JSON.stringify(hero));
    if(mode==='mobile'){
     const observed=await page.locator('.pt-episode-overview').first().evaluate(n=>{
      const history=[],calls=[];let played=0;
      const old=LampaView.openReadableModal;LampaView.openReadableModal=o=>calls.push(o.value);
      n.closest('.nova-card').addEventListener('click',()=>played++);
      function check(words,width){
       n.style.width=width+'px';n.textContent=Array(words).fill('Сюжет').join(' ');n.click();
       history.push([Math.round(n.clientHeight/parseFloat(getComputedStyle(n).lineHeight)),calls.length,played]);
      }
      check(1,140);check(2,65);check(8,65);check(2,140);check(8,65);
      n.style.removeProperty('width');
      for(const value of ['Уличные законы - самые суровые. После переезда из Волгограда отличник Гриша сталкивается с незнакомыми порядками.','Полковник Никонов идет по следу воров, но что-то в новых преступлениях не дает ему покоя. Гриша знакомится с пацанами и учится держать удар.']){
       n.textContent=value;n.click();
       history.push([Math.round(n.clientHeight/parseFloat(getComputedStyle(n).lineHeight)),calls.length,played,calls.at(-1)===value]);
      }
      LampaView.openReadableModal=old;n.textContent='Описание серии';
      return history;
     });
     assert.deepEqual(observed,[[1,0,0],[2,0,0],[2,1,0],[1,1,0],[2,2,0],[2,3,0,true],[2,4,0,true]]);
    }
    if(output){await page.waitForTimeout(200);await page.screenshot({path:path.join(output,name+'-'+mode+'-online-list.png')});}
    assert.deepEqual(r.errors,[]);await r.context.close();console.log(name+' '+mode+': five seasonal layouts, readable bright banner, centered icon, online Back and episode list passed');
   }
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
