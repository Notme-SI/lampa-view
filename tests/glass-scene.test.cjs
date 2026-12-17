const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),esbuild=require('esbuild');
const {JSDOM}=require('jsdom');
test('TV palette sampling reuses pending and cached results and releases its reduced bitmap',async()=>{
 const dom=new JSDOM('<body class="pt-tv"><div class="activity--active"><img class="pt-hero__image" src="https://image.example/t/p/original/cover.jpg"></div></body>',{runScripts:'outside-only'}),w=dom.window;
 try{
  const image=w.document.querySelector('img');
  for(const [key,value]of Object.entries({complete:true,naturalWidth:3840,naturalHeight:2160}))Object.defineProperty(image,key,{value});
  let sampled=0,draws=0,closed=0;
  w.createImageBitmap=async(source,options)=>{assert.equal(source,image);assert.deepEqual({...options},{resizeWidth:24,resizeHeight:16,resizeQuality:'low'});sampled++;return {width:24,height:16,close(){closed++;}};};
  w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(source){assert.equal(source.width,24);draws++;},getImageData(){return {data:new Uint8ClampedArray(24*16*4).fill(160)};}});
  const activity={component:'main'},L={Activity:{active:()=>activity,all:()=>[activity]},Storage:{get:(name,fallback)=>name==='lampa_view_theme'?'glass':fallback,listener:{follow(){}}},Listener:{follow(){}}};
  let start;
  L.Listener.follow=(name,fn)=>{if(name==='activity')start=fn;};
  const bundle=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/glass-scene.js')],bundle:true,write:false,format:'iife',globalName:'Scene'}).outputFiles[0].text;w.eval(bundle);
  w.Scene.default(L,()=>true);
  image.dispatchEvent(new w.Event('load'));
  image.dispatchEvent(new w.Event('load'));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(sampled,1);assert.equal(draws,1);assert.equal(closed,1);
  image.dispatchEvent(new w.Event('load'));await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(sampled,1,'A loaded banner uses its existing palette before any new canvas read');
  assert.ok(w.document.body.style.getPropertyValue('--pt-scene-rgb'));
  const rgb=w.document.body.style.getPropertyValue('--pt-scene-rgb');
  for(const component of ['favorite','watch_history','subscribes','timetable','achievements','mytorrents']){
   activity.component=component;
   start({type:'start'});
   await new Promise(resolve=>setTimeout(resolve,0));
   assert.equal(w.document.body.style.getPropertyValue('--pt-scene-rgb'),rgb,component);
  }
  assert.equal(draws,1);
 }finally{w.close();}
});

test('both themes follow home artwork changes in every library section and clear unavailable artwork',async()=>{
 const bundle=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/glass-scene.js')],bundle:true,write:false,format:'iife',globalName:'Scene'}).outputFiles[0].text;
 for(const theme of ['minimal','glass']){
  const dom=new JSDOM('<body><div class="activity--active"><img class="pt-hero__image"></div></body>',{runScripts:'outside-only'}),w=dom.window;
  try{
   const img=w.document.querySelector('img'),body=w.document.body;
   for(const [key,value] of Object.entries({complete:true,naturalWidth:300,naturalHeight:150}))Object.defineProperty(img,key,{value});
   let active,go,hero=true,channel=0;
   const L={Activity:{active:()=>active,all:()=>[active]},Storage:{get:(k,d)=>k==='lampa_view_theme'?theme:k==='lampa_view_hero'?hero:k.startsWith('lampa_view_artwork_tint_')?'50':d},Listener:{follow:(key,cb)=>{if(key==='activity')go=cb}}};
   w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},getImageData(){const data=new Uint8ClampedArray(24*16*4);for(let i=0;i<data.length;i+=4){data[i+channel]=255;data[i+3]=255;}return {data};}});
   w.eval(bundle);w.Scene.default(L,()=>true);
   const visit=async component=>{active={component};go({type:'start'});await new Promise(r=>setTimeout(r,0));return body.style.getPropertyValue('--pt-scene-rgb')};
   for(const component of ['favorite','watch_history','subscribes','timetable','achievements','mytorrents']){
    for(channel=0;channel<3;channel++){
     hero=true;img.src='https://example.invalid/'+channel+'.jpg';
     const color=await visit('main');assert.equal(Number(color.split(',')[channel]),255);
     assert.equal(await visit(component),color);assert.equal(await visit('main'),color);
     hero=false;assert.equal(await visit(component),'');
    }
   }
  }finally{w.close()}
 }
});
