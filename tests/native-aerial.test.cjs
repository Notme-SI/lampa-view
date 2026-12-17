const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
for(const url of ['https://lampac.rest/','https://lampa.example.invalid/'])test('Lampa owns Aerial on '+url,async()=>{
 let Aerial,methods;
 const n=await native({url,built:true,prepare(w,L){
  Aerial=L.Screensaver.class_list.aerial;
  methods=Object.getOwnPropertyDescriptors(Aerial.prototype);
 }});
 try{
  const {L,w}=n,s=L.Screensaver;
  assert.equal(s.class_list.aerial,Aerial);
  assert.deepEqual(Object.getOwnPropertyDescriptors(Aerial.prototype),methods);
  const src='https://sylvan.apple.com/Videos/example.mov';
  L.Storage.set('screensaver_aerial_items',[{name:'Test',type:'Nature',src:{H2641080p:src}}]);
  const v=w.HTMLVideoElement.prototype;
  v.pause=v.load=()=>{};v.play=()=>Promise.resolve();
  s.enable();s.show('aerial');
  assert.equal(s.screensaver.constructor,Aerial);
  assert.equal(s.screensaver.video.src,'http://sylvan.apple.com/Videos/example.mov');
  s.stop();
 }finally{n.close();}
});
