const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const {setup}=require('../fixtures/native-browser.cjs');

async function run(browser,engine){
 const stored=await exercise(browser,engine);
 const reopened=await setup(browser,{mode:'desktop',viewport:{width:1440,height:840}},{beforePlugin:page=>page.evaluate(stored=>Lampa.Storage.set(stored.file,stored.records),stored)});
 try{
  const time=await reopened.page.evaluate(card=>LampaView.online.reader(card)(3,1),stored.card);
  assert.equal(time.percent,20);assert.equal(time.time,420);
 }finally{await reopened.context.close();}
}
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
   const old='2000-01-01',future='2099-01-01';
   window.qaFilm={id:1137888,title:'Человек с мешком',source:'tmdb',media_type:'movie',release_date:old,poster_path:'/p.jpg',imdb_id:'tt9000101'};
   window.qaSeries={id:247718,name:'Гангстерленд',original_name:'MobLand',source:'tmdb',media_type:'tv',first_air_date:old,poster_path:'/p.jpg',imdb_id:'tt9000102'};
   const series={...qaSeries,seasons:[{season_number:3,episode_count:3,air_date:old},{season_number:4,episode_count:1,air_date:future}],last_episode_to_air:{season_number:3,episode_number:2,air_date:old}};
   L.Api.sources.tmdb.get=(path,p,ok)=>setTimeout(()=>ok(path.endsWith('/season/3')?{season_number:3,episodes:[1,2,3].map(episode_number=>({season_number:3,episode_number,air_date:episode_number===3?future:old}))}:series),20);
   L.Api.main=(object,ok)=>ok([{title:'Сейчас смотрят',url:'fixture/audit',results:[qaFilm,qaSeries]}]);
   window.qaLaunches=[];
   L.Manifest.plugins.push({type:'video',name:'Lampac',description:'Плагин для просмотра онлайн сериалов и фильмов',onContextMenu(){return {};},onContextLauch(card){qaLaunches.push(card.id);L.Controller.toggle('content');}});
   L.Activity.push({component:'main',url:'',title:'Главная',source:'tmdb',page:1});
   const hash=L.Utils.hash('31'+qaSeries.original_name);
   L.Timeline.update({hash,card:'tv_'+qaSeries.id,season:3,episode:1,percent:20,time:420,duration:2100});
   L.Timeline.read();
  });
  const selected=page.locator('.selectbox--open .selectbox-item'),caption=page.locator('.selectbox--open .selectbox__title');
  const movie=page.locator('.activity--active .card').filter({hasText:'Человек с мешком'}).first();
  const series=page.locator('.activity--active .card').filter({hasText:'Гангстерленд'}).first();
  async function actions(poster){
   await poster.waitFor();
   if(engine==='chromium')await poster.click({button:'right'});
   else await poster.evaluate(node=>Lampa.Utils.trigger(node,'hover:long'));
   await selected.first().waitFor();
   assert.equal(await caption.textContent(),'Действие');
   assert.equal(await page.getByText('Lampac',{exact:true}).count(),0);
   assert.equal(await selected.filter({hasText:'Закладки'}).count(),1);
   assert.ok((await selected.locator('.selectbox-item__title').allTextContents()).includes('Онлайн'));
  }
  async function select(label){
   await selected.filter({has:page.getByText(label,{exact:true})}).evaluate(node=>jQuery(node).trigger('hover:enter'));
  }
  await actions(movie);
  await select('Онлайн');
  assert.deepEqual(await page.evaluate(()=>qaLaunches),[1137888]);
  await actions(movie);
  await select('Отметить фильм просмотренным');
  assert.equal(await page.evaluate(()=>LampaView.online.reader(qaFilm)(0,0).percent),100);
  await actions(movie);
  await select('Снять отметку о просмотре фильма');
  assert.equal(await page.evaluate(()=>LampaView.online.reader(qaFilm)(0,0).percent),0);

  const read=()=>page.evaluate(()=>[1,2,3].map(episode=>{
   const state=LampaView.online.reader(qaSeries)(3,episode);
   return [state.percent,state.time];
  }));
  async function chooseSeason(){
   await actions(series);
   await select('Отметить сезон просмотренным…');
   await selected.getByText('Сезон 3',{exact:true}).waitFor();
   assert.equal(await selected.getByText('Сезон 4',{exact:true}).count(),0);
  }
  await chooseSeason();
  await page.evaluate(()=>Lampa.Select.close());
  assert.deepEqual(await read(),[[20,420],[0,0],[0,0]]);
  await chooseSeason();
  await select('Сезон 3');
  await page.waitForFunction(()=>LampaView.online.reader(qaSeries)(3,2).percent===100);
  assert.deepEqual(await read(),[[100,420],[100,0],[0,0]]);
  await chooseSeason();
  await select('Сезон 3');
  await page.waitForFunction(()=>LampaView.online.reader(qaSeries)(3,2).percent===0);
  assert.deepEqual(await read(),[[20,420],[0,0],[0,0]]);
  await page.evaluate(()=>Lampa.Select.show({title:'Другое меню',items:[{title:'Lampac',onSelect(){}}]}));
  assert.equal(await selected.getByText('Lampac',{exact:true}).count(),1);
  assert.deepEqual(fixture.errors,[]);
  console.log(engine,'native poster action, Online launcher, bookmarks, movie mark, season cancel and undo, released episodes, original timecode');
  return await page.evaluate(()=>{const file=Lampa.Timeline.filename();return {file,records:Lampa.Storage.get(file,{}),card:qaSeries};});
 }finally{await fixture.context.close();}
}
(async()=>{
 for(const [name,engine,exe] of [['Chromium',chromium,process.env.CHROMIUM_EXECUTABLE],['WebKit',webkit,process.env.WEBKIT_EXECUTABLE]]){
  const browser=await engine.launch({headless:true,executablePath:exe});
  try{await run(browser,name);}finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
