// Run with Playwright installed (or set PLAYWRIGHT_MODULE to its absolute path).
// PLAYWRIGHT_BROWSERS_PATH can point at an existing browser installation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');
const output=process.env.LAMPA_QA_OUTPUT;
if(output)fs.mkdirSync(output,{recursive:true});

async function verify(page,mobile){
 const data=await page.evaluate(()=>{
  const root=document.querySelector('.activity--active .minimal-torrent-view');
  const rect=n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,width:r.width};};
  const banner=root.querySelector('.minimal-torrent-banner'),head=root.querySelector('.explorer__files-head'),scroll=root.querySelector('.explorer__files-body>.scroll');
  const nav=document.querySelector('.navigation-bar');
  for(const label of root.querySelectorAll('.torrent-item .tc-group-label')){
   if(!label.querySelector('svg path')?.getBoundingClientRect().width || label.querySelector('svg').textContent || !label.textContent.trim())throw Error('Missing torrent label or icon');
  }
  const labelSizes=['dubbing','subtitles'].map(kind=>getComputedStyle(root.querySelector('.tc-tag-group--'+kind+' .tc-group-label')).fontSize);
  const tagSizes=['dubbing','subtitles'].map(kind=>getComputedStyle(root.querySelector('.tc-tag-group--'+kind+' .tc-tag')).fontSize);
  return {root:rect(root),banner:rect(banner),head:rect(head),scroll:rect(scroll),nav:nav&&rect(nav),first:rect(root.querySelector('.torrent-item')),labelSizes,tagSizes,scrollOwnsBanner:scroll.contains(banner),sidebarScroll:getComputedStyle(root.querySelector('.explorer__left>.scroll')).display,back:getComputedStyle(root.querySelector('.filter--back')).display,buttons:[...root.querySelectorAll('.filter--search,.filter--sort,.filter--filter')].map(rect),width:innerWidth,height:innerHeight};
 });
 assert.equal(data.sidebarScroll,'none');
 assert.equal(data.back,'none','redundant card return button is hidden');
 assert.equal(data.labelSizes[0],data.labelSizes[1],'dubbing and subtitle labels use the same scale');assert.equal(data.tagSizes[0],data.tagSizes[1],'language tags use the same scale');
 assert.ok(data.scroll.height>90,'release list has usable scrolling space');
 assert.ok(data.scroll.right<=data.width+1,'list fits the viewport');
 assert.ok(data.banner.bottom<=data.head.top+1 || !mobile,'mobile controls follow the banner');
 assert.ok(data.head.bottom<=data.height,'controls are visible');
 assert.ok(data.first.top<data.scroll.bottom,'first release is on screen');
 if(mobile){
  const leftGap=data.first.left-data.root.left,rightGap=data.root.right-data.first.right;
  assert.ok(Math.abs(leftGap-rightGap)<=1,'release list has equal horizontal gutters: '+JSON.stringify({leftGap,rightGap}));
  assert.equal(data.scrollOwnsBanner,true,'the mobile banner is in the release scroll');assert.ok(data.first.top>=data.head.bottom-1,'releases follow the controls');
  assert.ok(Math.abs(data.banner.width/data.banner.height-1.65)<.05,'banner uses the Online aspect ratio');
  assert.equal(data.buttons.length,3);
  assert.ok(data.banner.width>=data.width*.85,'banner uses the full mobile content width');
  for(const button of data.buttons){assert.ok(button.left>=-1 && button.right<=data.width+1,'every toolbar button fits');assert.ok(button.height>=43,'buttons remain large enough to tap');}
  assert.ok(Math.max(...data.buttons.map(b=>b.top))-Math.min(...data.buttons.map(b=>b.top))<2,'toolbar uses one row '+JSON.stringify(data.buttons));
  assert.ok(data.banner.top-data.head.bottom<40,'no empty viewport before the banner');
  assert.ok(data.scroll.bottom<=data.nav.top+1,'navigation does not cover the list: '+JSON.stringify(data)+'');
 }
 return data;
}

