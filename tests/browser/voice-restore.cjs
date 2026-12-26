const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs'),{stage}=require('../fixtures/online-browser.cjs');
(async()=>{
 for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await engine.launch({headless:true});
  try{for(const mode of ['desktop','tv','mobile']){
   const r=await setup(browser,mode==='mobile'?{viewport:{width:393,height:852},isMobile:true,hasTouch:true,mode}:{viewport:{width:1440,height:900},mode});
   const {page}=r;page.setDefaultTimeout(5000);
   await page.evaluate(()=>{Lampa.DeviceInput.init();Lampa.Controller.observe();});
   await stage(page,true,0,false,3,{card:{id:105009},fixtureProgress:false});
   await page.evaluate(()=>{
    window.changes=[];
    window.publish=(season,studio)=>{
     const choices=[{title:'Other',index:0,selected:true}];
     if(studio)choices.push({title:studio,index:1});
     qaFilter.set('filter',[{stype:'season',title:'Сезон',items:[{title:'Сезон '+season,selected:true}]},{stype:'voice',title:'Перевод',items:choices}]);
    };
    qaFilter.onSelect=(type,group,item)=>{
     if(group.stype!=='voice')return;
     const data=qaFilter.get('filter');
     const choices=data.find(g=>g.stype==='voice').items;
     changes.push(choices[item.index].title);
     choices.forEach(v=>v.selected=v.index===item.index);
     qaFilter.set('filter',data);
    };
    publish(4,'AnimeVost');
   });
   await page.locator('[data-nova-focus=voice]').first().click();
   await page.waitForFunction(()=>Lampa.Select.opened());
   await page.evaluate(()=>Lampa.Select.render().find('.selectbox-item').filter(function(){return jQuery(this).text().includes('AnimeVost')}).first().trigger('hover:enter'));
   await page.waitForFunction(()=>changes.length===1);
   const get=()=>page.evaluate(()=>LampaView.watchHistory.voices.get(Lampa.Activity.active().movie));
   assert.equal(await get(),'AnimeVost');
   await page.evaluate(()=>{qaFilter.set('sort',[{title:'Another',source:'second',selected:true}]);publish(5,null)});
   await page.waitForTimeout(500);assert.equal(await get(),'AnimeVost');
   await page.evaluate(()=>publish(5,'Anime Vost'));
   await page.waitForFunction(()=>changes.length>=2);
   await page.waitForTimeout(320);
   assert.deepEqual(await page.evaluate(()=>changes),['AnimeVost','Anime Vost']);
   assert.equal(await get(),'AnimeVost');assert.deepEqual(r.errors,[]);
   console.log(name,mode,'manual choice, source/season switch, late AnimeVost restored once PASS');
   await r.context.close();
  }}finally{await browser.close();}
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
