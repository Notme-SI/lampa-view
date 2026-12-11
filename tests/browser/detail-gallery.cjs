const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs');
const {shardFor}=require('../../src/frame-catalogue.cjs');
const {normalize}=require('../../tools/update-frame-catalogue.cjs');
const artwork=route=>{
 const image=new URL(route.request().url()).pathname.split('/').at(-1);
 const number=Number(image.match(/\d+/)?.[0] || 0),seed=(image.startsWith('early-scene')?31:1)+number;
 const color=`hsl(${seed*137.5%360} 75% ${35+seed%5*10}%)`;
 const width=image.startsWith('qa-frame')?800:1920,height=width===800?450:1080;
 return route.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},
  body:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="${color}"/><rect x="${seed%7*230}" y="${seed%3*330}" width="310" height="275" fill="white"/></svg>`});
};

async function open(page,movie){
 await page.evaluate(movie=>{
  const L=Lampa;
  L.Layer.init();L.DeviceInput.init();L.Controller.observe();L.Keypad.init();L.Keypad.enable();
  Navigator.follow('focus',event=>L.Controller.focus(event.elem));
  window.frameRequests=[];
  const image=L.TMDB.image;
  L.TMDB.image=(path,options)=>{frameRequests.push(path);return image(path,options);};
  L.Api.sources.tmdb.get=(path,params,done)=>{
   frameRequests.push(path);
   if(path==='tv/91/season/2/episode/1')return setTimeout(()=>done({season_number:2,episode_number:1,runtime:35}),100);
   if(path==='tv/91/season/1')return done({episodes:[
    {season_number:1,episode_number:1,air_date:'2024-01-01',still_path:'/early-episode-cover.jpg'},
    {season_number:1,episode_number:2,air_date:'2099-01-01'}
   ]});
   if(!path.endsWith('/images?include_image_language=null'))return done({stills:[]});
   if(path.includes('/season/1/episode/1/'))return done({stills:[{file_path:'/early-episode-cover.jpg'},
    ...Array.from({length:12},(_,i)=>({file_path:'/early-scene-'+i+'.jpg',width:1920}))]});
   if(!path.includes('/episode/1/'))return done({stills:[]});
   done({stills:[{file_path:'/episode-cover.jpg'},{file_path:'/art0.jpg'},
    ...Array.from({length:9},(_,i)=>({file_path:'/episode-still'+(i+1)+'.jpg',width:1920}))]});
  };
  const artwork=Array.from({length:movie?25:6},(_,i)=>({file_path:'/art'+i+'.jpg',width:1280,aspect_ratio:16/9}));
  const card={id:91,source:'tmdb',backdrop_path:'/art0.jpg',overview:'Описание для проверки карточки.',production_countries:[],production_companies:[],spoken_languages:[],genres:[],
   ...(movie?{title:'Новый Человек-паук: Высокое напряжение',original_title:'Gallery Film',release_date:'2025-01-01'}:
    {name:'Проверка сериала',first_air_date:'2024-01-01',seasons:[{season_number:1,air_date:'2024-01-01'},{season_number:2,air_date:'2025-01-01'}]})};
  window.detailFixture={movie:card,persons:{cast:[],crew:[]},images:{backdrops:artwork},videos:{results:[]},
   reactions:{result:[{type:'fire',counter:12},{type:'nice',counter:8}]},
   ...(movie?{collection:{results:[card,{id:92,title:'Фильм 2',release_date:'2025-02-01'},
    {id:96,title:'Продолжение',release_date:'2099-01-01'}]}}:
    {episodes:{name:'Суперсезон',episodes:[
     ...Array.from({length:5},(_,i)=>({season_number:2,episode_number:i+1,air_date:'2025-01-01',still_path:i===0?'/episode-cover.jpg':null})),
     {season_number:2,episode_number:6,air_date:'2099-11-13'}]}})};
  L.Activity.push({component:'full',source:'tmdb',id:card.id,method:movie?'movie':'tv',card});
 },movie);
 const row=page.locator('.activity--active .minimal-detail-screenshots');
 await row.waitFor();
 if(await page.locator('body.pt-desktop').count()){
  const gap=await page.evaluate(()=>{
   const columns=document.querySelector('.minimal-detail-columns'),frames=columns.querySelector('.minimal-detail-screenshots').getBoundingClientRect();
   const upper=[...columns.children].filter(node=>!node.matches('.minimal-detail-screenshots')&&node.getClientRects().length).map(node=>node.getBoundingClientRect().bottom);
   const panel=columns.getBoundingClientRect();
   return {distance:frames.top-Math.max(...upper),left:frames.left-panel.left,right:frames.right-panel.right};
  });
  assert.ok(gap.distance>=0&&Math.abs(gap.left)<1&&Math.abs(gap.right)<1,JSON.stringify(gap));
 }
 assert.equal(await row.locator('[data-minimal-screenshot]').count(),15);
 assert.equal(await row.locator('.items-line__title').textContent(),movie?'Кадры из фильма':'Кадры из сериала');
 assert.ok(await row.locator('.full-episode:not([hidden])').count()<=15);
 if(movie){
  await page.getByRole('button',{name:'Связанные'}).waitFor();
  assert.equal(await page.getByText('Коллекция',{exact:true}).count(),0);
 }else{
  assert.equal(await page.getByText('Суперсезон',{exact:true}).count(),0);
  const nextEpisode=page.locator('time.minimal-detail-next-episode');
  assert.equal(await nextEpisode.getAttribute('datetime'),'2099-11-13');
  const dateLabel=await page.evaluate(()=>new Intl.DateTimeFormat('ru',{day:'numeric',month:'long',year:'numeric'}).format(new Date(2099,10,13)));
  assert.equal(await nextEpisode.textContent(),dateLabel);
  const due=await page.locator('.minimal-episode-schedule__meta .minimal-episode-schedule__due').textContent();
  assert.equal(await page.locator('.minimal-episode-schedule__meta').textContent(),'Сезон 2 · Серия 6 · '+dateLabel+' · '+due);
  const requests=await page.evaluate(()=>frameRequests);
  assert.ok(requests.includes('tv/91/season/1/episode/1/images?include_image_language=null'));
  assert.ok(requests.includes('tv/91/season/2/episode/1/images?include_image_language=null'));
  assert.ok(!requests.some(path=>path.includes('/season/2/episode/6/') || path.includes('/season/1/episode/2/')));
 }
 return row;
}

(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   for(const mode of ['desktop','tv','mobile']){
    const mobile=mode==='mobile',tv=mode==='tv';
    const viewport=mobile?{width:390,height:844}:tv?{width:960,height:540}:{width:1280,height:800};
    const {page,context,errors}=await setup(browser,{mode,viewport,hasTouch:mobile},{beforePlugin:page=>page.evaluate(mobile=>{
     if(mobile)Lampa.Storage.set('is_true_mobile',true);
     Lampa.Storage.set('card_interfice_reactions',true);
     Lampa.Api.full=(p,done)=>done(window.detailFixture);
     Lampa.Api.sources.cub.reactionsAdd=(vote,done)=>{window.reactionVote=vote;done({});};
     Lampa.TMDB.image=path=>'https://frames.example'+path;
    },mobile)});
    try{
     await page.route('https://notme-si.github.io/lampa-view/frames/v1/*.json',route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1);
      const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../../docs/frames/v1',name),'utf8'));
      const fixture=normalize({media:'movie',tmdb:91,title:'Gallery Film',year:2025,source:'test',priority:1,origin:'https://frames.example/',
       frames:Array.from({length:25},(_,i)=>({url:'https://film-grab.com/wp-content/uploads/photo-gallery/real-frame-'+i+'.jpg'}))});
      const archive=normalize({media:'movie',title:'QA Archive Film',year:2025,source:'bluscreens',priority:40,origin:'https://www.bluscreens.net/',
       frames:[...Array.from({length:14},(_,i)=>({url:'https://www.bluscreens.net/uploads/qa-frame-'+i+'.jpg'})),
        {url:'https://www.bluscreens.net/uploads/qa-frame-0-copy.jpg'}]});
      for(const entry of [fixture,archive])for(const key of entry.keys)if(shardFor(key)+'.json'===name){data.entries[key]=[entry.id];data.records[entry.id]=entry;}
      return route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
     });
     await page.route('https://film-grab.com/wp-content/uploads/photo-gallery/**',artwork);
     let delayedImage,selectedPaths;
     await page.route('https://frames.example/**',artwork);
     await page.route(/\/img\/reactions\/\w+\.svg$/,artwork);
     const row=await open(page,mobile);
     const watchButton=page.locator('.activity--active .button--play');
     const watchStatus=page.locator('.activity--active .minimal-detail-watch-status');
     const buttons=page.locator('.activity--active .minimal-detail-identity .full-start-new__buttons');
     const actionRows=()=>buttons.evaluate(grid=>{
      const top=grid.getBoundingClientRect().top;
      return [...grid.children].filter(node=>node.getClientRects().length).map(node=>Math.round(node.getBoundingClientRect().top-top));
     });
     await buttons.locator('.button--alc-torrent').waitFor();
     const layout=await actionRows();
     const counts=page.locator('.activity--active .full-start-new__reactions');
     const fire=counts.locator('.reaction--fire');
     assert.equal(await fire.locator('img').getAttribute('alt'),await page.evaluate(()=>Lampa.Lang.translate('reactions_fire')));
     const badgeStyle=()=>fire.evaluate(node=>{
      const css=getComputedStyle(node);
      return {outline:css.outlineStyle,border:css.borderColor,background:css.background,shadow:css.boxShadow,cursor:css.cursor};
     });
     assert.equal(await counts.locator('.selector,[tabindex],[role="button"]').count(),0);
     assert.equal(await fire.evaluate(node=>{node.focus();return document.activeElement===node;}),false);
     if(!tv && !mobile){
      const plain=await badgeStyle();await fire.hover();
      assert.deepEqual(await badgeStyle(),plain);assert.equal(plain.outline,'none');assert.equal(plain.cursor,'default');
     }
     if(!mobile){
      const action=page.locator('.activity--active .button--reaction'),more=buttons.locator('.button--options');
      assert.equal(await action.isVisible(),true);
      await action.evaluate(node=>node.closest('.full-start-new').querySelector('.buttons--container').appendChild(node));
      await more.evaluate(node=>Lampa.Controller.focus(node));
      await page.keyboard.press('Enter');
      const reactionEntry=page.locator('.selectbox--open .selectbox-item').filter({hasText:'Реакции'});
      await reactionEntry.waitFor();
      await reactionEntry.evaluate(node=>Lampa.Controller.focus(node));
      await page.keyboard.press('Enter');
      const choices=page.locator('.selectbox--open .selectbox-item');
      await choices.filter({hasText:'Неплохо'}).waitFor();
      await page.keyboard.press('ArrowDown');
      assert.match(await choices.filter({has:page.locator('.selectbox-item__title')}).evaluateAll(nodes=>nodes.find(n=>n.classList.contains('focus'))?.textContent.trim() || ''),/Неплохо/);
      if(process.env.LAMPA_QA_OUTPUT)await page.locator('.selectbox--open').screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+mode+'-reaction-menu.png')});
      await page.keyboard.press('Enter');
      await counts.locator('.reaction--nice.reaction--voted').waitFor();
      assert.equal(await counts.locator('.reaction--nice img').getAttribute('alt'),'Неплохо');
      assert.equal(await counts.locator('.reaction--nice .reaction__count').textContent(),'9');
      assert.deepEqual(await page.evaluate(()=>reactionVote),{method:'tv',id:91,type:'nice'});
      await action.evaluate(node=>node.closest('.full-start-new').querySelector('.full-start-new__buttons').insertBefore(node,node.closest('.full-start-new').querySelector('.button--subscribe')));
      if(process.env.LAMPA_QA_OUTPUT)await counts.screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+mode+'-reaction-counts.png')});
     }
     assert.equal(await watchStatus.isVisible(),false);
     if(!mobile){
      await page.evaluate(()=>{
       const card=detailFixture.movie;
       Lampa.Timeline.update({hash:'torrserver-fixture',card:'tv_'+card.id,season:2,episode:1,time:1850,duration:0,percent:0});
      });
      await page.waitForFunction(()=>document.querySelector('.activity--active .minimal-detail-watch-state')?.textContent==='30:50 · 88%');
      assert.equal(await watchStatus.locator('.full-start__rate').evaluate(node=>getComputedStyle(node).getPropertyValue('--pt-watch-percent')),'88%');
      await page.evaluate(()=>Lampa.Timeline.update({hash:'torrserver-fixture',card:'tv_91',season:2,episode:1,time:0,duration:0,percent:0}));
     }
     await page.evaluate(movie=>{
      const card=detailFixture.movie,title=movie?card.original_title:card.name;
      Lampa.Timeline.update({hash:Lampa.Utils.hash(movie?title:'21'+title),percent:50,time:1830,duration:3660});
     },mobile);
     assert.equal(await watchButton.getAttribute('aria-label'),'Смотреть','a title-only legacy timeline does not establish exact viewing history');
     await page.evaluate(()=>Lampa.Favorite.add('history',detailFixture.movie));
     assert.equal(await watchButton.getAttribute('aria-label'),'Продолжить');
     const chip=watchStatus.locator('.full-start__rate');
     const watchLabel=chip.locator('.minimal-detail-watch-state');
     const matchesEpisodeStyle=()=>chip.evaluate(node=>{
      const episode=getComputedStyle(node.querySelector('.minimal-detail-watch-episode')),status=getComputedStyle(node.querySelector('.minimal-detail-watch-state'));
      return episode.fontSize===status.fontSize && episode.fontWeight===status.fontWeight && episode.color===status.color;
     });
     assert.equal(await chip.locator('.minimal-detail-watch-episode').textContent(),mobile?'Просмотр':'Сезон 2 · Серия 1');
     assert.equal(await watchLabel.textContent(),mobile?'50% · 30:30':'30:30 · 50%');
     if(mobile)assert.equal(await chip.locator(':scope > .pt-card-watch__icon').isVisible(),false,'A partially watched film has no completion check');
     assert.ok(await matchesEpisodeStyle(),'Progress uses the same typography as the episode');
     if(mobile)assert.ok(await chip.evaluate(node=>{
      const bounds=node.getBoundingClientRect();
      return bounds.right<=window.innerWidth && Array.from(node.children).filter(child=>child.getClientRects().length).every(child=>{
       const text=child.getBoundingClientRect();
       return text.left>=bounds.left && text.right<=bounds.right;
      });
     }),'The progress label fits inside the chip on mobile');
     assert.equal(await chip.evaluate(node=>getComputedStyle(node).getPropertyValue('--pt-watch-percent')),'50%');
     assert.ok(await watchStatus.evaluate((node,movie)=>
      node.matches('.minimal-detail-identity>.minimal-detail-schedule>.minimal-detail-watch-status') &&
      node.parentElement.previousElementSibling.matches('.full-start-new__buttons') &&
      (movie?!node.previousElementSibling:node.previousElementSibling.matches('.minimal-episode-summary__head')),mobile));
     assert.deepEqual(await actionRows(),layout,'Adding a saved position must leave every action in its original row');
     if(tv)await chip.evaluate(node=>window.jQuery(node).trigger('hover:enter'));
     else await chip.click();
     const positionLabel=page.locator('.selectbox').getByText('Время остановки',{exact:true});
     await positionLabel.waitFor();
     const savedPosition=positionLabel.locator('..').locator('.selectbox-item__subtitle');
     assert.equal(await savedPosition.textContent(),'30:30 из 1:01:00');
     await page.evaluate(()=>Lampa.Controller.back());
     await page.evaluate(movie=>{
      const card=detailFixture.movie,title=movie?card.original_title:card.name;
      Lampa.Timeline.update({hash:Lampa.Utils.hash(movie?title:'21'+title),percent:100,time:3660,duration:3660});
     },mobile);
     assert.equal(await watchButton.getAttribute('aria-label'),'Продолжить');
     const completed=mobile?'Фильм просмотрен':'Сезон 2 · Серия 1';
     assert.equal(await chip.locator('.minimal-detail-watch-episode').textContent(),completed);
     if(mobile)assert.ok(await chip.evaluate(node=>{
      const icon=node.querySelector(':scope > .pt-card-watch__icon'),svg=icon.firstElementChild;
      const label=node.querySelector('.minimal-detail-watch-episode');
      const mark=svg.getBoundingClientRect(),text=label.getBoundingClientRect();
      return mark.width>0 && mark.right<text.left && Math.abs(mark.top+mark.height/2-text.top-text.height/2)<=1 &&
       getComputedStyle(svg).stroke===getComputedStyle(label).color;
     }),'The watched film check precedes the label, centered and in the same color');
     if(!mobile)assert.equal(await chip.locator('.minimal-detail-watch-heading').textContent(),'Последний просмотр');
     if(!mobile){
      const clearance=await chip.evaluate(node=>{
       const title=node.querySelector('.minimal-detail-watch-heading'),icon=node.querySelector('svg'),panel=node.closest('.minimal-detail-episode-summary');
       title.textContent='Последний просмотр необычно длинного названия';
       const range=document.createRange();range.selectNodeContents(title);
       const bounds=node.getBoundingClientRect(),text=range.getBoundingClientRect(),mark=icon.getBoundingClientRect(),container=panel.getBoundingClientRect();
       return {left:mark.left-bounds.left,right:bounds.right-text.right,top:Math.min(mark.top,text.top)-bounds.top,
        bottom:bounds.bottom-node.querySelector('.minimal-detail-watch-state').getBoundingClientRect().bottom,inside:bounds.right<=container.right};
      });
      assert.ok(clearance.left>=3 && clearance.right>=3 && clearance.top>=3 && clearance.bottom>=3 && clearance.inside,JSON.stringify(clearance));
      await chip.locator('.minimal-detail-watch-heading').evaluate(node=>node.textContent='Последний просмотр');
      if(process.env.LAMPA_QA_OUTPUT){
       await chip.evaluate(node=>node.focus());
       await chip.locator('xpath=../../..').screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+mode+'-watch-air.png')});
       await chip.evaluate(node=>node.blur());
      }
     }
     assert.equal(await watchLabel.isVisible(),!mobile);
     assert.equal(await chip.getAttribute('aria-label'),'История просмотра · '+completed+(mobile?'':' · 1:01:00 · 100%'));
     assert.deepEqual(await actionRows(),layout,'Completing the episode must leave every action in its original row');
     if(mobile && process.env.LAMPA_QA_OUTPUT)await buttons.locator('..').screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-film-watched-under-actions.png')});
     if(tv){
      selectedPaths=await page.evaluate(()=>{
       const link=Lampa.Activity.active().activity.component,at=link.rows.findIndex(row=>row[1]?.minimal_gallery),line=link.items[at];
       return Array.from(document.querySelectorAll('[data-minimal-screenshot]')).map(node=>line.items.find(item=>item.render(true)===node).data.still_path);
      });
      delayedImage=page.waitForResponse(response=>new URL(response.url()).pathname==='/t/p/original'+selectedPaths[1],{timeout:10000});
      delayedImage.catch(()=>{});
      await page.route(url=>url.pathname==='/t/p/original'+selectedPaths[1],async route=>{
       await new Promise(resolve=>setTimeout(resolve,800));
       await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200"></svg>'});
      });
     }
     const stills=row.locator('[data-minimal-screenshot]'),first=stills.first();
     const focusGeometry=()=>first.evaluate(node=>{
      const image=node.querySelector('.full-episode__img'),frame=getComputedStyle(image,'::after'),legacy=getComputedStyle(node,'::after');
      return {corners:getComputedStyle(image).borderTopLeftRadius,frameRadius:frame.borderTopLeftRadius,legacy:legacy.content,
       frameColor:frame.borderTopColor,frameWidth:frame.borderTopWidth,framePosition:frame.inset};
     });
     const unfocused=await focusGeometry();
     for(const [accent,expected] of [['#d8c39a','rgb(216, 195, 154)'],['#6dcfff','rgb(109, 207, 255)']]){
      await page.evaluate(accent=>{Lampa.Storage.set('lampa_view_theme','minimal');Lampa.Storage.set('lampa_view_dark_accent',accent);},accent);
      await first.evaluate(node=>node.classList.add('focus'));
      const focused=await focusGeometry();
      assert.equal(focused.corners,unfocused.corners);assert.ok(parseFloat(focused.corners)>0);
      assert.equal(focused.frameRadius,focused.corners);assert.equal(focused.legacy,'none');
      assert.equal(focused.frameColor,expected);assert.equal(focused.frameWidth,'2px');assert.equal(focused.framePosition,'0px');
      if(process.env.LAMPA_QA_OUTPUT && !tv)await row.screenshot({path:path.join(process.env.LAMPA_QA_OUTPUT,engine.name()+'-'+mode+'-stills-'+accent.slice(1)+'.png')});
      await first.evaluate(node=>node.classList.remove('focus'));
     }
     await page.evaluate(()=>Lampa.Storage.set('lampa_view_dark_accent','#d8c39a'));
     await page.evaluate(()=>Lampa.Activity.active().activity.component.scroll.immediate(document.querySelector('.minimal-detail-screenshots')));
     async function activate(locator){
      if(!mobile)return locator.click();
      if(engine===chromium)return locator.tap();
      await locator.click({trial:true});
      const point=await locator.evaluate(node=>{
       const r=node.getBoundingClientRect();
       return {x:r.left+r.width/2,y:r.top+r.height/2,width:innerWidth};
      });
      // WebKit applies a page zoom to this Lampa fixture.
      const scale=viewport.width/point.width;
      await page.touchscreen.tap(point.x*scale,point.y*scale);
     }
     if(!tv){
      const start=await first.evaluate(node=>node.getBoundingClientRect().left);
      assert.equal(await row.getByRole('button',{name:'Следующая страница'}).count(),0);
      const scroll=row.locator('.scroll--horizontal');
      async function swipe(direction){
       if(!mobile){await scroll.hover();await page.mouse.wheel(direction*300,0);return;}
       assert.equal(await scroll.evaluate(node=>getComputedStyle(node).overflowX),'auto','Touch devices use native horizontal overflow');
       assert.equal(await page.evaluate(()=>Lampa.Platform.screen('mobile')),true);
       // Synthetic touch events do not invoke browser-native scrolling.
       await scroll.evaluate((node,direction)=>{node.scrollLeft+=direction*200;},direction);
      }
      await swipe(1);
      await page.waitForFunction(start=>document.querySelector('[data-minimal-screenshot]').getBoundingClientRect().left<start-10,start);
      await page.waitForFunction(()=>!document.body.classList.contains('pt-wheel-active'));
      await swipe(-1);
      await page.waitForFunction(start=>document.querySelector('[data-minimal-screenshot]').getBoundingClientRect().left>=start-3,start);
      await activate(first);
     }else{
      await page.evaluate(()=>{
       const link=Lampa.Activity.active().activity.component;
       link.active=link.rows.findIndex(row=>row[0]==='episodes');link.items[link.active].toggle();
      });
      await page.keyboard.press('Enter');
     }
     const viewer=page.locator('.minimal-frame-viewer');
     await viewer.waitFor();
     await page.waitForFunction(()=>{const viewer=document.querySelector('.minimal-frame-viewer'),image=viewer?.querySelector('img');return viewer?.getAttribute('aria-busy')==='false' && image?.complete && image.naturalWidth>0;});
     if(mobile)assert.match(await viewer.locator('img').getAttribute('src'),/real-frame-\d+\.jpg/);
     else assert.ok((await page.evaluate(()=>frameRequests)).some(path=>path.startsWith('/t/p/original/')));
     const position=()=>viewer.locator('[aria-live]').textContent();
     const total=15;
     assert.equal(await position(),'1 / '+total);
     for(const theme of ['minimal','glass']){
      await page.evaluate(theme=>Lampa.Storage.set('lampa_view_theme',theme),theme);
      // Measure the settled modal after Lampa finishes its opening animation.
      await viewer.evaluate(node=>Promise.allSettled(node.closest('.modal__content').getAnimations().map(animation=>animation.finished)));
      const bounds=await viewer.evaluate(node=>{const r=node.getBoundingClientRect(),close=node.querySelector('.minimal-frame-close').getBoundingClientRect(),next=node.querySelector('.minimal-frame-next').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight,inside:r.left>=0 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight+1,separated:close.bottom+8<next.top};});
      assert.ok(bounds.inside && (tv || mobile || bounds.separated),'Viewer and separate controls fit '+theme+' '+mode+': '+JSON.stringify(bounds));
      const close=await viewer.locator('.minimal-frame-close').boundingBox(),canvas=await viewer.boundingBox();
      if(tv || mobile)assert.equal(close,null,'TV and phone have no on-screen close button');else assert.ok(close.x<canvas.x+canvas.width/2,'Close stays on the left');
      const space=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
      const width=Math.min(space.width*(mobile?.95:.5),space.height*8/9);
      assert.ok(canvas.width<=width+3 && canvas.width>width*.82 && canvas.height<=space.height*.5+3,'The centered viewer stays within the compact size: '+JSON.stringify({canvas,space,viewport}));
      assert.ok(Math.abs(canvas.x+canvas.width/2-space.width/2)<3);
      assert.equal(await viewer.locator('.minimal-frame-control[title]').count(),0);
     }
     if(tv){
      assert.equal(await viewer.locator('.minimal-frame-next').isVisible(),false);
      assert.equal(await viewer.locator('.minimal-frame-prev').isVisible(),false);
      await page.keyboard.press('ArrowRight');
     }
     else if(mobile)await viewer.evaluate(node=>{
      const event=(name,x)=>{
       const touch={identifier:1,target:node,clientX:x,clientY:100};
       const event=new Event(name,{bubbles:true,cancelable:true});
       Object.defineProperties(event,{touches:{value:name==='touchstart'?[touch]:[]},changedTouches:{value:[touch]}});
       node.dispatchEvent(event);
      };
      event('touchstart',280);event('touchend',120);
     });
     else await viewer.getByRole('button',{name:'Следующий кадр'}).click();
     assert.equal(await position(),'2 / '+total);
     if(tv || mobile)await page.keyboard.press('ArrowLeft');else await activate(viewer.getByRole('button',{name:'Предыдущий кадр'}));
     assert.equal(await position(),'1 / '+total);
     if(tv){
      await page.keyboard.press('ArrowUp');assert.equal(await viewer.locator('.minimal-frame-close.focus').count(),0);
      await page.keyboard.press('ArrowDown');assert.equal(await viewer.locator('.minimal-frame-close.focus').count(),0);
      await page.keyboard.press('ArrowRight');assert.equal(await position(),'2 / '+total);
      await page.keyboard.press('ArrowRight');assert.equal(await position(),'3 / '+total);
      await page.waitForFunction(path=>document.querySelector('.minimal-frame-viewer img')?.getAttribute('src')?.endsWith(path),selectedPaths[2]);
      await delayedImage;
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.ok((await viewer.locator('img').getAttribute('src')).endsWith(selectedPaths[2]),'A slow previous image cannot replace the selected frame');
      const canvas=await viewer.boundingBox();
      await page.keyboard.press('ArrowLeft');assert.equal(await position(),'2 / '+total);
      await page.waitForFunction(path=>document.querySelector('.minimal-frame-viewer img')?.getAttribute('src')?.endsWith(path),selectedPaths[1]);
      assert.deepEqual(await viewer.boundingBox(),canvas,'Image aspect ratio cannot resize the viewer');
      await page.keyboard.press('ArrowLeft');assert.equal(await position(),'1 / '+total);
     }
     if(tv)await page.keyboard.press('Escape');else if(mobile){assert.equal(await viewer.locator('button:visible').count(),0);assert.equal(await page.locator('.navigation-bar').isVisible(),false);await page.locator('.modal').click({position:{x:5,y:5}});}else await activate(viewer.getByRole('button',{name:'Закрыть'}));
     await viewer.waitFor({state:'hidden'});
     assert.equal(await page.locator('body.pt-frame-open').count(),0,'Closing restores the normal mobile navigation state');
     assert.ok(await first.evaluate(node=>node.classList.contains('focus') || document.activeElement===node));
     if(!mobile){
      await page.keyboard.press('ArrowRight');
      assert.equal(await row.locator('[data-minimal-screenshot].focus').getAttribute('aria-label'),'Кадр 2');
      await page.keyboard.press('Enter');
      await viewer.waitFor();
      assert.equal(await position(),'2 / '+total,'OK after moving opens the new frame instead of the previous DOM focus');
      await page.keyboard.press('ArrowLeft');
      await page.evaluate(()=>Lampa.Controller.back());
      await viewer.waitFor({state:'hidden'});
      assert.equal(await row.locator('[data-minimal-screenshot].focus').getAttribute('aria-label'),'Кадр 1');
     }
     if(tv){
      await stills.evaluateAll(nodes=>nodes.forEach((node,index)=>{node.hidden=index>0;}));
      await page.keyboard.press('Enter');await viewer.waitFor();
      assert.equal(await position(),'1 / 1');
      assert.equal(await viewer.locator('.minimal-frame-next').isVisible(),false);
      await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');
      assert.equal(await viewer.locator('.minimal-frame-close.focus').count(),0,'TV never focuses a hidden close button');
      assert.equal(await viewer.locator('.minimal-frame-control:visible').count(),0,'Single-frame TV viewer has no on-screen controls');
      await page.keyboard.press('Enter');await viewer.waitFor({state:'hidden'});
      await stills.evaluateAll(nodes=>nodes.forEach(node=>{node.hidden=false;}));
      await page.keyboard.press('Enter');await viewer.waitFor();
      await page.keyboard.press('ArrowRight');assert.equal(await position(),'2 / '+total,'The remote still advances after closing and reopening');
      await page.keyboard.press('Enter');await viewer.waitFor({state:'hidden'});
     }
     if(mobile){
      const related=page.getByRole('button',{name:'Связанные'});
      await page.evaluate(()=>Lampa.Activity.active().activity.component.scroll.immediate(document.querySelector('.minimal-anime-franchise')));
      await activate(related);
      const menu=page.locator('.minimal-franchise-menu');
      const current=menu.locator('[aria-current="true"]');
      await current.waitFor();
      const geometry=await current.evaluate(node=>{
       const info=node.querySelector('.minimal-related-info').getBoundingClientRect();
       const mark=node.querySelector('.minimal-related-mark');
       const bounds=mark.getBoundingClientRect(),row=node.getBoundingClientRect();
       return {right:info.right,left:bounds.left,center:bounds.top+bounds.height/2,rowCenter:row.top+row.height/2,
        native:getComputedStyle(node,'::after').content,own:getComputedStyle(mark,'::before').content};
      });
      assert.ok(geometry.right<geometry.left && Math.abs(geometry.center-geometry.rowCenter)<1);
      assert.equal(geometry.native,'none');
      assert.notEqual(geometry.own,'none');
      const headings=await menu.locator('.minimal-season-section,.selectbox-item__title').allTextContents();
      assert.ok(headings.indexOf('Фильм 2')<headings.indexOf('Продолжения и анонсы'));
      assert.ok(headings.indexOf('Продолжение')>headings.indexOf('Продолжения и анонсы'));
      assert.match(await menu.locator('.selectbox-item').filter({hasText:'Продолжение'}).textContent(),/2099.*Анонс/);
     }
     if(mode==='desktop'){
      await page.evaluate(()=>{
       Lampa.Api.sources.tmdb.get=(path,p,done)=>done({stills:[{file_path:'/episode-cover.jpg'}]});
       const card={...detailFixture.movie,id:93,name:'Сериал без кадров'};
       detailFixture={...detailFixture,movie:card};
       Lampa.Activity.push({component:'full',source:'tmdb',id:card.id,method:'tv',card});
      });
      const active=page.locator('.activity--active');
      await active.locator('.full-start-new__title').filter({hasText:'Сериал без кадров'}).waitFor();
      assert.equal(await active.locator('.minimal-detail-screenshots,.full-episode').count(),0);
      assert.equal(await active.getByText('Суперсезон',{exact:true}).count(),0);
      assert.equal(await active.locator('time.minimal-detail-next-episode').getAttribute('datetime'),'2099-11-13');

      await page.route('https://www.bluscreens.net/uploads/**',artwork);
      await page.evaluate(()=>{
       window.openArchiveFilm=year=>{
        const movie={id:year,source:'tmdb',title:'Архивный фильм '+year,original_title:'QA Archive Film',release_date:year+'-02-14',
         production_countries:[],production_companies:[],spoken_languages:[],genres:[]};
        detailFixture={movie,persons:{cast:[],crew:[]},videos:{results:[]}};
        Lampa.Activity.push({component:'full',source:'tmdb',id:movie.id,method:'movie',card:movie});
       };
       openArchiveFilm(2025);
      });
      const recovered=active.locator('.minimal-detail-screenshots');
      await recovered.waitFor();
      assert.equal(await recovered.locator('[data-minimal-screenshot]').count(),14);
      await page.evaluate(()=>Lampa.Activity.active().activity.component.scroll.immediate(document.querySelector('.activity--active .minimal-detail-screenshots')));
      await page.waitForFunction(()=>{
       const image=document.querySelector('.activity--active [data-minimal-screenshot] img');
       return image?.naturalWidth===800 && image.currentSrc.includes('bluscreens.net');
      });
      await page.evaluate(()=>openArchiveFilm(2024));
      await active.locator('.full-start-new__title').filter({hasText:'Архивный фильм 2024'}).waitFor();
      assert.equal(await recovered.count(),0);
     }
     assert.deepEqual(errors,[]);
     console.log(engine.name(),mode,'frames and navigation passed');
    }catch(error){console.error(engine.name(),mode,errors);throw error;}finally{await context.close();}
   }
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
