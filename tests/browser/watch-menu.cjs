const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs'),{stage}=require('../fixtures/online-browser.cjs');
(async()=>{for(const engine of [chromium,webkit]){const browser=await engine.launch({headless:true});try{for(const mode of ['desktop','tv']){
 const r=await setup(browser,{viewport:mode==='tv'?{width:960,height:540}:{width:1280,height:800},deviceScaleFactor:mode==='tv'?2:1,mode}),{page}=r;
 try{
  await page.evaluate(()=>{Lampa.DeviceInput.init();Lampa.Controller.observe();Navigator.follow('focus',e=>Lampa.Controller.focus(e.elem));});
  await stage(page,true,2,true);await page.evaluate(()=>{window.qaPlayback=0;qaRoot.find('.online-prestige').each(function(i){const origin=jQuery(this),hash=Lampa.Utils.hash('1'+(i+1)+'Polish test');origin.find('.time-line').attr('data-hash',hash);origin.on('hover:enter.qaPlay',()=>qaPlayback++);qaComponent.contextMenu({html:origin,element:{mark(){throw Error('Provider must not fabricate elapsed runtime');},unmark(){},timeclear(){}},onClearAllMark(){},onClearAllTime(){}});});});
  async function open(){if(mode==='desktop')await page.locator('.nova-card').nth(1).click({button:'right'});else await page.evaluate(()=>jQuery('.nova-card').eq(1).trigger('hover:long'));await page.locator('.selectbox-item__title').getByText('Сезон и сериал',{exact:true}).waitFor();await page.waitForTimeout(240);}
  async function choose(title){await page.getByText(title,{exact:true}).click();await page.waitForTimeout(240);}
  await open();
  const labels=await page.locator('.selectbox-item__title').allTextContents();assert.ok(labels.includes('Отметить просмотренным'));assert.ok(!labels.includes('Отметить серии 1–2'));assert.ok(!labels.includes('Снять отметку «Просмотрено»'));
  const geometry=await page.locator('.selectbox-item').evaluateAll(items=>items.map(n=>({scroll:n.scrollWidth,width:n.clientWidth,inside:Array.from(n.children).every(c=>c.getBoundingClientRect().right<=n.getBoundingClientRect().right+1)})));assert.ok(geometry.every(g=>g.scroll<=g.width+1 && g.inside));
  await choose('Сезон и сериал');await choose('Отметить серии 1–2');await page.waitForFunction(()=>!Lampa.Select.opened());
  const marked=await page.evaluate(()=>({first:Lampa.Timeline.view(Lampa.Utils.hash('11Polish test')),second:Lampa.Timeline.view(Lampa.Utils.hash('12Polish test')),other:Lampa.Timeline.view(Lampa.Utils.hash('21Polish test')),played:qaPlayback}));assert.equal(marked.first.percent,100);assert.ok(marked.second.percent>0 && marked.second.percent<90);assert.equal(marked.second.time,1440);assert.equal(marked.other.percent,0);assert.equal(marked.played,0);
  await page.waitForTimeout(200);await open();await choose('Сезон и сериал');await choose('Сбросить прогресс сезона 1');await choose('Отмена');assert.equal(await page.evaluate(()=>Lampa.Timeline.view(Lampa.Utils.hash('12Polish test')).time),1440,'Cancel leaves progress intact');
  await page.evaluate(()=>Lampa.Controller.back());await choose('Плеер и ссылка');const native=await page.locator('.selectbox-item__title').allTextContents();assert.deepEqual(native,['Запустить плеер','Копировать ссылку на видео']);await page.evaluate(()=>Lampa.Controller.back());
  await page.evaluate(()=>{
   Lampa.Controller.back();
   window.qaSourceActions=0;
   qaRoot.find('.online-prestige').last().off('hover:long').on('hover:long',()=>setTimeout(()=>Lampa.Select.show({
    title:Lampa.Lang.translate('title_action'),items:[
     {title:Lampa.Lang.translate('time_reset'),timeclear:true},
     {title:'Копировать ссылку на видео',link:true},
     {title:'Подписаться на перевод',subscribe:true}
    ],onSelect:entry=>{if(entry.subscribe)qaSourceActions++;}
   }),40));
  });
  await open();await choose('Действия источника');await choose('Подписаться на перевод');
  assert.equal(await page.evaluate(()=>qaSourceActions),1);
  // Full completion must not flash the final episode before release facts arrive.
  await page.evaluate(()=>{qaRoot.remove();Lampa.TimeTable.get=()=>[];const get=Lampa.Api.sources.tmdb.get;Lampa.Api.sources.tmdb.get=function(path,p,ok,fail){if(path==='tv/494999'){window.qaKerryFinish=ok;return;}return get.apply(this,arguments);};for(let e=1;e<=8;e++)Lampa.Timeline.update({hash:Lampa.Utils.hash('1'+e+'Kerry'),percent:100,time:0,duration:0});const data={id:494999,name:'Кэрри',original_name:'Kerry',genre_ids:[18],first_air_date:'2026-01-01',source:'tmdb'},c=Lampa.Utils.createInstance(Lampa.Maker.get('Card',{}),data);c.create();const n=c.render(true);n.id='qa-kerry';n.classList.add('focus');document.body.appendChild(n);c.visible();jQuery(n).trigger('hover:focus');window.qaKerryBad=[];new MutationObserver(()=>{const slot=n.querySelector('.pt-card-watch');const label=slot && slot.querySelector('.pt-card-watch__current .pt-card-watch__label');if(label && getComputedStyle(slot).visibility==='visible' && /Серия 8/.test(label.textContent))qaKerryBad.push(label.textContent);}).observe(n,{childList:true,subtree:true,attributes:true});});
  await page.waitForFunction(()=>typeof qaKerryFinish==='function');assert.equal(await page.locator('#qa-kerry .pt-card-watch').isVisible(),false);
  await page.evaluate(()=>qaKerryFinish({id:494999,seasons:[{season_number:1,episode_count:8}],last_episode_to_air:{season_number:1,episode_number:8,air_date:'2020-01-01'},next_episode_to_air:null}));await page.getByText('Сезон 1 просмотрен',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>qaKerryBad),[]);
  assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+mode+': inclusive range, native menu, cancel and stable completed season passed');
 }finally{await r.context.close();}
 }}finally{await browser.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
