const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('esbuild'),{JSDOM}=require('jsdom'),native=require('./fixtures/native-lampa.cjs');
const bundle=name=>esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'iife',globalName:'TestModule'}).outputFiles[0].text;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const json=x=>JSON.parse(JSON.stringify(x));

async function readBackup(w,file){
 const bytes=await new Promise((resolve,reject)=>{
  const read=new w.FileReader();read.onload=()=>resolve(read.result);read.onerror=reject;read.readAsArrayBuffer(file);
 });
 return Buffer.from(bytes);
}

function initAccount(L,w,id){
 w.lampa_settings.account_use=true;w.lampa_settings.account_sync=true;
 L.Storage.set('account',{token:'test-only-'+id,profile:{id,name:'Fixture'}});
 L.Account.init();
}

async function selectBackup(L,w,kind,confirm=true){
 L.Settings.create('account');
 const button=w.jQuery('.settings--account-user-backup');assert.equal(button.length,1);
 button.trigger('hover:enter');
 const entries=L.Select.render().find('.selectbox-item');assert.ok(entries.length>=2);
 entries.eq(kind).trigger('hover:enter');
 await delay(220);
 L.Select.render().find('.selectbox-item').eq(confirm?0:1).trigger('hover:enter');
 await delay(220);
}

const framesKey='minimal_frame_catalogue_v1';
const multipartOverhead=185; // Chromium's two WebKit boundary lines and backup.json part headers.
const hostPath=process.env.LAMPA_CUB_TEST_HOST;
const appSource=hostPath && fs.readFileSync(hostPath,'utf8').replace('  var Storage = {','  window.testStorageReserve = reserve;\n  var Storage = {');

