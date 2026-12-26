const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{JSDOM}=require('jsdom'),esbuild=require('esbuild');
const bundle=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/shared-timeline.js')],bundle:true,write:false,format:'iife',globalName:'Shared'}).outputFiles[0].text;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function backend(){
 const areas=new Map(),requests=[];let version=100;
 const scope=url=>url.searchParams.get('account_email')+'|'+url.searchParams.get('profile_id');
 return {areas,requests,delay:0,inject(email,id,hash,data){const key=email+'|'+id;if(!areas.has(key))areas.set(key,new Map());areas.get(key).set(hash,{hash,card:'native',...data,updated_at:++version});},ajax(params){
  const url=new URL(params.url),key=scope(url);requests.push({method:url.pathname,scope:key,body:params.data && JSON.parse(params.data),since:Number(url.searchParams.get('since'))});
  if(!areas.has(key))areas.set(key,new Map());const area=areas.get(key);let result;
  if(params.type==='POST'){
   let skipped=0;for(const row of JSON.parse(params.data).rows){const old=area.get(row.hash);if(old && old.watched_at>row.watched_at){skipped++;continue;}area.set(row.hash,{...row,updated_at:++version});}
   result={success:true,skipped,version};
  }else{
   let rows=Array.from(area.values()).filter(row=>!url.pathname.endsWith('changelog') || row.updated_at>Number(url.searchParams.get('since'))).sort((a,b)=>a.updated_at-b.updated_at);
   const limit=Number(url.searchParams.get('limit')) || Infinity,truncated=rows.length>limit;rows=rows.slice(0,limit);result={rows:structuredClone(rows),version:rows.length?rows.at(-1).updated_at:Number(url.searchParams.get('since')),truncated};
  }
  const timer=setTimeout(()=>params.success(result),this.delay);return{abort(){clearTimeout(timer);}};
 }};
}
const historyCode=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/watch-history.js')],bundle:true,write:false,format:'iife',globalName:'HistoryFactory'}).outputFiles[0].text;
function client(server,profile=7,options={}){
 const dom=new JSDOM('<body></body>',{runScripts:'outside-only',pretendToBeVisual:true,url:'http://lampa.test/'}),w=dom.window,store={account:{email:'viewer@example.test'}},hooks={};
 const listener={follow(name,fn){(hooks[name] ||= []).push(fn);},send(name,data){for(const fn of hooks[name] || [])fn(data);}};
 const L={Account:{Permit:{sync:true,account:{profile:{id:profile,main:options.main}}}},Plugins:{get:()=>options.noPlugin?[]:[{url:'http://lampac.test/timecode.js'}]},Storage:{get:(k,d)=>store[k]===undefined?d:store[k],set:(k,v)=>store[k]=v},Timeline:{listener,filename:()=> 'file_view_'+L.Account.Permit.account.profile.id,read(){listener.send('read',{});},update(value){const file=this.filename(),records=store[file] ||= {},old=records[value.hash] || {};records[value.hash]={...old,...value,updated:value.received?value.updated:Date.now()};listener.send('update',{data:{hash:value.hash,road:records[value.hash]}});}}};
 if(options.choices){w.eval(historyCode);options.history=w.HistoryFactory.default(L);}
 w.jQuery={ajax:p=>server.ajax(p)};w.eval(bundle);const sync=w.Shared.default(L,()=>true,options.history);
 return {w,L,store,sync,history:options.history,records:()=>store[L.Timeline.filename()] || {},close(){sync.stop();w.close();}};
}
test('two devices share actual episode time and manual marks, propagate clears, and converge without echo writes',async()=>{
 const server=backend(),a=client(server,7,{main:true}),b=client(server);try{
  a.sync.refresh();b.sync.refresh();await wait(30);
  a.L.Timeline.update({hash:'series-12',percent:40,time:1304,duration:3200});a.L.Timeline.update({hash:'movie',percent:100,time:0,duration:0});await wait(400);
  b.sync.refresh();await wait(40);assert.equal(b.records()['series-12'].time,1304);assert.equal(b.records().movie.percent,100);assert.equal(b.records().movie.time,0);
  assert.equal(b.records()['series-12'].profile,7);const writes=server.requests.filter(r=>r.method.endsWith('/set')).length;await wait(1100);assert.equal(server.requests.filter(r=>r.method.endsWith('/set')).length,writes,'Imports must not echo back');
  b.L.Timeline.update({hash:'series-12',percent:0,time:0,duration:3200});await wait(400);a.sync.refresh();await wait(30);assert.equal(a.records()['series-12'].percent,0);assert.equal(a.records()['series-12'].duration,3200);
  const deleted=server.areas.get('viewer@example.test|7').get('series-12');assert.equal(deleted.deleted,true);
  // Native old dumps bypass update. The newer tombstone still wins.
  a.store.file_view_7['series-12']={percent:100,time:3200,duration:3200,updated:1};a.L.Timeline.read();assert.equal(a.records()['series-12'].percent,0);
 }finally{a.close();b.close();}
});
test('new unsent local progress survives stale native imports; older received events preserve its author stamp',async()=>{
 const server=backend(),a=client(server);try{
  a.sync.refresh();await wait(20);a.L.Timeline.update({hash:'episode',percent:30,time:500,duration:2000});const updated=a.records().episode.updated;
  a.store.file_view_7.episode={percent:90,time:1800,updated:1};a.L.Timeline.read();assert.equal(a.records().episode.time,500);
  a.L.Timeline.update({hash:'episode',percent:100,time:2000,updated:2,received:true});assert.equal(a.records().episode.time,500);assert.equal(a.records().episode.updated,updated);
  await wait(400);assert.equal(server.areas.get('viewer@example.test|7').get('episode').position,500);
 }finally{a.close();}
});
test('offline bootstrap keeps real timestamps; profile switch discards late responses and never uploads another profile',async()=>{
 const server=backend();server.inject('viewer@example.test',7,'episode',{percent:20,position:200,duration:1000,watched_at:20});server.inject('viewer@example.test',8,'other',{percent:50,position:500,duration:1000,watched_at:30});server.delay=40;
 const a=client(server);try{
  a.store.file_view_7={episode:{percent:80,time:800,duration:1000,updated:10}};a.sync.refresh();a.L.Account.Permit.account.profile.id=8;a.sync.refresh();await wait(90);
  assert.equal(a.records().episode,undefined);assert.equal(a.records().other.time,500);assert.equal(a.store.file_view_7.episode.time,800);
  a.L.Account.Permit.account.profile.id=7;a.sync.refresh();await wait(90);assert.equal(a.records().episode.time,200);assert.equal(a.records().episode.updated,20);assert.equal(a.records().other,undefined);
  assert.equal(server.requests.filter(r=>r.method.endsWith('/set')).length,0);
 }finally{a.close();}
});
test('paged deltas and concurrent POST versions do not skip unseen device writes',async()=>{
 const server=backend(),a=client(server);try{
  a.sync.refresh();await wait(20);
  for(let i=0;i<1004;i++)server.inject('viewer@example.test',7,'hash'+i,{percent:10,position:i,duration:2000,watched_at:i+1});
  a.L.Timeline.update({hash:'local',percent:20,time:40,duration:200});await wait(350);a.sync.refresh();await wait(100);assert.equal(Object.keys(a.records()).length,1005);assert.equal(a.records().hash1003.time,1003);
  const deltas=server.requests.filter(r=>r.method.endsWith('/changelog'));assert.ok(deltas.length>=2);assert.ok(deltas[0].since<server.areas.get('viewer@example.test|7').get('hash0').updated_at);
 }finally{a.close();}
});
test('no server discovery, disabled CUB sync, hidden screen and playback do not issue requests',async()=>{
 const server=backend(),a=client(server,7,{noPlugin:true}),b=client(server);try{
  a.sync.refresh();b.L.Account.Permit.sync=false;b.sync.refresh();assert.equal(server.requests.length,0);
  b.L.Account.Permit.sync=true;Object.defineProperty(b.w.document,'hidden',{value:true,configurable:true});b.sync.refresh();assert.equal(server.requests.length,0);
  Object.defineProperty(b.w.document,'hidden',{value:false,configurable:true});b.L.Controller={enabled:()=>({name:'player'})};b.sync.refresh();assert.equal(server.requests.length,0);
 }finally{a.close();b.close();}
});

