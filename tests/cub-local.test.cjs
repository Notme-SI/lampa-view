const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('esbuild'),{JSDOM}=require('jsdom'),native=require('./fixtures/native-lampa.cjs');
const bundle=name=>esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'iife',globalName:'TestModule'}).outputFiles[0].text;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const json=x=>JSON.parse(JSON.stringify(x));

async function readBackup(w,file){
 const text=await new Promise((resolve,reject)=>{
  const read=new w.FileReader();read.onload=()=>resolve(read.result);read.onerror=reject;read.readAsText(file);
 });
 return JSON.parse(text);
}

function initAccount(L,w,id){
 w.lampa_settings.account_use=true;w.lampa_settings.account_sync=true;
 L.Storage.set('account',{token:'test-only-'+id,profile:{id,name:'Fixture'}});
 L.Account.init();
}

async function selectBackup(L,w,kind){
 L.Settings.create('account');
 const button=w.jQuery('.settings--account-user-backup');assert.equal(button.length,1);
 button.trigger('hover:enter');
 const entries=L.Select.render().find('.selectbox-item');assert.ok(entries.length>=2);
 entries.eq(kind).trigger('hover:enter');
 await delay(220);
 L.Select.render().find('.selectbox-item').first().trigger('hover:enter');
 await delay(220);
}

