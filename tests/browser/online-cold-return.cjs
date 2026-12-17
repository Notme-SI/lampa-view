const {webkit}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict');
const {setup}=require('../fixtures/native-browser.cjs');
const {stage}=require('../fixtures/online-browser.cjs');
(async()=>{
 const browser=await webkit.launch({headless:true});
 const mobile={mode:'mobile',viewport:{width:393,height:852},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'};
 try{
  const a=await setup(browser,mobile);
  await stage(a.page,true,2,false,24);
  const callback=await a.page.evaluate(()=>{
   const box=document.querySelector('.nova-plus-root').closest('.scroll'),card=box.querySelectorAll('.nova-card')[23];
   box.style.cssText='overflow-y:auto!important;height:500px!important;max-height:500px!important';box.scrollTop=box.scrollHeight;jQuery(card).trigger('hover:enter');
   Lampa.Player.listener.send('external',{episode:24,season:1});
   let url;
   Lampa.Player.listener.send('external_url',{data:{card:{id:799,media_type:'tv',name:'test'},season:1,episode:24,timeline:{hash:'100024',duration:1440}},url:'senplayer://x-callback-url/play?url=https%3A%2F%2Fmedia.invalid%2Fepisode24',setUrl:v=>url=v});
   if(!url)throw Error('Missing callback');
   const target=new URL(new URL(url).searchParams.get('x-success'));
   target.searchParams.set('position','720');target.searchParams.set('duration','1440');
   return target.href;
  });
  const saved=await a.context.storageState();
  await a.context.close();
  let consumed;
  for(const kind of ['shared','repeat','isolated','other-title','other-profile','expired']){
   const state=kind==='repeat'?consumed:kind==='isolated'?undefined:saved;
   const b=await setup(browser,{...mobile,storageState:state},{url:callback});
   await b.page.addStyleTag({content:'.explorer .scroll{overflow-y:auto!important;height:500px!important;max-height:500px!important}'});
   const result=await b.page.evaluate(()=>({progress:Lampa.Timeline.view('100024')?.percent||0,session:Lampa.Storage.get('minimal_external_sessions_v1',[]).length,clean:!location.href.includes('lampa_view_return')}));
   console.log(kind,result);if(kind==='shared' || kind==='isolated')assert.equal(result.progress,kind==='shared'?50:0);assert.equal(result.clean,true);
   await b.page.evaluate(kind=>{
    if(kind==='other-profile')Lampa.Timeline.filename=()=> 'file_view_other';
    if(kind==='expired'){
     const key='lampa_view_external_seat_v1';
     Lampa.Storage.set(key,{...Lampa.Storage.get(key,{}),at:Date.now()-5*3600000},true);
    }
    Lampa.Controller.enabled=()=>({name:'content'});
   },kind);
   await stage(b.page,true,2,false,24,{card:{id:kind==='other-title'?800:799}});
   if(kind==='shared')consumed=await b.context.storageState();
   const visible=await b.page.evaluate(()=>{const box=document.querySelector('.nova-plus-root').closest('.scroll'),card=box.querySelectorAll('.nova-card')[23];box.style.cssText='overflow-y:auto!important;height:500px!important;max-height:500px!important';const r=card.getBoundingClientRect(),b=box.getBoundingClientRect();return {selected:card.getAttribute('aria-current'),visible:r.bottom>b.top&&r.top<b.bottom};});
   console.log('rebuilt list',kind,visible);
   assert.equal(visible.selected==='true' && visible.visible,kind==='shared');
   if(kind==='shared'){
    const manual=await b.page.evaluate(()=>{
     const box=document.querySelector('.nova-plus-root').closest('.scroll');
     box.dispatchEvent(new WheelEvent('wheel',{deltaY:-150,bubbles:true}));box.scrollTop=180;return box.scrollTop;
    });
    await b.page.waitForTimeout(750);
    assert.equal(await b.page.evaluate(()=>document.querySelector('.nova-plus-root').closest('.scroll').scrollTop),manual);
   }
   assert.deepEqual(b.errors,[]);await b.context.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
