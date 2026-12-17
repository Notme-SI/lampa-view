const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');

const fixtures=process.env.QA_CAST_FIXTURE?require(process.env.QA_CAST_FIXTURE):[{
 movie:{id:9001,name:'Тест длинного ряда',original_name:'Long cast',first_air_date:'2025-01-01',number_of_seasons:1,media_type:'tv',backdrop_path:'/cast-test.jpg'},
 persons:{crew:[],cast:Array.from({length:20},(_,index)=>({id:90001+index,name:`Актёр с длинной подписью ${index+1}`,character:`Роль ${index+1}`,profile_path:'/cast-test.jpg'}))},
}];
const sizes=[{width:960,height:540},{width:1280,height:720},{width:1920,height:1080}];
const rail='.activity--active .minimal-cast-native';

async function setupTV(browser,viewport){
 return setup(browser,{mode:'tv',viewport,userAgent:'Mozilla/5.0 (Linux; Android 12; Google TV) AppleWebKit/537.36 Chrome/157.0.0.0 Safari/537.36'},{
  plugin:process.env.QA_PLUGIN,
  beforePlugin:page=>page.evaluate(fixtures=>{
   const L=Lampa,screen=L.Platform.screen;
   L.Platform.screen=type=>type==='tv' || type!=='mobile' && screen(type);
   L.Params.init();L.Layer.init();L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
   Navigator.follow('focus',event=>L.Controller.focus(event.elem));
   document.querySelector('.wrap').classList.add('layer--height','layer--width');
   document.querySelector('.wrap__content').classList.add('layer--height');L.Layer.update();
   L.Storage.set('animation',true);L.Storage.set('lampa_view_artwork_tint_dark','0');
   window.castFixtures=fixtures;
   L.Api.main=(params,ok)=>ok([{title:'Сейчас смотрят',url:'qa',results:fixtures.map(({movie})=>({...movie,source:'tmdb'}))}]);
   L.Api.full=(params,ok)=>{
    const data=structuredClone(fixtures.find(({movie})=>movie.id===Number(params.id)));
    const movie={production_countries:[],production_companies:[],spoken_languages:[],genres:[],...data.movie,source:'tmdb',media_type:'tv',minimal_detail_ready:true};
    movie.overview=(movie.overview || 'Описание для проверки навигации. ').repeat(14);
    ok({movie,persons:data.persons,discuss:{result:[]},images:{logos:[]},videos:{results:[]},simular:{results:[]},recomend:{results:[]}});
   };
   L.Api.sources.tmdb.get=(path,params,ok)=>ok({images:{logos:[]},results:[],page:1,total_pages:1});
   window.castRow=()=>L.Activity.active().activity.component.items.find(item=>item.render(true)?.matches?.('.minimal-cast-native'));
   window.repeatedArrows=0;
   document.addEventListener('keydown',event=>{if(event.repeat && /^Arrow/.test(event.key))window.repeatedArrows++;},true);
  },fixtures),
 });
}

function read(page){return page.evaluate(rail=>{
 const root=document.querySelector(rail),view=root?.querySelector('.scroll--horizontal'),item=root?.querySelector('.full-person.focus'),row=window.castRow();
 const bounds=node=>{const r=node?.getBoundingClientRect();return r&&[r.left,r.right];};
 const label=item?.querySelector('.full-person__name');
 return {index:row?.active,total:row?.data?.results?.length,mounted:row?.items?.length,view:row?.view,controller:Lampa.Controller.enabled()?.name,nativeTV:row?.tv,
  visibleIndex:item?Array.from(root.querySelectorAll('.full-person')).indexOf(item):-1,name:label?.textContent,
  row:bounds(view),box:bounds(item),label:bounds(label),focus:item&&getComputedStyle(item).boxShadow,offset:row?.scroll?.vieport().position};
 },rail);}

async function settle(page){
 await page.waitForFunction(()=>!document.body.classList.contains('pt-tv-busy'));
 await page.waitForTimeout(150);
 return read(page);
}

