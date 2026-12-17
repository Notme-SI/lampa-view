const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{JSDOM}=require('jsdom'),esbuild=require('esbuild');
const {progressChannel}=require('../src/mpv-progress.cjs');
function bundle(name){return esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'iife',globalName:'TestModule'}).outputFiles[0].text;}
function events(){const hooks={};return {follow(name,fn){(hooks[name] ||= []).push(fn);},send(name,event){for(const fn of hooks[name] || [])fn(event);}};}

test('native online launch inherits linked episode progress without creating a viewing record',async()=>{
 const host=await require('./fixtures/native-lampa.cjs')({deferPlugin:true});
 try{
  const {L,w}=host,card={id:146339,name:'Пощади меня, великий господин!',original_name:'大王饶命',source:'tmdb',media_type:'tv'};
  w.eval(bundle('online-state'));const online=w.TestModule.default(L);
  w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true,undefined,online);
  const native=L.Utils.hash('21'+card.original_name),saved={hash:'provider-s2e1',card:'tv_146339',season:2,episode:1,percent:13,time:77,duration:600};
  L.Timeline.update(saved);
  const before=JSON.stringify(L.Storage.get(L.Timeline.filename(),{}));
  const launch=(options={})=>{
   const video={card,season:2,episode:1,isonline:true,timeline:L.Timeline.view(native),...options};
   L.Player.listener.send('start',video);return video.timeline;
  };
  const resume=launch();
  assert.equal(resume.hash,native);assert.equal(resume.time,77);assert.equal(resume.percent,13);assert.equal(resume.duration,600);
  assert.equal(launch({episode:2}).time,0);
  assert.equal(launch({card:{...card,id:4321,name:'Independent',original_name:'Independent'}}).time,0);
  assert.equal(launch({torrent_hash:'a'.repeat(40)}).time,0);
  assert.equal(launch({isonline:false}).time,0);
  assert.equal(JSON.stringify(L.Storage.get(L.Timeline.filename(),{})),before);
  L.Timeline.update({...saved,hash:native,percent:20,time:120});
  assert.equal(launch().time,120,'The launch keeps a position already available to the native player');
  assert.deepEqual(host.errors,[]);
 }finally{host.close();}
});

test('automatic terminal skip saves confirmed completion and only follows the next-episode preference',async()=>{
 const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
 try{
  let item,nextEnabled=true,nextCount=0;const writes=[],media={currentTime:0,duration:1900};
  const player={listener:events(),playdata:()=>item},video={listener:events(),video:()=>media};
  const playlist={canNext:()=>true,next(){nextCount++;},position:()=>0};
  const L={Player:player,PlayerVideo:video,PlayerPlaylist:playlist,Storage:{get:(key,def)=>def,field:key=>key==='playlist_next'&&nextEnabled}};
  w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true);
  function start(skip){
   item={timeline:{hash:'fixture',handler:(percent,time,duration)=>writes.push({percent,time,duration})},segments:{duration_ms:1900000,skip}};
   player.listener.send('start',item);
  }
  async function tick(from,to){media.currentTime=from;video.listener.send('timeupdate',{current:from,duration:1900});media.currentTime=to;await Promise.resolve();}
  start([{start:1745,end:1896}]);await tick(1745,1745);assert.equal(nextCount,0);assert.ok(writes.every(x=>x.percent!==100));
  await tick(1746,1896);assert.deepEqual(writes.at(-1),{percent:100,time:1900,duration:1900});assert.equal(nextCount,1);
  await tick(1747,1896);assert.equal(nextCount,1,'Duplicate media updates do not skip two episodes');
  start([{start:20,end:80}]);await tick(20,80);assert.equal(nextCount,1,'An intro is not credited as an episode');
  nextEnabled=false;start([{start:1745,end:1896}]);await tick(1745,1896);
  assert.deepEqual(writes.at(-1),{percent:100,time:1900,duration:1900});assert.equal(nextCount,1);
 }finally{w.close();}
});