test('real Lampac empty dump omits version zero and still bootstraps local uploads',async()=>{
 const server=backend(),ajax=server.ajax;server.ajax=function(params){const success=params.success;return ajax.call(this,{...params,success:value=>{if(value && value.rows && !value.rows.length && value.version===0){value={rows:[]};}success(value);}});};
 const a=client(server),b=client(server);try{
  a.store.file_view_7={episode:{percent:40,time:1304,duration:3200,updated:123}};a.sync.refresh();await wait(400);
  assert.equal(a.sync.status().state,'ready');assert.equal(server.areas.get('viewer@example.test|7').get('episode').position,1304);
  b.sync.refresh();await wait(30);assert.equal(b.records().episode.time,1304);
 }finally{a.close();b.close();}
});


test('a nonempty dump without a version remains an error and never uploads over it',async()=>{
 const server=backend(),ajax=server.ajax;server.inject('viewer@example.test',7,'episode',{percent:40,position:100,duration:250,watched_at:10});
 server.ajax=function(params){const success=params.success;return ajax.call(this,{...params,success:value=>{if(value && value.rows && value.rows.length){value={rows:value.rows};}success(value);}});};
 const a=client(server);try{a.sync.refresh();await wait(30);assert.equal(a.sync.status().state,'offline');assert.equal(a.records().episode,undefined);assert.equal(server.requests.filter(r=>r.method.endsWith('/set')).length,0);}finally{a.close();}
});

