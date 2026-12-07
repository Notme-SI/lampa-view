const test=require('node:test'),assert=require('node:assert/strict');
const launch=require('../src/mpv-launch.cjs');
const card={id:1396,name:'Во все тяжкие',original_name:'Breaking Bad',source:'tmdb',first_air_date:'2008-01-20'};
function fixture(options={}){
 const calls=[],timers=[],listeners={},fallback=[],external=[],notices=[];
 const root={setTimeout:fn=>timers.push(fn),encodeURIComponent,unescape,require:name=>{
   if(options.denied)throw Error('not available');
   if(name==='fs' && options.noSyncFs)throw Error('synchronous filesystem IPC must not delay launch');
   return name==='fs'?{existsSync:()=>!options.missing && !options.noPlus}:{spawn:(...args)=>{
     if(options.spawnError)throw Error('not started');
     calls.push(args);
     return {on:(name,fn)=>{
       const previous=args[name];
       args[name]=(...values)=>{previous?.(...values);fn(...values);};
     }};
   }};
 }};
 if(options.bridge)root.electronAPI={};
 if(options.process)root.process={platform:'win32'};
 if(options.microtasks)root.queueMicrotask=queueMicrotask;
 const values={lampa_view_mpv_plus:true,player:'other',player_torrent:'other',player_nw_path:'C:\\Players\\mpv.exe',...options.values};
 const L={Noty:{show:message=>notices.push(message)},Platform:{desktop:()=>!options.tv,is:name=>name==='android'&&!!options.tv},Storage:{field:name=>values[name]},
   Torserver:{toPlayUrl:url=>url.replace('&preload','&play')},Player:{getUrlQuality:()=>options.quality,
   playlist(){},play:video=>fallback.push(video),listener:{follow:(name,fn)=>listeners[name]=fn,send:(name,v)=>{if(name==='create')listeners[name]?.(v);else external.push(v);}}}};
 launch.install(L,root,options.cardProvider || (()=>card),()=>!options.disabled);
 function play(video){let aborted=false;L.Player.listener.send('create',{data:video,abort(){aborted=true;}});return aborted;}
 function tick(){while(timers.length)timers.shift()();}
 return {L,root,play,tick,calls,fallback,external,notices};
}
function context(args,options){if(options?.env?.MPV_PLUS_LAMPA_CONTEXT)return JSON.parse(options.env.MPV_PLUS_LAMPA_CONTEXT);const opt=args[0];assert.match(opt,/^--script-opts-append=mpv_plus_lampa_context=[a-f0-9]+$/);return JSON.parse(Buffer.from(opt.split('=')[2],'hex').toString('utf8'));}
test('unmodified Desktop launch passes Unicode card data without an environment or changed stream URL',()=>{
 const f=fixture(),video={url:'http://server/stream?link=abc&index=2&preload',torrent_hash:'abc',season:3,episode:2};
 assert.equal(f.play(video),true);assert.equal(f.calls.length,0);
 f.L.Player.playlist([video,{...video,url:'http://server/stream?link=abc&index=3&preload',episode:3}]);f.tick();
 assert.equal(f.calls.length,1);const [exe,args,opts]=f.calls[0];assert.equal(exe,'C:\\Players\\mpv.exe');assert.equal(opts,undefined);
 assert.equal(args.at(-1),'http://server/stream?link=abc&index=2&play');
 const data=context(args);assert.equal(data.entries[0].identity.title,'Во все тяжкие');assert.equal(data.entries[0].identity.season,3);
 assert.equal(data.entries[1].identity.episode,3);assert.equal(f.external.length,1);
 assert.equal(video.url,'http://server/stream?link=abc&index=2&preload');
});
test('the chosen quality, rather than the old video URL, is scoped to its card',()=>{
 const f=fixture({quality:'https://host/high.mkv'});f.play({url:'https://host/low.mkv',quality:{low:'low',high:'high'},season:2,episode:4});f.tick();
 assert.equal(context(f.calls[0][1]).entries[0].url,'https://host/high.mkv');assert.equal(f.calls[0][1].at(-1),'https://host/high.mkv');
});
test('Kodik S3E4 sends validated boundaries scoped to one stream without requiring an HLS probe',()=>{
 const chosen={url:'https://host/episode-4.m3u8?qa=%2F',season:3,episode:4,
  segments:{skip:[{start:0,end:125},{start:1375,end:1467}],ad:[{start:60,end:100}]}};
 const second={url:'https://host/episode-5.m3u8',season:3,episode:5,
  segments:{skip:[{start:0,end:'bad'},{start:1410,end:1450}],duration_ms:1495000}};
 const f=fixture({cardProvider:()=>({...card,id:146339})});
 assert.equal(f.play(chosen),true);f.L.Player.playlist([chosen,second]);f.tick();
 const [,args,options]=f.calls[0];
 const {entries}=context(args,options);
 assert.deepEqual(entries.map(row=>[row.identity.episode,row.url,row.segments]),[
  [4,chosen.url,[{kind:'intro',start:0,end:125},{kind:'credits',start:1375,end:1467}]],
  [5,second.url,[{kind:'credits',start:1410,end:1450}]]
 ]);
 assert.ok(!args.some(arg=>arg.startsWith('--chapters-file=')));
});
test('TV, other players, inner mode, disabled transport and unavailable spawn keep the native route',()=>{
 for(const options of [{tv:true},{disabled:true},{denied:true},{values:{player:'inner'}},{values:{player_nw_path:'C:\\vlc.exe'}}]){
   const f=fixture(options);assert.equal(f.play({url:'https://host/video.mkv'}),false);f.tick();assert.equal(f.calls.length,0);
 }
 const f=fixture();assert.equal(f.play({url:'https://host/video.mkv',launch_player:'inner'}),false);
});