test('an explicit valid closing skip finishes without auto-next, unlike opening, pause or a normal seek',()=>{
 const dom=new JSDOM('<div class="player"><button class="player-skip"></button></div>',{runScripts:'outside-only'}),w=dom.window;
 try{
  let called=0,playing;const writes=[],media={currentTime:0,duration:1900};
  const player={listener:events(),playdata:()=>playing},video={listener:events(),video:()=>media};
  const playlist={canNext:()=>true,next(){called++;},position:()=>0};
  const L={Player:player,PlayerVideo:video,PlayerPlaylist:playlist,Storage:{get:()=> 'user',field:()=>false}};
  w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true);
  playing={timeline:{hash:'fixture',handler:(percent,time,duration)=>writes.push({percent,time,duration})},segments:{duration_ms:1900000,skip:[{start:1745,end:1896}]}};
  player.listener.send('start',playing);assert.deepEqual(writes,[]);
  media.currentTime=1745;video.listener.send('timeupdate',{current:1745,duration:1900});
  video.listener.send('pause',{});assert.ok(writes.every(x=>x.percent!==100));assert.equal(media.currentTime,1745);
  media.currentTime=1200;video.listener.send('timeupdate',{current:1200,duration:1900});assert.equal(called,0);
  const button=w.document.querySelector('.player-skip');button.addEventListener('hover:enter',()=>playlist.next());
  media.currentTime=1746;button.dispatchEvent(new w.Event('hover:enter',{bubbles:true}));
  assert.equal(media.currentTime,1896);assert.deepEqual(writes.at(-1),{percent:100,time:1900,duration:1900});assert.equal(called,0);
 }finally{w.close();}
});

test('torrent auto-next callback keeps episode identity through an old native host and page restart',async()=>{
 const native=require('./fixtures/native-lampa.cjs');
 const card={id:95403,name:'Периферийные устройства',original_name:'The Peripheral',source:'tmdb',media_type:'tv'};
 let cache;
 const first=await native({deferPlugin:true});
 try{
  const {L,w}=first;w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true);
  const playlist=Array.from({length:110},(_,i)=>({card,season:1,episode:i+1,url:'http://server/stream?index='+(i+1),torrent_hash:'a'.repeat(40),timeline:L.Timeline.view('torrent-file-'+(i+1))}));
  let payload;L.Platform.is=name=>name==='android';L.Platform.desktop=()=>false;L.Storage.set('player_torrent','android');
  w.AndroidJS={appVersion:()=> 'test-999',openPlayer(url,json){payload=JSON.parse(json);}};
  L.Player.play({...playlist[5],playlist});
  assert.ok(payload,'The real native Player → Android.openPlayer serializes this torrent');
  assert.equal(payload.playlist[109].timeline.card,'tv_95403','All serialized files are bound before native Android launch, including auto-next beyond item 100');
  assert.equal(Object.keys(L.Storage.get(L.Timeline.filename(),{})).length,0,'Binding a playlist never marks it watched');
  L.Timeline.update({hash:'torrent-file-6',percent:50,time:1200,duration:2400});
  assert.equal(L.Storage.get(L.Timeline.filename(),{})['torrent-file-6'].episode,6,'Old native update must not discard episode metadata');
  cache=JSON.parse(JSON.stringify(L.Storage.get('minimal_playback_links_v1',[])));
 }finally{first.close();}
 const second=await native({deferPlugin:true,initialStorage:{minimal_playback_links_v1:cache}});
 try{
  const {L,w}=second;w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true);
  let observed;L.Timeline.listener.follow('update',event=>observed={...event.data.road});
  // This is the native Android report shape: it carries only the file hash.
  L.Timeline.update({hash:'torrent-file-110',percent:25,time:600,duration:2400});
  assert.equal(observed.card,'tv_95403');assert.equal(observed.episode,110,'Sync subscribers receive linked metadata in the original native event');
  assert.equal(observed.torrentHash,'a'.repeat(40));
  w.eval(bundle('online-state'));const online=w.TestModule.default(L);
  assert.equal(online.lastWatched(card).episode,110);assert.equal(online.lastWatched(card).time,600);
  assert.deepEqual(second.errors,[]);
 }finally{second.close();}
});

