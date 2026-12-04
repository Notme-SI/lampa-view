const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('fresh anime entry focuses the saved catalogue button without selecting or scrolling a row on desktop and TV',async()=>{
 for(const screen of ['desktop','tv']){
  const n=await native({built:true,requestPipeline:true}),{w,L}=n;
  try{
   const mode=screen==='tv'?'shikimori':'standard';L.Platform.screen=type=>type===screen;L.Storage.set('minimal_anime_catalogue',mode);
   Object.defineProperty(w.HTMLElement.prototype,'offsetParent',{get(){return this.isConnected?w.document.body:null;},configurable:true});
   const cards=[{id:1,name:'Аниме',first_air_date:'2026-01-01',source:'cub'}];L.Api.sources.cub.list=(p,ok)=>w.setTimeout(()=>ok({results:cards}),0);
   const network=w.testNetwork;w.testNetwork=(url,ok,fail)=>{if(/shikimori\.(io|one)\/api\/animes/.test(url))w.setTimeout(()=>ok([{id:1,kind:'tv',name:'Anime',russian:'Аниме',image:{original:'/poster.jpg'}}]),0);else network(url,ok,fail);};
   L.Activity.push({component:'category',url:'anime',source:'cub',title:'Аниме'});
   const link=L.Activity.active().activity.component,root=link.render(true),body=link.scroll.body(true),viewport=link.scroll.render(true),wrapper=root.querySelector('.minimal-anime-controls');let rowToggles=0;
   Object.defineProperty(body,'offsetHeight',{value:2400,configurable:true});Object.defineProperty(body,'scrollHeight',{value:2400,configurable:true});Object.defineProperty(viewport,'offsetHeight',{value:800,configurable:true});Object.defineProperty(viewport,'clientHeight',{value:800,configurable:true});Object.defineProperty(viewport,'scrollHeight',{value:2400,configurable:true});viewport.getBoundingClientRect=()=>({top:0,bottom:800,left:0,width:1000,height:800});body.getBoundingClientRect=()=>({top:80+link.scroll.position(),left:0,width:1000,height:2400});wrapper.getBoundingClientRect=()=>({top:80+link.scroll.position(),left:0,width:1000,height:60});
   root.querySelectorAll('.minimal-anime-tab').forEach(button=>{Object.defineProperty(button,'offsetWidth',{value:140});Object.defineProperty(button,'offsetHeight',{value:44});});
   link.use({onAppend(row){row.render(true).getBoundingClientRect=()=>({top:900+link.scroll.position(),bottom:1300+link.scroll.position(),left:0,width:1000,height:400});row.use({onToggle(){rowToggles++;}});}});
   await wait(mode==='shikimori'?3500:180);
   const selected=root.querySelector('[data-catalogue='+mode+']');assert.equal(L.Controller.enabled().name,'minimal_anime_tabs');assert.equal(w.Navigator.getFocusedElement(),selected);assert.equal(link.scroll.position(),0);assert.equal(rowToggles,0,'entry must not toggle the first row before focusing the buttons');
   const shadow=w.getComputedStyle(selected).boxShadow;
   assert.equal(selected.getAttribute('aria-selected'),'true');
   assert.match(shadow,/^inset 0 0 0 1px var\(--pt-row-edge/);
   const other=root.querySelector('[data-catalogue='+(mode==='standard'?'shikimori':'standard')+']');
   assert.equal(other.getAttribute('aria-selected'),'false');
   const previousOutline=w.getComputedStyle(other).outline;
   other.classList.add('focus');
   assert.notEqual(w.getComputedStyle(other).outline,previousOutline);
   assert.match(w.getComputedStyle(other).outline,/2px solid/);
   assert.notEqual(w.getComputedStyle(other).boxShadow,shadow);
   other.classList.remove('focus');
   assert.equal(w.getComputedStyle(other).outline,previousOutline);
   assert.equal(w.getComputedStyle(selected).boxShadow,shadow,'The selection border survives focus moving to the other catalogue');
   const reference=w.document.createElement('div');reference.className='pt-hero__action';root.appendChild(reference);const expected=w.getComputedStyle(reference);for(const button of root.querySelectorAll('.minimal-anime-tab')){assert.ok(button.classList.contains('pt-hero__action'));const actual=w.getComputedStyle(button);for(const property of ['paddingTop','paddingRight','fontSize','fontWeight'])assert.equal(actual[property],expected[property],property);assert.equal(actual.color,button===selected?'var(--pt-accent-focus,var(--pt-text))':'var(--pt-text)');assert.equal(actual.borderRadius,'999px');assert.equal(actual.backgroundColor,w.getComputedStyle(root.querySelector('[data-catalogue=standard]')).backgroundColor);}reference.remove();
   L.Controller.enabled().controller.down();assert.equal(rowToggles,1);await wait(200);assert.ok(link.scroll.position()<0);L.Controller.enabled().controller.up();assert.equal(L.Controller.enabled().name,'minimal_anime_tabs');assert.equal(w.Navigator.getFocusedElement(),selected);assert.equal(link.scroll.position(),0);assert.deepEqual(n.errors,[]);
  }finally{n.close();}
 }
});
