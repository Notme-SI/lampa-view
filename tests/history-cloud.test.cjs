const test=require('node:test'),assert=require('node:assert/strict'),esbuild=require('esbuild'),path=require('node:path'),{JSDOM}=require('jsdom');
function load(w,name){w.eval(esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'iife',globalName:'Module'}).outputFiles[0].text);return w.Module.default;}
test('home follows current CUB history order rather than old bookmark order, including pagination and remote changes',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;try{
  const calls=[],events=[],old=[{id:1,title:'Old first'},{id:2,title:'New first'}];
  const L={Storage:{get:(k,f)=>f},Favorite:{get:()=>old},Account:{Permit:{sync:true,account:{email:'a@example.test',profile:{id:7}}},Api:{watchHistory:(p,ok,fail)=>calls.push({p,ok,fail})}},Listener:{send:(n,e)=>events.push(e)}};
  const api=load(w,'watch-history')(L);api.refresh();assert.deepEqual({...calls[0].p},{page:1,group:'card'});calls[0].ok({results:[{id:2,title:'New first',watch_history:{watched_at:200}},{id:1,title:'Old first',watch_history:{watched_at:100}}],page:1,total_pages:3});
  assert.deepEqual(Array.from(api.cards(),c=>c.id),[2,1]);assert.deepEqual(old.map(c=>c.id),[1,2]);assert.equal(events[0].target,'favorite');
  let page;assert.equal(api.page(2,r=>page=r),true);calls[1].ok({results:[{id:3,title:'Page 2'}],page:2,total_pages:3});assert.equal(page.page,2);assert.equal(page.total_pages,3);assert.equal(page.results[0].id,3);
  api.refresh();calls[2].ok({results:[{id:1,title:'Old first',watch_history:{watched_at:300}},{id:2,title:'New first',watch_history:{watched_at:200}}]});assert.deepEqual(Array.from(api.cards(),c=>c.id),[1,2]);assert.equal(events.length,2);
  api.refresh();L.Account.Permit.account.profile.id=8;assert.deepEqual(Array.from(api.cards(),c=>c.id),[1,2]);calls[3].ok({results:[{id:99,title:'Wrong profile'}]});assert.equal(api.cards().some(c=>c.id===99),false);
 }finally{w.close();}
});
test('visible idle refresh reads native CUB history and Timeline without racing the bookmark queue',async()=>{
 const d=new JSDOM('',{runScripts:'outside-only',pretendToBeVisual:true}),w=d.window;try{
  let poll,marks=0,timeline=0,callback;const events=[];w.setInterval=fn=>{poll=fn;return 1;};
  let reads=0;
  const L={Storage:{get:(k,f)=>f},Account:{Permit:{sync:true,account:{profile:{id:7}}},Api:{watchHistory(p,ok){assert.equal(p.group,'card');reads++;callback=ok;}},Timeline:{update(){timeline++;}},Bookmarks:{update(){marks++;}}},Listener:{send:(n,e)=>events.push(e),follow(){}}};
  const sync=load(w,'progress-sync')(L,()=>true);sync.refresh();assert.equal(reads,1);assert.equal(timeline,1);assert.equal(events.length,0);callback({results:[{id:1,title:'Film'}]});assert.equal(events[0].target,'favorite');
  // Deterministic clock advance, exercising the real periodic refresh callback.
  const real=w.Date.now;w.Date.now=()=>real()+31000;poll();assert.equal(reads,2);assert.equal(timeline,2);callback({results:[{id:2,title:'Next film'}]});
  w.Date.now=()=>real()+62000;L.Controller={enabled:()=>({name:'player'})};poll();assert.equal(reads,2);
  L.Controller.enabled=()=>({name:'content'});L.Account.Permit.sync=false;poll();assert.equal(reads,2);assert.equal(marks,0);sync.stop();
 }finally{w.close();}
});