test('TV playback saves measured episode progress before close and keeps profile/card coordinates',()=>{
 const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
 try{
  let clock=100,profile=7,playing;w.Date.now=()=>clock;
  const records={},card={id:95403,name:'Периферийные устройства',original_name:'The Peripheral',source:'tmdb',media_type:'tv'};
  const L={Activity:{active:()=>({card})},Storage:{get:(file,def)=>records[file] || def},Player:{listener:events(),playdata:()=>playing,playlist(){}},PlayerVideo:{listener:events()},Timeline:{filename:()=> 'file_view_'+profile,update(value){const rows=records[this.filename()] ||= {};rows[value.hash]={...value,updated:clock};}},Utils:{hash:v=>v}};
  w.eval(bundle('playback-progress'));const api=w.TestModule.default(L,()=>true);
  const timeline={hash:'provider-file-6',profile:7,handler(percent,time,duration){const rows=records[L.Timeline.filename()] ||= {};rows[this.hash]={percent,time,duration,updated:clock};}};
  const video={url:'http://example/6',season:1,episode:6,timeline};
  L.Player.listener.send('create',{data:video});assert.deepEqual(records,{},'Opening a file must not mark it watched');
  playing=video;timeline.time=120;L.Player.listener.send('start',video);L.PlayerVideo.listener.send('timeupdate',{current:0.2,duration:2400});
  assert.deepEqual(records,{},'The first frame must not overwrite a pending resume seek');
  L.PlayerVideo.listener.send('timeupdate',{current:120,duration:2400});
  assert.equal(records.file_view_7['provider-file-6'].card,'tv_95403');assert.equal(records.file_view_7['provider-file-6'].episode,6);assert.equal(records.file_view_7['provider-file-6'].percent,5);
  clock+=100;L.PlayerVideo.listener.send('timeupdate',{current:121,duration:2400});assert.equal(records.file_view_7['provider-file-6'].time,120,'Checkpoints are throttled');
  L.PlayerVideo.video=()=>({currentTime:122,duration:2400});
  L.PlayerVideo.listener.send('pause',{});
  assert.equal(records.file_view_7['provider-file-6'].time,122,'Pause saves the measured position during the throttle interval');
  assert.equal(records.file_view_7['provider-file-6'].percent,5,'Pausing leaves the episode partially watched');
  clock+=10000;L.PlayerVideo.listener.send('timeupdate',{current:240,duration:2400});assert.equal(records.file_view_7['provider-file-6'].time,240);
  w.eval(bundle('online-state'));const online=w.TestModule.default(L);assert.equal(online.lastWatched(card).episode,6,'An opaque provider hash is read through its stable card link');
  assert.deepEqual({...online.resume(card)},{season:1,episode:6,time:240,percent:10});
  profile=8;clock+=20000;L.PlayerVideo.listener.send('timeupdate',{current:270,duration:2400});api.stop();assert.equal(records.file_view_8,undefined,'A profile switch cannot receive the old playback');
 }finally{w.close();}
});

test('opening the same torrent links older movie and episode checkpoints without changing their timestamps',async()=>{
 const native=require('./fixtures/native-lampa.cjs'),host=await native({deferPlugin:true});
 try{
  const {L,w}=host;w.eval(bundle('playback-progress'));w.TestModule.default(L,()=>true);
  const hash=L.Utils.hash('Some release/Film.m2ts'),release='b'.repeat(40);
  const card={id:1058424,title:'Надежда',original_title:'Hope',media_type:'movie',source:'tmdb'};
  L.Timeline.update({hash,percent:43,time:2400,duration:5580,updated:123,received:true});
  L.Listener.send('torrent_file',{type:'render',element:{card,torrent_hash:release,timeline:L.Timeline.view(hash)}});
  const saved=L.Storage.get(L.Timeline.filename(),{})[hash];
  assert.equal(saved.updated,123);assert.equal(saved.card,'movie_1058424');assert.equal(saved.torrentHash,release);
  w.eval(bundle('online-state'));const online=w.TestModule.default(L);
  assert.equal(online.reader({...card,source:'cub'})(0,0).time,2400);
  const unwatched=L.Timeline.view(hash+1);
  L.Listener.send('torrent_file',{type:'render',element:{card,torrent_hash:release,timeline:unwatched}});
  assert.equal(L.Storage.get(L.Timeline.filename(),{})[hash+1],undefined);
  const series={id:54,name:'Series',original_name:'Series',source:'tmdb'};
  L.Timeline.update({hash:'legacy-fifth',percent:100,time:2400,duration:2400,updated:234,received:true});
  L.Listener.send('torrent_file',{type:'render',element:{card:series,season:1,episode:5,torrent_hash:release,timeline:L.Timeline.view('legacy-fifth')}});
  assert.equal(online.lastWatched(series).episode,5);
  assert.equal(online.lastWatched(series).updated,234);
  assert.deepEqual(host.errors,[]);
 }finally{host.close();}
});

