const assert=require('node:assert/strict'),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright'),{setup}=require('../fixtures/native-browser.cjs'),response=require('../fixtures/discovery-response.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM_EXECUTABLE:process.env.WEBKIT_EXECUTABLE});try{for(const mode of ['desktop','tv','mobile','tablet']){
 const r=await setup(browser,{mode,viewport:mode==='tv'?{width:960,height:540}:mode==='mobile'?{width:390,height:844}:mode==='tablet'?{width:834,height:1194}:{width:1440,height:1000}}),{page}=r;try{
  const control=page.locator('.pt-head-catalogue[data-mode=filters]'),panel=page.getByRole('dialog',{name:'Фильтры'});
  const fieldFor=field=>panel.getByRole('button',{name:new RegExp('^'+field+':')});
  const apply=()=>panel.getByRole('button',{name:'Показать',exact:true}).click();
  const close=()=>panel.getByRole('button',{name:'Назад',exact:true}).click();
  const choose=title=>page.locator('.selectbox-item').filter({has:page.getByText(title,{exact:true})}).evaluate(node=>jQuery(node).trigger('hover:enter'));
  async function openFilter(field){
   await control.click();
   await fieldFor(field).click();
  }
  async function setFilter(field,choice){
   await openFilter(field);
   await choose(choice);
   await apply();
  }
  await page.evaluate(response=>{const L=Lampa;for(const name of ['Params','Layer','DeviceInput','Search'])L[name].init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();Navigator.follow('focus',e=>L.Controller.focus(e.elem));window.qaResponse=eval('('+response+')');window.qaRequests=[];window.qaPages=[];window.qaBrandRequests=[];L.Api.sources.tmdb.get=(url,p,ok)=>{if(/^(network|company)\//.test(url)){qaBrandRequests.push(url);setTimeout(()=>ok({logo_path:'/'+url.replace('/','-')+'.png'}),0);return;}qaRequests.push(url);qaPages.push(Number(p.page)||1);setTimeout(()=>ok(url.includes('_credits')?{cast:Array.from({length:url.includes('movie_credits')?67:3},(_,i)=>({id:i+1,title:'Проект '+i,name:'Проект '+i,popularity:100-i,poster_path:'/p.jpg'})),crew:[{id:1,title:'Дубликат'}]}:qaResponse(url,p.page)),0);};L.Activity.push({component:'category',url:'tv',source:'tmdb',title:'Сериалы',page:1});},response.toString());
  await page.waitForSelector('.activity--active .card');assert.equal(await control.count(),1);assert.equal(await page.locator('.activity--active .items-line').count(),0);
  const first=await page.evaluate(()=>{const c=Lampa.Activity.active().activity.component;return {count:c.items.length,requests:qaRequests.length,total:c.total_pages};});if(mode==='tv'||mode==='tablet'){
   // Lampa mounts the second page incrementally. Sample the completed grid.
   await page.waitForFunction(()=>Lampa.Activity.active().activity.component.items.length===40);
   assert.deepEqual(await page.evaluate(()=>[...new Set(qaPages)]),[1,2]);
   const ids=await page.evaluate(()=>Lampa.Activity.active().activity.component.items.map(item=>item.data.id));
   assert.deepEqual(ids,Array.from({length:40},(_,i)=>ids[0]+i),'Two complete ordered pages with no gaps or duplicates');
  }else assert.equal(first.count,20);if(mode==='desktop'){await page.waitForFunction(()=>qaPages.includes(2));assert.equal(await page.evaluate(()=>Lampa.Activity.active().activity.component.items.length),20,'Warm the next page without mounting it');}else if(mode==='mobile')assert.equal(await page.evaluate(()=>qaPages.includes(2)),false);
  await control.evaluate(node=>{Lampa.Controller.toggle('head');Lampa.Controller.collectionFocus(node,node.closest('.head__body'));});
  await page.keyboard.press('Enter');
  assert.equal(await panel.locator('.minimal-catalogue-filter-field').count(),5);
  await close();
  await setFilter('Жанр','Комедии');await page.waitForFunction(()=>Lampa.Activity.active().minimal_browse.genre==='35');await page.waitForSelector('.activity--active .card');
  const beforeYear=await page.evaluate(()=>qaRequests.length);
  await openFilter('Год');await choose('Один год');
  const dial=panel.getByRole('spinbutton');
  const current=Number(await dial.getAttribute('aria-valuenow'));
  const wheel=async(node,delta)=>{
   const initial=Number(await node.getAttribute('aria-valuenow'));
   await node.dispatchEvent('wheel',{deltaY:delta,bubbles:true,cancelable:true});
   assert.equal(Number(await node.getAttribute('aria-valuenow')),initial+Math.sign(delta));
  };
  if(mode==='desktop'){
   await wheel(dial,-120);await wheel(dial,120);
   const centered=await panel.locator('.minimal-year-wheel-step').evaluateAll(nodes=>nodes.map(node=>{
    const a=node.getBoundingClientRect(),b=node.querySelector('svg').getBoundingClientRect();
    return Math.max(Math.abs(a.x+a.width/2-b.x-b.width/2),Math.abs(a.y+a.height/2-b.y-b.height/2));
   }));
   assert.equal(centered.length,2);assert.ok(centered.every(v=>v<1));
  }
  await dial.focus();
  for(let year=current;year>2024;year--)await page.keyboard.press('ArrowDown');
  await panel.getByRole('button',{name:'Готово',exact:true}).click();
  await apply();
  await page.waitForFunction(()=>Lampa.Activity.active().minimal_browse.period==='2024-2024');
  await page.waitForFunction(at=>qaRequests.slice(at).some(url=>url.includes('2024-01-01')&&url.includes('2024-12-31')),beforeYear);
  await page.waitForSelector('.activity--active .card');
  await openFilter('Год');await choose('Диапазон');
  assert.equal(await panel.getByRole('spinbutton').count(),2);
  if(mode==='desktop'){await wheel(dial.nth(0),-100);await wheel(dial.nth(1),100);}
  await panel.getByRole('button',{name:'Отмена',exact:true}).click();
  await close();
  const box=await control.boundingBox();assert.ok(box.x>=0 && box.x+box.width<=page.viewportSize().width+1);
  if(mode==='desktop'){
   for(const width of [1440,1920,2560]){
    await page.setViewportSize({width,height:1000});
    await page.waitForTimeout(350);
    const row=await page.locator('.activity--active .mapping--grid').evaluate(grid=>{
     const cards=[...grid.querySelectorAll(':scope > .card')].map(n=>n.getBoundingClientRect());
     const first=cards.filter(r=>Math.abs(r.top-cards[0].top)<1),bounds=grid.getBoundingClientRect();
     return {count:first.length,slot:first[0].width,left:first[0].left-bounds.left,right:bounds.right-first.at(-1).right};
    });
    assert.ok(row.count>=4 && Math.abs(row.right-row.left)<2,'Complete posters fill the track symmetrically: '+JSON.stringify({width,row}));
   }
   for(const index of [0,1,2,4]){
    await openFilter(['Подборки','Жанр','Сортировка','','Страна'][index]);
    const labels=(await page.locator('.selectbox-item__title').allTextContents()).map(v=>v.trim());
    const ordered=labels.slice(1);
    assert.deepEqual(ordered,ordered.slice().sort((a,b)=>a.localeCompare(b,'ru',{sensitivity:'base'})));
    if(index===4){assert.equal(labels.filter(v=>v==='Россия').length,1);assert.ok(!labels.includes('СССР'));}
    await page.evaluate(()=>Lampa.Controller.back());
    await close();
   }
   assert.deepEqual(await page.evaluate(()=>qaBrandRequests),[]);
   for(const source of ['cub','tmdb','trakt']){
    await page.evaluate(source=>{
     Lampa.Activity.push({component:'category',url:'tv',source,minimal_browse:{country:'SU',sort:'rated'},title:'Россия'});
    },source);
    await page.waitForSelector('.activity--active .card');
    await control.click();assert.match(await fieldFor('Страна').textContent(),/Россия/);await close();
    const merged=await page.evaluate(()=>({
     countries:qaRequests.map(url=>new URLSearchParams(url.split('?')[1]).get('with_origin_country')).filter(Boolean),
     ids:Lampa.Activity.active().activity.component.items.map(item=>item.data.id)
    }));
    assert.ok(merged.countries.includes('RU') && merged.countries.includes('SU'),JSON.stringify({source,merged}));
    assert.equal(new Set(merged.ids).size,merged.ids.length);
    await page.evaluate(()=>Lampa.Activity.backward());
    await control.waitFor();
   }
   await page.setViewportSize({width:1440,height:1000});
  }
  await page.evaluate(()=>Lampa.Activity.push({component:'category',url:'tvshow',source:'cub',title:'ТВ-шоу'}));await page.waitForSelector('.activity--active .card');assert.equal(await control.count(),1);assert.equal(await page.locator('.activity--active .items-line').count(),0);
  assert.equal(await page.locator('.activity--active .minimal-catalogue-source').count(),0);
  await setFilter('Страна','Франция');await page.waitForFunction(()=>Lampa.Activity.active().minimal_browse.country==='FR');await page.waitForSelector('.activity--active .card');
  await setFilter('Подборки','Ток-шоу');
  await page.waitForSelector('.activity--active .card');
  await page.waitForFunction(()=>qaRequests.some(url=>url.includes('with_genres=10767') && url.includes('with_origin_country=FR')));
  const showQuery=new URLSearchParams((await page.evaluate(()=>qaRequests.findLast(url=>url.includes('with_genres=10767') && url.includes('with_origin_country=FR')))).split('?')[1]);
  assert.equal(showQuery.get('with_genres'),'10767');assert.equal(showQuery.get('with_origin_country'),'FR');
  await page.evaluate(()=>Lampa.Activity.backward());await control.waitFor();
  for(const type of ['actor','company']){
   await page.evaluate(type=>Lampa.Activity.push({component:type,id:690,source:'tmdb',title:'Проекты'}),type);await page.waitForSelector('.activity--active .card');assert.equal(await page.locator('.activity--active .minimal-project-tabs button[aria-pressed=true]').innerText(),'Фильмы');
   if(type==='actor'){const pages=await page.evaluate(async()=>{const c=Lampa.Activity.active().activity.component,ids=c.items.map(i=>i.data.id);for(let p=2;p<=4;p++){c.object.page=p;const json=await new Promise((ok,fail)=>c.emit('next',ok,fail));ids.push(...json.results.map(r=>r.id));}return ids;});assert.equal(pages.length,67);assert.equal(new Set(pages).size,67);}
   // Only click after the project header and its scroll container have settled.
   const tab=page.locator('.activity--active .minimal-project-tabs').getByRole('button',{name:'Сериалы',exact:true});
   await tab.evaluate(async node=>{
    const animations=[];
    for(let n=node;n;n=n.parentElement)for(const a of n.getAnimations())if(a.effect?.getTiming().iterations!==Infinity)animations.push(a.finished.catch(()=>{}));
    await Promise.all(animations);
   });
   await tab.click();await page.waitForFunction(()=>Lampa.Activity.active().minimal_project_type==='tv');await page.waitForSelector('.activity--active .card');assert.equal(await page.locator('.activity--active .minimal-project-tabs button[aria-pressed=true]').innerText(),'Сериалы');
   assert.ok(await page.evaluate(()=>Lampa.Activity.active().activity.component.items.every(i=>i.data.media_type==='tv')));
   await page.evaluate(()=>Lampa.Activity.backward());await control.waitFor();
  }
  await page.evaluate(()=>Lampa.Activity.push({component:'category_full',source:'tmdb',url:'discover/tv',networks:7,title:'Канал',minimal_studio:{name:'Канал',kind:'network',id:7}}));await page.waitForSelector('.activity--active .card');assert.equal(await page.locator('.activity--active .minimal-project-tabs button[aria-pressed=true]').innerText(),'Сериалы');assert.ok(await page.evaluate(()=>qaRequests.some(url=>url.includes('with_networks=7'))));
  assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': single grid, filters, archives, remote focus, full actor pagination and studio media tabs PASS');
 }finally{await r.context.close();}
}}finally{await browser.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