test('native CUB Settings changes only the exact top-level frames key and preserves import and sync',async t=>{
 const exports=[];let sent,failed=false,restored;
 const n=await native({deferPlugin:true,appSource,prepare(w){
  w.jQuery.ajax=options=>{
   sent=options;
   if(options.url.endsWith('/users/backup/export')){
    exports.push(options);
    if(failed)options.error?.({status:413,responseJSON:{code:413}},'error');
    else options.success?.({secuses:true});
   }
   return w.jQuery.Deferred().resolve().promise();
  };
  w.XMLHttpRequest=function(){assert.fail('This test must never open a real request');};
 }}),{L,w}=n;
 try{
  initAccount(L,w,2);
  const stringify=w.JSON.stringify,keys=L.Storage.keys,ajax=w.jQuery.ajax;
  const data={
   'app.js':'fixture host bundle',[framesKey+'_backup']:'suffix',['x_'+framesKey]:'prefix',
   minimal_frame_catalogue_v2:'different cache version',torrserver_login:'test-user',torrserver_password:'',lampa_view_kinoapi_key:'fixture-key',
   cloud_token:'fiction',cookies:'fiction',history:'[1,2]',favorite:'{"card":[],"history":[1]}',file_view_2:'{"fixture":{"time":731}}',
   plugins:'[ { "url": "https://fixture.invalid/p.js?token=fiction", "status":1 } ]',fixture_url:'https://fake-user:fake-pass@fixture.invalid/',
   nested:'{ "'+framesKey+'":"keep", "app.js":"nested string", "blank":"", "n":0, "nil":null }',
   numeric:'0',boolean:'false',null_text:'null',unicode:'строка\né',blank:''
  };
  Object.entries(data).forEach(([key,value])=>w.localStorage.setItem(key,value));
  const reserve=w.testStorageReserve;
  if(hostPath){
   assert.ok(reserve);assert.equal(typeof keys,'function');
   Object.assign(reserve,{reserve_only:'резерв',blank:'outdated',numeric:'outdated number'});
  }
  const assertUnpatched=cachePresent=>{
   assert.equal(w.JSON.stringify,stringify);assert.equal(L.Storage.keys,keys);assert.equal(w.jQuery.ajax,ajax);
   if(keys)assert.equal(keys().includes(framesKey),cachePresent);
  };
  await selectBackup(L,w,0);
  const stockWithoutCache=await readBackup(w,exports[0].data.get('file'));
  assert.ok(!Object.hasOwn(JSON.parse(stockWithoutCache),framesKey));
  w.localStorage.setItem(framesKey,'x'.repeat(1_300_000));
  if(reserve)reserve[framesKey]='outdated frames';
  const cache=w.localStorage.getItem(framesKey);
  await selectBackup(L,w,0);
  assert.equal(exports.length,2);
  const stock=exports[1],originalFile=stock.data.get('file'),before=await readBackup(w,originalFile);
  const baseline=JSON.parse(before);
  assert.ok(Object.hasOwn(baseline,framesKey));assert.ok(!Object.hasOwn(baseline,'app.js'));
  assert.ok(!Object.hasOwn(baseline,'toJSON'));
  if(reserve){
   assert.equal(baseline.reserve_only,'резерв');assert.equal(baseline.blank,'');assert.equal(baseline.numeric,'0');
  }
  w.eval(bundle('cub-backup'));w.TestModule.default(L);
  const notices=[];L.Noty.show=text=>notices.push(text);
  await selectBackup(L,w,0,false);
  assert.equal(exports.length,2,'Cancelling confirmation leaves the native transport untouched');
  assertUnpatched(true);
  await selectBackup(L,w,0);
  assert.equal(exports.length,3);
  const current=exports[2],file=current.data.get('file'),after=await readBackup(w,file);
  assert.deepEqual(Object.keys(current),Object.keys(stock));
  for(const name of ['url','type','async','cache','contentType','enctype','processData'])assert.equal(current[name],stock[name],name);
  assert.equal(current.type,'POST');assert.match(current.url,/\/users\/backup\/export$/);
  assert.deepEqual(json(current.headers),json(stock.headers));assert.equal(current.headers.token,'test-only-2');
  assert.deepEqual([...current.data.keys()],[...stock.data.keys()]);assert.deepEqual([...current.data.keys()],['file']);
  assert.equal(file.name,'backup.json');assert.equal(file.name,originalFile.name);assert.equal(file.type,originalFile.type);
  const exported=JSON.parse(after);
  assert.deepEqual(Object.keys(baseline).filter(key=>!Object.hasOwn(exported,key)),[framesKey]);
  delete baseline[framesKey];
  assert.ok(after.equals(Buffer.from(JSON.stringify(baseline))),'All remaining native fields and serialization are byte-equivalent');
  for(const [key,value] of Object.entries(data)){
   if(key!==framesKey && key!=='app.js')assert.equal(exported[key],value,key);
  }
  assert.equal(w.localStorage.getItem(framesKey),cache);assertUnpatched(true);
  t.diagnostic(`Synthetic stock JSON/multipart: ${before.length}/${before.length+multipartOverhead}; candidate: ${after.length}/${after.length+multipartOverhead}`);

  failed=true;
  await selectBackup(L,w,0);
  assert.equal(exports.length,4);assert.equal(notices.at(-1),L.Lang.translate('account_export_fail_413'));
  assertUnpatched(true);
  assert.ok((await readBackup(w,exports[3].data.get('file'))).equals(after),'A repeated export excludes exactly the same key');
  failed=false;
  w.localStorage.removeItem(framesKey);
  if(reserve)delete reserve[framesKey];
  await selectBackup(L,w,0);
  assert.equal(exports.length,5);
  assert.ok((await readBackup(w,exports[4].data.get('file'))).equals(stockWithoutCache),'A profile with no exact frames key is byte-identical to stock');
  assertUnpatched(false);

  restored=await native({deferPlugin:true,appSource});
  const target=restored.L,win=restored.w;
  initAccount(target,win,3);
  win.eval(bundle('cub-backup'));win.TestModule.default(target);
  assert.equal(win.localStorage.getItem('file_view_2'),null);
  const imports=[];
  const legacy={menu_sort:'["Главная","История"]',favorite:'{"card":[{"id":19}],"history":[19]}',
   file_view_2:'{"legacy":{"time":731}}',[framesKey]:'frames in a prior copy'};
  win.testNetwork=(url,ok)=>{if(/users\/backup\/import$/.test(url)){imports.push(url);ok({data:legacy});}else ok({results:[]});};
  await selectBackup(target,win,1);
  assert.equal(imports.length,1);
  for(const [key,value] of Object.entries(legacy))assert.equal(target.Storage.value(key),value,key);
  const form=new w.FormData();form.append('file',new w.Blob(['other']),'backup.json');
  const timeline={type:'POST',url:L.Account.Api.url()+'timeline/update',data:form,headers:{token:'test-only-2',profile:2}};
  w.jQuery.ajax(timeline);assert.equal(sent,timeline,'Ordinary CUB sync keeps the native request object');
 }finally{n.close();if(restored)restored.close();}
});