test('mpv reports persist exact files, handle split streams and flush on exit without cross-profile writes',()=>{
 let profile=7;const writes=[],handlers={stdout:{},stderr:{},process:{}};
 const timeline=hash=>({hash,handler:(percent,time,duration)=>writes.push({hash,percent,time,duration})});
 const first={url:'http://example/episode-6',timeline:timeline('six')},second={url:'http://example/episode-7',timeline:timeline('seven')};
 const L={Timeline:{filename:()=> 'file_view_'+profile}},channel=progressChannel(L,{TextDecoder},[first,second],()=>true);
 channel.attach({on:(event,fn)=>handlers.process[event]=fn,stdout:{on:(event,fn)=>handlers.stdout[event]=fn},stderr:{on:(event,fn)=>handlers.stderr[event]=fn}});
 const marker=channel.args.find(arg=>arg.startsWith('--term-status-msg=')).split('=')[1].split('${')[0];
 handlers.stdout.data(marker+'120|2400|http://example/unknown\n');assert.equal(writes.length,0);
 handlers.stdout.data(Buffer.from(marker+'12'));handlers.stdout.data(Buffer.from('0|2400|http://example/episode-6\r'));
 assert.deepEqual(writes[0],{hash:'six',percent:5,time:120,duration:2400});
 handlers.stderr.data(marker+'180|2400|http://example/episode-6\n');
 handlers.stdout.data(marker+'60|1200|http://example/episode-7\n');assert.ok(writes.some(row=>row.hash==='six' && row.time===180));
 handlers.stderr.data(marker+'900|1200|http://example/episode-7');handlers.process.exit();handlers.process.close();
 assert.deepEqual(writes.at(-1),{hash:'seven',percent:75,time:900,duration:1200});
 const other=progressChannel(L,{TextDecoder},[first],()=>true),callbacks={};other.attach({stdout:{on:(event,fn)=>callbacks[event]=fn}});
 profile=8;const otherMarker=other.args.find(arg=>arg.startsWith('--term-status-msg=')).split('=')[1].split('${')[0],before=writes.length;
 callbacks.data(otherMarker+'500|2400|http://example/episode-6\n');other.finish();assert.equal(writes.length,before);
});

test('mpv auto-next recognizes renamed TorrServer stream paths without accepting another torrent or server',()=>{
 const writes=[],hash='a'.repeat(40),url='http://localhost:8090/proxy/stream/Episode%208.mkv?link='+hash+'&index=8&play';
 const channel=progressChannel({Timeline:{filename:()=> 'file_view_1'}},{TextDecoder},[{url,timeline:{hash:'eight',handler:(percent,time)=>writes.push({percent,time})}}],()=>true);
 let receive;channel.attach({stdout:{on:(name,fn)=>receive=fn}});
 const marker=channel.args.find(a=>a.startsWith('--term-status-msg=')).split('=')[1].split('$'+'{')[0];
 for(const other of ['http://other:8090/proxy/stream?link='+hash+'&index=8&play','http://localhost:8090/proxy/stream?link='+'b'.repeat(40)+'&index=8&play','http://localhost:8090/proxy/stream?link='+hash+'&index=7&play'])receive(marker+'1500|3000|'+other+'\n');
 assert.equal(writes.length,0);
 receive(marker+'1500|3000|http://localhost:8090/proxy/stream?index=8&link='+hash+'&play\n');
 assert.deepEqual(writes,[{percent:50,time:1500}]);channel.finish();
});

