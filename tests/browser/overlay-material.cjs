const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup} = require('../fixtures/native-browser.cjs');

const artDirectory = process.env.QA_ART;
const fallbackCard = {id:49,title:'Test title',overview:'A test description',media_type:'movie',source:'tmdb',backdrop_path:'/test.png'};
const movies = artDirectory ? [
 require(path.join(artDirectory,'whalefall.json')),
 require(path.join(artDirectory,'titles.json')).find(item=>item.card.id===346698),
] : [{card:fallbackCard,credits:{cast:[],crew:[]},assets:[]}];
const palettes = [['default',null],['black','#000000'],['green','#79e75d']];
const glass = ['dark','light'];
const gear = '.head .open--settings';
const screenshotDir = process.env.QA_OUTPUT;

async function seed(page, mode, movie) {
 await page.addScriptTag({path:path.resolve(__dirname,'../fixtures/lampa-runtime/vender/keypad/keypad.js')});
 await page.evaluate(({mode,movie})=>{
  const L = Lampa;
  document.body.prepend(L.Template.js('icons_sprite'));
  L.Params.init(); L.Layer.init(); L.Menu.ready();
  L.Search.init();
  L.Storage.set('navigation_type',mode==='tv'?'controll':'mouse',true);
  L.Storage.set('lampa_view_artwork_tint_dark','0');
  L.Storage.set('lampa_view_artwork_tint_glass','0');
  L.Storage.set('lampa_view_dark_background','burgundy');
  L.Storage.set('lampa_view_dark_accent','#e6bb73');
  L.DeviceInput.init(); L.Controller.observe(); L.Keypad.init(); L.Keypad.enable();
  Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  document.querySelector('.wrap').classList.add('layer--height','layer--width');
  document.querySelector('.wrap__content').classList.add('layer--height');
  L.Layer.update();
  const card = {...movie.card, source:'tmdb', minimal_detail_ready:true};
  const hostImage = L.TMDB.image;
  L.TMDB.image = (file, options) => movie.assets.some(asset=>String(file).endsWith(asset)) ? 'http://overlay-art.invalid'+String(file).slice(String(file).lastIndexOf('/')) : hostImage(file,options);
  L.Api.img = (file,size) => L.TMDB.image(file,{size});
  L.Api.main = (params,ok) => ok([{title:'Сейчас смотрят',results:[card],url:'qa'}]);
  const fixtures = count => Array.from({length:count},(_,index)=>({
   url:`https://plugins.example.invalid/addon-${index}.js`,image:L.TMDB.image(card.backdrop_path),
   name:`Расширение ${index+1}`,title:`Расширение ${index+1}`,description:'Штатная карточка расширения',status:0
  }));
  window.lampa_settings.plugins_store = true;
  L.Plugins.get = () => fixtures(20);
  L.Account.Api.plugins = ok => ok([]);
  L.Storage.set('account_extensions',{results:[{hpu:'recomend',results:fixtures(12)}]});
  window.openQA = () => L.Activity.push({component:'full',source:'tmdb',method:card.media_type,id:card.id,card});
  window.qaFull = (params,done) => done({movie:card,persons:movie.credits,videos:{results:[]},images:{logos:[]},discuss:{result:[]},reactions:{result:[]},simular:{results:[]},recomend:{results:[]}});
  window.openSearch = () => {
   const root=L.Search.render(true);
   if(!root.isConnected)document.body.appendChild(root);
   const sources = ['TMDB','CUB','Trakt'].map(title=>({title,params:{},search(p,ok){ok([{title:'Фильмы',results:[card]}]);}}));
   L.Search.open({sources});
  };
 },{mode,movie});
}

async function style(locator) {
 return locator.first().evaluate(node=>{
  const css = getComputedStyle(node);
  const icon = node.querySelector('svg');
  return {bg:css.backgroundColor,image:css.backgroundImage,ink:css.color,filter:css.backdropFilter||css.webkitBackdropFilter||'none',
   border:css.borderColor,outline:css.outlineWidth,outlineColor:css.outlineColor,shadow:css.boxShadow,willChange:css.willChange,
   icon:icon&&getComputedStyle(icon).color,focus:node.classList.contains('focus')};
 });
}