test('muted legacy duplicates survive a reload and a CUB refresh, and failed additions can be retried',async()=>{
 const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
 try{
  let local={},adds=0,permit={access:true,sync:true,account:{profile:{id:2}},user:{}};
  const card={id:8,name:'Series',source:'tmdb'},fresh={id:9,title:'Film',source:'tmdb'};
  const lists={book:[],like:[card],wath:[card],history:[card]};
  function load(){
   const check=x=>Object.fromEntries(Object.entries(lists).map(([key,values])=>[key,values.some(value=>value.id===x.id)]));
   const L={Favorite:{check,get:({type})=>lists[type],all:()=>lists,toggle(){},add(type,x){if(++adds===1)return Promise.reject(Error('fixture failure'));lists[type].push(x);}},
    Account:{Permit:permit,hasPremium:()=>1},Storage:{get:(k,d)=>local[k] || d,set:(k,v)=>local[k]=v}};
   w.eval(bundle('favorite-menu'));w.TestModule.default(L);return L;
  }
  let L=load();L.Favorite.toggle('book',card);assert.equal(L.Favorite.get({type:'book'}).length,0);
  local=json(local);L=load();lists.like=[{...card,source:'cub'}];assert.equal(L.Favorite.get({type:'book'}).length,0);
  assert.equal(L.Favorite.get({type:'history'}).length,1);
  L.Favorite.toggle('book',fresh);await Promise.resolve();
  assert.equal(L.Favorite.check(fresh).book,false);
  L.Favorite.toggle('book',fresh);assert.equal(L.Favorite.check(fresh).book,true);assert.equal(adds,2);
  assert.equal(lists.like.length,1);assert.equal(lists.wath.length,1);
 }finally{w.close();}
});

test('unified bookmark toggles imported lists without duplicate cards or legacy deletion',()=>{
 const dom=new JSDOM('<button class="button--book"><svg><path/></svg></button>',{runScripts:'outside-only'}),w=dom.window;
 try{
  let dialog;const records={},card={id:8,name:'Series',source:'tmdb'},second={id:9,title:'Film',source:'tmdb'};
  const lists={book:[],like:[card],wath:[{...card,source:'cub'}],history:[card],look:[card]};
  const check=x=>Object.fromEntries(Object.entries(lists).map(([key,values])=>[key,values.some(value=>value.id===x.id)]));
  const permit={access:true,sync:true,account:{profile:{id:2}},user:{}};
  const L={Favorite:{check,get:({type})=>lists[type],all:()=>lists,toggle:()=>assert.fail('Native grouping is not toggled'),add:(type,x)=>lists[type].push(x)},
   Account:{Permit:permit,hasPremium:()=>1},Storage:{get:(key,def)=>records[key] || def,set:(k,v)=>records[k]=v},Select:{show:v=>dialog=v}};
  w.eval(bundle('favorite-menu'));const mod=w.TestModule;mod.default(L);
  const button=w.document.querySelector('button');mod.bindBookmark(L,w.document,card);
  assert.equal(button.getAttribute('aria-pressed'),'true');assert.equal(L.Favorite.get({type:'book'}).length,1);
  button.click();assert.equal(button.getAttribute('aria-pressed'),'false');assert.equal(L.Favorite.get({type:'book'}).length,0);
  assert.equal(lists.like.length,1);assert.equal(lists.wath.length,1);assert.equal(L.Favorite.get({type:'history'}).length,1);
  permit.account.profile.id=3;assert.equal(L.Favorite.get({type:'book'}).length,1,'A different profile is not muted');
  permit.account.profile.id=2;button.click();assert.equal(L.Favorite.get({type:'book'}).length,1);
  L.Favorite.toggle('book',second);assert.equal(lists.book.length,1);assert.equal(L.Favorite.get({type:'book'}).length,2);
  const items=['book','like','wath','history','look','personal_playlists'].map(type=>({type}));
  L.Select.show({items});assert.deepEqual(json(dialog.items.map(x=>x.type)),['book']);
  assert.equal(mod.cubCapabilities(L).statuses,false,'Patched hasPremium alone does not establish access');
  permit.user.premium=Date.now()-1000;assert.equal(mod.cubCapabilities(L).statuses,false);
  permit.user.premium=Date.now()+3600000;L.Select.show({items});assert.deepEqual(json(dialog.items.map(x=>x.type)),['book','look','personal_playlists']);
  permit.access=false;assert.equal(mod.cubCapabilities(L).playlists,false);
 }finally{w.close();}
});
