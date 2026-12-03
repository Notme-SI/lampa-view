const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

const tint='lampa_view_dark_background',color=tint+'_color';
const setting='[data-name="'+tint+'"]';
const output=process.env.SCREENSHOT_DIR;
const labels=['Чёрный','Тёмно-синий','Графитовый','Тёмно-зелёный','Фиолетовый','Бордовый','Свой цвет'];
const viewport={width:960,height:540};

async function seed(page){
 await page.evaluate(()=>{
  const L=Lampa;
  L.Params.init();L.Layer.init();L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
  Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  L.Storage.set('lampa_view_hero',false);L.Storage.set('lampa_view_artwork_tint','0');
  L.Api.main=(params,ok)=>ok([{title:'Сейчас смотрят',url:'qa/0',results:Array.from({length:8},(_,index)=>({
   id:index+1,title:'Премьеры · '+(index+1),release_date:'2026-01-01',poster_path:'/poster.jpg',vote_average:7.5,source:'tmdb',
  }))}]);
 });
}

function measure(page){
 return page.evaluate(()=>{
  const style=getComputedStyle(document.body),read=selector=>{
   const node=document.querySelector(selector);
   if(!node)return null;
   const css=getComputedStyle(node);
   return {bg:css.backgroundColor,filter:css.backdropFilter || css.webkitBackdropFilter};
  };
  return {version:LampaView.version,mode:LampaView.layout,theme:document.body.dataset.lampaTheme,tint:document.body.dataset.ptDarkTint,
   body:style.backgroundColor,canvas:read('.wrap'),panel:read('.settings__content'),select:read('.selectbox__content'),
   header:read('.head__body'),poster:read('.card__vote'),detail:read('.minimal-detail-facts'),cast:read('.minimal-cast-native'),
   rgb:style.getPropertyValue('--pt-bg').trim(),surface:style.getPropertyValue('--pt-panel').trim(),opacity:style.getPropertyValue('--pt-matte-alpha').trim()};
 });
}

function contrast(fg,bg){
 const luminance=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255)
  .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
 const a=luminance(fg),b=luminance(bg);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

async function shot(page,name){
 if(!output)return;
 fs.mkdirSync(output,{recursive:true});
 await page.screenshot({path:path.join(output,`dark-background-${name}.png`),animations:'disabled'});
}

async function openSettings(page){
 await page.evaluate(()=>{Lampa.Controller.toggle('settings');Lampa.Settings.create('minimal_settings_appearance');});
 await page.locator(setting).waitFor();
}

async function openOptions(page){
 await page.locator(setting).evaluate(node=>window.jQuery(node).trigger('hover:enter'));
 await page.locator('.selectbox--open .selectbox__title').getByText('Оттенок фона',{exact:true}).waitFor();
}

async function choose(page,label){
 const item=page.locator('.selectbox--open .selectbox-item').filter({hasText:label});
 await item.evaluate(node=>window.jQuery(node).trigger('hover:enter'));
}

async function detail(page){
 await page.evaluate(()=>{
  const L=Lampa,movie={id:41,source:'tmdb',media_type:'tv',name:'Вечерний сеанс',original_name:'Evening Show',
   overview:'Описание сериала для проверки материалов, прозрачности и читаемости.',
   first_air_date:'2026-01-01',number_of_seasons:1,number_of_episodes:8,production_countries:[],production_companies:[],
   spoken_languages:[],genres:[{name:'Драма'}],vote_average:7.5,poster_path:'/poster.jpg',backdrop_path:'/background.jpg'};
  L.Api.full=(params,done)=>done({movie,persons:{cast:[{id:2,name:'Актёр',character:'Роль',profile_path:'/actor.jpg'}],crew:[]},
   videos:{results:[]},discuss:{result:[{id:1,email:'Зритель',comment:'Комментарий к сериалу.'}]}});
  L.Activity.push({component:'full',source:'tmdb',method:'tv',id:movie.id,card:movie});
 });
 await page.locator('.activity--active .minimal-detail-facts').waitFor();
}