test('native CUB Settings backs up manual credentials and safe configuration, and restores new and legacy payloads',async t=>{
 let sent,restored;
 const n=await native({built:true,prepare(w){
  w.jQuery.ajax=options=>{sent=options;options.success?.({secuses:true});return w.jQuery.Deferred().resolve().promise();};
  w.XMLHttpRequest=function(){assert.fail('This test must never open a real request');};
 }}),{L,w}=n;
 try{
  initAccount(L,w,2);
  const manual={lampa_view_kinoapi_key:'https://fixture.invalid/?token=key-form',torrserver_login:'user-fixture-00',torrserver_password:'{"token":"выдуманный-пароль","number":"001"}'};
  const excluded={account_user:{premium:'tomorrow'},account_token:'fixture',cloud_token:'fixture',session_token:'fixture',cookies:'fixture',
   fixture_session:{items:[1]},fixture_cache:{items:[1,2]},fixture_api_key:'fixture',lampa_view_kinoapi_key_other:'fixture',
   fixture_backup_snapshot:{items:[1]},torrserver_password_old:'fixture',minimal_frame_catalogue_v1:'x'.repeat(1_300_000),
   favorite:{card:[{id:9}],history:[9]},file_view_2:{fixture:{time:731}},online_watched_last:{fixture:1},
   search_history:['fixture'],recomends_list:[{id:5}],account_extensions:{data:[{code:'fixture'}]}};
  const urls={torrserver_url:'http://fixture.invalid',torrserver_url_two:'http://secondary.fixture.invalid'};
  const data={account_use:true,language:'ru',...urls,
   plugins:[{url:'https://fixture.invalid/plugin.js',status:1,source:'discarded cache',accessToken:'discarded token'},'https://fixture.invalid/private.js?token=fixture'],
   setting_member:['http://fixture.invalid','localhost:8090','https://fixture.invalid/?apikey=fixture'],
   fixture_option:{mode:'compact',cache:[1],history:[2],account:{token:'fixture'},nested:{accessToken:'fixture',cookies:['fixture'],
    lampa_view_kinoapi_key:'fixture',torrserver_login:'fixture',torrserver_password:'fixture',scale:1}},
   fixture_private_url:'https://user-fixture:pass-fixture@private.invalid/',...excluded};
  L.SettingsApi.addComponent({component:'fixture',name:'Fixture'});
  for(const name of ['fixture_option','fixture_cache','fixture_api_key','fixture_session','cookies','fixture_private_url','fixture_backup_snapshot',
   'lampa_view_kinoapi_key_other','torrserver_password_old'])L.SettingsApi.addParam({component:'fixture',param:{name,type:'input',default:''},field:{name}});
  Object.entries(data).forEach(([key,value])=>L.Storage.set(key,value));
  L.Input.edit=(options,submit)=>{
   const key=options.name || 'lampa_view_kinoapi_key';assert.ok(key in manual);
   submit(options.name?manual[key]:' '+manual[key]+' ');
  };
  L.Settings.create('minimal_settings_services');
  const kino=w.jQuery('.settings [data-name="minimal_kinoapi"]');assert.equal(kino.length,1);kino.trigger('hover:enter');
  L.Settings.create('server');
  for(const name of ['torrserver_auth','torrserver_login','torrserver_password','torrserver_use_link']){
   const row=w.jQuery('.settings [data-name="'+name+'"]');assert.equal(row.length,1,name);
   if(name!=='torrserver_use_link')row.trigger('hover:enter');
  }
  L.Storage.set('torrserver_use_link','two');
  for(const [key,value] of Object.entries(manual))assert.equal(L.Storage.value(key),value,key);
  assert.equal(L.Storage.field('torrserver_auth'),true);
  await selectBackup(L,w,0);
  assert.equal(sent.type,'POST');assert.match(sent.url,/\/users\/backup\/export$/);assert.equal(sent.headers.token,'test-only-2');
  const file=sent.data.get('file');assert.equal(file.name,'backup.json');assert.ok(file.size<16*1024);
  t.diagnostic('Synthetic configuration: '+file.size+' bytes JSON');
  const exported=await readBackup(w,file);
  for(const name of ['account_use','language','plugins','setting_member','fixture_option','minimal_kinoapi_enabled','torrserver_auth'])assert.ok(name in exported,name);
  for(const [key,value] of Object.entries({...manual,...urls,torrserver_use_link:'two'}))assert.equal(exported[key],value,key);
  for(const name of [...Object.keys(excluded),'account','fixture_private_url'])assert.ok(!(name in exported),name);
  const installed=[{url:'https://fixture.invalid/plugin.js',status:1}];
  assert.deepEqual(JSON.parse(exported.plugins),installed);
  assert.deepEqual(JSON.parse(exported.setting_member),['http://fixture.invalid','localhost:8090']);
  assert.deepEqual(JSON.parse(exported.fixture_option),{mode:'compact',nested:{scale:1}});
  assert.equal(w.localStorage.getItem('minimal_frame_catalogue_v1').length,1_300_000);
  restored=await native({deferPlugin:true});
  const target=restored.L, win=restored.w;
  initAccount(target,win,3);
  for(const key of Object.keys(manual))assert.equal(win.localStorage.getItem(key),null);
  const updates=[];let restore=exported;
  win.testNetwork=(url,ok)=>{if(/users\/backup\/import$/.test(url)){updates.push(url);ok({data:restore});}else ok({results:[]});};
  await selectBackup(target,win,1);
  assert.equal(updates.length,1);assert.deepEqual(JSON.parse(target.Storage.value('plugins')),installed);
  for(const [key,value] of Object.entries({...manual,...urls,torrserver_use_link:'two'}))assert.equal(target.Storage.value(key),value,key);
  assert.equal(JSON.parse(target.Storage.value('account')).token,'test-only-3');
  assert.equal(win.localStorage.getItem('file_view_2'),null);
  assert.equal(JSON.parse(L.Storage.value('favorite')).history[0],9);
  restore={...exported,torrserver_url:'http://imported.invalid',menu_sort:'["Главная","История"]',
   favorite:'{"card":[{"id":19}],"history":[19]}',file_view_2:'{"legacy":{"time":731}}'};
  await selectBackup(target,win,1);
  assert.equal(updates.length,2);assert.equal(target.Storage.value('torrserver_url'),'http://imported.invalid');
  assert.deepEqual(JSON.parse(target.Storage.value('menu_sort')),['Главная','История']);
  assert.deepEqual(JSON.parse(target.Storage.value('favorite')).history,[19]);
  assert.equal(JSON.parse(target.Storage.value('file_view_2')).legacy.time,731,'Historical backups still use the unmodified native importer');
  L.Storage.set('torrserver_use_link','one');
  L.Input.edit=(_options,submit)=>submit('');
  L.Settings.create('server');w.jQuery('.settings [data-name="torrserver_password"]').trigger('hover:enter');
  await selectBackup(L,w,0);
  const cleared=await readBackup(w,sent.data.get('file'));
  assert.equal(cleared.torrserver_use_link,'one');assert.equal(cleared.torrserver_login,manual.torrserver_login);
  assert.equal(cleared.torrserver_password,'','An explicitly cleared credential survives backup as an empty string');
  const form=new w.FormData();form.append('file',new w.Blob(['unrelated']),'backup.json');
  w.jQuery.ajax({type:'POST',url:'https://unrelated.invalid/api/users/backup/export',data:form});assert.equal(sent.data,form);
  const timeline={type:'POST',url:L.Account.Api.url()+'timeline/update',data:form,headers:{token:'test-only-2',profile:2}};
  w.jQuery.ajax(timeline);assert.equal(sent,timeline,'Ordinary CUB sync keeps its original request, payload and headers');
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