test('Desktop without Node plays ordinary MPV with resume and no MPV Plus arguments',()=>{
 const options={bridge:true,noPlus:true,cardProvider:()=>null,values:{lampa_view_mpv_plus:false,player_external_fullscreen:false}};
 const f=fixture(options),video={url:'https://host/series.m3u8',timeline:{hash:'current',time:19}};
 f.L.Timeline={view:()=>({time:1240})};
 assert.equal(f.play(video),true);
 f.tick();
 assert.equal(f.calls.length,1);
 const args=f.calls[0][1];
 assert.equal(args.at(-1),video.url);
 assert.ok(args.includes('--start=1240'));
 assert.ok(!args.some(arg=>/mpv_plus|input-ipc-server|fullscreen/.test(arg)));
 assert.equal(f.external.length,1);
 f.calls[0].error();
 assert.equal(f.fallback.length,0);
 assert.equal(f.play(video),true);
 f.tick();
 assert.equal(f.calls.length,2);
 assert.equal(fixture({...options,process:true}).play(video),true);
 assert.equal(fixture({...options,values:{...options.values,player_nw_path:'C:\\vlc.exe'}}).play(video),false);
});

test('launch does not wait for filesystem IPC or timer tasks and retains the synchronously supplied playlist',async()=>{
 const f=fixture({noSyncFs:true,microtasks:true});
 const video={url:'https://host/episode-2.mkv',season:3,episode:2};
 assert.equal(f.play(video),true);assert.equal(f.calls.length,0);
 f.L.Player.playlist([video,{url:'https://host/episode-3.mkv',season:3,episode:3}]);
 await Promise.resolve();
 assert.equal(f.calls.length,1,'spawn must be reached before advancing any timer tasks');
 const data=context(f.calls[0][1]);assert.equal(data.entries.length,2);assert.equal(data.entries[1].identity.episode,3);
 assert.deepEqual(f.calls[0][1].slice(-2),[video.url,'https://host/episode-3.mkv']);
 f.tick();assert.equal(f.calls.length,1,'the old timer route must not duplicate the launch');
});
test('online resolver retains both directions, starts at the selection and ignores stale completion',()=>{
 const f=fixture();
 let resolved,done,cancelled=0;
 const episode=n=>({url:'https://host/episode-'+n+'.mkv',season:1,episode:n});
 const selected={...episode(2),playlist:[episode(1),episode(2),{...episode(3),url(){}}],
  minimalExternalPlaylist(callback){done=callback;return {list:()=>resolved,cancel(){cancelled++;}};}};
 f.play(selected);
 f.tick(); // The bounded timeout falls back to the available selected episode.
 assert.deepEqual(f.calls[0][1].filter(v=>v.startsWith('https://')),[episode(1).url,episode(2).url]);
 assert.ok(f.calls[0][1].includes('--playlist-start=1'));
 assert.equal(cancelled,1,'The deadline stops unused queued link requests');
 resolved=[episode(1),episode(2),episode(3),episode(4)];done();
 assert.equal(f.calls.length,1);
 f.calls[0].exit(0);
 f.play({...selected,minimalExternalPlaylist(callback){callback();return {list:()=>resolved};}});f.tick();
 const args=f.calls[1][1];
 assert.deepEqual(args.slice(-4),[episode(1).url,episode(2).url,episode(3).url,episode(4).url]);
 assert.ok(args.includes('--playlist-start=1'));
 assert.deepEqual(context(args).entries.map(item=>item.identity.episode),[2,1,3,4]);
});