async function run(browser,engine,mode){
 const screen=mode==='mobile'?{width:390,height:844}:viewport;
 const device={mode,viewport:screen,hasTouch:mode==='mobile'};
 const {page,context,errors}=await setup(browser,device,{beforePlugin:seed});
 try{
  await page.evaluate(()=>Lampa.Activity.push({component:'main',source:'tmdb'}));
  await page.locator('.activity--active .card').first().waitFor();
  await openSettings(page);
  const black=await measure(page);
  assert.equal(black.theme,'minimal');assert.equal(black.mode,mode);assert.equal(black.body,'rgb(0, 0, 0)');assert.equal(black.panel.bg,'rgb(0, 0, 0)');
  await shot(page,engine+'-'+mode+'-black');
  await openOptions(page);
  assert.deepEqual(await page.locator('.selectbox--open .selectbox-item__title').allTextContents(),labels);
  if(mode==='tv'){
   await page.keyboard.press('ArrowDown');
   await page.locator('.selectbox--open .selectbox-item.focus').getByText('Тёмно-синий').waitFor({timeout:4000});
   await page.keyboard.press('Enter');
  }else await choose(page,'Тёмно-синий');
  const blue=await measure(page);
  assert.equal(blue.tint,'blue');assert.equal(blue.canvas.bg,blue.body);assert.notEqual(blue.body,black.body);
  assert.ok(contrast('rgb(238, 239, 242)',blue.panel.bg)>7);
  await shot(page,engine+'-'+mode+'-blue');
  const palette=[];
  for(const key of ['graphite','green','purple','burgundy']){
   await page.evaluate(({tint,key})=>Lampa.Storage.set(tint,key),{tint,key});
   palette.push((await measure(page)).body);
  }
  assert.equal(new Set(palette).size,4);
  await openOptions(page);await choose(page,'Свой цвет');
  if(mode==='tv'){
   await page.locator('.selectbox--open .selectbox__title').getByText('Свой цвет').waitFor();
   assert.equal(await page.locator('.selectbox--open .pt-dark-color-swatch').count(),8);
   assert.equal(await page.locator('.pt-dark-color-picker').count(),0);
   await page.keyboard.press('ArrowDown');
   await page.locator('.selectbox--open .selectbox-item.focus').getByText('#35A6B0').waitFor({timeout:4000});
   await page.keyboard.press('Enter');
  }else{
   const picker=page.getByLabel('Выбрать цвет');
   await picker.waitFor({timeout:5000}).catch(async error=>{console.error(await page.evaluate(()=>({body:document.body.className,error:document.querySelector('.modal__content')?.textContent,dialog:document.querySelector('.pt-dark-color-picker')?.outerHTML})));throw error;});
   assert.equal(await picker.getAttribute('type'),'color');
   await picker.fill('#ff00d0');
   await page.locator('.modal .modal__button').getByText('Сохранить').evaluate(node=>window.jQuery(node.closest('.modal__button')).trigger('hover:enter'));
  }
  const custom=await measure(page);
  assert.equal(custom.tint,'custom');assert.notEqual(custom.body,blue.body);assert.ok(Math.max(...custom.body.match(/\d+/g).map(Number))<=24);
  assert.ok(await page.locator(setting).textContent().then(text=>text.includes(mode==='tv'?'#35A6B0':'#FF00D0')));
  const storedState=await context.storageState();
  const last=await page.evaluate(({tint,color})=>[Lampa.Storage.get(tint),Lampa.Storage.get(color)],{tint,color});
  assert.deepEqual(last,['custom',mode==='tv'?'#35a6b0':'#ff00d0']);
  await shot(page,engine+'-'+mode+'-custom');
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
  const glass=await measure(page);
  assert.equal(glass.theme,'glass');assert.equal(glass.tint,undefined);assert.equal(await page.locator(setting).isVisible(),false);
  if(mode==='tv'){assert.equal(glass.header.filter,'none');assert.equal(glass.panel.filter,'none');assert.match(glass.panel.bg,/0\.96\)$/);}
  else{assert.match(glass.header.filter,/blur\(24px\)/);assert.match(glass.panel.filter,/blur\(24px\)/);}
  assert.match(glass.header.bg,/^rgba/);
  await shot(page,engine+'-'+mode+'-glass-settings');
  await page.evaluate(()=>Lampa.Controller.back());
  await detail(page);
  const materials=await measure(page);
  await shot(page,engine+'-'+mode+'-glass-detail');
  if(mode==='tv')assert.equal(materials.detail.filter,'none');else assert.match(materials.detail.filter,/blur\(24px\)/);
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','minimal'));
  assert.equal((await measure(page)).body,custom.body);
  for(const value of ['invalid','constructor','custom',null]){
   await page.evaluate(({tint,color,value})=>{Lampa.Storage.set(color,'#ff0; injection');Lampa.Storage.set(tint,value);},{tint,color,value});
   assert.equal((await measure(page)).body,black.body);
  }
  await openSettings(page);await openOptions(page);await choose(page,'Чёрный');
  assert.equal((await measure(page)).body,black.body);
  assert.equal(await page.evaluate(tint=>Lampa.Storage.get(tint),tint),'black');
  assert.deepEqual(errors,[]);
  const reopened=await setup(browser,{...device,storageState:storedState},{beforePlugin:seed});
  try{const state=await measure(reopened.page);assert.equal(state.tint,'custom');assert.equal(state.body,custom.body);assert.deepEqual(reopened.errors,[]);}
  finally{await reopened.context.close();}
  console.log(JSON.stringify({engine,mode,black,blue,custom,glass,materials}));
 }finally{await context.close();}
}

(async()=>{
 for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
  if(process.env.QA_ENGINE && process.env.QA_ENGINE!==name)continue;
  const browser=await engine.launch({headless:true});
  try{for(const mode of ['desktop','tv','mobile'])if(!process.env.QA_MODE || process.env.QA_MODE===mode)await run(browser,name,mode);}
  finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