test('mpv+ confirms the exact completed episode and drains records remaining after exit',()=>{
 const writes=[],bindings={};
 const item=(episode,url)=>({url,timeline:{hash:episode,handler:(percent,time,duration)=>writes.push({episode,percent,time,duration})}});
 const first=item('one','http://example/серия-1'),next=item('two','http://example/серия-2');
 const channel=progressChannel({},globalThis,[first,next],()=>true);
 channel.attach({stdout:{on:(_,receive)=>bindings.receive=receive},on:(name,fn)=>bindings[name]=fn});
 const marker='['+channel.token+'] ';
 bindings.receive(marker+'28|36|'+first.url+'\n');
 bindings.receive(marker+'completed|32|36|'+first.url+'\n');
 bindings.receive(marker+'completed|36|36|http://example/foreign\n');
 bindings.receive(marker+'3|45|'+next.url+'\n');
 assert.equal(writes.length,2);
 bindings.exit();
 const final=Buffer.from(marker+'completed|36|36|'+first.url+'\n');
 const split=final.indexOf(Buffer.from('с'))+1;
 bindings.receive(final.subarray(0,split));
 bindings.receive(final.subarray(split));
 bindings.receive(marker+'29|36|'+first.url+'\n');
 bindings.close();
 assert.deepEqual(writes.filter(row=>row.episode==='one').at(-1),{episode:'one',percent:100,time:36,duration:36});
 assert.deepEqual(writes.filter(row=>row.episode==='two').at(-1),{episode:'two',percent:7,time:3,duration:45});
});

test('a scene after the credits stays incomplete even past the watched threshold',()=>{
 const writes=[];
 const url='http://example/post-credits';
 const channel=progressChannel({},globalThis,[{url,timeline:{hash:'one',handler:(percent,time)=>writes.push({percent,time})}}],()=>true);
 let receive;
 channel.attach({stdout:{on:(_,fn)=>receive=fn}});
 const send=(kind,time)=>receive('['+channel.token+'] '+kind+time+'|100|'+url+'\n');
 send('',89);send('post-credits|',96);send('',99);channel.finish();
 assert.deepEqual(writes,[{percent:89,time:89},{percent:89,time:96},{percent:89,time:99}]);
});


test('EOF is saved before native auto-next and a stale close checkpoint cannot undo completion',()=>{
 const d=new JSDOM('<video></video>',{runScripts:'outside-only'}),w=d.window;try{
  let playing;const writes=[],media=w.document.querySelector('video'),L={Storage:{get:(k,v)=>v},Activity:{active:()=>({})},Player:{listener:events(),playdata:()=>playing},PlayerVideo:{listener:events(),video:()=>media},Timeline:{filename:()=> 'file_view'}};
  Object.defineProperty(media,'duration',{value:1200,configurable:true});
  const make=hash=>({timeline:{hash,handler(percent,time,duration){writes.push({hash,percent,time,duration});}}});
  w.eval(bundle('playback-progress'));const api=w.TestModule.default(L,()=>true),first=make('one'),next=make('two');playing=first;L.Player.listener.send('start',first);L.PlayerVideo.listener.send('loadeddata');
  L.PlayerVideo.listener.send('timeupdate',{current:1140,duration:1200});
  media.addEventListener('ended',()=>{playing=next;L.Player.listener.send('start',next);});
  media.dispatchEvent(new w.Event('ended'));
  assert.equal(writes.filter(r=>r.hash==='one').at(-1).percent,100);assert.equal(writes.filter(r=>r.hash==='one').at(-1).time,1200);assert.ok(!writes.some(r=>r.hash==='two'),'EOF belongs to the old episode only');
  L.PlayerVideo.listener.send('timeupdate',{current:1150,duration:1200});Object.assign(next.timeline,{percent:100,time:1200,duration:1200});L.Player.listener.send('close');
  assert.equal(writes.filter(r=>r.hash==='two').at(-1).percent,100);assert.equal(writes.filter(r=>r.hash==='two').at(-1).time,1200);api.stop();
 }finally{w.close();}
});