function contrast(foreground, background) {
 const luminance = color => color.match(/[\d.]+/g).slice(0,3).map(v=>+v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
 const values = [luminance(foreground),luminance(background)].sort((a,b)=>a-b);
 return (values[1]+.05)/(values[0]+.05);
}

async function recordFrames(page, keys) {
 await page.evaluate(()=>{
  window.frameTimes=[];
  function sample(time) {
   window.frameTimes.push(time);
   window.frameRequest=requestAnimationFrame(sample);
  }
  window.frameRequest=requestAnimationFrame(sample);
 });
 await page.waitForTimeout(100);
 for(const key of keys){
  await page.keyboard.press(key);
  await page.waitForTimeout(32);
 }
 await page.waitForTimeout(100);
 return page.evaluate(()=>{
  cancelAnimationFrame(window.frameRequest);
  const times=window.frameTimes, gaps=times.slice(1).map((time,index)=>time-times[index]).sort((a,b)=>a-b);
  return {frames:times.length,p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1),over25:gaps.filter(gap=>gap>25).length};
 });
}

async function run(browser,engine,mode,movie) {
 const viewport = mode==='tv'?{width:1280,height:720}:{width:1600,height:965};
 const variant=process.env.QA_BASE?'base':'candidate';
 const {page,context,errors}=await setup(browser,{mode,viewport},{beforePlugin:p=>seed(p,mode,movie),plugin:process.env.QA_BASE});
 const report={engine,mode,title:movie.card.title,id:movie.card.id,variant,palettes:{},motion:{},gear:{},pageErrors:[]};
 page.on('pageerror',error=>report.pageErrors.push(error.stack));
 const grab=async (name,tag)=>{
  if(screenshotDir)await page.screenshot({path:path.join(screenshotDir,`${variant}-${engine}-${mode}-${movie.card.id}-${tag}-${name}.png`),animations:'disabled'});
 };
 const capture = async (target,tag,name) => {
  await page.locator(target).first().waitFor();
  await page.waitForTimeout(200);
  const result=await style(page.locator(target));
  await grab(name,tag);
  return result;
 };
 try {
  page.setDefaultTimeout(7500);
  if(artDirectory)await page.route('http://overlay-art.invalid/**',route=>route.fulfill({path:path.join(artDirectory,new URL(route.request().url()).pathname),contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'}}));
  await page.evaluate(()=>{Lampa.Api.full=qaFull;Lampa.Activity.push({component:'main',source:'tmdb'});openQA();});
  await page.waitForFunction(asset=>{
   const image=document.querySelector('.activity--active .full-start__background');
   return image?.naturalWidth>0 && (!asset || image.currentSrc.endsWith(asset));
  },artDirectory?movie.card.backdrop_path:null);
  report.art=await page.locator('.activity--active .full-start__background').evaluate(node=>({src:node.currentSrc,width:node.naturalWidth}));
  await page.mouse.move(1,1);
  for(const [name,hex] of process.env.QA_TIMING?[]:palettes){
   await page.evaluate(hex=>{
    Lampa.Storage.set('lampa_view_theme','minimal');
    if(hex)Lampa.Storage.set('lampa_view_dark_surface',hex);
    else Lampa.Storage.set('lampa_view_dark_surface','');
    Lampa.Controller.toggle('head');
    const header=jQuery('.head');
    Lampa.Controller.collectionSet(header,false,true);
    Lampa.Controller.collectionFocus(header.find('.open--search'),header,true);
   },hex);
   const plain=await style(page.locator(gear));
   if(mode==='tv'){
    const visited=[];
    for(let i=0;i<5 && !await page.locator(gear+'.focus').count();i++){
     await page.keyboard.press('ArrowRight');
     await page.waitForTimeout(45);
     visited.push(await page.locator('.head .focus').evaluateAll(nodes=>nodes.map(node=>node.className)));
    }
    assert.ok(await page.locator(gear+'.focus').count(),JSON.stringify({name,visited}));
   }
   else await page.locator(gear).hover();
   const focused=await style(page.locator(gear));
   await grab('gear-focus',name);
   const play=page.locator('.activity--active .button--play').first();
   const plainPlay=await style(play);
   if(mode==='tv'){
    await play.evaluate(node=>{
     const root=node.closest('.activity--active');
     Lampa.Controller.collectionSet(root);
     Lampa.Controller.collectionFocus(node,root);
    });
   }else await play.hover();
   const focusedPlay=await style(play);
   report.gear[name]={plain,focused,plainPlay,focusedPlay};
   if(!process.env.QA_BASE){
    assert.equal(focused.bg,plain.bg,name+' gear background');
    assert.equal(focused.icon,plain.icon,name+' gear icon');
    assert.equal(focused.border,'rgba(0, 0, 0, 0)',name+' one focus contour');
    assert.equal(focused.outline,mode==='tv'?'2px':'1px',name+' gear contour');
    assert.equal(focused.shadow,'none',name+' gear has no second focus stroke');
    assert.ok(contrast(focused.icon,focused.bg)>=4.5,name+' gear contrast');
    assert.equal(focusedPlay.bg,plainPlay.bg,name+' play background');
    assert.equal(focusedPlay.outline,mode==='tv'?'2px':'1px',name+' play contour');
     if(mode==='tv'){
      assert.ok(focused.focus,name+' remote focus reached the gear');
     }
   }
   await page.mouse.move(1,1);
  }
  for(const tag of process.env.QA_TIMING?glass:['green','black','default',...glass]){
   const results = report.palettes[tag]={};
   await page.evaluate(({tag,hex})=>{
    const glass=['dark','light'].includes(tag);
    Lampa.Storage.set('lampa_view_theme',glass?'glass':'minimal');
    if(glass)Lampa.Storage.set('lampa_view_glass_tone',tag);
    else Lampa.Storage.set('lampa_view_dark_surface',hex||'');
   },{tag,hex:palettes.find(([name])=>name===tag)?.[1]});
   await page.evaluate(()=>Lampa.Controller.toggle('content'));
   results.reading=await capture('.activity--active .minimal-detail-facts',tag,'reading');
   results.header=await style(page.locator('.head .head__body'));
   await page.evaluate(()=>Lampa.Controller.toggle('menu'));
   await page.waitForFunction(()=>document.body.matches('.menu--open,.pt-menu-hover'));
   results.menu=await capture('.wrap__left',tag,'menu');
   if(process.env.QA_FILTER_PROBE && glass.includes(tag)){
    const menu=page.locator('.wrap__left');
    await menu.evaluate(node=>{
     node.style.setProperty('backdrop-filter','none','important');
     node.style.setProperty('-webkit-backdrop-filter','none','important');
    });
    await page.waitForTimeout(100);
    await grab('menu-filter-off',tag);
    await menu.evaluate(node=>{
     node.style.removeProperty('backdrop-filter');
     node.style.removeProperty('-webkit-backdrop-filter');
    });
   }
   if(mode==='tv' && glass.includes(tag)){
    const focusedItem=()=>page.locator('.wrap__left .menu__item.focus').getAttribute('data-action');
    const before=await focusedItem();
    const frames=await recordFrames(page,['ArrowDown','ArrowDown','ArrowUp','ArrowDown','ArrowDown','ArrowUp','ArrowDown','ArrowDown']);
    const after=await focusedItem();
    assert.notEqual(after,before,'D-pad moves menu focus');
    report.motion[tag]={menu:{...frames,before,after}};
   }
   await page.evaluate(()=>Lampa.Controller.toggle('settings'));
   await page.waitForSelector('body.settings--open');
   results.settings=await capture('.settings__content',tag,'settings');
   await page.evaluate(()=>Lampa.Settings.create('lampa_view'));
   await page.locator('.pt-plugin-settings-home').waitFor();
   await page.locator('.pt-plugin-settings-home .settings-param.selector').first().evaluate(node=>jQuery(node).trigger('hover:enter'));
   await page.waitForSelector('.settings-param[data-name="lampa_view_theme"]');
   results.subsection=await capture('.settings__content',tag,'subsection');
   await page.evaluate(()=>Lampa.Select.show({title:'Штатный выбор',items:[{title:'Первый',selected:true},{title:'Второй'}],onBack:()=>Lampa.Select.hide()}));
   results.select=await capture('.selectbox--open .selectbox__content',tag,'select');
   await page.evaluate(()=>{
    Lampa.Select.hide();
    Lampa.Modal.open({title:'Штатный диалог',html:jQuery('<div>Сведения</div>'),buttons:[{name:'Готово',onSelect(){Lampa.Modal.close();}}]});
   });
   results.dialog=await capture('.modal .modal__content',tag,'dialog');
   await page.evaluate(()=>{
    Lampa.Modal.close();Lampa.Controller.toggle('content');
    Lampa.Input.edit({title:'Имя устройства',value:'Тест',keyboard:'lampa',free:true,nosave:true},()=>{});
   });
   results.editor=await capture('.settings-input .settings-input__content',tag,'editor');
   results.scrim=await style(page.locator('.settings-input'));
   const cancel=page.locator('.settings-input .simple-keyboard-buttons__cancel');
   if(await cancel.count())await cancel.first().click();else await page.evaluate(()=>Lampa.Controller.back());
   await page.locator('.settings-input').waitFor({state:'detached'});
   await page.evaluate(()=>{Lampa.Controller.toggle('content');Lampa.Extensions.show();});
   await page.locator('.extensions__item--recomend').first().waitFor();
   results.extensions=await capture('.extensions',tag,'extensions');
   for(const [key,selector] of Object.entries({installed:'.extensions__item:not(.extensions__item--recomend)',recommended:'.extensions__item--recomend',add:'.extensions__block-add'}))results[key]=await style(page.locator(selector));
   results.extensionRow=await style(page.locator('.extensions__block:has(.focus) .extensions__block-body'));
   if(mode==='tv' && glass.includes(tag)){
    const position=()=>page.locator('.extensions__block .scroll--horizontal').first().evaluate(node=>node.Scroll.position());
    const before=await position();
    const frames=await recordFrames(page,[...Array(12).fill('ArrowRight'),'ArrowDown','ArrowRight','ArrowRight','ArrowUp']);
    const after=await position();
    assert.ok(after<before,`Extension rail scrolled (${before}, ${after})`);
    report.motion[tag].extensions={...frames,before,after};
   }
   await page.evaluate(()=>{Lampa.Controller.back();Lampa.Storage.set('keyboard_type','lampa');openSearch();});
   await page.locator('.main-search .hg-button').first().waitFor();
   results.search=await capture('.main-search .search',tag,'search');
   results.keypad=await style(page.locator('.main-search .search__keypad'));
   results.field=await style(page.locator('.main-search .search__input'));
   results.key=await style(page.locator('.main-search .hg-button'));
   const source=page.locator('.main-search .search-source.active').first();
   results.tab=await style(source);
   results.tabName=await style(source.locator('.search-source__tab'));
   results.tabCount=await style(source.locator('.search-source__count'));
   results.tabContrast=contrast(results.tabName.ink,results.tab.bg);
   results.countContrast=contrast(results.tabCount.ink,results.tab.bg);
   const wasFocused=await source.evaluate(node=>{const focused=node.classList.contains('focus');node.classList.add('focus');return focused;});
   results.tabFocused=await style(source);
   results.focusedCount=await style(source.locator('.search-source__count'));
   await source.evaluate((node,focused)=>node.classList.toggle('focus',focused),wasFocused);
   if(!process.env.QA_BASE){
    assert.ok(results.tabContrast>=4.5 && results.countContrast>=4.5,`${tag}: item ${results.tabContrast}, counter ${results.countContrast}`);
    assert.match(results.tab.image,/^linear-gradient\(/,'selected source uses a wash over the themed control');
    assert.equal(results.tabCount.bg,'rgba(0, 0, 0, 0)','the counter uses the selected source background');
    assert.equal(results.tabFocused.bg,results.tab.bg,'the active source keeps its surface during focus');
    assert.equal(results.tabFocused.image,results.tab.image,'the selected wash stays in place during focus');
    assert.equal(results.focusedCount.ink,results.tabCount.ink,'the active counter keeps its readable ink during focus');
    if(glass.includes(tag)){
     const filter=mode==='tv'?/blur\(14px\)/:/blur\(24px\)/;
     for(const key of ['settings','select','reading','header','editor','dialog'])assert.match(results[key].filter,filter,tag+' '+key);
     assert.match(results.menu.filter,mode==='tv'?/blur\(8px\)/:filter,tag+' menu');
     if(mode==='tv'){
      assert.match(results.keypad.filter,filter,'only the keyboard region samples the search backdrop');
      assert.match(results.extensionRow.filter,filter,'only the active extension row samples the backdrop');
     }
    }
    if(mode==='tv' || !glass.includes(tag)){
     assert.equal(results.search.filter,'none','TV and solid search canvases skip backdrop filtering');
     assert.equal(results.extensions.filter,'none','TV and solid extension canvases skip backdrop filtering');
    }else{
     assert.match(results.search.filter,/blur\(24px\)/);
     assert.match(results.extensions.filter,/blur\(24px\)/);
    }
    if(mode==='tv')assert.equal(results.installed.willChange,'auto');
    for(const key of ['menu','subsection'])assert.equal(results[key].bg,results.settings.bg,tag+' '+key);
    for(const key of ['select','dialog','editor'])assert.equal(results[key].bg,glass.includes(tag)?results.dialog.bg:results.settings.bg,tag+' '+key);
    if(glass.includes(tag))assert.equal(Number(results.dialog.bg.match(/[\d.]+/g)[3]),.9,tag+' readable matte dialogue');
    assert.equal(results.scrim.bg,'rgba(0, 0, 0, 0.6)',tag+' independent neutral scrim');
    assert.equal(results.extensions.bg,results.search.bg,tag+' full-page surface');
   }
   await page.evaluate(()=>Lampa.Search.close());
  }
  if(!process.env.QA_BASE){
   for(const key of ['menu','settings','subsection','select','dialog','editor','extensions','search','field','key','installed','recommended','add']){
    assert.notEqual(report.palettes.light[key].bg,report.palettes.dark[key].bg,key+' responds to the glass tone');
    if(!process.env.QA_TIMING)for(const [name,bg] of [['green','rgb(121, 231, 93)'],['black','rgb(0, 0, 0)'],['default','rgb(0, 0, 0)']])assert.equal(report.palettes[name][key].bg,bg,name+' '+key);
   }
   const storageState=await context.storageState();
   const revived=await setup(browser,{mode,viewport,storageState});
   try {
    assert.equal(await revived.page.evaluate(()=>document.body.dataset.ptGlassTint),'light');
    await revived.page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));
    assert.equal(await revived.page.evaluate(()=>document.body.style.getPropertyValue('--pt-opaque-surface')),'#000000');
   } finally {await revived.context.close();}
  }
  assert.deepEqual(errors,[]);
 } finally {
  if(screenshotDir)fs.writeFileSync(path.join(screenshotDir,`${variant}-${engine}-${mode}-${movie.card.id}.json`),JSON.stringify(report,null,2));
  await context.close();
 }
 console.log(`${variant} ${engine} ${mode} ${movie.card.title}: 5 themes, menu/settings/subsection/extensions/search, focused controls and palette persistence`);
}

async function main() {
 if(screenshotDir)fs.mkdirSync(screenshotDir,{recursive:true});
 for(const engine of [chromium,webkit]){
  if(process.env.QA_ENGINE && process.env.QA_ENGINE!==engine.name())continue;
  const browser=await engine.launch();
  try {
   for(const mode of ['desktop','tv']){
    if(process.env.QA_MODE && process.env.QA_MODE!==mode)continue;
    for(const movie of movies.filter(movie=>!process.env.QA_TITLE || movie.card.id===Number(process.env.QA_TITLE)))await run(browser,engine.name(),mode,movie);
   }
  } finally { await browser.close(); }
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