(async()=>{
 for(const [name,engine]of [['chromium',chromium],['webkit',webkit]]){
  if(process.env.LAMPA_QA_WEBKIT_IOS_ONLY && name!=='webkit')continue;
  const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM_EXECUTABLE:process.env.WEBKIT_EXECUTABLE});
  try{for(const mobile of process.env.LAMPA_QA_WEBKIT_IOS_ONLY?[true]:[true,false]){
   const r=await setup(browser,mobile?{viewport:{width:393,height:852},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',mode:'mobile'}:{viewport:{width:1440,height:900},mode:'desktop'});
   const {page}=r;
   await page.evaluate(mobile=>{
    const L=Lampa;L.DeviceInput.init();L.Controller.observe();if(mobile){const screen=L.Platform.screen;L.Platform.screen=type=>type==='mobile' || type!=='tv'&&screen(type);document.body.classList.add('true--mobile','touch-device','orientation--portrait');L.NavigationBar.init();}
    window.qaStarts=[];L.Torrent.start=row=>window.qaStarts.push(row.Title);
    L.Parser.get=(p,ok)=>setTimeout(()=>ok({Results:Array.from({length:40},(_,i)=>({Title:'Гангстерленд / MobLand (2025) WEB-DL [H.264/1080p] (сезон 1, серия '+(i+1)+' из 40) TVShows AC-3 E-AC-3 5.1 RUS/ENG',ffprobe:[{codec_type:'subtitle',tags:{language:'rus'}}],Tracker:'rutor',PublishDate:'2025-04-01',Size:4520453079,Seeders:435-i,Peers:109,MagnetUri:'magnet:?xt=urn:btih:'+String(i).padStart(40,'0')}))}),0);
    L.Activity.push({component:'torrents',season:1,movie:{id:99,title:'Гангстерленд',name:'Гангстерленд',original_name:'MobLand',number_of_seasons:1,seasons:[{season_number:1,episode_count:40}],source:'tmdb',first_air_date:'2025-01-01',genres:[],vote_average:8.1,minimal_rating_source:'TMDB',release_quality:'4K'},search:'MobLand',url:'',page:1});L.Layer.update();
   },mobile);
   await page.waitForTimeout(350);
   const unpinned=await verify(page,mobile);
   const row=page.locator('.activity--active .torrent-list .tc-item').first();
   const advanced=await page.evaluate(()=>document.body.classList.contains('advanced--animation'));
   await page.evaluate(()=>document.body.classList.add('advanced--animation'));
   const state=()=>row.evaluate(node=>{
    const css=getComputedStyle(node),r=node.getBoundingClientRect();
    return {x:r.x,width:r.width,animation:css.animationName,transform:css.transform,transition:css.transitionProperty};
   });
   const before=await state();
   if(!mobile)await row.hover();
   await row.evaluate(node=>node.classList.add('hover'));
   await page.waitForTimeout(80);
   const after=await state();
   assert.equal(after.animation,'none');assert.equal(after.transform,'none');assert.match(after.transition,/box-shadow/);
   assert.ok(Math.abs(after.x-before.x)<1 && Math.abs(after.width-before.width)<1);
   await row.evaluate(node=>node.classList.remove('hover'));
   await page.evaluate(value=>document.body.classList.toggle('advanced--animation',value),advanced);
   console.log(name,mobile?'mobile':'desktop',before,after);
   const banner=page.locator('.activity--active .minimal-torrent-banner');
   assert.match(await banner.locator('.minimal-torrent-banner__meta').textContent(),/2025/);assert.equal(await banner.locator('.pt-watch-season,.nova-hero__progress').count(),0);
   const info=page.locator('.activity--active .torrent-item .tc-info').first();
   if(mobile)await info.evaluate(button=>{
    const scroll=button.closest('.scroll'),box=scroll.getBoundingClientRect();
    const target=button.getBoundingClientRect();
    if(target.bottom>box.bottom)scroll.scrollTop+=target.bottom-box.bottom+12;
   });
   if(mobile){
    const point=await info.evaluate(button=>{
     const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,el=document.elementFromPoint(x,y);
     return {x,y,hit:el===button||button.contains(el),cover:el?.className};
    });
    assert.ok(point.hit,'The mobile details button receives a touch at its center: '+JSON.stringify(point));
    if(name==='webkit'){
     const visual=await info.evaluate(button=>{
      window.qaDetailsEvents=[];
      for(const type of ['pointerdown','pointerup','touchstart','touchend','click']){
       document.addEventListener(type,event=>{
        const contact=event.changedTouches?.[0] || event;
        qaDetailsEvents.push({type,details:event.target.closest('.tc-info')===button,target:event.target.className,trusted:event.isTrusted,x:contact.clientX,y:contact.clientY});
       },{capture:true,once:true});
      }
      return {width:visualViewport.width,scale:visualViewport.scale};
     });
     const ratio=page.viewportSize().width/visual.width;
     const sent={x:point.x*ratio,y:point.y*ratio};
     await page.touchscreen.tap(sent.x,sent.y);
     const events=await page.evaluate(()=>qaDetailsEvents);
     console.log('iPhone WebKit details',JSON.stringify({point,visual,ratio,sent,events}));
     assert.ok(events.some(event=>event.type==='pointerdown' && event.details && event.trusted));
     assert.ok(events.some(event=>event.type==='click' && event.details && event.trusted));
    }else await page.touchscreen.tap(point.x,point.y);
   }else await info.click({timeout:7500});
   await page.locator('.tc-full-details').waitFor({state:'visible',timeout:4500});
   assert.equal(await page.evaluate(()=>qaStarts.length),0,'Release details do not start playback');
   await page.evaluate(()=>Lampa.Controller.back());
   await page.locator('.tc-full-details').waitFor({state:'hidden'});
   if(mobile)await info.evaluate(button=>{button.closest('.scroll').scrollTop=0;});
   if(!mobile){
   await page.evaluate(()=>{Lampa.Storage.set('menu_always',true);Lampa.Layer.update();});
   await page.waitForTimeout(300);
   const pinned=await page.evaluate(()=>{
    const box=node=>node.getBoundingClientRect().toJSON();
    const root=document.querySelector('.activity--active .minimal-torrent-view');
    return {rail:box(document.querySelector('.wrap__left')),banner:box(root.querySelector('.minimal-torrent-banner')),
     list:box(root.querySelector('.explorer__files-body>.scroll')),buttons:[...root.querySelectorAll('.minimal-torrent-toolbar .simple-button')].filter(n=>n.offsetWidth).map(box),width:innerWidth};
   });
   assert.ok(pinned.banner.left>pinned.rail.right,JSON.stringify(pinned));
   if(mobile)assert.ok(pinned.banner.width<unpinned.banner.width);
   else assert.ok(Math.abs(pinned.banner.left-unpinned.banner.left)<=1 && Math.abs(pinned.banner.width-unpinned.banner.width)<=1);
   assert.ok(pinned.list.height>90 && pinned.list.left>pinned.rail.right && pinned.list.right<=pinned.width+1);
   assert.equal(pinned.buttons.length,3);
   assert.ok(pinned.buttons.every(button=>button.left>pinned.rail.right && button.right<=pinned.width+1));
   await page.evaluate(()=>{Lampa.Storage.set('menu_always',false);Lampa.Layer.update();});
   await page.waitForTimeout(300);
   }
   await verify(page,mobile);
   const sequence=await page.locator('.activity--active .torrent-item .tc-row').first().evaluate(row=>({classes:[...row.children].map(n=>n.className),inside:!!row.querySelector('.tc-head .tc-release-name'),head:row.querySelector('.tc-head').getBoundingClientRect().top,title:row.querySelector('.tc-release-name').getBoundingClientRect().top,technical:row.querySelector('.tc-technical-tags').getBoundingClientRect().top,languages:row.querySelector('.tc-language-tags').getBoundingClientRect().top}));
   assert.equal(sequence.classes[0],'tc-head');assert.ok(sequence.inside);assert.equal(sequence.classes[1],'tc-tags tc-language-tags');assert.ok(sequence.title>=sequence.head-1);assert.ok(sequence.technical>=sequence.languages);
   const ring=await page.locator('.activity--active .torrent-item').first().evaluate(item=>{item.classList.add('focus');const s=getComputedStyle(item);return {shadow:s.boxShadow,outline:s.outlineStyle,after:getComputedStyle(item,'::after').display};});
   assert.ok(ring.shadow.includes('inset'),'Torrent focus stays inside the release: '+JSON.stringify(ring));assert.equal(ring.outline,'solid');assert.equal(ring.after,'none');
   const marks=[];
   for(const moved of [false,true]){
    marks.push(await page.evaluate(moved=>{
     const item=document.querySelector('.activity--active .torrent-item');
     let mark=item.querySelector('.torrent-item__viewed');if(!mark){mark=document.createElement('div');mark.className='torrent-item__viewed';mark.innerHTML=Lampa.Template.get('icon_viewed',{},true);item.appendChild(mark);}
     if(moved)item.querySelector('.tc-head').appendChild(mark);
     const r=mark.getBoundingClientRect(),box=item.getBoundingClientRect(),size=item.querySelector('.tc-size').getBoundingClientRect();
     return {left:r.left-box.left,right:box.right-r.right,top:r.top-box.top,bottom:r.bottom-box.top,sizeGap:r.left-size.right};
    },moved));
   }
   for(const mark of marks){assert.ok(mark.left>0 && mark.right>0 && mark.top>0,'Viewed mark must remain inside the release');assert.ok(mark.sizeGap>=0,'Viewed mark must not overlap the file size');}
   assert.deepEqual(marks[0],marks[1],'Moving the native mark during an update cannot change its position');
   if(output)await page.screenshot({path:path.join(output,name+(mobile?'-phone':'-desktop')+'-top.png')});
   await page.locator('.activity--active .torrent-item').first()[mobile?'tap':'click']();
   await page.waitForTimeout(100);
   assert.equal(await page.evaluate(()=>qaStarts.length),1,'release tap starts its selection');
   // Scroll far enough to trigger native onEnd pagination and reach later releases.
   for(let step=0;step<4;step++){
    await page.evaluate(mobile=>{const scroll=document.querySelector('.activity--active .explorer__files-body>.scroll');if(mobile){scroll.scrollTop=scroll.scrollHeight;scroll.dispatchEvent(new Event('scroll'));}else scroll.Scroll.wheel(10000);},mobile);await page.waitForTimeout(400);
   }
   const last=page.locator('.activity--active .torrent-item').last();
   assert.ok(await page.locator('.activity--active .torrent-item').count()>20,'scroll loads further releases: '+JSON.stringify(await page.evaluate(()=>{const s=document.querySelector('.activity--active .explorer__files-body>.scroll');return {rows:s.querySelectorAll('.torrent-item').length,scrollTop:s.scrollTop,scrollHeight:s.scrollHeight,offsetHeight:s.offsetHeight,params:s.Scroll.params(),viewport:s.Scroll.vieport(),end:s.Scroll.isEnd(),overflow:getComputedStyle(s).overflow};})));
   await last[mobile?'tap':'click']();await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>qaStarts.length),2,'later releases remain clickable');
   if(output)await page.screenshot({path:path.join(output,name+(mobile?'-phone':'-desktop')+'.png')});
   if(mobile){
    await page.setViewportSize({width:320,height:640});await page.evaluate(()=>{Lampa.Layer.update();document.querySelector('.activity--active .explorer__files-body>.scroll').scrollTop=0;});await page.waitForTimeout(150);await verify(page,true);
    await page.setViewportSize({width:740,height:393});
    await page.evaluate(()=>{document.body.classList.remove('orientation--portrait');document.body.classList.add('orientation--landscape');Lampa.Layer.update();});await page.waitForTimeout(150);
    // The left-hand navigation in landscape reduces width, rather than height.
    const landscape=await page.evaluate(()=>{const root=document.querySelector('.activity--active .minimal-torrent-view'),r=root.getBoundingClientRect(),s=root.querySelector('.explorer__files-body>.scroll').getBoundingClientRect(),item=root.querySelector('.torrent-item').getBoundingClientRect();return {bottom:s.bottom,height:innerHeight,size:s.height,leftGap:item.left-r.left,rightGap:r.right-item.right};});
    assert.ok(landscape.size>70 && landscape.bottom<=landscape.height+1,'landscape list fits');
    assert.ok(Math.abs(landscape.leftGap-landscape.rightGap)<=1,'landscape release cards remain centered inside the available area');
    await page.setViewportSize({width:393,height:852});await page.evaluate(()=>{document.body.classList.remove('orientation--landscape');document.body.classList.add('orientation--portrait');Lampa.Layer.update();});await page.waitForTimeout(150);
    // Return to the top before checking the first release again.
    await page.evaluate(()=>{document.querySelector('.activity--active .explorer__files-body>.scroll').scrollTop=0;});
    await verify(page,true);
   }
   assert.deepEqual(r.errors,[]);await r.context.close();console.log(name+' '+(mobile?'phone':'desktop')+': layout, selection and pagination passed');
  }}finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
