const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

const tint='lampa_view_dark_background',color=tint+'_color';
const setting='[data-name="'+tint+'"]';
const accent='[data-name="lampa_view_dark_accent"]';
const surfaces='[data-name="lampa_view_dark_surface"]';
const output=process.env.SCREENSHOT_DIR;
const labels=['Чёрный','Тёмно-синий','Графитовый','Тёмно-зелёный','Фиолетовый','Бордовый','Полуночный','Тёмно-коричневый','Свой цвет'];
const viewport={width:960,height:540};

async function seed(page){
 await page.evaluate(()=>{
  const L=Lampa;
  L.Params.init();L.Layer.init();L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
  window.tintNotices=[];
  const notify=L.Noty.show;
  L.Noty.show=function(message){window.tintNotices.push(message);return notify.apply(this,arguments);};
  if(document.body.classList.contains('pt-tv') || L.Storage.get('lampa_view_layout')==='tv'){
   // The isolated native host fixtures omit the SimpleKeyboard renderer. Keep
   // Lampa's own focus and key events and supply only the renderer interface.
   window.SimpleKeyboard={default:function(options){
    const root=document.querySelector('.settings-input .simple-keyboard');let value='';
    for(const line of options.layout.default){
     const row=document.createElement('div');row.className='hg-row';root.appendChild(row);
     for(const key of line.split(' ')){
      const element=document.createElement('div');element.className='hg-button';element.dataset.skbtn=key;element.textContent=key;row.appendChild(element);
     }
    }
    this.setInput=text=>{value=text || '';};this.getInput=()=>value;
    this.destroy=()=>{};this.setOptions=()=>{};
    this.handleButtonClicked=key=>{
     options.onKeyPress(key);
     if(key==='{ENTER}')return;
     value=key==='{BKSP}'?value.slice(0,-1):value+key;
     options.onChange(value);
    };
   }};
  }
  Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  L.Storage.set('lampa_view_hero',false);L.Storage.set('lampa_view_artwork_tint_dark','0');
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

async function preview(page,selector,label,background){
 const value=page.locator(selector+' .settings-param__value');
 assert.equal(await value.isVisible(),true);
 const sample=await value.evaluate(node=>{
  const style=getComputedStyle(node,'::after');
  return {label:node.textContent,background:style.backgroundColor,image:style.backgroundImage,
   border:style.borderTopColor,width:parseFloat(style.width),height:parseFloat(style.height)};
 });
 assert.equal(sample.label,label);
 assert.equal(sample.background,background);
 assert.equal(sample.image,'none');
 assert.ok(sample.width>=10 && sample.width===sample.height);
 if(background==='rgb(0, 0, 0)'){
  const [r,g,b,a]=sample.border.match(/[\d.]+/g).map(Number);
  assert.ok(contrast(`rgb(${r*a}, ${g*a}, ${b*a})`,background)>=3,'The border distinguishes black from the panel');
 }
}

async function openOptions(page){
 await page.locator(setting).evaluate(node=>window.jQuery(node).trigger('hover:enter'));
 await page.locator('.selectbox--open .selectbox__title').getByText('Оттенок фона',{exact:true}).waitFor();
}

async function choose(page,label){
 const item=page.locator('.selectbox--open .selectbox-item').filter({hasText:label});
 await item.evaluate(node=>window.jQuery(node).trigger('hover:enter'));
}

async function setTvHex(page,hex){
 const keyboard=page.locator('.settings-input .simple-keyboard');
 const keys=keyboard.locator('.hg-button');
 assert.deepEqual(await keys.evaluateAll(nodes=>nodes.map(node=>node.dataset.skbtn)),[...`#0123456789ABCDEF`,'{BKSP}','{ENTER}']);
 async function press(key){
  await keyboard.locator(`[data-skbtn="${key}"]`).evaluate(node=>Lampa.Controller.collectionFocus(jQuery(node),jQuery(node.closest('.simple-keyboard'))));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(110);
 }
 const initial=(await page.locator('.settings-input__input').textContent()).trim();
 for(const char of initial)await press('{BKSP}');
 for(const char of hex)await press(char);
 assert.equal((await page.locator('.settings-input__input').textContent()).trim(),hex);
}

async function submitHex(page,mode,value){
 if(mode==='tv')await setTvHex(page,value);
 else await page.locator('.settings-input .simple-keyboard-input').fill(value);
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
  await preview(page,setting,'Чёрный','rgb(0, 0, 0)');
  await preview(page,accent,'Бежевый · #D8C39A','rgb(216, 195, 154)');
  await preview(page,surfaces,'#000000','rgb(0, 0, 0)');
  const accentDescription='Цвет кнопок и выделения в тёмной теме. Введите HEX.';
  assert.equal(await page.locator(accent+' .settings-param__descr').textContent(),accentDescription);
  assert.equal(await page.evaluate(text=>LampaView.text(text,undefined,'en'),accentDescription),
   'Button and highlight color in the dark theme. Enter a HEX code.');
  await shot(page,engine+'-'+mode+'-black');
  await openOptions(page);
  assert.deepEqual(await page.locator('.selectbox--open .selectbox-item__title').allTextContents(),labels);
  const swatches=await page.locator('.selectbox--open .pt-dark-color-swatch').evaluateAll(nodes=>nodes.map(node=>{
   const style=getComputedStyle(node);return {background:style.backgroundColor,image:style.backgroundImage,radius:style.borderRadius};
  }));
  assert.deepEqual(swatches.slice(0,-1).map(swatch=>swatch.background),['rgb(0, 0, 0)','rgb(20, 45, 75)','rgb(48, 51, 66)','rgb(23, 54, 45)','rgb(50, 37, 71)','rgb(62, 34, 42)','rgb(24, 28, 48)','rgb(53, 40, 32)']);
  assert.ok(swatches.slice(0,-1).every(swatch=>swatch.image==='none'));
  assert.match(swatches.at(-1).image,/^conic-gradient\(/);
  assert.equal(swatches.at(-1).radius,swatches[0].radius);
  await shot(page,engine+'-'+mode+'-palette');
  if(mode==='tv'){
   await page.keyboard.press('ArrowDown');
   await page.locator('.selectbox--open .selectbox-item.focus').getByText('Тёмно-синий').waitFor({timeout:4000});
   await page.keyboard.press('Enter');
  }else await choose(page,'Тёмно-синий');
  const blue=await measure(page);
  assert.equal(blue.tint,'blue');assert.equal(blue.canvas.bg,blue.body);assert.notEqual(blue.body,black.body);
  assert.ok(contrast('rgb(238, 239, 242)',blue.panel.bg)>7);
  await preview(page,setting,'Тёмно-синий','rgb(20, 45, 75)');
  await shot(page,engine+'-'+mode+'-blue');
  const palette=[];
  for(const key of ['graphite','green','purple','burgundy']){
   await page.evaluate(({tint,key})=>Lampa.Storage.set(tint,key),{tint,key});
   palette.push((await measure(page)).body);
  }
  assert.equal(new Set(palette).size,4);
  const previous=await page.evaluate(tint=>Lampa.Storage.get(tint),tint);
  await openOptions(page);await choose(page,'Свой цвет');
  await page.locator('.settings-input__title').getByText(/Свой цвет.*#RRGGBB/).waitFor();
  await submitHex(page,mode,mode==='tv'?'#123':'#Z99999');
  assert.equal(await page.evaluate(tint=>Lampa.Storage.get(tint),tint),previous);
  await page.locator('.settings-input .simple-keyboard-buttons__enter').click();
  await page.locator('.settings-input').waitFor({state:'detached'});
  assert.ok(await page.evaluate(()=>window.tintNotices.includes('Введите цвет в формате #RRGGBB.')),'Invalid HEX must produce a format notice');
  assert.equal(await page.evaluate(tint=>Lampa.Storage.get(tint),tint),previous);
  await openOptions(page);await choose(page,'Свой цвет');
  await page.locator('.settings-input .simple-keyboard-buttons__cancel').click();
  await page.locator('.settings-input').waitFor({state:'detached'});
  assert.equal(await page.evaluate(tint=>Lampa.Storage.get(tint),tint),previous);
  await preview(page,setting,'Бордовый','rgb(62, 34, 42)');
  await openOptions(page);await choose(page,'Свой цвет');
  const hex=mode==='tv'?'#1A2B3C':'#FF00D0';
  await submitHex(page,mode,mode==='tv'?hex:'#fF00d0');
  await shot(page,engine+'-'+mode+'-hex-editor');
  assert.equal(await page.evaluate(tint=>Lampa.Storage.get(tint),tint),previous,'Unconfirmed custom input must not apply');
  if(mode==='tv'){
   await page.locator('.settings-input .simple-keyboard-buttons__enter').evaluate(node=>Lampa.Controller.collectionFocus(jQuery(node),jQuery(node.closest('.settings-input'))));
   await page.keyboard.press('Enter');
  }else{
   assert.equal(await page.locator('.settings-input .simple-keyboard-input').getAttribute('type'),'text');
   await page.locator('.settings-input .simple-keyboard-buttons__enter').click();
  }
  await page.locator('.settings-input').waitFor({state:'detached'});
  const custom=await measure(page);
  assert.equal(custom.tint,'custom');assert.notEqual(custom.body,blue.body);assert.ok(Math.max(...custom.body.match(/\d+/g).map(Number))<=24);
  const customSample=mode==='tv'?'rgb(26, 43, 60)':'rgb(255, 0, 208)';
  await preview(page,setting,'Свой цвет · '+hex,customSample);
  const last=await page.evaluate(({tint,color})=>[Lampa.Storage.get(tint),Lampa.Storage.get(color)],{tint,color});
  assert.deepEqual(last,['custom',hex.toLowerCase()]);
  await shot(page,engine+'-'+mode+'-custom');
  await page.evaluate(color=>Lampa.Storage.set(color,'#D8c39a'),color);
  await openOptions(page);
  const saved=page.locator('.selectbox--open .selectbox-item').filter({hasText:'Свой цвет'});
  assert.equal(await saved.locator('.selectbox-item__subtitle').textContent(),'#D8C39A');
  assert.deepEqual(await saved.locator('.pt-dark-color-swatch').evaluate(node=>{
   const style=getComputedStyle(node);return [style.backgroundColor,style.backgroundImage];
  }),['rgb(216, 195, 154)','none']);
  await shot(page,engine+'-'+mode+'-saved-custom-palette');
  await page.evaluate(()=>Lampa.Controller.back());
  await page.evaluate(({color,hex})=>Lampa.Storage.set(color,hex.toLowerCase()),{color,hex});

  const surfaceRow=page.locator(surfaces);
  const surfacesMenu=async()=>{
   await surfaceRow.evaluate(node=>jQuery(node).trigger('hover:enter'));
   await page.locator('.selectbox--open .selectbox__title').getByText('Цвет подложек',{exact:true}).waitFor();
  };
  await surfacesMenu();await choose(page,'Антрацит');
  await preview(page,surfaces,'#151515','rgb(21, 21, 21)');
  await surfacesMenu();await choose(page,'Свой цвет');
  await page.locator('.settings-input__title').getByText(/Свой цвет/).waitFor();
  await submitHex(page,mode,'#F9EEDF');
  await page.locator('.settings-input .simple-keyboard-buttons__enter').click();
  await page.locator('.settings-input').waitFor({state:'detached'});
  await preview(page,surfaces,'#F9EEDF','rgb(249, 238, 223)');
  assert.equal((await measure(page)).body,custom.body);
  await preview(page,accent,'Бежевый · #D8C39A','rgb(216, 195, 154)');
  await surfacesMenu();await choose(page,'Серо-синий');
  await preview(page,surfaces,'#293445','rgb(41, 52, 69)');
  await surfacesMenu();
  assert.equal(await page.locator('.selectbox--open .selectbox-item').filter({hasText:'Свой цвет'}).locator('.selectbox-item__subtitle').textContent(),'#F9EEDF');
  await choose(page,'Свой цвет');
  await submitHex(page,mode,'#F9EEDF');
  await page.locator('.settings-input .simple-keyboard-buttons__enter').click();
  await page.locator('.settings-input').waitFor({state:'detached'});
  await surfacesMenu();await choose(page,'Свой цвет');
  await submitHex(page,mode,'#000000');
  await page.locator('.settings-input .simple-keyboard-buttons__cancel').click();
  await page.locator('.settings-input').waitFor({state:'detached'});
  await preview(page,surfaces,'#F9EEDF','rgb(249, 238, 223)');
  const savedSurfaceState=await context.storageState();
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
  const glass=await measure(page);
  assert.equal(glass.theme,'glass');assert.equal(glass.tint,undefined);assert.equal(await page.locator(setting).isVisible(),false);
  if(mode==='tv'){assert.equal(glass.header.filter,'none');assert.equal(glass.panel.filter,'none');assert.match(glass.panel.bg,/0\.96\)$/);}
  else{assert.match(glass.header.filter,/blur\(24px\)/);assert.match(glass.panel.filter,/blur\(24px\)/);}
  assert.match(glass.header.bg,/^rgba/);
  await shot(page,engine+'-'+mode+'-glass-settings');
  await page.evaluate(()=>{if(Lampa.Controller.enabled()?.name==='settings_component')Lampa.Controller.back();if(Lampa.Controller.enabled()?.name==='settings')Lampa.Controller.back();});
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
  const reopened=await setup(browser,{...device,storageState:savedSurfaceState},{beforePlugin:seed});
  try{
   const state=await measure(reopened.page);
   assert.equal(state.tint,'custom');assert.equal(state.body,custom.body);
   await openSettings(reopened.page);
   await preview(reopened.page,setting,'Свой цвет · '+hex,customSample);
   await preview(reopened.page,surfaces,'#F9EEDF','rgb(249, 238, 223)');
   await openOptions(reopened.page);await choose(reopened.page,'Свой цвет');
   if(mode==='tv')assert.equal((await reopened.page.locator('.settings-input__input').textContent()).trim(),hex);
   else assert.equal(await reopened.page.locator('.settings-input .simple-keyboard-input').inputValue(),hex);
   assert.deepEqual(reopened.errors,[]);
  }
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