test('mpv preserves encoded proxy URLs and encodes raw URL characters in one pass',()=>{
 const encoded='https://host/proxy?url=https%3a%2f%2fcdn.example%2Fvideo%3Ftoken%3Da%252Fb%26e%3D';
 const items=Array.from({length:12},(_,i)=>({url:encoded+(i+1),season:1,episode:i+1}));
 const raw=items[4].url+'&title=Серия 5 100%';
 items[4].url=raw;
 const f=fixture();
 f.play({...items[5],playlist:items});f.tick();
 const args=f.calls[0][1];
 const urls=items.map(({url})=>url===raw?encoded+'5&title=%D0%A1%D0%B5%D1%80%D0%B8%D1%8F%205%20100%25':url);
 assert.deepEqual(args.slice(-12),urls);
 assert.ok(args.includes('--playlist-start=5'));
 assert.equal(context(args).entries[0].url,items[5].url);
});

function chapterFixture(contentType='application/vnd.apple.mpegurl', body='#EXTM3U\n#EXT-X-VERSION:3\n', options={}){
 const f=fixture({microtasks:true,...options});
 let probes=0;
 Object.assign(f.root,{AbortController,setTimeout,clearTimeout,fetch:async(url,settings)=>{
  probes++;
  assert.equal(settings.credentials,'omit');
  assert.equal(settings.headers.Range,'bytes=0-63');
  return new Response(body,{headers:{'content-type':contentType}});
 }});
 return {f, probes:()=>probes};
}

const sampleSegments={skip:[{start:0,end:118},{start:1560,end:1668}]};

