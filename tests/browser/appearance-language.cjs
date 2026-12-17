const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs'),{stage}=require('../fixtures/online-browser.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true});try{for(const mode of ['desktop','tv','mobile']){
 const r=await setup(browser,{viewport:mode==='tv'?{width:960,height:540}:mode==='mobile'?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:mode==='tv'?2:1,mode,userAgent:mode==='mobile'?'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile/15E148 Safari/604.1':undefined},{beforePlugin:page=>page.evaluate(()=>Lampa.Search.init())}),{page}=r;
 try{
  assert.equal(await page.evaluate(()=>document.body.classList.contains('pt-theme-glass')),false,'Previous theme is the default');
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','apple'));assert.equal(await page.evaluate(()=>Lampa.Storage.get('lampa_view_theme')),'glass','Legacy Apple selection migrates to Glass');await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));
  await page.evaluate(()=>{Lampa.Params.init();Lampa.Controller.toggle('settings');});await page.waitForSelector('.settings-folder[data-component=lampa_view]');
  assert.equal(await page.locator('.settings-folder').first().getAttribute('data-component'),'lampa_view','Plugin settings are first');
  await page.evaluate(()=>Lampa.Settings.create('lampa_view'));await page.waitForSelector('[data-name=lampa_view_version]');
  const version=await page.locator('[data-name=lampa_view_version]').evaluate(n=>({text:n.textContent,selector:n.classList.contains('selector')}));assert.equal(version.selector,false);assert.equal(await page.locator('.settings__body .settings-param').last().getAttribute('data-name'),'lampa_view_version','Version follows all groups');assert.ok(version.text.includes(require('../../package.json').version));await page.evaluate(()=>Lampa.Controller.back());await page.evaluate(()=>Lampa.Controller.back());
  const before=await page.evaluate(()=>({history:JSON.stringify(Lampa.Storage.get('favorite',{})),timeline:JSON.stringify(Lampa.Storage.get('file_view',{}))}));
  for(const value of ['glass','minimal','glass']){await page.evaluate(value=>Lampa.Storage.set('lampa_view_theme',value),value);assert.equal(await page.evaluate(()=>document.body.dataset.lampaTheme),value);}
  assert.equal(await page.locator('#lampa-view-glass-style').count(),1);
  if(mode==='mobile'){
   const geometry=()=>page.evaluate(()=>({height:innerHeight,viewport:document.querySelector('meta[name=viewport]').content,nav:Array.from(document.querySelectorAll('.navigation-bar,.pt-mobile-nav')).map(n=>({top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom}))}));
   const beforeColor=await geometry();await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));assert.deepEqual(await geometry(),beforeColor,'Changing iPhone chrome color cannot move navigation or resize the viewport');
   await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
   const chrome=await page.evaluate(()=>({meta:document.querySelector('meta[name="theme-color"]').content,canvas:getComputedStyle(document.documentElement).backgroundColor,edge:getComputedStyle(document.body).backgroundImage}));
   assert.equal(chrome.meta.replace(/\s/g,''),chrome.canvas.replace(/\s/g,''));assert.equal(chrome.edge,'none','Matte canvas has no fixed scene layers');assert.notEqual(chrome.canvas,'rgb(0, 0, 0)');assert.deepEqual(await geometry(),beforeColor);
   assert.equal(await page.locator('.pt-ios-chrome-edge').count(),0,'No overlay may clip the glass header');
   const header=await page.locator('.head').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,position:getComputedStyle(n).position,width:n.getBoundingClientRect().width,viewport:innerWidth}));assert.equal(header.bg,'rgba(0, 0, 0, 0)');assert.equal(header.position,'fixed');assert.ok(Math.abs(header.width-header.viewport)<1);
   const pill=await page.locator('.head__body').evaluate(n=>{const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+1);return {top:r.top,visible:!!hit && (n===hit || n.contains(hit))};});assert.ok(pill.top>=0 && pill.visible,'The complete top edge of the glass pill is unobstructed: '+JSON.stringify(pill));
   await page.evaluate(()=>Lampa.Background.theme('black'));assert.equal(await page.locator('.head').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');await page.evaluate(()=>Lampa.Background.theme('reset'));
   await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));assert.equal(await page.locator('.head').evaluate(n=>n.style.getPropertyValue('background-color')),'');await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));assert.deepEqual(await geometry(),beforeColor);

  }

  if(mode==='mobile'){assert.equal(await page.locator('.head .open--settings').isVisible(),false);await page.evaluate(()=>Lampa.Menu.ready());await page.locator('.navigation-bar [data-action=menu]').click();await page.locator('.menu__item[data-action=settings]').click();await page.waitForSelector('body.settings--open');await page.evaluate(()=>Lampa.Controller.back());}

  assert.equal(await page.locator('meta[name=apple-mobile-web-app-status-bar-style]').getAttribute('content'),mode==='mobile'?'black-translucent':'default');
  await page.evaluate(()=>{Lampa.Layer.init();Lampa.DeviceInput.init();Lampa.Controller.observe();Lampa.Keypad.init();Lampa.Keypad.enable();document.body.appendChild(Lampa.Search.render(true));Lampa.Search.open();});await page.waitForSelector('.main-search .search');
  const searchMaterial=await page.locator('.main-search .search').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,blur:getComputedStyle(n).backdropFilter,height:n.getBoundingClientRect().height,viewport:innerHeight}));
  assert.ok(Number(searchMaterial.bg.match(/[\d.]+/g)[3] ?? 1)>0,'The entire search overlay has a reading tint: '+JSON.stringify(searchMaterial));assert.match(searchMaterial.blur,mode==='tv'?/blur\(14px\)/:/blur\(/);assert.ok(searchMaterial.height>=searchMaterial.viewport-2,'The tinted surface covers the viewport');
  await page.evaluate(()=>Lampa.Search.close());
  await page.evaluate(()=>{const card=Lampa.Utils.createInstance(Lampa.Maker.get('Card',{}),{id:4400,title:'Glass load',poster_path:'/glass.jpg',vote_average:8});card.create();document.body.appendChild(card.render(true));window.qaGlassCard=card;});
  const filters=await page.locator('.head__body,.head__action,.card__vote,.card__icons-inner,.card__marker,.card-watched').evaluateAll(es=>es.map(n=>({name:n.className,filter:getComputedStyle(n).backdropFilter})));
  assert.match(filters.find(n=>n.name==='head__body').filter,mode==='tv'?/blur\(14px\)/:/blur\(/);
  assert.equal(filters.find(n=>n.name.includes('open--search')).filter,'none','Header buttons do not duplicate the capsule filter');assert.ok(filters.filter(n=>/card__vote|card__marker/.test(n.name)).every(n=>mode==='tv'?n.filter==='none':/blur\(/.test(n.filter)),'Poster labels retain the glass tint without per-label TV filters');assert.ok(filters.filter(n=>/card__icons-inner/.test(n.name)).every(n=>n.filter==='none'),'The full-poster icon wrapper is not blurred');
  await page.evaluate(()=>{const n=qaGlassCard.render(true);qaGlassCard.destroy();n.remove();});
  const after=await page.evaluate(()=>({history:JSON.stringify(Lampa.Storage.get('favorite',{})),timeline:JSON.stringify(Lampa.Storage.get('file_view',{}))}));assert.deepEqual(after,before,'Changing style preserves viewing data');
  await page.evaluate(()=>{const get=Lampa.Api.sources.tmdb.get;window.qaEpisodeRequests=0;Lampa.Api.sources.tmdb.get=(url,p,ok,fail)=>{if(/^tv\/799\/season\/1/.test(url)){qaEpisodeRequests++;window.qaReleaseEpisodeMetadata=()=>ok({episodes:[1,2].map(n=>({episode_number:n,name:'Canonical episode '+n,overview:'Русское описание '+n+' из общего каталога серий.',air_date:'2020-01-01',vote_average:8}))});return;}return get.call(Lampa.Api.sources.tmdb,url,p,ok,fail);};});
  await stage(page,true,2,true);
  await page.waitForFunction(()=>typeof qaReleaseEpisodeMetadata==='function');
  assert.equal(await page.locator('.nova-card').count(),2,'The provider files are visible while optional metadata is pending');
  await page.evaluate(()=>{window.qaFirstEpisode=document.querySelector('.nova-card');qaReleaseEpisodeMetadata();});
  await page.getByText('Русское описание 1 из общего каталога серий.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.querySelector('.nova-card')===qaFirstEpisode),true,'Metadata decorates the existing episode card');
  assert.equal(await page.evaluate(()=>qaEpisodeRequests),1,'One metadata request per season');
  assert.equal(await page.locator('.nova-hero').count(),1);assert.equal(await page.locator('.nova-hero__overview,.nova-hero__description').count(),0,'No duplicated card description');
  const metrics=await page.evaluate(()=>{const root=document.querySelector('.nova-plus-root'),hero=root.querySelector('.nova-hero'),first=root.querySelector('.nova-card__thumb'),r=hero.getBoundingClientRect(),c=first.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,hero:r.width,card:c.width,radius:parseFloat(getComputedStyle(first).borderRadius),backdrop:getComputedStyle(document.querySelector('.selectbox__content')).backdropFilter};});assert.equal(metrics.overflow,false);assert.ok(metrics.hero>100 && metrics.card>60 && metrics.radius>0);if(mode==='tv')assert.equal(metrics.backdrop,'none');else assert.match(metrics.backdrop,/blur\(/);const scene=await page.evaluate(()=>document.body.style.getPropertyValue('--pt-glass-scene'));assert.equal(scene,'','Glass does not generate a canvas scene');
  const geometry=await page.locator('.nova-plus-root').evaluate(root=>{const rect=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};return {root:rect(root),hero:rect(root.querySelector('.nova-hero')),cards:[...root.querySelectorAll('.nova-card')].map(rect),source:rect(root.querySelector('[data-nova-focus=source]')),season:rect(root.querySelector('.nova-plus__bar > [data-nova-season-control]')),voice:rect(root.querySelector('[data-nova-focus=voice]')),touch:[...root.querySelectorAll('.nova-plus__bar>.nova-chip')].map(rect)};});
  assert.ok(Math.abs(geometry.hero.left-(geometry.root.right-geometry.hero.right)-geometry.root.left)<3 || mode!=='mobile','Mobile banner has equal side insets: '+JSON.stringify(geometry));
  if(mode==='mobile')assert.ok(Math.abs(geometry.hero.left)<2 && geometry.cards[0].left>=8,'Mobile artwork reaches the edge and episodes retain their gutter: '+JSON.stringify(geometry));
  else assert.ok(geometry.hero.left>geometry.root.left+8,'Online content has a real left gutter');
  if(mode==='mobile'){
   assert.ok(geometry.cards[0].width>=geometry.hero.width-2*geometry.cards[0].left-2,'Glass has full-width episode frames');assert.ok(geometry.cards[1].top>=geometry.cards[0].bottom,'Episodes form one vertical column');

   if(await page.locator('.pt-head-watch-controls').isVisible()){
    await page.locator('.pt-head-watch-controls').evaluate(n=>jQuery(n).trigger('hover:enter'));
    const sheet=page.locator('.pt-watch-filter-sheet');await sheet.waitFor();
    assert.ok((await sheet.locator('[data-pt-watch-command=season]').boundingBox()).height>=43.5);
    assert.ok(await sheet.locator('button').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=43.5)));
    await page.evaluate(()=>Lampa.Controller.back());
   }else{
    assert.ok(geometry.season.height>=43.5,'The season control is in the toolbar and keeps its touch target '+JSON.stringify(geometry));assert.ok(geometry.touch.every(b=>b.height>=43.5),'All controls retain touch targets');
   }
  }
  for(const theme of ['minimal','glass']){
   await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);
   for(const count of [1,4,5]){
    await page.evaluate(count=>qaFilter.set('filter',[{stype:'season',title:'СЕЗОН',items:Array.from({length:count},(_,i)=>({title:'Сезон '+(count-i),index:i,selected:i===count-1}))},{stype:'voice',title:'Дубляж',items:[{title:'HDR Studio',selected:true}]}]),count);await page.waitForTimeout(180);
    const controls=await page.locator('.nova-plus-root').evaluate(root=>{const bar=root.querySelector('.nova-plus__bar'),season=bar.querySelector('[data-nova-season-control]'),cards=[...root.querySelectorAll('.nova-card')].map(n=>n.getBoundingClientRect());return {label:season?.querySelector('.nova-chip__label').textContent,menu:season?.matches('.selector'),otherRows:root.querySelectorAll('[data-nova-group=season]').length,column:cards[1].top>=cards[0].bottom-1,overflow:document.documentElement.scrollWidth>innerWidth+1};});
    assert.equal(controls.label,'Сезон 1');assert.equal(controls.menu,true);assert.equal(controls.otherRows,0);assert.equal(controls.overflow,false);if(mode==='mobile')assert.equal(controls.column,true,'Both portrait themes use one episode per row');
   }
  }
  await page.evaluate(()=>qaFilter.set('filter',[{stype:'season',title:'Сезон',items:[{title:'Сезон 1',selected:true}]},{stype:'voice',title:'Дубляж',items:[{title:'HDR Studio',selected:true}]}]));await page.waitForTimeout(180);
  if(process.env.SCREENSHOT_DIR){fs.mkdirSync(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'glass-online-'+engine.name()+'-'+mode+'.png')});}
  await page.evaluate(()=>{const all=Lampa.Storage.get('nova_probe',{});all['tmdb:tv:799']={time:Date.now(),list:{test:{s:'ok',c:2,t:Date.now()}}};Lampa.Storage.set('nova_probe',all);qaFilter.set('sort',[{title:'Test - 4K',source:'test',selected:true},{title:'Unknown',source:'unknown'}]);});await page.waitForTimeout(180);
  for(const theme of ['minimal','glass']){
   await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);await page.evaluate(()=>jQuery('.nova-plus__bar [data-nova-focus=source]').trigger('hover:enter'));await page.waitForSelector('.selectbox--open .nova-source-option');
   const ready=page.locator('.selectbox--open [data-nova-provider=test] .nova-source-option__status');assert.equal(await ready.count(),1);const marker=await ready.evaluate(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,bg:getComputedStyle(n).backgroundColor,label:n.getAttribute('aria-label')}));assert.ok(marker.width>=4 && marker.height>=4 && marker.label,JSON.stringify(marker));assert.equal(marker.bg,'rgb(255, 255, 255)');assert.equal(await page.locator('.nova-plus__bar [data-nova-focus=source] .nova-source-option__status').count(),0);assert.equal(await page.locator('.selectbox--open [data-nova-provider=unknown] .nova-source-option__status').count(),0);
   // WebKit's compositor can advance the opening transform between rect reads.
   // Check actual layout offsets in the row's containing block, independent
   // of animation frames; still fail if removing the check changes placement.
   const fixed=await ready.evaluate(n=>{const row=n.closest('.selectbox-item'),check=row.querySelector('.minimal-choice-check');if(n.offsetParent!==row)throw Error('Availability marker lost its row anchor');const inset=row.clientWidth-n.offsetLeft-n.offsetWidth,height=row.offsetHeight;check.remove();return {inset,afterInset:row.clientWidth-n.offsetLeft-n.offsetWidth,height,newHeight:row.offsetHeight,shadow:getComputedStyle(n).boxShadow};});assert.ok(Math.abs(fixed.inset-fixed.afterInset)<.1,'The checkmark cannot move availability inside its row: '+JSON.stringify(fixed));assert.equal(fixed.height,fixed.newHeight);assert.notEqual(fixed.shadow,'none');await page.evaluate(()=>Lampa.Select.hide());
  }
  await page.evaluate(()=>{
   const tabs=document.createElement('div'),button=document.createElement('button');
   tabs.className='minimal-anime-tabs';tabs.id='qa-anime-tabs';
   button.className='minimal-anime-tab pt-hero__action selector';button.setAttribute('aria-selected','true');button.textContent='Shikimori';
   const other=button.cloneNode(true);other.setAttribute('aria-selected','false');other.textContent='Стандартные';
   document.body.classList.add('pt-anime-home');tabs.appendChild(button);tabs.appendChild(other);document.body.appendChild(tabs);
  });
  for(const theme of ['minimal','glass']){
   await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);
   const style=await page.locator('#qa-anime-tabs [aria-selected="true"]').evaluate(node=>{
    const button=getComputedStyle(node),mark=getComputedStyle(node,'::after');
    return {mark:mark.content,height:parseFloat(mark.height),shadow:button.boxShadow,other:getComputedStyle(node.nextElementSibling).boxShadow,active:node.matches('.focus,:focus-visible,:hover,.hover'),outline:button.outlineStyle};
   });
   assert.equal(style.mark,'""');assert.ok(Math.abs(style.height-2)<.05);assert.equal(style.shadow,style.other);assert.equal(style.outline,style.active?'solid':'none',JSON.stringify(style));
  }
  await page.evaluate(()=>{document.querySelector('#qa-anime-tabs').remove();document.body.classList.remove('pt-anime-home');});
  for(const language of ['ru','en','uk','be','zh','pt','bg','he','cs','ro','fr','pl']){
   const info=await page.evaluate(language=>{Lampa.Storage.set('language',language);const params=Lampa.SettingsApi.getParam('minimal_settings_appearance'),theme=params.find(p=>p.param.name==='lampa_view_theme');return {label:theme.field.name,watch:LampaView.text('Отметить серии 1–{0} просмотренными',[14]),season:LampaView.text('Сезон {0} просмотрен',[1]),language:LampaView.locale(),rtl:document.body.classList.contains('pt-rtl'),unknown:LampaView.text('A movie title: Гангстерленд')};},language);
   assert.equal(info.language,language);assert.equal(info.rtl,language==='he');assert.equal(info.unknown,'A movie title: Гангстерленд');assert.ok(info.watch.includes('14') && info.season.includes('1'));assert.ok(!/[{}]/.test(info.watch));if(!['ru','be','uk','bg'].includes(language))assert.ok(!/[а-яё]/i.test(info.label+info.watch+info.season),JSON.stringify(info));
  }
  await page.evaluate(()=>{Lampa.Storage.set('language','fr');Lampa.Storage.set('lampa_view_theme','glass');});
  await page.evaluate(()=>jQuery('[data-nova-focus=voice]').last().trigger('hover:enter'));await page.waitForSelector('.selectbox--open');await page.waitForTimeout(260);
  const menu=await page.locator('.selectbox__content').evaluate(n=>({inside:n.scrollWidth<=n.clientWidth+1,bg:getComputedStyle(n).backgroundColor,filter:getComputedStyle(n).backdropFilter}));assert.ok(menu.inside);assert.match(menu.filter,mode==='tv'?/blur\(14px\)/:/blur\(/);const rgba=menu.bg.match(/[\d.]+/g).map(Number);assert.deepEqual(rgba.slice(0,3),mode==='tv'?[30,30,30]:[24,24,24],'Glass uses the neutral charcoal material');assert.ok(rgba[3]>0 && rgba[3]<1,'Glass opacity follows the saved preference: '+menu.bg);assert.equal(await page.evaluate(()=>document.body.classList.contains('pt-theme-glass')),true,'Use the selected glass mechanism');
  if(process.env.SCREENSHOT_DIR){fs.mkdirSync(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'glass-'+engine.name()+'-'+mode+'.png')});}
  await page.evaluate(()=>{Lampa.Select.hide();Lampa.Storage.set('language','ru');qaRoot.remove();});await stage(page,true,3,true);await page.getByText('Русское описание 1 из общего каталога серий.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>qaEpisodeRequests),1,'Descriptions and titles are reused after provider UI remount');
  await page.evaluate(()=>qaRoot.remove());await stage(page,false,2,true);
  const filmControls=await page.locator('.nova-plus__bar').evaluate(bar=>{const a=bar.querySelector('[data-nova-focus=source]').getBoundingClientRect(),b=bar.querySelector('[data-nova-focus=movievoice]').getBoundingClientRect();return {source:a.width,audio:b.width,inside:b.right<=bar.getBoundingClientRect().right+1};});assert.ok(filmControls.inside,'Movie audio control stays inside the toolbar');if(mode==='mobile')assert.ok(Math.abs(filmControls.source-filmControls.audio)<2,'Movie source and audio share the available width');
  assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': theme changes, viewing data, online structure, anime source marker and 12 languages passed');
 }finally{await r.context.close();}
 }}finally{await browser.close();}}})().catch(error=>{console.error(error);process.exitCode=1;});
