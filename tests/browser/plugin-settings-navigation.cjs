const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

const groups=['Оформление','Главная, карточки и поиск','Воспроизведение','Источники и торренты','Хранилище'];
const settings='.settings__content';

async function home(page){
 await page.evaluate(()=>{Lampa.Controller.toggle('settings');Lampa.Settings.create('lampa_view');});
 await page.locator('.pt-plugin-settings-home').waitFor();
}

async function run(browser,engine,mode){
 const desktop={width:1440,height:900},tv={width:960,height:540},phone={width:390,height:844};
 const device={mode,viewport:mode==='tv'?tv:mode==='mobile'?phone:desktop,hasTouch:mode==='mobile'};
 const {page,context,errors}=await setup(browser,device);
 try{
  await page.evaluate(mode=>{
   const L=Lampa;
   L.Platform.init();L.Layer.init();L.Params.init();
   L.Storage.set('navigation_type',mode==='tv'?'controll':'mouse',true);
   L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
   Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  },mode);
  page.setDefaultTimeout(7500);
  const menu=page.locator('.pt-plugin-settings-home');
  const menuRows=menu.locator('.settings-param.selector');
  const tap=async row=>{
   const point=await row.evaluate(node=>{
    const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {x,y,width:innerWidth,hit:node.contains(document.elementFromPoint(x,y))};
   });
   assert.ok(point.hit,'The center of the setting must reach the intended row');
   // This WebKit host can zoom the page while keeping the emulated viewport.
   const scale=device.viewport.width/point.width;
   await page.touchscreen.tap(point.x*scale,point.y*scale);
  };
  const activate=async row=>{
   if(mode==='tv')await page.keyboard.press('Enter');
   else {
    await page.waitForTimeout(220);
    if(mode==='mobile')await tap(row);
    else await row.click();
   }
  };
  await home(page);
  assert.deepEqual(await menuRows.locator('.settings-param__name').allTextContents(),groups);
  const visited=[];
  for(let index=0;index<groups.length;index++){
   const row=menuRows.nth(index);
   const box=await row.boundingBox();
   assert.ok(box.height>=43.5 && box.x>=0 && box.x+box.width<=device.viewport.width+1,JSON.stringify(box));
   if(mode==='tv'){
    if(index)await page.keyboard.press('ArrowDown');
    await page.waitForFunction(index=>document.querySelectorAll('.pt-plugin-settings-home .settings-param.selector')[index]?.classList.contains('focus'),index);
   }
   const route=(await row.getAttribute('data-name')).replace('_open_','_');
   await activate(row);
   await menu.waitFor({state:'detached'}).catch(async error=>{
    const observed=await row.evaluate(node=>({controller:Lampa.Controller.enabled()?.name,onChange:typeof jQuery(node).data('onChange'),trigger:typeof node.trigger_click,selected:node.classList.contains('focus'),text:node.textContent}));
    throw new Error(engine+' '+mode+' '+JSON.stringify(observed),{cause:error});
   });
   const expected=await page.evaluate(route=>Lampa.SettingsApi.getParam(route).filter(p=>p.param.type!=='title').map(p=>p.param.name),route);
   const actual=await page.locator(settings+' .settings-param.selector').evaluateAll(nodes=>nodes.map(node=>node.dataset.name));
   assert.deepEqual(actual,expected,groups[index]);
   assert.ok(actual.length>1,groups[index]);
   visited.push(...actual);
   if(mode==='tv')await page.keyboard.press('Escape');
   else await activate(page.locator(settings+' .minimal-back--overlay'));
   await menu.waitFor();
   if(mode==='tv')await page.waitForFunction(index=>document.querySelectorAll('.pt-plugin-settings-home .settings-param.selector')[index]?.classList.contains('focus'),index);
  }
  assert.equal(new Set(visited).size,visited.length);
  await home(page);
  await activate(menuRows.first());
  const row=key=>page.locator(`${settings} .settings-param[data-name="lampa_view_${key}"]`);
  await row('theme').waitFor();
  assert.equal(await row('glass_tone').isVisible(),false);
  assert.equal(await row('dark_surface').isVisible(),true);
  await page.evaluate(()=>Lampa.Storage.set('lampa_view_theme','glass'));
  await row('glass_tone').waitFor();
  assert.equal(await row('dark_surface').isVisible(),false);
  assert.equal(await row('dark_background').isVisible(),false);
  assert.equal(await row('dark_accent').isVisible(),false);
  assert.equal(await row('glass_tone').locator('.settings-param__value').textContent(),'Тёмное');
  if(mode==='tv'){
   await row('glass_tone').evaluate(node=>Lampa.Controller.collectionFocus(jQuery(node),jQuery(node.parentElement)));
  }
  await activate(row('glass_tone'));
  const light=page.locator('.selectbox--open .selectbox-item').filter({hasText:'Светлое'});
  await light.waitFor();
  if(mode==='tv')await page.keyboard.press('ArrowDown');
  await activate(light);
  await page.waitForFunction(()=>document.body.dataset.ptGlassTint==='light');
  assert.equal(await row('glass_tone').locator('.settings-param__value').textContent(),'Светлое');
  const storageState=await context.storageState();
  const reopened=await setup(browser,{...device,storageState});
  try{
   assert.equal(await reopened.page.evaluate(()=>document.body.dataset.ptGlassTint),'light');
   await reopened.page.evaluate(()=>{
    Lampa.Storage.set('lampa_view_theme','minimal');
    if(document.body.dataset.ptGlassTint)throw Error('Light glass must be inactive in the dark theme');
    Lampa.Storage.set('lampa_view_theme','glass');
   });
   assert.equal(await reopened.page.evaluate(()=>document.body.dataset.ptGlassTint),'light');
   assert.deepEqual(reopened.errors,[]);
  }finally{await reopened.context.close();}
  assert.deepEqual(errors,[]);
  console.log(engine,mode,'settings navigation and persisted glass tone passed',groups.length,visited.length);
 }finally{await context.close();}
}

(async()=>{
 for(const engine of [chromium,webkit]){
  if(process.env.QA_ENGINE && process.env.QA_ENGINE!==engine.name())continue;
  const browser=await engine.launch();
  try{for(const mode of ['desktop','tv','mobile'])if(!process.env.QA_MODE || process.env.QA_MODE===mode)await run(browser,engine.name(),mode);}
  finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
