const assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');
const fixture=path.join(__dirname,'../fixtures/lampa-runtime/current-menu');

(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   const r=await setup(browser,{mode:'mobile',viewport:{width:393,height:852},hasTouch:true},{
    app:path.join(fixture,'app.js.gz'),css:path.join(fixture,'app.css.gz'),
    beforePlugin:page=>page.evaluate(()=>{
     const L=Lampa;L.Params.init();L.Layer.init();L.Storage.set('lampa_view_hero',false);
     const films=Array.from({length:9},(_,i)=>({id:5000+i,title:'Фильм '+i,original_title:'Fixture '+i,media_type:'movie',source:'tmdb',poster_path:'/p.jpg'}));
     films.forEach(card=>{L.Favorite.add('history',card);L.Favorite.add('like',card);});
     L.Api.main=(o,ok)=>ok([{title:'Сейчас смотрят',url:'fixture',source:'tmdb',results:films}]);
     L.Account.Api.watchHistory=(p,ok)=>ok({results:films.map(card=>({...card,watch_history:{last:null,views:1,watched_at:Date.now()}})),page:1,total_pages:1});
    })
   });const {page}=r;
   try{
    for(const size of ['normal','bigger']){
    await page.evaluate(size=>{Lampa.Storage.set('interface_size',size);Lampa.Activity.push({component:'main',source:'tmdb',title:'Главная'});},size);
    await page.waitForFunction(()=>[...document.querySelectorAll('.activity--active .items-line.minimal-posters-sized')].filter(node=>node.querySelector('.card__view')).length>=2);
    const rows=await page.locator('.activity--active .items-line.minimal-posters-sized').evaluateAll(lines=>lines.map(line=>({title:line.querySelector('.items-line__title')?.textContent,poster:line.querySelector('.card__view')?.getBoundingClientRect().width})).filter(row=>row.poster));
    assert.ok(rows.some(row=>/История|Продолжить/i.test(row.title||'')),JSON.stringify(rows));
    assert.ok(rows.every(x=>Math.abs(x.poster-rows[0].poster)<=1),JSON.stringify(rows));
    await page.evaluate(()=>Lampa.Activity.push({component:'favorite',type:'book',title:'Избранное',page:1}));
    const bookmark=page.locator('.activity--active .card__view').first();await bookmark.waitFor();
    const favorite=await bookmark.evaluate(node=>node.getBoundingClientRect().width);
    await page.evaluate(()=>Lampa.Activity.push({component:'watch_history',title:'История просмотров',page:1}));
    const watched=page.locator('.activity--active .card__view').first();await watched.waitFor();
    const history=await watched.evaluate(node=>node.getBoundingClientRect().width);
    assert.ok(Math.abs(favorite-history)<=1 && Math.abs(favorite-rows[0].poster)<=1,JSON.stringify({favorite,history,rows}));
    console.log(engine.name()+' '+size+': '+JSON.stringify({rows,favorite,history}));assert.deepEqual(r.errors,[]);
    }
   }finally{await r.context.close();}
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
