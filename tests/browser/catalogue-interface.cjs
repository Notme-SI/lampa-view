const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

const boot=path.resolve(__dirname,'../../dist/lampa-minimal.boot.js');

async function earlyWelcome(browser,theme){
 const page=await browser.newPage();
 try{
  await page.route('https://welcome.example.invalid/',route=>route.fulfill({contentType:'text/html',body:
   '<div class="lang"><h1 class="lang__title">Welcome</h1><p class="lang__subtitle">Choose your language</p><button class="lang__selector-item last-focus">English</button></div>'}));
  await page.goto('https://welcome.example.invalid/');
  if(theme!=='minimal')await page.evaluate(theme=>{
   localStorage.setItem('lampa_view_theme','glass');
   localStorage.setItem('lampa_view_glass_tone',theme==='glass-light'?'light':'dark');
  },theme);
  await page.addScriptTag({path:boot});
  const style=await page.locator('.lang').evaluate(root=>{
   const style=getComputedStyle(root),button=getComputedStyle(root.querySelector('button'));
   return {theme:document.documentElement.dataset.ptWelcomeTheme,background:style.background,border:button.borderTopColor,focus:button.outlineWidth};
  });
  assert.equal(style.theme,theme);
  assert.equal(style.focus,'2px');
  if(theme!=='minimal')assert.match(style.background,/radial-gradient/);
  else assert.match(style.background,/rgb\(8, 8, 8\)/);
 }finally{await page.close();}
}

async function prepare(page,theme){
 await page.evaluate(theme=>{
  const L=Lampa;
  L.Params.init();L.Layer.init();L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
  Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  L.Storage.set('lampa_view_theme',theme==='minimal'?'minimal':'glass');
  L.Storage.set('lampa_view_glass_tone',theme==='glass-light'?'light':'dark');
  L.Storage.set('lampa_view_hero',false);
  L.Search.init();
  const native=L.Select.show;
  L.Select.show=function(args){
   window.qaSelect=args;
   return native.call(this,args);
  };
  window.qaNotifications=[];
  window.qaErrors=[];
  window.addEventListener('error',event=>qaErrors.push(String(event.error?.stack || event.message)));
  L.Noty.show=value=>qaNotifications.push(String(value));
  window.qaCards=Array.from({length:22},(_,index)=>({
   id:index+700,name:'Сериал '+index,title:'Фильм '+index,media_type:'tv',source:'tmdb',
   first_air_date:'2000-01-01',release_date:'2000-01-01',original_language:'ja',origin_country:['RU'],
   vote_average:8,vote_count:1000,genre_ids:[16,10767,35,18],poster_path:'/poster.jpg'
  }));
  function response(ids){return {results:ids,page:1,total_pages:1};}
  L.Api.sources.tmdb.get=(url,params,ok)=>setTimeout(()=>ok(response(qaCards)),0);
  L.Api.sources.cub.list=(args,ok)=>ok(response(qaCards.slice(0,4)));
  L.Api.main=(object,ok)=>ok([
   {title:'Короткая',url:'test/short',results:qaCards.slice(0,2)},
   {title:'С продолжением',url:'test/paged',page:1,total_pages:2,results:qaCards.slice(0,2)},
   {title:'Длинная',url:'test/long',results:qaCards.slice(0,20)}
  ]);
  window.qaOpen=(url,component='category')=>L.Activity.push({url,component,source:'tmdb',page:1,title:url || 'Home'});
  window.qaChoice=title=>{const box=[...document.querySelectorAll('.selectbox-item')].find(n=>n.querySelector('.selectbox-item__title')?.textContent.trim()===title);if(!box)throw Error('Missing option '+title);jQuery(box).trigger('hover:enter');};
 },theme);
}

async function tap(page,locator,name){
 if(name!=='WebKit')return locator.tap();
 const ratio=page.viewportSize().width/(await page.evaluate(()=>visualViewport.width));
 const box=await locator.boundingBox();
 await page.touchscreen.tap((box.x+box.width/2)*ratio,(box.y+box.height/2)*ratio);
}

