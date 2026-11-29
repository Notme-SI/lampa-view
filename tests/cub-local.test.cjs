const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('esbuild'),{JSDOM}=require('jsdom'),native=require('./fixtures/native-lampa.cjs');
const bundle=name=>esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'iife',globalName:'TestModule'}).outputFiles[0].text;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const json=x=>JSON.parse(JSON.stringify(x));

test('native CUB Settings backup sends only portable configuration and still restores old and new payloads',async t=>{
 const n=await native({deferPlugin:true}),{L,w}=n;
 try{
  w.lampa_settings.account_use=true;w.lampa_settings.account_sync=true;
  L.Account.init();
  const data={account:{token:'test-only',profile:{id:2,name:'Fixture'}},account_use:true,language:'ru',torrserver_url:'http://fixture.invalid',
   plugins:[{url:'https://fixture.invalid/plugin.js',status:1,source:'discarded cache',accessToken:'discarded token'},'https://fixture.invalid/private.js?token=fixture'],
   setting_member:['http://fixture.invalid','localhost:8090','https://fixture.invalid/?apikey=fixture'],
   fixture_option:{mode:'compact',cache:[1],history:[2],account:{token:'fixture'},nested:{accessToken:'fixture',scale:1}},fixture_api_key:'fixture',
   minimal_frame_catalogue_v1:'x'.repeat(1_300_000),fixture_cache:{items:[1,2]},
   account_user:{premium:'tomorrow'},favorite:{card:[{id:9}],history:[9]},file_view_2:{fixture:{time:731}},
   online_watched_last:{fixture:1},recomends_list:[{id:5}],account_extensions:{data:[{code:'fixture'}]}};
  L.SettingsApi.addComponent({component:'fixture',name:'Fixture'});
  for(const name of ['fixture_option','fixture_cache','fixture_api_key'])L.SettingsApi.addParam({component:'fixture',param:{name,type:'input',default:''},field:{name}});
  Object.entries(data).forEach(([key,value])=>L.Storage.set(key,value));
  let sent;
  w.jQuery.ajax=options=>{sent=options;options.success?.({secuses:true});return w.jQuery.Deferred().resolve().promise();};
  w.eval(bundle('cub-backup'));w.TestModule.default(L);
  const select=(kind)=>{
   L.Settings.create('account');
   const button=w.jQuery('.settings--account-user-backup');assert.equal(button.length,1);
   button.trigger('hover:enter');
   const entries=L.Select.render().find('.selectbox-item');assert.ok(entries.length>=2);
   entries.eq(kind).trigger('hover:enter');
   return delay(220).then(()=>L.Select.render().find('.selectbox-item').first().trigger('hover:enter'));
  };
  await select(0);await delay(220);
  assert.equal(sent.type,'POST');assert.match(sent.url,/\/users\/backup\/export$/);assert.equal(sent.headers.token,'test-only');
  const file=sent.data.get('file');assert.equal(file.name,'backup.json');assert.ok(file.size<1024);
  t.diagnostic('Synthetic configuration: '+file.size+' bytes JSON');
  const content=await new Promise((yes,no)=>{const read=new w.FileReader();read.onload=()=>yes(read.result);read.onerror=no;read.readAsText(file);});
  const exported=JSON.parse(content);
  for(const name of ['account_use','language','torrserver_url','plugins','setting_member','fixture_option'])assert.ok(name in exported,name);
  for(const name of ['account','account_user','minimal_frame_catalogue_v1','fixture_cache','fixture_api_key','file_view_2','online_watched_last','favorite','account_extensions','recomends_list'])assert.ok(!(name in exported),name);
  const installed=[{url:'https://fixture.invalid/plugin.js',status:1}];
  assert.deepEqual(JSON.parse(exported.plugins),installed);
  assert.deepEqual(JSON.parse(exported.setting_member),['http://fixture.invalid','localhost:8090']);
  assert.deepEqual(JSON.parse(exported.fixture_option),{mode:'compact',nested:{scale:1}});
  assert.equal(w.localStorage.getItem('minimal_frame_catalogue_v1').length,1_300_000);
  const updates=[];let restore=exported;
  w.testNetwork=(url,ok)=>{if(/users\/backup\/import$/.test(url)){updates.push(url);ok({data:restore});}else ok({results:[]});};
  w.localStorage.removeItem('plugins');
  await select(1);await delay(180);
  assert.equal(updates.length,1);assert.deepEqual(JSON.parse(L.Storage.value('plugins')),installed);
  assert.deepEqual(JSON.parse(L.Storage.value('favorite')),data.favorite,'New copies leave existing timeline/favorites untouched');
  restore={...exported,torrserver_url:'http://imported.invalid',menu_sort:'["Главная","История"]',
   favorite:'{"card":[{"id":19}],"history":[19]}',file_view_2:'{"legacy":{"time":731}}'};
  await select(1);await delay(180);
  assert.equal(updates.length,2);assert.equal(L.Storage.value('torrserver_url'),'http://imported.invalid');
  assert.deepEqual(JSON.parse(L.Storage.value('menu_sort')),['Главная','История']);
  assert.deepEqual(JSON.parse(L.Storage.value('favorite')).history,[19]);
  assert.equal(JSON.parse(L.Storage.value('file_view_2')).legacy.time,731,'Historical backups still use the unmodified native importer');
  const form=new w.FormData();form.append('file',new w.Blob(['unrelated']),'backup.json');
  w.jQuery.ajax({type:'POST',url:'https://unrelated.invalid/api/users/backup/export',data:form});assert.equal(sent.data,form);
  const timeline={type:'POST',url:L.Account.Api.url()+'timeline/update',data:form,headers:{token:'test-only',profile:2}};
  w.jQuery.ajax(timeline);assert.equal(sent,timeline,'Ordinary CUB sync keeps its original request, payload and headers');
 }finally{n.close();}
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
