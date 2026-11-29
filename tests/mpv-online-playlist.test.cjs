const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),native=require('./fixtures/native-lampa.cjs'),until=require('./fixtures/until.cjs');
test('desktop and iOS resolve online playlists while Android retains its eight-ahead policy',async()=>{
 const n=await native({built:true}),{w}=n;
 try{
  let requests=[],active=0,maximum=0;w.XMLHttpRequest=class{open(method,url){this.url=url;}setRequestHeader(){}getResponseHeader(){return null;}send(){requests.push(this.url);maximum=Math.max(maximum,++active);this.status=200;this.responseText=JSON.stringify({url:'https://stream.test/episode-'+new URL(this.url).searchParams.get('e')+'.mp4'});w.setTimeout(()=>{active--;this.onload();},0);}};
  const episodes=Array.from({length:24},(_,i)=>({e:i+1,title:'Эпизод '+(i+1)}));
  const items=episodes.map(ep=>({method:'call',url:'http://lampa.example.invalid/lite/qa?e='+ep.e,episode:ep.e}));
  const candidate={src:'qa',items},pb={season:1,episodes,voice:{cands:[candidate]},findItem:(items,e)=>items.find(it=>it.episode===e),session:{serial:true,movie:{id:91,name:'Series',original_name:'Series',first_air_date:'2025-01-01'},itemsOf:c=>c.items}};
  const selected={episode:12,season:1,url:'https://stream.test/episode-12.mp4',alc_pb:pb,alc_src:'qa'};selected.playlist=[selected];
  let done=false;const full=w.alc_auto_debug.extPlaylist(selected,()=>done=true,{previous:true});await until(()=>done,'bidirectional external resolver');
  assert.deepEqual(Array.from(full.list(),x=>x.episode),episodes.map(e=>e.e));assert.equal(requests.length,23);assert.ok(maximum<=4);
  // Nearby entries get queued first; ready lists retain their canonical order.
  assert.equal(new URL(requests[0]).searchParams.get('e'),'11');assert.equal(new URL(requests[1]).searchParams.get('e'),'13');
  requests=[];done=false;const android=w.alc_auto_debug.extPlaylist(selected,()=>done=true);await until(()=>done,'native Android resolver');
  assert.deepEqual(Array.from(android.list(),x=>x.episode),[12,13,14,15,16,17,18,19,20]);
  assert.equal(requests.length,8);assert.deepEqual(n.errors,[]);
  requests=[];const cancelled=w.alc_auto_debug.extPlaylist(selected,()=>assert.fail('Cancelled resolver completed'),{previous:true});cancelled.cancel();await new Promise(r=>setTimeout(r,30));assert.equal(requests.length,4,'Only already-running requests survive cancellation');
  let chooser,launched,continued;
  const L=n.L,nativePlay=L.Player.play,nativePlaylist=L.Player.playlist;
  L.Player.play=video=>continued=video;
  L.Player.playlist=()=>{};
  L.Select.show=options=>chooser=options;
  L.Select.hide=()=>{};
  L.Storage.set('player','mpvplus');
  const context={Lampa:L,appready:true,URL,Blob,navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)'},setTimeout,clearTimeout,
   btoa:value=>Buffer.from(value,'binary').toString('base64'),location:{href:'https://lampa.test/',assign:url=>launched=url},alert:assert.fail};
  context.window=context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../plugins/mpvplus-ios.js'),'utf8'),context);
  selected.minimalExternalPlaylist=resolve=>w.alc_auto_debug.extPlaylist(selected,resolve,{previous:true});
  const infuse={...selected};
  let handedOff=false;
  const platform=L.Platform.is;
  L.Platform.is=name=>name==='apple';
  infuse.launch_player='infuse';
  infuse.minimalExternalPlaylist=resolve=>w.alc_auto_debug.extPlaylist(infuse,resolve,{previous:true});
  w.alc_auto_debug.playWithIosInfuse(infuse,()=>true,()=>{handedOff=true;});
  assert.equal(handedOff,false,'Infuse receives ready URLs before launch');
  await until(()=>handedOff,'the native Infuse launch boundary');
  assert.deepEqual(Array.from(infuse.playlist,item=>item.episode),episodes.map(ep=>ep.e));
  assert.equal(infuse.playlist[11].url,infuse.url);
  L.Platform.is=platform;
  const original=[selected,{episode:13,url:()=>{}}];
  L.Player.play(selected);
  L.Player.playlist(original);
  await until(()=>!!chooser,'iOS playlist receiver chooser');
  chooser.onSelect(chooser.items[0]);
  const document=JSON.parse(Buffer.from(new URL(launched).searchParams.get('data'),'base64url').toString('utf8'));
  assert.equal(document.items.length,24);
  assert.equal(document.items[document.selected].episode,12);
  assert.equal(document.items[23].url,'https://stream.test/episode-24.mp4');
  chooser.onSelect(chooser.items[1]);
  assert.equal(typeof continued.playlist[1].url,'function','The native choice keeps lazy callbacks');
  L.Player.play=nativePlay;
  L.Player.playlist=nativePlaylist;
 }finally{n.close();}
});