test('movie completion follows remote CUB marks and their removal rather than stale local flags, with no fictional time',()=>{
 const d=new JSDOM('<body><div class="card focus"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=d.window;try{
  let marked=true;const records={},L={Account:{Permit:{sync:true}},Favorite:{check:()=>({viewed:true,wath:true}),cloud:()=>({viewed:marked,wath:true})},Storage:{get:(k,f)=>k==='file_view_7'?records:f},Utils:{hash:x=>x},Timeline:{filename:()=> 'file_view_7',view:()=>({percent:0,time:0}),render:value=>{const n=w.document.createElement('div');n.className='time-line';n.dataset.hash=value.hash;n.innerHTML='<div></div>';return n;}}};
  const api=load(w,'series-status')(L,()=>{}),node=w.document.querySelector('.card');api.track(node,{id:77,title:'Фильм',original_title:'Movie',source:'test'});api.paint(node);
  assert.equal(node.querySelector('.pt-card-watch__label').textContent,'Фильм просмотрен');assert.equal(node.querySelector('.pt-card-watch__time').textContent,'');assert.equal(Object.keys(records).length,0);
  marked=false;api.paint(node);assert.ok(node.querySelector('.card-watched').classList.contains('pt-card-watch--empty'),'Remote viewed removal wins over stale local marks; Later is never completion');
  records.Movie={percent:40,time:915,duration:2400};api.paint(node);assert.equal(node.querySelector('.pt-card-watch__time').textContent,'15:15');assert.equal(node.querySelector('.pt-card-watch--complete'),null);
 }finally{w.close();}
});

test('initial history is awaited once and background notifications never request a native full refresh',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;try{
  let complete,loads=0,shown=0,reloads=0;
  const L={Storage:{get:(k,f)=>f},Favorite:{get:()=>[]},Account:{Permit:{sync:true,account:{email:'a@example.test',profile:{id:7}}},Api:{watchHistory:(p,ok)=>{loads++;complete=ok;}}},Listener:{send:(n,e)=>{if(['read','profile','clear'].includes(e.reason))reloads++;}}};
  const history=load(w,'watch-history')(L);history.ready(()=>shown++);history.ready(()=>shown++);assert.equal(loads,1);assert.equal(shown,0);
  complete({results:[{id:1,title:'Cloud'}]});assert.equal(shown,2);assert.equal(reloads,0);history.ready(()=>shown++);assert.equal(shown,3);assert.equal(loads,1);
  history.refresh();complete({results:[{id:2,title:'New'}]});assert.equal(reloads,0);assert.equal(loads,2);assert.equal(history.cards()[0].id,2);
 }finally{w.close();}
});

test('failed first history pull releases the initial render once and a failed background pull keeps the cached list',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;try{
  let ok,fail,shown=0,reloads=0;
  const L={Storage:{get:(k,f)=>f},Favorite:{get:()=>[{id:3,title:'Cached'}]},Account:{Permit:{sync:true,account:{email:'a@example.test',profile:{id:7}}},Api:{watchHistory:(p,yes,no)=>{ok=yes;fail=no;}}},Listener:{send:(n,e)=>{if(['read','profile','clear'].includes(e.reason))reloads++;}}};
  const history=load(w,'watch-history')(L);history.ready(()=>shown++);fail({offline:true});assert.equal(shown,1);assert.equal(history.cards()[0].id,3);
  history.ready(()=>shown++);assert.equal(shown,2);history.refresh();ok({results:[{id:4,title:'Cloud'}]});history.refresh();fail({offline:true});assert.equal(history.cards()[0].id,4);assert.equal(shown,2);assert.equal(reloads,0);
 }finally{w.close();}
});

test('history detects episode changes at the same watched time and invalidates old pages and requests',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;
 try{
  const calls=[],changes=[],events={},account={email:'first@example.test',profile:{id:1}};
  const L={Storage:{get:(key,fallback)=>fallback},Account:{Permit:{sync:true,account},listener:{follow:(event,fn)=>events[event]=fn},
   Api:{watchHistory:(params,ok)=>calls.push({params,ok})}},Listener:{send:(name,event)=>changes.push(event)}};
  const api=load(w,'watch-history')(L),card={id:81,name:'Series',media_type:'tv',source:'tmdb'};
  const respond=(page,results)=>{const call=calls.shift();assert.equal(call.params.page,page);call.ok({page,total_pages:3,results});};
  const cloud=episode=>({...card,watch_history:{watched_at:123,last:{season:2,episode}}});
  api.refresh();respond(1,[cloud(4)]);
  let deliveries=0;
  api.page(2,()=>deliveries++);api.page(2,()=>deliveries++);
  assert.equal(calls.length,1);respond(2,[]);assert.equal(deliveries,2);
  api.refresh();respond(1,[cloud(5)]);assert.equal(api.entry(card).last.episode,5);assert.equal(changes.length,2);
  api.page(2,()=>assert.fail('Old request must not complete after A → B → A'));
  account.email='second@example.test';events.profile_select();account.email='first@example.test';events.profile_select();
  respond(2,[cloud(7)]);assert.equal(api.entry(card),null);
  api.refresh();respond(1,[cloud(6)]);assert.equal(api.entry(card).last.episode,6);
 }finally{w.close();}
});

