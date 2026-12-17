const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const native=require('./fixtures/native-lampa.cjs');
const appSource=process.env.QA_APP_SOURCE?fs.readFileSync(process.env.QA_APP_SOURCE,'utf8'):undefined;
const film={source:'tmdb',media_type:'movie',id:1137888,title:'Человек-паук: Новый день',original_title:'Spider-Man: Brand New Day'};
const show={source:'tmdb',media_type:'tv',id:318560,name:'Айда!',original_name:'Айда!'};

test('confirmed history removal survives native startup without plugin, preserves bookmarks and other titles',async()=>{
 const f=await native({built:true,appSource});let saved;
 try{
  const {w,L}=f,online=w.LampaView.online;
  const hash=L.Utils.hash(film.original_title),linked=L.Utils.hash('another voice'),other=L.Utils.hash(film.title);
  L.Favorite.add('book',film);L.Favorite.add('history',film);
  online.setManualWatch(film,0,[0],true);
  assert.equal(L.Timeline.view(hash).percent,100);
  online.setManualWatch(film,0,[0],false);
  assert.equal(L.Timeline.view(hash).percent,0);
  L.Timeline.update({hash,percent:30,time:180,duration:600});
  online.setManualWatch(film,0,[0],true);
  assert.equal(online.reader(film)().percent,100);
  online.setManualWatch(film,0,[0],false);
  assert.equal(L.Timeline.view(hash).time,180);
  L.Timeline.update({hash:linked,card:'movie_'+film.id,percent:72,time:720,duration:1000});
  L.Timeline.update({hash:other,card:'movie_999',percent:63,time:630,duration:1000});
  L.Timeline.read();
  const options=[];
  const root=w.jQuery('<div></div>');
  L.Listener.send('full',{type:'options',link:{render:()=>root,card:film},options});
  const reset=options.find(row=>row.title==='Убрать из истории и сбросить прогресс');
  assert.ok(reset,'card menu includes a confirmed complete reset');
  let dialog;
  L.Select.show=opts=>{dialog=opts;};
  L.Controller.toggle=()=>{};
  reset.onSelect();dialog.onSelect(dialog.items.find(row=>row.cancel));
  assert.equal(L.Timeline.view(hash).time,180);
  assert.ok(L.Favorite.check(film).history);
  reset.onSelect();dialog.onSelect(dialog.items.find(row=>!row.cancel));
  assert.ok(!L.Favorite.check(film).history);
  assert.ok(L.Favorite.check(film).book);
  assert.equal(L.Timeline.view(hash).time,0);
  assert.equal(L.Timeline.view(linked).time,0);
  assert.equal(L.Timeline.view(other).time,630);
  online.setManualWatch(show,1,[1,2],true);
  assert.equal(L.Timeline.view(L.Utils.hash('11Айда!')).percent,100);
  const seriesOptions=[];
  assert.ok(!L.Favorite.check(show).history);
  L.Listener.send('full',{type:'options',link:{render:()=>root,card:show},options:seriesOptions});
  const clear=seriesOptions.find(row=>row.title==='Сбросить прогресс');
  assert.ok(clear);
  clear.onSelect();dialog.onSelect(dialog.items.find(row=>row.cancel));
  assert.equal(L.Timeline.view(L.Utils.hash('11Айда!')).percent,100);
  clear.onSelect();
  const filename=L.Timeline.filename;
  L.Timeline.filename=()=> 'other_profile';
  dialog.onSelect(dialog.items.find(row=>!row.cancel));
  L.Timeline.filename=filename;
  assert.equal(L.Timeline.view(L.Utils.hash('11Айда!')).percent,100);
  clear.onSelect();dialog.onSelect(dialog.items.find(row=>!row.cancel));
  assert.equal(L.Timeline.view(L.Utils.hash('11Айда!')).percent,0);
  const fields=[L.Timeline.filename(),'favorite','online_watched_last'];
  saved=JSON.parse(JSON.stringify(Object.fromEntries(fields.map(k=>[k,L.Storage.get(k,{})]))));
 }finally{f.close();}
 const clean=await native({deferPlugin:true,appSource,initialStorage:saved});
 try{
  const {L,w}=clean;
  assert.ok(!w.LampaView);
  L.Timeline.read();L.Favorite.read();
  assert.ok(!L.Favorite.check(film).history);
  assert.ok(L.Favorite.check(film).book);
  assert.equal(L.Timeline.view(L.Utils.hash(film.original_title)).percent,0);
  assert.equal(L.Timeline.view(L.Utils.hash('another voice')).time,0);
  assert.equal(L.Timeline.view(L.Utils.hash(film.title)).time,630);
  assert.equal(L.Timeline.view(L.Utils.hash('12Айда!')).percent,0);
 }finally{clean.close();}
});
test('a standalone S4E2 checkpoint can exist without an account history card',async()=>{
 const f=await native({built:true});
 try{
  const {w,L}=f,card={source:'tmdb',media_type:'tv',id:124364,name:'Извне',original_name:'FROM',number_of_seasons:4};
  assert.ok(!L.Account.Permit?.sync);
  const hash=L.Utils.hash('42FROM');
  L.Timeline.update({hash,time:265,duration:3245,percent:8});L.Timeline.read();
  const last=w.LampaView.online.lastWatched(card);
  assert.deepEqual([last.season,last.episode,last.time,last.duration],[4,2,265,3245]);
  assert.ok(!L.Favorite.check(card).history);
  assert.equal(w.LampaView.watchHistory.contains(card),false);
  w.LampaView.online.clearTitleProgress(card);
  assert.equal(L.Timeline.view(hash).time,0);
 }finally{f.close();}
});