async function hold(page,key,wanted,count){
 for(let i=0;i<count;i++){
  await page.keyboard.down(key);
  // Keep the key down while emitting repeats at the host keypad's rate.
  await page.waitForTimeout(110);
  if((await read(page)).index===wanted)break;
 }
 await page.keyboard.up(key);
}

function ensureEdge(state,wanted){
 assert.equal(state.nativeTV,true);
 assert.equal(state.index,wanted,JSON.stringify(state));
 assert.equal(state.visibleIndex,wanted,JSON.stringify(state));
 assert.ok(state.name && state.focus!=='none',JSON.stringify(state));
 for(const rect of [state.box,state.label]){
  assert.ok(rect[0]>=state.row[0]-.2 && rect[1]<=state.row[1]+.2,JSON.stringify(state));
 }
}

async function enter(page,id){
 await page.evaluate(id=>{
  const {movie}=castFixtures.find(({movie})=>movie.id===id);
  Lampa.Activity.push({component:'full',source:'tmdb',method:'tv',id,card:{...movie,source:'tmdb'}});
 },id);
 await page.locator(rail).waitFor({state:'attached'});
 await page.locator('.activity--active .minimal-overview-action.selector').waitFor({state:'attached'});
 await page.evaluate(()=>{
  const node=document.querySelector('.activity--active .minimal-overview-action');
  Lampa.Controller.toggle('full_start');
  Lampa.Controller.collectionFocus(node,node.closest('.minimal-detail-header'));
 });
 await page.waitForTimeout(125);
 await page.keyboard.press('ArrowDown');
 await page.locator(rail+' .full-person.focus').waitFor({state:'attached'});
}

async function run(browser,engine,viewport){
 const {page,context,errors}=await setupTV(browser,viewport);
 page.setDefaultTimeout(7500);
 try{
  await page.evaluate(()=>Lampa.Activity.push({component:'main',source:'tmdb'}));
  await page.locator('.activity--active .card').first().waitFor({state:'attached'});
  for(const {movie} of fixtures){
   const evidence={engine,viewport,title:movie.name};
   try{
    await enter(page,movie.id);
    let first=evidence.first=await settle(page);
    if(process.env.QA_COLLECT && first.index>0){
     for(let i=0;i<first.index;i++)await page.keyboard.press('ArrowLeft');
     first=evidence.normalizedFirst=await settle(page);
    }
    assert.ok(first.total>12 && first.mounted<first.total,JSON.stringify(first));
    ensureEdge(first,0);
    for(let i=1;i<first.total;i++){
     await page.keyboard.press('ArrowRight');
     const next=await read(page);
     assert.equal(next.index,i,JSON.stringify(next));
     assert.equal(next.visibleIndex,i,JSON.stringify(next));
    }
    ensureEdge(evidence.rapidLast=await settle(page),first.total-1);
    await hold(page,'ArrowLeft',0,first.total+3);
    ensureEdge(evidence.heldFirst=await settle(page),0);
    assert.ok(await page.evaluate(()=>repeatedArrows)>0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>Lampa.Activity.active()?.component==='main');
    await enter(page,movie.id);
    ensureEdge(evidence.reopened=await settle(page),0);
    await hold(page,'ArrowRight',first.total-1,first.total+3);
    ensureEdge(evidence.heldLast=await settle(page),first.total-1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>Lampa.Activity.active()?.component==='main');
    console.log(JSON.stringify(evidence));
   }catch(error){
    evidence.failure=error.message;evidence.last=await read(page).catch(()=>null);console.log(JSON.stringify(evidence));
    if(!process.env.QA_COLLECT)throw error;
    await page.evaluate(()=>{if(Lampa.Activity.active()?.component==='full')Lampa.Activity.backward();});
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}

(async()=>{
 for(const engine of [chromium,webkit]){
  if(process.env.QA_ENGINE && process.env.QA_ENGINE!==engine.name())continue;
  const browser=await engine.launch();
  try{for(const viewport of sizes){if(!process.env.QA_WIDTH || Number(process.env.QA_WIDTH)===viewport.width)await run(browser,engine.name(),viewport);}}
  finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