test('the native credits control completes the previous file only when the next file starts',()=>{
 const dom=new JSDOM('<div class="player"><div class="player-skip"></div><video></video></div>',{runScripts:'outside-only'}),w=dom.window;
 try{
  const media=w.document.querySelector('video'),button=w.document.querySelector('.player-skip'),writes=[],viewed=[];
  Object.defineProperty(media,'duration',{value:2400});
  const player=events(),video=events(),make=hash=>({timeline:{hash,handler(percent,time){writes.push([hash,percent,time]);}},viewed:time=>viewed.push([hash,time])});
  let first=make('1'),next=make('2'),playing=first;
  const playlist={get:()=>[first,next],position:()=>0,canNext:()=>true,next(){}};
  const L={Storage:{get:(k,d)=>d},Player:{listener:player,playdata:()=>playing},PlayerVideo:{listener:video,video:()=>media},PlayerPlaylist:playlist,Timeline:{filename:()=> 'file_view'}};
  w.eval(bundle('playback-progress'));const api=w.TestModule.default(L,()=>true);
  function start(item){playing=item;player.send('start',item);}
  function progress(){video.send('timeupdate',{current:2090,duration:2400});}
  start(first);video.send('loadeddata');progress();
  playlist.next();player.send('destroy');start(next);
  assert.deepEqual(writes.at(-1),['1',87,2090],'A normal playlist jump preserves the measured position');
  first=make('3');next=make('4');start(first);progress();
  button.dispatchEvent(new w.Event('hover:enter'));playlist.next();player.send('destroy');
  assert.deepEqual(writes.at(-1),['3',87,2090],'Without a successful transition the episode is still partial');
  start(next);
  assert.deepEqual(writes.at(-1),['3',100,2400]);assert.deepEqual(viewed,[['3',2400]]);
  api.stop();
 }finally{w.close();}
});

test('built-in TV playback saves episode five to TorrServer before closing or starting episode six',()=>{
 const d=new JSDOM('<video></video>',{runScripts:'outside-only'}),w=d.window;
 try{
  const media=w.document.querySelector('video'),writes=[],player=events(),video=events();
  let clock=1000,playing,profile=1,endpoint='http://server:8090',trackTimecode=true;
  w.Date.now=()=>clock;
  Object.defineProperty(media,'duration',{value:2400});
  const L={Storage:{get:(k,value)=>value,set(){},field:()=>trackTimecode},
   Player:{listener:player,playdata:()=>playing},PlayerVideo:{listener:video,video:()=>media},
   Timeline:{filename:()=> 'file_view_'+profile},Reguest:function(){this.clear=()=>{};},
   Torserver:{url:()=>endpoint,viewedSet:(...args)=>writes.push(args)}};
  const hash='a'.repeat(40),card={id:54,original_name:'Series',source:'tmdb'};
  const episode=(n,index)=>({card,season:1,episode:n,torrent_hash:hash,
   url:'http://server:8090/stream?link='+hash+'&index='+index, timeline:{hash:'ep'+n,handler(){}},
   viewed:time=>writes.push([hash,index,time])});
  w.eval(bundle('torrserver-progress'));const torrents=w.TestModule.default(L,()=>true);
  w.eval(bundle('playback-progress'));const playback=w.TestModule.default(L,()=>true,torrents);
  function start(item){playing=item;player.send('start',item);}
  function sample(time){video.send('timeupdate',{current:time,duration:2400});}
  const fifth=episode(5,9),sixth=episode(6,11);
  start(fifth);video.send('loadeddata');
  assert.deepEqual(writes,[],'Opening the file must not create a server checkpoint');
  sample(600);
  clock+=10000;sample(610);
  assert.deepEqual(writes,[[hash,9,600]],'The server gets an early checkpoint and subsequent writes are throttled');
  media.addEventListener('ended',()=>start(sixth),{once:true});
  media.dispatchEvent(new w.Event('ended'));
  fifth.viewed(0);
  assert.deepEqual(writes,[[hash,9,600],[hash,9,2400]],'Auto-next preserves the completed episode, using its file index');
  trackTimecode=false;sample(10);assert.equal(writes.length,2);
  trackTimecode=true;clock+=10000;sample(20);assert.deepEqual(writes.at(-1),[hash,11,20]);
  endpoint='http://other:8090';clock+=30000;sample(50);assert.equal(writes.length,3);
  endpoint='http://server:8090';profile=2;player.send('close');assert.equal(writes.length,3);
  playback.stop();torrents.stop();
 }finally{w.close();}
});