test('a later cloud episode can replace stale coordinates without borrowing a timecode',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;
 try{
  load(w,'watch-history');
  const {latestEpisode}=w.Module,card={id:81,name:'Series',media_type:'tv'};
  const local={season:2,episode:6,updated:Date.UTC(2026,10,25,7),time:1800,duration:2400,percent:75};
  const online={lastWatched:()=>local},entry={last:{season:2,episode:7},watched_at:'2026-11-25T08:00:00Z'};
  assert.deepEqual({...latestEpisode(card,online,entry)},{season:2,episode:7});
  assert.equal(latestEpisode(card,online,{...entry,watched_at:'2026-11-25T06:00:00Z'}),local);
  assert.equal(latestEpisode(card,online,{...entry,last:{season:2,episode:6}}),local);
  const confirmed={found:true,hash:'e7',time:145,percent:6,duration:2400};
  online.reader=()=>((season,episode)=>{assert.equal(season,2);assert.equal(episode,7);return confirmed;});
  assert.deepEqual({...latestEpisode(card,online,entry)},{...confirmed,season:2,episode:7});
 }finally{w.close();}
});

test('a confirmed episode without a timecode appears in both history posters and card details',()=>{
 const d=new JSDOM('<div class="card focus"><div class="card__view"></div></div>',{runScripts:'outside-only'}),w=d.window;
 try{
  const entry={last:{season:2,episode:3},watched_at:'2026-11-29T17:00:00Z'};
  const card={id:81,name:'Series',media_type:'tv',watch_history:entry};
  const online={lastWatched:()=>null,reader:()=>()=>({found:false})};w.LampaView={online};
  const L={Storage:{get:(key,def)=>def},Utils:{hash:x=>x}};
  const api=load(w,'series-status')(L,()=>{}),node=w.document.querySelector('.card');
  api.track(node,card);api.paint(node);
  const badge=node.querySelector('.pt-card-watch__episode-only');assert.ok(badge);
  load(w,'watch-actions');const summary=w.Module.watchSummary(L,card,online,entry);
  assert.equal(badge.textContent,summary.number);assert.equal(summary.label,summary.number);
  assert.equal(summary.time,'');assert.equal(summary.complete,undefined);
 }finally{w.close();}
});

test('refresh history remains the focused command without a checkmark',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'}),w=d.window;
 try{
  load(w,'watch-actions');
  let dialog,refreshes=0;
  w.LampaView={sync:{refresh(force){assert.equal(force,true);refreshes++;}}};
  const L={Storage:{get:(_key,fallback)=>fallback},Account:{Permit:{sync:true,account:{email:'a@example.test',profile:{id:7}}},Api:{watchHistory(){}}},Select:{show(options){dialog=options;}}};
  w.Module.showWatchState(L,{id:81,name:'Series',media_type:'tv'});
  const refresh=dialog.items.find(item=>item.title==='Обновить историю');
  assert.equal(refresh.selected,true,'The remote initially focuses the refresh command');
  assert.equal(dialog.nomark,true,'The native select menu hides the selection mark');
  assert.equal(dialog.nohide,true);
  refresh.onSelect();
  assert.equal(refreshes,1);
 }finally{w.close();}
});
test('history lookup distinguishes unloaded pages, local bookmarks, removals and profiles',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'});try{
  const show={id:124364,source:'tmdb',name:'Извне'},profile={id:1};let remove;
  const L={Storage:{get:(k,f)=>f},Favorite:{get:()=>[show],listener:{follow:(k,f)=>{remove=f;}}},Account:{Permit:{sync:true,account:{profile}},Api:{watchHistory:({page},ok)=>ok({total_pages:2,results:page===1?[]:[{...show,watch_history:{last:{season:1,episode:4}}}]})}}};
  const api=load(d.window,'watch-history')(L);
  api.page(1,()=>{});assert.equal(api.contains(show),false);
  api.page(2,()=>{});assert.equal(api.entry(show).last.episode,4);assert.equal(api.contains(show),true);
  remove({where:'history',card:show});assert.equal(api.contains(show),false);
  api.page(2,()=>{},null,null,true);assert.equal(api.contains(show),true);
  profile.id=2;assert.equal(api.contains(show),false);assert.equal(api.entry(show),null);
  L.Account.Permit.sync=false;assert.equal(api.contains(show),true);
 }finally{d.window.close();}
});
