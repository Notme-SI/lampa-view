const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE),{setup}=require('../fixtures/native-browser.cjs');
const fixture=path.join(__dirname,'../fixtures/lampa-runtime/current-menu');
const profiles=[
 {name:'desktop',mode:'desktop',viewport:{width:1440,height:900}},
 {name:'tv',mode:'tv',viewport:{width:1920,height:1080}},
 {name:'phone',mode:'mobile',viewport:{width:320,height:720},isMobile:true,hasTouch:true},
 {name:'legacy-phone',mode:'mobile',viewport:{width:393,height:852},isMobile:true,hasTouch:true,legacy:true}
];
(async()=>{for(const engine of [chromium,webkit].filter(e=>!process.env.QA_ENGINE||e.name()===process.env.QA_ENGINE)){
 const browser=await engine.launch({headless:true});try{for(const profile of profiles){
  const r=await setup(browser,profile,{...(profile.legacy?{}:{app:path.join(fixture,'app.js.gz'),css:path.join(fixture,'app.css.gz')}),beforePlugin:p=>p.evaluate(()=>{
   Lampa.Platform.init();Lampa.Params.init();Lampa.Layer.init();Lampa.Storage.set('animation',false);
   window.qaNativeLoading={start:Lampa.Loading.start,progress:Lampa.Loading.setProgress};
  })}),p=r.page;
  try{
   assert.ok(await p.evaluate(()=>Lampa.Loading.start===qaNativeLoading.start&&Lampa.Loading.setProgress===qaNativeLoading.progress),'The plugin leaves the native loader methods in place');
   for(const [theme,size] of [['minimal','small'],['glass','normal'],['minimal','bigger']]){
    await p.evaluate(({theme,size})=>{
     const L=Lampa;L.Storage.set('lampa_view_theme',theme);L.Storage.set('interface_size',size);window.qaCancelled=0;
     L.Loading.start(()=>{window.qaCancelled++;L.Loading.stop();},'Подключение…',{media:{card:{title:'Проверка загрузки',backdrop_path:'/scene.jpg'}}});
    },{theme,size});
    const status=p.locator('.media-loading--standalone .media-loading__status');
    assert.equal(await status.count(),1);
    assert.match(await status.innerText(),/Подключение/,'Native stage messages remain readable');
    await p.evaluate(()=>Lampa.Loading.setProgress(73.2,{active_peers:23,total_peers:529,seeders:15,speed:'188 Мбит/с',preloaded:36600000,preload_size:50000000,eta:1}));
    const b=await status.evaluate(n=>{
     const selectors=['status','row--extra','speed','speed-separator','percent','peers','peers-separator','buffer-separator','rows-separator','eta'];
     const properties=['display','order','borderRadius','rowGap','columnGap','fontVariantNumeric'];
     const presentation=()=>Object.fromEntries(selectors.flatMap(name=>{
      const element=name==='status'?n:n.querySelector('.media-loading__'+name);
      if(!element)return [];
      const css=getComputedStyle(element);
      const property=key=>/^\d+(?:\.\d+)?px$/.test(css[key])?Math.round(parseFloat(css[key])/parseFloat(css.fontSize)*100):css[key];
      return [[name,[...properties.map(property),getComputedStyle(element,'::before').content]]];
     }));
     const themed=presentation();
     document.body.classList.remove('lampa_view');
     let native;
     try{native=presentation();}finally{document.body.classList.add('lampa_view');}
     return {themed,native,text:n.innerText.replace(/\s+/g,' ').trim(),nativeIcon:n.querySelector('.media-loading__peers svg path')?.getAttribute('d'),decorator:n.querySelector('[data-pt-stats]')!==null,progress:n.closest('.media-loading').querySelector('.media-loading__mark-fill').style.width};
    });
    assert.deepEqual(b.themed,b.native,'Statistics use the native host presentation');
    assert.ok(b.text.includes('188 Мбит/с') && b.text.includes('73%') && b.text.includes('23 / 529'),JSON.stringify({profile:profile.name,theme,size,b}));
    assert.equal(b.decorator,false);
    if(!profile.legacy){
     assert.equal(b.nativeIcon,'M12 3v12m0 0 5-5m-5 5-5-5M5 19h14');
     assert.ok(b.text.includes('~1')&&b.text.includes('15')&&b.text.includes('34.9'),'Native ETA, seed count and buffer volume are visible');
    }
    assert.equal(b.progress,'73.2%','Native buffer progress is preserved');
    assert.equal(await p.locator('.pt-torrent-loading,.lv-playback-status').count(),0,'Only the native statistics are shown while preloading');
    if(process.env.LAMPA_QA_OUTPUT&&theme==='glass'&&!profile.legacy){fs.mkdirSync(process.env.LAMPA_QA_OUTPUT,{recursive:true});await p.screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+profile.name+'.png')});}
    await p.evaluate(()=>Lampa.Loading.setText('Открываем видео…'));assert.match(await status.innerText(),/Открываем видео/,'The native text channel still works');
    await p.evaluate(()=>Lampa.Controller.back());assert.equal(await p.evaluate(()=>qaCancelled),1);assert.equal(await p.locator('.media-loading--standalone').count(),0,'Back still cancels native preloading');
   }
   assert.deepEqual(r.errors,[]);console.log(engine.name()+' '+profile.name+': stock statistics, native messages/progress/cancel PASS');
  }finally{await r.context.close();}
 }}finally{await browser.close();}
}})().catch(e=>{console.error(e);process.exitCode=1;});
