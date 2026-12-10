const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
const {identity}=require('../src/identity.cjs');

test('only the verified native CUB movie or TV route supplies a missing TMDB ID',async()=>{
 const f=await native({built:true,prepare(w,L){
  L.Api.sources.cub.full=(params,done)=>done({movie:{id:params.id,source:'cub',name:'Fixture',media_type:'tv'}});
 }});
 try{
  const {L}=f;
  for(const id of [273552,299981]){
   const card=(await new Promise(resolve=>L.Api.sources.cub.full({method:'tv',id},resolve))).movie;
   assert.equal(identity(card).tmdb_id,id);
  }
  const alternate=(await new Promise(resolve=>L.Api.sources.cub.full({method:'kinopoisk',id:888},resolve))).movie;
  assert.equal(identity(alternate).tmdb_id,undefined);
  assert.equal(identity({...alternate,tmdb_id:1396}).tmdb_id,1396);
  assert.equal(identity({source:'cub',id:1234,name:'Unverified'}).tmdb_id,undefined);
 }finally{f.close();}
});

test('native MPV Plus launch reads the current Timeline for the selected episode only',async()=>{
 const launches=[];
 const f=await native({built:true,prepare(w,L){
  L.Platform.desktop=()=>true;
  L.Platform.is=()=>false;
  L.Storage.set('player','other');L.Storage.set('player_nw_path','C:\\Players\\mpv+.exe');
  w.require=name=>name==='fs'?{existsSync:()=>true}:{spawn:(...args)=>{launches.push(args);return {on(){}};}};
 }});
 try{
  const {L}=f,card={id:146339,name:'Пощади меня, великий господин!',original_name:'大王饶命',source:'tmdb',media_type:'tv'};
  const queue=[[1,12],[2,1],[2,2]].map(([season,episode])=>{
   const hash=L.Utils.hash(''+season+episode+card.original_name);
   return {card,season,episode,isonline:true,url:`https://fixture.invalid/s${season}e${episode}.mkv`,timeline:L.Timeline.view(hash)};
  });
  const [previous,selected,next]=queue;
  assert.equal(String(selected.timeline.hash),'2108672310');
  selected.timeline.time=17;
  L.Timeline.update({hash:selected.timeline.hash,time:41,duration:112,percent:37});
  L.Timeline.update({hash:previous.timeline.hash,time:65,duration:112,percent:58});
  const view=L.Timeline.view,reads=[];
  L.Timeline.view=function(hash){reads.push(hash);return view.apply(this,arguments);};
  async function play(video){
   L.Player.play(video);
   L.Player.playlist(queue);
   await new Promise(resolve=>setImmediate(resolve));
   return launches.at(-1);
  }
  const [exe,args]=await play(selected);
  assert.equal(exe,'C:\\Players\\mpv+.exe');
  assert.ok(args.includes('--playlist-start=1'));
  assert.deepEqual(Array.from(args.slice(-6)),[previous.url,'--{','--start=41',selected.url,'--}',next.url]);
  assert.deepEqual(reads,[selected.timeline.hash]);
  assert.equal(selected.timeline.time,17,'Building command arguments does not edit the launch snapshot');
  const [,clean]=await play(next);
  assert.ok(clean.includes('--playlist-start=2'));
  assert.deepEqual(Array.from(clean.slice(-3)),queue.map(item=>item.url));
  assert.ok(!clean.some(value=>value.startsWith('--start=')));
  assert.deepEqual(reads,[selected.timeline.hash,next.timeline.hash]);
  assert.equal(launches.length,2);
  assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('real native Lampa launches mpv once through unmodified Desktop APIs and keeps Android untouched',async()=>{
 const launches=[];
 const f=await native({prepare(w,L){
   L.Platform.desktop=()=>true;
   L.Platform.is=name=>false;
   L.Storage.set('lampa_view_mpv_plus',true);L.Storage.set('player','other');L.Storage.set('player_nw_path','C:\\Players\\mpv.exe');
   w.require=name=>name==='fs'?{existsSync:()=>true}:{spawn:(...args)=>{launches.push(args);return {on(){}};}};
 }});
 try{
   const video={url:'https://host/Breaking.Bad.S03E02.mkv',title:'Breaking Bad S03E02',season:3,episode:2,
     card:{id:1396,name:'Во все тяжкие',original_name:'Breaking Bad',first_air_date:'2008-01-20',source:'tmdb'}};
   f.L.Player.play(video);await new Promise(r=>setTimeout(r,20));
   assert.equal(launches.length,1);const [exe,args,opts]=launches[0];assert.equal(exe,'C:\\Players\\mpv.exe');assert.equal(opts,undefined);
   assert.equal(args.at(-1),video.url);const ctx=JSON.parse(Buffer.from(args[0].split('=')[2],'hex').toString('utf8'));
   assert.equal(ctx.entries[0].identity.tmdb_id,1396);assert.equal(ctx.entries[0].identity.season,3);assert.equal(ctx.entries[0].identity.episode,2);
   assert.equal(ctx.entries[0].identity.content_type,'series');
   assert.equal(f.w.electronAPI,undefined,'No patched Desktop API is present');
   assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});

test('Desktop launch adds the optional content type to each exact URL without changing the selected player or v1 identity',async()=>{
 const launches=[];
 const f=await native({prepare(w,L){
   L.Platform.desktop=()=>true;
   L.Platform.is=name=>false;
   L.Storage.set('player','other');L.Storage.set('player_nw_path','C:\\Players\\mpv+.exe');
   w.require=name=>name==='fs'?{existsSync:()=>true}:{spawn:(...args)=>{launches.push(args);return {on(){}};}};
 }});
 try{
   const cases=[
     {label:'indexed-anime',card:{id:146339,name:'Da Wang Rao Ming',media_type:'tv',source:'tmdb'},type:'anime',kind:'tv'},
     {label:'anime-film',card:{id:1,title:'Anime film',media_type:'movie',source:'test',original_language:'ja',genre_ids:[16]},type:'anime',kind:'movie'},
     {label:'movie',card:{id:2,title:'Another film',media_type:'movie',source:'test'},type:'movie',kind:'movie',long:true},
     {label:'series',card:{id:3,name:'Native serial',media_type:'tv',source:'test'},type:'series',kind:'tv'},
     {label:'unknown',card:{id:4,title:'Unknown',source:'test'},type:undefined,kind:'movie'},
     {label:'conflict',card:{id:5,title:'Unresolved',first_air_date:'2020-01-05',release_date:'2020-02-05',source:'test'},type:undefined,kind:'movie'}
   ];
   for(const {label,card,type,kind,long} of cases){
     const url=`https://host/${label}.mkv?token=${long?'x'.repeat(8500):'a%2Fb'}`;
     f.L.Player.play({url,card});
     await new Promise(resolve=>setImmediate(resolve));
     const [exe,args,options]=launches.at(-1);
     const encoded=args.find(arg=>arg.startsWith('--script-opts-append=mpv_plus_lampa_context='));
     assert.equal(exe,'C:\\Players\\mpv+.exe');
     assert.equal(args.at(-1),url);
     assert.equal(!!options?.env?.MPV_PLUS_LAMPA_CONTEXT,!!long);
     const json=JSON.parse(encoded?Buffer.from(encoded.split('=')[2],'hex').toString('utf8'):options.env.MPV_PLUS_LAMPA_CONTEXT);
     assert.equal(json.version,1);
     assert.equal(json.source,'lampa');
     assert.equal(json.entries[0].url,url);
     const identity=json.entries[0].identity;
     assert.equal(identity.kind,kind);
     assert.equal(identity.content_type,type);
     if(!type)assert.equal(Object.hasOwn(identity,'content_type'),false);
   }
   assert.equal(launches.length,cases.length);
   f.L.Storage.set('player','inner');
   let cancelled=false;
   f.L.Player.listener.send('create',{data:{url:'https://host/manual.mkv',card:cases[0].card},abort(){cancelled=true;}});
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(cancelled,false);
   assert.equal(launches.length,cases.length,'The manually chosen built-in player is never intercepted');
   assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
