const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE);
const {setup}=require('../fixtures/native-browser.cjs');
const {stage}=require('../fixtures/online-browser.cjs');

async function run(browser,mode,theme,profile,progress){
 const fixture=await setup(browser,{...profile,mode});
 const page=fixture.page;
 const bare=mode==='desktop'&&theme==='glass';
 page.setDefaultTimeout(7500);
 try{
  await page.evaluate(theme=>{
   for(const name of ['Params','Layer','DeviceInput'])Lampa[name].init();
   Lampa.Controller.observe();Lampa.Keypad.init();Lampa.Keypad.enable();
   Navigator.follow('focus',event=>Lampa.Controller.focus(event.elem));
   Lampa.Storage.set('lampa_view_theme',theme);
  },theme);
  await stage(page,false,2,false,2,{fixtureProgress:progress,card:{overview:'Длинное описание фильма. '.repeat(24),minimal_rating_source:'Trakt',...(bare?{release_date:'',runtime:null,production_countries:[],vote_average:null}:{})},quality:'SD'});
  const root=page.locator('.nova-plus-root'),block=root.locator('.pt-movie-watch__block'),play=block.locator('[data-nova-focus=hero]');
  await play.waitFor();
  assert.equal(await root.locator('[data-nova-focus=hero]').count(),1);
  assert.match(await play.getAttribute('aria-label'),progress?/Продолжить.*55:00/:/Смотреть/);
  const review=await block.evaluate(node=>{
   const box=node.getBoundingClientRect(),root=node.closest('.nova-plus-root'),hero=root.querySelector('.nova-hero').getBoundingClientRect();
   const source=root.querySelector('[data-nova-focus=source]'),facts=root.querySelector('.nova-hero__date')?.textContent.trim() || '';
   const bar=root.querySelector('.nova-plus__bar').getBoundingClientRect();
   return { onBanner:box.top>=hero.top && box.bottom<=hero.bottom, below:bar.top>=hero.bottom-1, compact:bar.width<hero.width-10, sound:source.textContent, facts, playGap:box.height-node.querySelector('[data-nova-focus=hero]').getBoundingClientRect().height, hasOverview:root.textContent.includes('Длинное описание фильма'),
   quality:root.querySelector('[data-quality-level=video]')?.textContent,rating:root.querySelector('.pt-watch-corners [data-rating-source]')?.getAttribute('aria-label'),coincident:box.right<=document.documentElement.clientWidth+1};
  });
  assert.ok(review.onBanner && review.below && review.compact,JSON.stringify(review));
  assert.equal(review.hasOverview,false);
  assert.ok(review.playGap<=1,JSON.stringify(review));
  assert.match(review.sound,/Test/);
  if(bare){assert.equal(review.facts,'');assert.equal(review.rating,undefined);}
  else{assert.match(review.facts,/2026/);assert.match(review.facts,/США/);assert.equal(review.rating,'8.5 Trakt');}
  await root.locator('[data-nova-focus=source]').evaluate(node=>jQuery(node).trigger('hover:enter'));
  assert.match(await page.locator('.nova-source-option').first().textContent(),/4K/);
  await page.evaluate(()=>Lampa.Select.close());
  assert.equal(review.quality,'SD');assert.equal(review.coincident,true);
  await page.evaluate(()=>{window.qaPlays=0;qaRoot.find('.online-prestige').on('hover:enter',()=>qaPlays++);});
  await play.evaluate(node=>jQuery(node).trigger('hover:enter'));
  assert.equal(await page.evaluate(()=>qaPlays),1);
  if(process.env.LAMPA_QA_OUTPUT)await page.screenshot({path:process.env.LAMPA_QA_OUTPUT+'/'+browser.browserType().name()+'-'+mode+'-'+theme+'.png'});
  const count=await page.evaluate(()=>Lampa.Timeline.view(Lampa.Utils.hash('Polish test')).data?.time || LampaView.online.reader({id:799,title:'Проверка баннера',original_title:'Polish test',source:'tmdb',media_type:'movie'})(0,0).time);
  if(progress)assert.equal(count,3300);
  assert.deepEqual(fixture.errors,[]);
  console.log(browser.browserType().name(),mode,theme,progress?'resume':'watch',JSON.stringify(review));
 }finally{await fixture.context.close();}
}
(async()=>{
 for(const [name,engine,exe] of [['chromium',chromium,process.env.CHROMIUM_EXECUTABLE],['webkit',webkit,process.env.WEBKIT_EXECUTABLE]]){
  const browser=await engine.launch({headless:true,executablePath:exe});
  try{
   await run(browser,'desktop','minimal',{viewport:{width:1440,height:940}},true);
   await run(browser,'desktop','glass',{viewport:{width:1000,height:760}},false);
   await run(browser,'mobile','glass',name==='chromium'?devices['Pixel 7']:devices['iPhone 15 Pro'],true);
   if(name==='chromium')await run(browser,'tv','minimal',{viewport:{width:960,height:540}},true);
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