async function exercise(browser,name,theme,device){
 const mobile=device.mode==='mobile',tv=device.mode==='tv';
 const r=await setup(browser,device,{url:'https://lampa.example.invalid/',beforePlugin:page=>page.evaluate(()=>{
  window.SpeechRecognition=class extends EventTarget{
   start(){window.qaSpeech=this;this.dispatchEvent(new Event('start'));}
   abort(){this.cancelled=true;}
  };
 })});
 const {page}=r;
 page.setDefaultTimeout(5000);
 try{
  await prepare(page,theme);
   const control=page.locator('.pt-head-catalogue');
  await page.evaluate(()=>{Lampa.Storage.set('minimal_catalogue_filters_movie',{period:'1990-2005'});qaOpen('movie');});
  await control.waitFor();
  assert.equal(await control.getAttribute('aria-label'),'Фильтры (1)');
  assert.equal(await page.locator('.activity--active .minimal-catalogue-controls').count(),0);
  const order=await control.evaluate(button=>{
   const mic=button.previousElementSibling,search=mic?.previousElementSibling;
   return {mic:mic?.className,search:search?.className,settings:button.nextElementSibling?.className,
    children:[...button.parentElement.children].map(node=>{const b=node.getBoundingClientRect(),s=getComputedStyle(node);return [node.className,b.x,b.width,s.gridArea,s.position,s.marginLeft];}),body:document.body.className,headDisplay:getComputedStyle(button.parentElement).display,secure:isSecureContext,platform:Lampa.Platform.get(),speech:typeof SpeechRecognition,permission:document.featurePolicy?.allowsFeature('microphone'),micOffset:mic?.getBoundingClientRect().left-search?.getBoundingClientRect().right};
  });
  assert.match(order.mic || '',/pt-head-mic/,JSON.stringify({order,errors:r.errors}));
  assert.match(order.search,/open--search/);
  assert.match(order.settings,/open--settings/);
  // The microphone is inside the search control on desktop, TV and mobile.
  assert.ok(order.micOffset<0 && Math.abs(order.micOffset+order.children.find(item=>item[0].includes('pt-head-mic'))[2])<2,JSON.stringify(order));
  if(tv){
   await control.evaluate(node=>{Lampa.Controller.toggle('head');Lampa.Controller.collectionFocus(node,node.closest('.head__body'));});
   await page.keyboard.press('Enter');
  }else if(mobile){
   await tap(page,control,name);
  }
  else await control.click();
  const sheet=page.locator('.minimal-catalogue-filter-sheet');
  await sheet.waitFor();
  assert.equal(await sheet.locator('.minimal-catalogue-filter-field').count(),5);
  if(mobile){
   const bounds=await sheet.evaluate(node=>({y:node.getBoundingClientRect().top,bottom:node.getBoundingClientRect().bottom,limit:node.closest('.modal').getBoundingClientRect().bottom,height:visualViewport.height}));
   // iOS reserves the dock below the modal. Check the actual lower edge too.
   assert.ok(bounds.y>bounds.limit*0.25 && bounds.limit<=bounds.height+1 && bounds.bottom<=bounds.limit+1 && bounds.limit-bounds.bottom<24,JSON.stringify(bounds));
  }
  const years=sheet.locator('.minimal-catalogue-filter-field').filter({hasText:'1990–2005'});
  await years.click();
  await page.evaluate(()=>qaChoice('Диапазон'));
  const dials=sheet.locator('[role=spinbutton]');
  assert.equal(await dials.count(),2,JSON.stringify(await page.evaluate(()=>({
   errors:window.qaErrors,selected:qaSelect.items.map(i=>i.value),opened:Lampa.Modal.opened(),
   sheet:document.querySelector('.minimal-catalogue-filter-sheet')?.outerHTML.slice(-1400)
  }))));
  assert.equal(await dials.first().getAttribute('aria-valuenow'),'1990');
  assert.equal(await dials.last().getAttribute('aria-valuenow'),'2005');
  if(!mobile){
   await dials.last().hover();
   await page.mouse.wheel(0,120);
   await page.waitForFunction(()=>document.querySelector('.minimal-year-wheel-dial[aria-label="До"]')?.getAttribute('aria-valuenow')==='2006');
  }else{
   await tap(page,sheet.getByRole('button',{name:'До · Следующий год'}),name);
   assert.equal(await dials.last().getAttribute('aria-valuenow'),'2006');
  }
  await dials.last().focus();
  await page.keyboard.press('Home');
  assert.equal(await dials.first().getAttribute('aria-valuenow'),'1870');
  await sheet.getByRole('button',{name:'Отмена',exact:true}).click();
  assert.equal(await years.count(),1);
  await years.click();
  await page.evaluate(()=>qaChoice('Один год'));
  assert.equal(await dials.count(),1);
  await dials.first().focus();
  await page.keyboard.press('End');
  await sheet.getByRole('button',{name:'Готово',exact:true}).click();
  await sheet.getByRole('button',{name:'Показать',exact:true}).click();
  const saved=await page.evaluate(()=>Lampa.Storage.get('minimal_catalogue_filters_movie').period);
  const year=new Date().getFullYear();
  assert.equal(saved,year+'-'+year);
  await control.waitFor();
  await control.click();
  await sheet.getByRole('button',{name:'Назад',exact:true}).click();
  assert.equal(await page.evaluate(()=>Lampa.Storage.get('minimal_catalogue_filters_movie').period),saved);

  for(const kind of ['tv','cartoon','tvshow']){
   await page.evaluate(kind=>qaOpen(kind),kind);
   await control.waitFor();
   assert.match(await control.getAttribute('aria-label'),/^Фильтры/);
  }
  await page.evaluate(()=>qaOpen('anime'));
  await control.waitFor();
  assert.equal(await control.getAttribute('aria-label'),'Каталог аниме');
  assert.equal(await page.locator('.minimal-anime-tabs').count(),0);
  await control.click();
  assert.deepEqual(await page.evaluate(()=>qaSelect.items.map(i=>[i.title,i.selected])),
   [['Основной каталог',true],['Shikimori',false]]);
  await page.evaluate(()=>{Lampa.Select.hide();qaOpen('','main');});
  await control.waitFor({state:'detached'});
  await page.locator('.items-line__title').filter({hasText:'Короткая'}).first().waitFor();
  const row=label=>page.locator('.activity--active .items-line').filter({has:page.getByText(label,{exact:true})}).first();
  const short=row('Короткая'),paged=row('С продолжением'),long=row('Длинная');
  await short.locator('.minimal-row-tail').waitFor({state:'hidden'});
  await paged.locator('.minimal-row-tail>.minimal-row-more').waitFor();
  await long.locator('.minimal-row-tail').waitFor();
  const compact=paged.getByRole('button',{name:'Открыть подборку'});
  assert.equal(await compact.textContent(),'');
  assert.equal(await paged.locator('.items-line__head .minimal-row-more').count(),0);
  if(tv){
   await compact.evaluate(node=>{
    const root=node.closest('.items-line');
    const row=Lampa.Activity.active().activity.component.items.find(item=>item.render(true)===root);
    row.toggle();
    for(let index=0;index<row.data.results.length;index++)Lampa.Controller.enabled().controller.right();
    if(row.last!==node)throw Error('TV row could not focus the compact control');
   });
   await page.keyboard.press('Enter');
  }else if(mobile){
   await compact.evaluate(node=>node.closest('.scroll--horizontal').Scroll.immediate(node.parentElement,false));
   await compact.scrollIntoViewIfNeeded();
   await compact.tap();
  }
  else await compact.click();
  await page.waitForFunction(()=>Lampa.Activity.active()?.component==='category_full');
  assert.equal(await page.evaluate(()=>Lampa.Activity.active()?.url),'test/paged');
  await page.evaluate(()=>Lampa.Activity.backward());
  await paged.locator('.minimal-row-tail>.minimal-row-more').waitFor();
  if(!mobile){
   await page.setViewportSize({width:620,height:680});
   await paged.locator('.minimal-row-tail>.minimal-row-more').waitFor();
  }
  if(mobile){
   await tap(page,page.locator('.pt-head-mic'),name);
   await page.waitForFunction(()=>window.qaSpeech);
   const voice=page.getByRole('status').filter({hasText:/говорите/i});
   await voice.waitFor({state:'visible'});
   assert.equal(await voice.evaluate(node=>getComputedStyle(node).pointerEvents),'none');
   await page.evaluate(()=>{
    const event=new Event('result');event.results=[[{transcript:'Dune'}]];event.resultIndex=0;
    qaSpeech.dispatchEvent(event);
   });
   assert.equal(await page.locator('.main-search input.simple-keyboard-input').inputValue(),'Dune');
   assert.equal(await page.locator('.pt-voice-status').textContent(),'');
   await page.evaluate(()=>{
    const event=new Event('error');event.error='not-allowed';qaSpeech.dispatchEvent(event);
   });
   assert.ok(await page.locator('.main-search input.simple-keyboard-input').isEditable());
   await page.evaluate(()=>Lampa.Search.close());
   assert.equal(await page.evaluate(()=>qaSpeech.cancelled),true);
   await tap(page,page.locator('.pt-head-mic'),name);
   await page.evaluate(()=>{
    const event=new Event('error');event.error='network';qaSpeech.dispatchEvent(event);
   });
   assert.ok(await page.locator('.main-search input.simple-keyboard-input').isEditable());
   await page.evaluate(()=>Lampa.Search.close());
  }

  const languages=await page.evaluate(()=>['ru','en','uk','be','zh','pt','bg','he','cs','ro','fr','pl','es'].map(code=>{
   Lampa.Storage.set('language',code);
   const fields=Lampa.SettingsApi.getParam('nova_plus')?.map(item=>[item.field.name,item.field.description]) || [];
   return [code,fields,LampaView.text('Сезон {0}',[3])];
  }));
  for(const [code,fields,dynamic] of languages){
   assert.ok(fields.length>=4,code);
   assert.ok(fields.flat().filter(Boolean).every(value=>typeof value==='string' && value.trim()),code);
   assert.match(dynamic,/3/);
  }
  for(const [code,fields] of languages.filter(([code])=>['en','es','fr','he','zh'].includes(code))){
   assert.ok(fields.flat().filter(Boolean).every(value=>!/[а-яё]/i.test(value)),code+JSON.stringify(fields));
  }
  const reopened=await page.evaluate(()=>{
   const template=Lampa.Template.get('lang_choice',{}),node=template[0];
   document.body.appendChild(node);
   const result={theme:document.documentElement.dataset.ptWelcomeTheme,background:getComputedStyle(node).background};
   node.remove();return result;
  });
  assert.equal(reopened.theme,theme);
  if(theme==='minimal')assert.match(reopened.background,/rgb\(8, 8, 8\)/);
  else assert.match(reopened.background,/radial-gradient/);
  assert.deepEqual(r.errors,[]);
  console.log(name,device.mode,theme,'catalogue controls, year range, rows, settings locales'+(mobile?', voice success and denial':''));
 }finally{await r.context.close();}
}

(async()=>{
 for(const [name,engine,executablePath] of [['Chromium',chromium,process.env.CHROMIUM_EXECUTABLE],['WebKit',webkit,process.env.WEBKIT_EXECUTABLE]]){
  const browser=await engine.launch({headless:true,executablePath});
  try{
   for(const theme of ['minimal','glass','glass-light'])await earlyWelcome(browser,theme);
   await exercise(browser,name,'minimal',{viewport:{width:1440,height:900},mode:'desktop'});
   await exercise(browser,name,'glass',{viewport:{width:960,height:540},mode:'tv'});
   await exercise(browser,name,'glass-light',{...(engine===chromium?devices['Pixel 7']:devices['iPhone 15 Pro']),mode:'mobile'});
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