test('mpv+ gives only the selected HLS episode validated chapters and retains queue order',async()=>{
 const {f,probes}=chapterFixture();
 const items=[5,6,7].map(episode=>({season:1,episode,url:`https://host/${episode}.m3u8?sign=a%2Fb`,segments:sampleSegments,timeline:{hash:'episode-'+episode,time:17}}));
 const reads=[];
 f.L.Timeline={view(hash){reads.push(hash);return {time:41};}};
 assert.equal(f.play({...items[1],playlist:items}),true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(probes(),1);
 const args=f.calls[0][1];
 const chapter=args.find(arg=>arg.startsWith('--chapters-file=hex://'));
 const content=Buffer.from(chapter.split('://')[1],'hex').toString('ascii');
 assert.deepEqual(args.slice(-7),[items[0].url,'--{',chapter,'--start=41',items[1].url,'--}',items[2].url]);
 assert.deepEqual(reads,['episode-6']);
 assert.ok(args.includes('--playlist-start=1'));
 assert.deepEqual([...content.matchAll(/START=(\d+)\nEND=\d+\ntitle=(\w+)/g)].map(([,start,title])=>[Number(start),title]),
  [[0,'Opening'],[118000,'Episode'],[1560000,'Credits'],[1668000,'Episode']]);
});

test('unknown, mislabeled and already chaptered media keep the ordinary launch',async()=>{
 const cases=[
  {mime:'video/mp4',url:'https://host/episode.m3u8',probed:true},
  {body:'unrelated data',url:'https://host/episode.m3u8',probed:true},
  {url:'https://host/episode.mp4'},
  {url:'https://host/episode.mkv'},
  {url:'https://host/episode.m3u8',chapters:[{time:0,title:'Original'}]},
  {url:'https://host/episode.m3u8',segments:{skip:[{start:'0\ntitle=x',end:118},{start:1560,end:1668}]}},
  {url:'https://host/episode.m3u8',segments:{skip:sampleSegments.skip,duration_ms:1700000}},
  {url:'https://host/episode.m3u8',options:{noPlus:true}}
 ];
 for(const {mime,body,probed,options,...video} of cases){
  const {f,probes}=chapterFixture(mime,body,options);
  assert.equal(f.play({season:1,episode:6,segments:sampleSegments,...video}),true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(probes(),probed?1:0);
  assert.equal(f.calls[0][1].at(-1),video.url);
  assert.ok(!f.calls[0][1].some(arg=>arg.includes('chapters-file')));
 }
});

test('a stalled HLS check is cancelled and leaves ordinary playback available',async()=>{
 const {f}=chapterFixture();
 let signal,expire;
 f.root.setTimeout=callback=>{expire=callback;};
 f.root.fetch=(url,options)=>{signal=options.signal;return new Promise(()=>{});};
 const video={season:1,episode:6,url:'https://host/episode.m3u8',segments:sampleSegments};
 assert.equal(f.play(video),true);
 await new Promise(resolve=>setImmediate(resolve));
 expire();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(signal.aborted,true);
 assert.equal(f.calls[0][1].at(-1),video.url);
 assert.ok(!f.calls[0][1].some(arg=>arg.includes('chapters-file')));
});

test('the Windows argument budget uses the same encoding as the signed proxy URLs it launches',()=>{
 const f=fixture(),items=Array.from({length:12},(_,i)=>({url:'https://host/proxy?token='+'%2F'.repeat(650)+'&episode='+(i+1),season:1,episode:i+1}));
 f.play({...items[5],playlist:items});f.tick();
 const [exe,args,options]=f.calls[0];
 assert.deepEqual(args.slice(-12),items.map(({url})=>url));
 assert.ok(args.includes('--playlist-start=5'));
 assert.equal(context(args,options).entries.length,12);
 assert.ok(exe.length+args.join(' ').length<28000);
});

test('a late selected episode keeps its nearest previous/next entries inside the Windows argument budget',()=>{
 for(const padding of [0,900]){
  const f=fixture(),items=Array.from({length:200},(_,i)=>({url:'https://host/episode-'+(i+1)+'.mkv'+(padding?'?token='+'x'.repeat(padding):''),season:1,episode:i+1}));
  f.play({...items[149],playlist:items});f.tick();const args=f.calls[0][1],urls=args.filter(s=>s.startsWith('https://'));
  const start=Number(args.find(s=>s.startsWith('--playlist-start=')).split('=')[1]);
  assert.equal(urls[start],items[149].url);assert.ok(urls.includes(items[148].url));assert.ok(urls.includes(items[150].url));
  assert.ok(urls.length<=40);assert.ok(urls.join(' ').length<26000);if(!padding)assert.equal(context(args).entries[0].identity.episode,150);
 }
});

test('a missing selected entry is inserted between known episodes without mutating native cells',()=>{
 const f=fixture(),items=[1,3].map(n=>({url:'https://host/'+n+'.mkv',season:'1',episode:String(n)})),before=JSON.stringify(items);
 f.play({url:'https://host/2.mkv',season:1,episode:2,playlist:[items[0],items[0],{url(){},season:1,episode:4},items[1]]});f.tick();
 const args=f.calls[0][1];assert.deepEqual(args.filter(s=>s.startsWith('https://')),['https://host/1.mkv','https://host/2.mkv','https://host/3.mkv']);assert.ok(args.includes('--playlist-start=1'));assert.equal(JSON.stringify(items),before);
});
test('long signed episode URLs retain the selected identity and every launched playlist identity',()=>{
 const f=fixture(),items=Array.from({length:9},(_,i)=>({url:'https://host/proxy/'+('x'.repeat(4700))+'episode-'+(i+1)+'.m3u8',season:3,episode:i+1,title:'Серия '+(i+1)}));
 f.play({...items[3],playlist:items});f.tick();
 const args=f.calls[0][1],urls=args.filter(v=>v.startsWith('https://'));
 const payload=context(args,f.calls[0][2]),start=Number(args.find(s=>s.startsWith('--playlist-start='))?.split('=')[1] || 0);
 assert.equal(urls[start],items[3].url);
 assert.equal(payload.entries[0].identity.episode,4);
 assert.ok(args.join(' ').length+f.calls[0][0].length<28000);
 assert.equal(payload.entries.length,urls.length);
 for(const url of urls)assert.equal(payload.entries.find(row=>row.url===url).identity.episode,items.find(row=>row.url===url).episode);
 assert.ok(urls.length<items.length,'Bound the playlist to preserve per-file coordinates');
});
test('spawn failure does not start another player; a superseded pending launch never starts',()=>{
 const failed=fixture({spawnError:true});failed.play({url:'https://host/a.mkv'});failed.tick();assert.equal(failed.fallback.length,0);
 const f=fixture();f.play({url:'https://host/old.mkv'});f.play({url:'https://host/new.mkv'});f.tick();assert.equal(f.calls.length,1);assert.equal(f.calls[0][1].at(-1),'https://host/new.mkv');
 f.calls[0].error();f.calls[0].error();assert.equal(f.fallback.length,0);
});
test('repeat clicks show feedback without opening a second process and allow retry after exit',()=>{
 const f=fixture(),video={url:'https://host/movie.m3u8'};
 assert.equal(f.play(video),true);
 assert.deepEqual(f.notices,[],'Host notifications are untouched');
 assert.equal(f.play(video),true);f.tick();
 assert.equal(f.calls.length,1);
 assert.ok(f.calls[0][1].includes('--force-window=immediate'));
 assert.equal(f.play(video),true);f.tick();
 assert.equal(f.calls.length,1);
 assert.deepEqual(f.notices,[]);
 f.calls[0].exit(2);
 assert.deepEqual(f.notices,[]);
 f.play(video);f.tick();assert.equal(f.calls.length,2);
});
test('oversized optional metadata is dropped without blocking playback',()=>{
 assert.equal(launch.option({value:'x'.repeat(11001)},v=>v),'');
 const f=fixture();f.play({url:'https://host/'+'x'.repeat(15000)});f.tick();assert.equal(f.fallback.length,1);
});
test('another extension can cancel playback before the additional transport runs',()=>{
 const f=fixture();f.L.Player.listener.follow('create',event=>event.abort());
 assert.equal(f.play({url:'https://host/blocked.mkv'}),true);f.tick();assert.equal(f.calls.length,0);
});
test('navigating to another card before spawn cannot attach that card to the previous video',()=>{
 let active=card;const f=fixture({cardProvider:()=>active});f.play({url:'https://host/episode.mkv',season:3,episode:2});
 active={...card,id:99,name:'Another show'};f.tick();assert.equal(context(f.calls[0][1]).entries[0].identity.tmdb_id,1396);
});


test('MPV Plus is detected from the selected installation without the old toggle',()=>{
 for(const value of [false,undefined,true]){
  const f=fixture({values:{lampa_view_mpv_plus:value}});f.play({url:'https://host/episode-2.mkv',season:1,episode:2});f.tick();
  assert.equal(context(f.calls[0][1]).entries[0].identity.episode,2);assert.ok(!f.calls[0][1].includes('--fullscreen'),'Keep MPV Plus window settings');
 }
});
test('six signed online links keep all six entries through the native Desktop environment',()=>{
 const f=fixture(),queue=Array.from({length:6},(_,i)=>({url:'https://host/episode-'+(i+1)+'?signed='+('a'.repeat(2600)),season:1,episode:i+1}));
 assert.equal(f.play(queue[2]),true);f.L.Player.playlist(queue);f.tick();
 const [exe,args,opts]=f.calls[0],data=JSON.parse(opts.env.MPV_PLUS_LAMPA_CONTEXT);
 assert.equal(data.entries.length,6);assert.deepEqual(data.entries.map(e=>e.identity.episode).sort((a,b)=>a-b),[1,2,3,4,5,6]);
 assert.equal(args.filter(arg=>arg.startsWith('https://')).length,6);assert.ok(args.includes('--playlist-start=2'));assert.ok(exe.length+args.join(' ').length<28000);
 assert.ok(!args.some(arg=>arg.startsWith('--script-opts-append=mpv_plus_lampa_context=')));
 const token=args.find(arg=>arg.startsWith('--script-opts-append=mpv_plus_lampa_progress_token=')).split('=').at(-1);
 assert.ok(args.some(arg=>arg.startsWith('--term-status-msg=['+token+'] ')));
});
