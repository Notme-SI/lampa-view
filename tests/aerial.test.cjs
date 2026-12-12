const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('only the lampac.rest Aerial renderer retries a bounded set of allowed videos and exits cleanly',async()=>{
 let original;
 const n=await native({url:'https://lampac.rest/',built:true,prepare(w,L){original={...L.Screensaver.class_list};}}),{w,L}=n;
 try{
  const s=L.Screensaver,types=s.class_list;
  assert.equal(types.aerial.lampacAerial,'1.1.0');
  for(const name of ['chrome','nature','cub'])assert.equal(types[name],original[name]);
  w.fetch=async()=>({ok:false});
  const attempts=[],urls=['https://sylvan.apple.com.evil.example/Videos/x.mov','https://sylvan.apple.com/Videos/x.mov?url=1','https://sylvan.apple.com/Videos/../x.mov',...[1,2,3,4].map(i=>'https://sylvan.apple.com/Videos/'+i+'.mov')];
  L.Storage.set('screensaver_aerial_items',urls.map(H2641080p=>({name:'Title',type:'Test',src:{H2641080p}})));
  const video=w.HTMLVideoElement.prototype;
  video.pause=video.load=()=>{};video.play=function(){attempts.push(this.getAttribute('src'));return Promise.reject(new Error('offline'));};
  s.enable();s.show('aerial');await wait(100);
  assert.equal(attempts.length,3);assert.equal(new Set(attempts).size,3);
  assert.ok(attempts.every(src=>/^\/aerial\/Videos\/[1-4]\.mov$/.test(src)));
  assert.ok(w.document.querySelector('.screensaver__aerial-error'));
  assert.ok(w.document.querySelector('.screensaver__datetime'));
  assert.equal(w.document.querySelector('.screensaver__preload'),null);
  s.stop();await wait(800);
  assert.equal(w.document.querySelector('.screensaver__video'),null);
  types.aerial.restore();assert.equal(types.aerial,original.aerial);
 }finally{n.close();}
});
test('leave the original Aerial renderer in place on other hosts',async()=>{
 const n=await native({built:true});try{assert.equal(n.L.Screensaver.class_list.aerial.lampacAerial,undefined);}finally{n.close();}
});

test('UHD playback falls back to the same scene in HD, ignoring duplicates and external URLs',async()=>{
 const n=await native({url:'https://lampac.rest/',built:true}),{w,L}=n;
 try{
  const s=L.Screensaver,row={id:'a',name:'Apple',type:'Nature',hd:'/aerial/itunes-assets/abc/movie.mov',uhd:'/aerial/Videos/4k.mov'};
  w.fetch=async()=>({ok:true,json:async()=>[row,{...row,hd:'/aerial/Videos/b.mov'},{...row,id:'x',hd:'https://example.com/abc.mov'}]});
  const video=w.HTMLVideoElement.prototype,attempts=[];
  video.canPlayType=()=> 'probably';video.pause=video.load=()=>{};
  video.play=function(){attempts.push(this.getAttribute('src'));return attempts.length===1?Promise.reject(Error('codec')):Promise.resolve();};
  s.enable();s.show('aerial');await wait(100);
  assert.deepEqual(attempts,[row.uhd,row.hd]);assert.equal(s.screensaver.items.length,1);s.stop();
 }finally{n.close();}
});