test('device synchronization preserves stable episode links alongside opaque native hashes',async()=>{
 const server=backend(),a=client(server),b=client(server);
 try{
  a.sync.refresh();b.sync.refresh();await wait(30);
  const release='a'.repeat(40);
  a.L.Timeline.update({hash:'opaque-file',card:'tv_95403',season:1,episode:6,percent:20,time:240,duration:1200,torrentHash:release});await wait(400);
  b.sync.refresh();await wait(30);
  assert.equal(b.records()['opaque-file'].card,'tv_95403');assert.equal(b.records()['opaque-file'].episode,6);assert.equal(b.records()['opaque-file'].time,240);
  assert.equal(b.records()['opaque-file'].torrentHash,release);
  const sent=server.areas.get('viewer@example.test|7').get('opaque-file');
  assert.equal(sent.card,'lampa_view_timeline_v1:tv_95403:1:6');
  assert.deepEqual(JSON.parse(sent.extra),{torrentHash:release});
  server.inject('viewer@example.test',7,'opaque-file',{percent:40,position:480,duration:1200,watched_at:Date.now()+1,card:'lampa_view_timeline_v1'});
  b.sync.refresh();await wait(30);assert.equal(b.records()['opaque-file'].card,'tv_95403','Legacy imports must retain a known local card link');
 }finally{a.close();b.close();}
});

test('TimeCode 4 imports a fresh edit of an old watch without uploading stale local progress',async()=>{
 const server=backend(),a=client(server);
 try{
  a.store.file_view_7={episode:{percent:20,time:200,duration:1000,updated:200}};
  server.inject('viewer@example.test',7,'episode',{percent:90,position:900,duration:1000,watched_at:100,changed_at:300});
  a.sync.refresh();await wait(400);
  assert.equal(a.records().episode.time,900);assert.equal(a.records().episode.updated,300);
  assert.equal(server.requests.filter(r=>r.method.endsWith('/set')).length,0,'The newer server edit must not be overwritten');
  server.inject('viewer@example.test',7,'episode',{percent:40,position:400,duration:1000,watched_at:400,changed_at:0});
  a.sync.refresh();await wait(30);assert.equal(a.records().episode.time,400);assert.equal(a.records().episode.updated,400,'Zero changed_at retains legacy watched_at semantics');
 }finally{a.close();}
});

test('measured playback writes can reach another device while general refresh stays deferred',async()=>{
 const server=backend(),a=client(server),b=client(server);
 try{
  a.sync.refresh();b.sync.refresh();await wait(30);
  a.L.Controller={enabled:()=>({name:'player'})};
  const before=server.requests.length;a.sync.refresh();assert.equal(server.requests.length,before);
  a.L.Timeline.update({hash:'episode-6',card:'tv_95403',season:1,episode:6,percent:20,time:240,duration:1200});await wait(400);
  b.sync.refresh();await wait(30);assert.equal(b.records()['episode-6'].time,240);assert.equal(b.records()['episode-6'].episode,6);
 }finally{a.close();b.close();}
});

test('a checkpoint received while the TV webview is hidden uploads when it becomes visible again',async()=>{
 const server=backend(),tv=client(server);
 try{
  tv.sync.refresh();await wait(40);
  Object.defineProperty(tv.w.document,'hidden',{value:true,configurable:true});
  tv.L.Timeline.update({hash:'episode-2',card:'tv_95403',season:1,episode:2,percent:70,time:1400,duration:2000});
  await wait(370);assert.equal(tv.sync.status().pending,1);assert.equal(server.requests.filter(r=>r.method.endsWith('/set')).length,0);
  Object.defineProperty(tv.w.document,'hidden',{value:false,configurable:true});
  tv.w.document.dispatchEvent(new tv.w.Event('visibilitychange'));
  await wait(80);assert.equal(server.areas.get('viewer@example.test|7').get('episode-2').position,1400);
 }finally{tv.close();}
});

