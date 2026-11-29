const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   for(const mode of ['desktop','tv']){
    const r=await setup(browser,{mode,viewport:mode==='tv'?{width:960,height:540}:{width:1440,height:900}}),{page}=r;
    try{
     await page.evaluate(()=>{
      const L=Lampa;for(const name of ['Params','Layer','DeviceInput'])L[name].init();
      L.Controller.observe();L.Keypad.init();L.Keypad.enable();Navigator.follow('focus',e=>L.Controller.focus(e.elem));
      L.Storage.set('keyboard_type','system');L.Controller.toggle('settings');L.Settings.create('server');
     });
     const row=page.locator('.settings__content [data-name=torrserver_url]'),input=page.locator('.pt-unified-input .simple-keyboard-input');
     const open=()=>row.evaluate(node=>Lampa.Utils.trigger(node,'hover:enter'));
     const hit=target=>target.evaluate(el=>{const rect=el.getBoundingClientRect();return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));});
     await open();await input.waitFor();assert.ok(await hit(input));
     await input.fill('https://fixture.invalid');await page.keyboard.insertText(':8090');
     await page.keyboard.press('Enter');await input.waitFor({state:'detached'});
     assert.equal(await page.evaluate(()=>Lampa.Storage.value('torrserver_url')),'https://fixture.invalid:8090');
     await open();await input.fill('unsaved');
     if(mode==='tv')await page.evaluate(()=>Lampa.Controller.back());else{
      const cancel=page.locator('.pt-unified-input .simple-keyboard-buttons__cancel');
      assert.ok(await hit(cancel),JSON.stringify(await page.evaluate(()=>({body:document.body.className,select:document.querySelector('.selectbox__title')?.textContent,controller:Lampa.Controller.enabled().name}))));
      await cancel.click();
     }
     await input.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>Lampa.Storage.value('torrserver_url')),'https://fixture.invalid:8090');
     assert.equal(await page.evaluate(()=>Lampa.Controller.enabled().name),'settings_component');
     assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': native entry, insert text, Enter, cancel and focus return passed');
    }finally{await r.context.close();}
   }
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
