const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');
const {stage}=require('../fixtures/online-browser.cjs');
(async()=>{
 for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM_EXECUTABLE:undefined});
 try{
  for(const mode of ['mobile','desktop','tv'])for(const external of [false,true]){
   if(engine===webkit && !(mode==='mobile' && external))continue;
   const viewport=mode==='mobile'?{width:393,height:852}:{width:1440,height:900};
   const {page,context,errors}=await setup(browser,{mode,viewport});
   await stage(page,true,2,false,24);
   const result=await page.evaluate(async external=>{
    const L=Lampa,box=document.querySelector('.nova-plus-root').closest('.scroll');
    box.style.cssText='overflow-y:auto!important;height:500px!important;max-height:500px!important';
    const card=box.querySelectorAll('.nova-card')[12];
    const y=()=>card.getBoundingClientRect().top-box.getBoundingClientRect().top;
    box.scrollTop=y()-60;
    const before=y(),offset=box.scrollTop;
    L.Controller.enabled=()=>({name:'content'});
    jQuery(card).trigger('hover:enter');
    L.Player.listener.send(external?'external':'start',{episode:13,season:1});
    box.scrollTop=0;
    if(external)window.dispatchEvent(new Event('focus'));
    else L.Player.listener.send('destroy',{});
    const first=await new Promise(resolve=>requestAnimationFrame(()=>resolve(y())));
    const selected=card.getAttribute('aria-current');
    box.dispatchEvent(new WheelEvent('wheel',{deltaY:80,bubbles:true}));
    box.scrollTop+=80;
    const manual=box.scrollTop;
    await new Promise(resolve=>setTimeout(resolve,1350));
    return {before,offset,first,selected,manual,after:box.scrollTop};
   },external);
   console.log(engine.name(),mode,external,result);
   assert.ok(result.offset>0 && Math.abs(result.first-result.before)<2);
   assert.equal(result.selected,'true');
   assert.equal(result.after,result.manual);
   assert.deepEqual(errors,[]);
   if(mode==='mobile' && external){
    await page.evaluate(()=>{
     const box=document.querySelector('.nova-plus-root').closest('.scroll'),card=box.querySelectorAll('.nova-card')[23];
     box.scrollTop=box.scrollHeight;
     jQuery(card).trigger('hover:enter');
     Lampa.Player.listener.send('external',{episode:24,season:1});
    });
    await page.setViewportSize({width:852,height:393});
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForTimeout(170);
    await page.setViewportSize(viewport);
    await page.evaluate(()=>{
     const box=document.querySelector('.nova-plus-root').closest('.scroll');
     box.scrollTop=box.scrollHeight*.35;
     window.dispatchEvent(new Event('orientationchange'));
    });
    await page.waitForTimeout(710);
    const visible=await page.evaluate(()=>{
     const box=document.querySelector('.nova-plus-root').closest('.scroll'),card=box.querySelectorAll('.nova-card')[23];
     const r=card.getBoundingClientRect(),b=box.getBoundingClientRect();
     return card.getAttribute('aria-current')==='true' && r.bottom>b.top && r.top<b.bottom;
    });
    console.log(engine.name(),'episode 24 after rotation',visible);
    assert.ok(visible,'Episode 24 survives late rotation after external focus');
    assert.deepEqual(errors,[]);
   }
   await context.close();
  }
 }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