test('eight PC episodes plus five offline phone edits survive cold start after a stale native dump',async()=>{
 const server=backend(),pc=client(server),phone=client(server),restart=client(server);
 try{
  const mark=(c,n)=>c.L.Timeline.update({hash:'s2e'+n,percent:100,time:1200,duration:1200,card:'tokyo',season:2,episode:n});
  for(let i=1;i<=8;i++)mark(pc,i);
  await wait(800);phone.sync.refresh();await wait(35);
  const old=structuredClone(phone.records());
  for(let i=9;i<=13;i++)mark(phone,i);
  Object.assign(restart.store,structuredClone(phone.store),{file_view_7:old});
  phone.sync.stop();
  restart.sync.refresh();await wait(450);pc.sync.refresh();await wait(45);
  for(const c of [pc,restart])for(let i=1;i<=13;i++)assert.equal(c.records()['s2e'+i]?.percent,100);
  pc.L.Timeline.update({hash:'s3e1',percent:50,time:600,duration:1200});
  await wait(1100);restart.sync.refresh();await wait(50);
  assert.equal(restart.records().s3e1.percent,50);
 }finally{pc.close();phone.close();restart.close();}
});

test('optional Lampac Storage synchronizes per-profile switches and dismissed episodes without timeline writes',async()=>{
 const server=backend(),files=new Map(),native=server.ajax;
 server.ajax=function(params){
  const u=new URL(params.url);
  if(!u.pathname.includes('/storage/'))return native.call(this,params);
  const key=u.searchParams.get('pathfile');
  if(params.type==='POST')files.set(key,params.data);
  params.success(files.has(key)?{success:true,data:files.get(key)}:{success:false,msg:'outFile'});
 };
 const a=client(server,7,{choices:true}),b=client(server,7,{choices:true}),card={id:99,name:'Show'};
 try{
  a.history.mute(card,true);b.history.syncChoices();
  assert.equal(b.history.muted(card),true);
  b.L.Account.Permit.account.profile.id=8;b.history.syncChoices();assert.equal(b.history.muted(card),false);
  b.L.Account.Permit.account.profile.id=7;b.history.mute(card,false);a.history.syncChoices();
  assert.equal(a.history.muted(card),false);
  a.history.dismiss(card,[[4,13]]);b.history.syncChoices();
  assert.equal(b.history.dismissed(card,4,13),true);assert.equal(b.history.dismissed(card,4,12),false);
  b.history.dismiss(card,[[4,12]]);a.history.syncChoices();
  assert.equal(a.history.dismissed(card,4,12),true);assert.equal(a.history.muted(card),false);
  b.L.Account.Permit.account.profile.id=8;b.history.syncChoices();assert.equal(b.history.dismissed(card,4,13),false);
  assert.equal(files.size,1);assert.deepEqual(Object.keys(JSON.parse([...files.values()][0])),['version','choices']);
 }finally{a.close();b.close();}
});
test('AnimeVost follows the active profile and title across devices, restart, delayed replies and offline changes',()=>{
 const files=new Map(),server=backend();
 let offline=false,delay=false,resume;
 server.ajax=params=>{
  const u=new URL(params.url);
  assert.equal(u.searchParams.get('path'),'lampa-view-voices');
  const key=u.searchParams.get('pathfile');
  if(offline)return params.error();
  if(params.type==='POST')files.set(key,params.data);
  const result=files.has(key)?{success:true,data:files.get(key)}:{success:false,msg:'outFile'};
  if(delay){resume=()=>params.success(result);return;}
  params.success(result);
 };
 const a=client(server,7,{choices:true}),b=client(server,7,{choices:true}),restart=client(server,7,{choices:true});
 const card={id:105009,name:'Токийские мстители',source:'tmdb',media_type:'tv'};
 try{
  const x=a.history.voices,y=b.history.voices;
  x.choose(card,'AnimeVost');y.sync();
  assert.equal(y.get({...card,source:'cub',season:5}),'AnimeVost');
  assert.equal(y.get({...card,media_type:'movie'}),'');
  assert.ok(y.matches('Anime Vost','AnimeVost'));
  assert.equal(y.matches('AnimeVost 2','AnimeVost'),false);
  b.L.Account.Permit.account.profile.id=8;y.sync();assert.equal(y.get(card),'');
  b.L.Account.Permit.account.profile.id=7;
  offline=true;y.choose(card,'Другой перевод');
  Object.assign(restart.store,structuredClone(b.store));
  const z=restart.history.voices;
  assert.equal(z.get(card),'Другой перевод');
  offline=false;restart.w.dispatchEvent(new restart.w.Event('online'));x.sync();assert.equal(x.get(card),'Другой перевод');
  delay=true;x.sync();x.choose(card,'AnimeVost');delay=false;resume();z.sync();
  assert.equal(z.get(card),'AnimeVost');
  for(const c of [a,b,restart])assert.equal(Object.keys(c.records()).length,0);
 }finally{a.close();b.close();restart.close();}
});
