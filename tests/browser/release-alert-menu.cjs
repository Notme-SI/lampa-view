const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const {setup}=require('../fixtures/native-browser.cjs');

async function exercise(browser,engine){
 const fixture=await setup(browser,{mode:'desktop',viewport:{width:1440,height:840}});
 const {page}=fixture;
 page.setDefaultTimeout(5800);
 try{
  await page.evaluate(()=>{
   const L=Lampa;
   for(const name of ['Params','Layer','DeviceInput','Search'])L[name].init();
   L.Controller.observe();L.Keypad.init();L.Keypad.enable();
   Navigator.follow('focus',event=>L.Controller.focus(event.elem));
   L.Storage.set('lampa_view_hero',false);
   const old='2000-01-01';
   window.qaFilm={id:1137888,title:'Человек с мешком',source:'tmdb',media_type:'movie',release_date:old,poster_path:'/p.jpg',imdb_id:'tt9000101'};
   window.qaSeries={id:247718,name:'Гангстерленд',original_name:'MobLand',source:'tmdb',media_type:'tv',first_air_date:old,poster_path:'/p.jpg',imdb_id:'tt9000102'};
   window.qaKey='lampa_view_episode_alerts_v1_'+L.Utils.hash(LampaView.watchHistory.profile() || 'local');
   L.Storage.set(qaKey,[['tv:247718',{season:3,count:3,caughtUp:123,pending:[[3,2],[3,3]]}]]);
   L.Api.main=(object,ok)=>ok([{title:'Сейчас смотрят',url:'fixture/audit',results:[qaFilm,qaSeries]}]);
   L.Activity.push({component:'main',url:'',title:'Главная',source:'tmdb',page:1});
   const hash=L.Utils.hash('31'+qaSeries.original_name);
   L.Timeline.update({hash,card:'tv_'+qaSeries.id,season:3,episode:1,percent:20,time:420,duration:2100});
   L.Timeline.read();
  });
  const selected=page.locator('.selectbox--open .selectbox-item'),caption=page.locator('.selectbox--open .selectbox__title');
  const series=page.locator('.activity--active .card').filter({hasText:'Гангстерленд'}).first();
  async function actions(poster){
   await poster.waitFor();
   await poster.evaluate(node=>Lampa.Utils.trigger(node,'hover:long'));
   await selected.first().waitFor();
   assert.equal(await caption.textContent(),'Действие');
   assert.equal(await page.getByText('Lampac',{exact:true}).count(),0);
   assert.equal(await selected.filter({hasText:'Закладки'}).count(),1);
  }
  async function select(label){
   await selected.filter({has:page.getByText(label,{exact:true})}).evaluate(node=>jQuery(node).trigger('hover:enter'));
  }
  const read=()=>page.evaluate(()=>[1,2,3].map(episode=>{
   const state=LampaView.online.reader(qaSeries)(3,episode);
   return [state.percent,state.time];
  }));
  await actions(series);
  await select('Убрать уведомление о серии');
  await select('3 серия · 3 сезон');
  assert.deepEqual(await page.evaluate(()=>Lampa.Storage.get(qaKey)[0][1].pending),[[3,2]]);
  await actions(series);
  await select('Убрать все текущие уведомления');
  assert.deepEqual(await page.evaluate(()=>Lampa.Storage.get(qaKey)[0][1].pending),[]);
  assert.equal(await page.evaluate(()=>LampaView.watchHistory.muted(qaSeries)),false);
  assert.deepEqual(await read(),[[20,420],[0,0],[0,0]]);
  await actions(series);
  assert.equal(await selected.filter({hasText:'Убрать уведомление о серии'}).count(),0);
  await select('Отключить уведомления о новых сериях');
  assert.equal(await page.evaluate(()=>LampaView.watchHistory.muted(qaSeries)),true);
  await actions(series);
  await select('Включить уведомления о новых сериях');
  assert.equal(await page.evaluate(()=>LampaView.watchHistory.muted(qaSeries)),false);
  assert.deepEqual(await read(),[[20,420],[0,0],[0,0]]);
  assert.deepEqual(fixture.errors,[]);
  console.log(engine,'mute, opt-in and preserved episode time');
 }finally{await fixture.context.close();}
}
(async()=>{
 for(const [name,engine,exe] of [['Chromium',chromium,process.env.CHROMIUM_EXECUTABLE],['WebKit',webkit,process.env.WEBKIT_EXECUTABLE]]){
  const browser=await engine.launch({headless:true,executablePath:exe});
  try{await exercise(browser,name);}finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
