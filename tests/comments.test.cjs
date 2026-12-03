const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
test('comment rows keep native lazy loading and focus without arrows',async()=>{
 const r=await native(),{w,L}=r;
 try{
  const screen=L.Platform.screen;L.Platform.screen=type=>type==='tv'?true:screen(type);L.Storage.set('animation',false);
  L.Api.full=(p,ok)=>ok({movie:{id:403,title:'Фильм',original_title:'Film',production_countries:[],production_companies:[],spoken_languages:[],genres:[],release_date:'2026-01-01',source:'tmdb'},persons:{cast:[],crew:[]},discuss:{total_pages:1,result:Array.from({length:12},(_,i)=>({id:800+i,email:'Viewer '+i,comment:'Комментарий '+i,liked:0}))},reactions:{result:[]},images:{logos:[]},videos:{results:[]},simular:{results:[]},recomend:{results:[]}});
  L.Activity.push({component:'full',id:403,method:'movie',source:'tmdb',card:{id:403,title:'Фильм',source:'tmdb'}});await new Promise(resolve=>setTimeout(resolve,150));
  const full=L.Activity.active().activity.component,index=full.rows.findIndex(row=>Array.isArray(row)&&row[0]==='discuss'),row=full.items[index],node=row.render(true),scroll=row.scroll,viewport=scroll.render(true),body=scroll.body(true);viewport.querySelector('.scroll__content').style.padding='0px';
  Object.defineProperty(viewport,'offsetWidth',{value:600});Object.defineProperty(body,'scrollWidth',{get:()=>body.children.length*320});Object.defineProperty(body,'offsetWidth',{get:()=>body.children.length*320});viewport.getBoundingClientRect=()=>({left:0,right:600,width:600,height:200});body.getBoundingClientRect=()=>({left:scroll.position(),width:body.children.length*320});
  function geometry(card){card.getBoundingClientRect=()=>({left:Array.from(body.children).indexOf(card)*320+scroll.position(),width:300,height:180});Object.defineProperty(card,'offsetWidth',{value:300,configurable:true});}
  Array.from(body.children).forEach(geometry);row.use({onAppend:item=>geometry(item.render(true))});row.emit('visible');await new Promise(resolve=>setTimeout(resolve,30));
  const count=row.items.length;assert.equal(node.querySelectorAll('.minimal-comments-arrow').length,0);
  assert.ok(node.querySelector('.full-review-add').getAttribute('aria-label'));
  row.items[4].render(true).dispatchEvent(new w.Event('hover:focus',{bubbles:true}));assert.equal(row.active,4);row.emit('scroll');
  assert.ok(row.items.length>count || row.items.length>=row.data.results.length,'Native focus advances the lazy batch');
  row.items[3].render(true).dispatchEvent(new w.Event('hover:focus',{bubbles:true}));assert.equal(row.active,3);assert.ok(scroll.position()<-320,'native remote focus still scrolls comments');assert.deepEqual(r.errors,[]);
 }finally{r.close();}
});

test('native comment visibility survives delayed data, repeated opens and switching cards',async()=>{
 const r=await native(),{L,w}=r;
 const tick=()=>new Promise(resolve=>setTimeout(resolve,150));
 try{
  const pending=new Map(),setting='minimal_show_lampa_comments';
  L.Api.full=(params,ok)=>pending.set(params.id,()=>ok({movie:{id:params.id,title:'Названия '+params.id,original_title:'Fixture',source:'tmdb',media_type:'movie',
   production_countries:[],production_companies:[],spoken_languages:[],genres:[],release_date:'2026-01-01'},persons:{cast:[],crew:[]},
   discuss:{result:[{id:params.id,email:'Автор',comment:'Комментарий '+params.id,liked:0}]},videos:{results:[]}}));
  const open=id=>L.Activity.push({component:'full',id,method:'movie',source:'tmdb',card:{id,title:'Названия '+id,source:'tmdb'}});
  const state=()=>{
   const root=L.Activity.active().activity.render(true),line=root.querySelector('.minimal-comments-native');
   return {line,hidden:w.getComputedStyle(line).display==='none',write:line.querySelector('.minimal-comment-write')};
  };
  open(610);await tick();
  L.Storage.set(setting,false);
  pending.get(610)();await tick();
  const disabled=state();assert.equal(disabled.hidden,true);assert.ok(disabled.write);
  L.Storage.set(setting,true);assert.equal(state().hidden,false);assert.equal(state().write,disabled.write);
  L.Storage.set(setting,false);assert.equal(state().hidden,true);
  open(611);await tick();pending.get(611)();await tick();assert.equal(state().hidden,true);
  L.Activity.backward();await tick();assert.equal(state().line,disabled.line);assert.equal(state().hidden,true);
  L.Storage.set(setting,true);assert.equal(state().hidden,false);assert.deepEqual(r.errors,[]);
 }finally{r.close();}
});
