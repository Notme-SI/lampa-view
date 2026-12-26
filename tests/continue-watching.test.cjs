const test=require('node:test'),assert=require('node:assert/strict'),path=require('path'),esbuild=require('esbuild'),native=require('./fixtures/native-lampa.cjs');
function mod(name){const code=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/'+name+'.js')],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text,module={exports:{}};new Function('module','exports',code)(module,module.exports);return module.exports;}

test('exact history membership survives zero progress, duplicate cloud rows and later pages',()=>{
 const film={id:1,media_type:'movie',source:'tmdb',title:'Same name'},series={id:1,media_type:'tv',source:'tmdb',name:'Same name'};
 const later={id:2,media_type:'movie',source:'tmdb',title:'Another film'},look={id:3,media_type:'movie',source:'tmdb',title:'Same name'};
 const requests=[],profile={id:1},L={Storage:{get:(k,d)=>d},Favorite:{get:({type})=>type==='history'?[film]:[look]},
  Account:{Permit:{sync:true,account:{profile}},Api:{watchHistory:(params,ok)=>requests.push([params.page,ok])}}};
 const history=mod('watch-history').default(L);
 assert.equal(history.contains({...film,source:'cub'}),false,'Ignore local membership until the active cloud profile responds');
 assert.equal(history.contains(series),false);
 assert.equal(history.contains(look),false);
 assert.equal(history.contains({...film,id:4}),false);
 history.refresh();
 const [,first]=requests.shift();
 first({results:[film,series,{...series,watch_history:{last:{season:1,episode:3,time:0}}}],total_pages:2});
 assert.equal(history.contains({...film,source:'cub'}),true);
 assert.equal(history.contains(series),true);
 assert.equal(history.entry(series).last.episode,3);
 assert.equal(history.contains(later),false);
 history.page(2,()=>{});const [page,second]=requests.shift();assert.equal(page,2);
 second({results:[later],total_pages:2});assert.equal(history.contains(later),true);
 profile.id=2;assert.equal(history.contains(later),false);
});

test('Trakt rows respect saved native collection order and visibility by their semantic aliases',()=>{
 const {arrange}=mod('collections'),rows=[{url:'mixed/trending',title:'Сейчас смотрят',minimal_row_aliases:['?sort=now_playing']},{url:'minimal:continue',title:'Продолжить просмотр'},{url:'mixed/popular',title:'Популярное',minimal_row_aliases:['movie/popular']}];
 const prefs={order:['movie/popular','?sort=now_playing','minimal:continue']};assert.deepEqual(arrange(rows,prefs).map(row=>row.url),['mixed/popular','mixed/trending','minimal:continue']);assert.deepEqual(arrange(rows,{...prefs,hidden:['?sort=now_playing']}).map(row=>row.url),['mixed/popular','minimal:continue']);
});
test('home and anime split the same native history before local pagination, while the menu stays complete',()=>{
 const movie={id:1,title:'Фильм',original_title:'Film',source:'cub'},series={id:2,name:'Сериал',first_air_date:'2025',source:'tmdb'},anime={id:3,name:'Аниме',genre_ids:[16],original_language:'ja',first_air_date:'2025',source:'cub'},history=[movie,series,anime,{...movie,source:'tmdb'},{id:4,title:'Готово'},{id:5,title:'Брошен'},{id:6,title:'Досмотрен',original_title:'Finished'}];
 const store={},L={Storage:{get:(k,d)=>store[k] || d},Favorite:{get:({type})=>type==='history'?history:type==='viewed'?[{id:4}]:[{id:5}]},Timeline:{view:hash=>({percent:hash==='Finished'?95:25})},Utils:{hash:s=>s},Api:{sources:{}}};
 const build=mod('continue-watching').default(L),rows=build([{title:'Сейчас смотрят',results:[movie]},{title:'Продолжить просмотр',results:[series]},{title:'Новинки',results:[movie]}]);
 assert.deepEqual(rows.map(r=>r.title),['Сейчас смотрят','История просмотра','Новинки']);assert.deepEqual(rows[1].results.map(r=>r.id),[1,2,4,5,6]);assert.deepEqual(L.Favorite.get({type:'history'}).map(r=>r.id),[1,2,3,4,5,6]);assert.equal(history.length,7);
 history.push(...Array.from({length:24},(_,i)=>({id:i+100,title:'Фильм '+i,source:'cub'})));let page;
 L.Api.sources.minimal_continue.list({url:'minimal:continue',page:2},r=>page=r);assert.equal(page.results.length,9);assert.equal(page.total_pages,2);assert.equal(page.results[0].id,115);
 L.Api.sources.minimal_continue.list({url:'minimal:anime-history',page:1},r=>page=r);assert.deepEqual(page.results.map(card=>card.id),[3]);assert.equal(page.total_pages,1);
});
test('main adds the personal row below watching with existing preferences, lets settings hide it, and keeps an empty row configurable',()=>{
 const store={minimal_home_compact:false,minimal_collections:{'main:':{order:['watch','new']}}},params=[];let selected;
 const L={Storage:{get:(k,d)=>store[k]===undefined?d:store[k],set:(k,v)=>store[k]=v},Favorite:{get:({type})=>type==='history'?[{id:1,title:'Фильм',source:'cub'}]:[]},SettingsApi:{addParam:p=>params.push(p)},Select:{show:o=>selected=o},Controller:{toggle(){}},Api:{sources:{},main:(p,ok)=>{ok([{url:'watch',title:'Сейчас смотрят',results:[{id:11,title:'Фильм'}]},{url:'new',title:'Новинки',results:[{id:12,title:'Фильм'}]}]);return ()=>assert.fail('no next page');}},Maker:{get(){}},Utils:{createInstance(){}}};
 const api=mod('collections').default(L,{});let rows;assert.equal(L.Api.main({component:'main'},r=>rows=r),undefined);assert.deepEqual(rows.map(r=>r.url),['watch','minimal:continue','new']);assert.ok(!params.some(p=>p.param.name==='minimal_home_compact'));
 api.menu();selected.onSelect({id:'main:'});selected.onSelect(selected.items.find(r=>r.id==='minimal:continue'));selected.onSelect({id:'toggle'});L.Api.main({component:'main'},r=>rows=r);assert.deepEqual(rows.map(r=>r.url),['watch','new']);
 L.Favorite.get=()=>[];L.Api.main({component:'main'},r=>rows=r);api.menu();selected.onSelect({id:'main:'});assert.equal(selected.items.find(r=>r.id==='minimal:continue').subtitle,'Появится после добавления в историю');assert.equal(rows.length,2);
});
test('built plugin renders local continue cards through native Lampa and preserves their source when opened',async()=>{
 const n=await native({built:true}),{w,L}=n;
 try{
  const movie={id:701,title:'Мой фильм',original_title:'My Film',release_date:'2025-01-01',poster_path:'/poster.jpg',source:'tmdb'},series={id:702,name:'Мой сериал',original_name:'My Series',first_air_date:'2025-01-01',poster_path:'/series.jpg',source:'cub'};
  L.Favorite.add('history',movie);L.Favorite.add('history',series);
  L.Api.sources.cub.main=(p,ok)=>w.setTimeout(()=>ok([{title:'Сейчас смотрят',url:'?sort=now_playing',source:'cub',results:[movie]}]),0);
  L.Activity.push({component:'main',source:'cub',url:'',page:1});await new Promise(r=>setTimeout(r,150));
  const component=L.Activity.active().activity.component;assert.equal(component.items[1].data.url,'minimal:continue');assert.deepEqual(Array.from(component.items[1].data.results,r=>r.id),[702,701]);
  let route;L.Activity.push=p=>route=p;const row=component.items[1];row.render(true).querySelector('.card').dispatchEvent(new w.CustomEvent('hover:enter',{bubbles:true}));assert.equal(route.source,'cub');assert.equal(route.id,702);assert.deepEqual(n.errors,[]);
 }finally{n.close();}
});

test('history localizes copies consistently without changing native records or movie/series identities',()=>{
 const movie={id:2000000007,media_type:'movie',title:'Movie',original_title:'Movie',source:'cub'},series={id:movie.id,media_type:'tv',title:'Cyberpunk: Edgerunners',name:'Киберпанк: Бегущие по краю',original_title:'Cyberpunk: Edgerunners',source:'tmdb',minimal_anime:true};
 const records=[movie,series,{...movie,source:'tmdb'}],L={Storage:{get:(k,d)=>d},Favorite:{get:()=>records},Api:{sources:{}}};
 const build=mod('continue-watching').default(L),home=build([])[0].results,menu=L.Favorite.get({type:'history'});let anime;
 build.preview('minimal:anime-history',row=>anime=row.results);
 assert.deepEqual(menu,[...home,...anime]);assert.equal(home.length,1);assert.equal(anime[0].title,series.name);assert.equal(anime[0].original_title,'Cyberpunk: Edgerunners');assert.equal(records[1].title,'Cyberpunk: Edgerunners');assert.equal(records.length,3);
});

test('CUB history shares filtered pages across rows and never reuses them after switching profiles',()=>{
 const {default:install,CONTINUE,ANIME_HISTORY}=mod('continue-watching'),calls=[];
 const profile={id:1},L={Storage:{get:(k,d)=>d},Favorite:{get:()=>[]},Api:{sources:{}},Account:{Permit:{sync:true,account:{profile}},Api:{watchHistory:(params,ok)=>calls.push({params,ok,profile:profile.id})}}};
 const build=install(L),source=L.Api.sources.minimal_continue,movie={id:2000000080,title:'Film',source:'cub'};
 const anime=id=>({id,name:'Anime '+id,source:'tmdb',minimal_anime:true,watch_history:{watched_at:300-id}});
 function respond(page,results,total_pages=3){
  const call=calls.shift();assert.equal(call.params.page,page);call.ok({page,results,total_pages});return call.profile;
 }
 let result;
 build.preview(ANIME_HISTORY,row=>result=row);
 respond(1,[movie]);respond(2,Array.from({length:20},(_,i)=>anime(i+1)));assert.equal(result,undefined);
 respond(3,[anime(20),anime(21),{...movie,id:movie.id+1}]);
 assert.deepEqual(result.results.map(card=>card.id),Array.from({length:20},(_,i)=>i+1));assert.equal(result.total_pages,2);
 assert.equal(result.results[0].source,'tmdb');assert.equal(result.results[0].watch_history.watched_at,299);
 source.list({url:ANIME_HISTORY,page:2},value=>result=value);
 assert.equal(calls.length,0);
 assert.deepEqual(result.results.map(card=>card.id),[21]);assert.equal(result.total_pages,2);
 source.list({url:CONTINUE,page:1},value=>result=value);
 assert.equal(calls.length,0);
 assert.deepEqual(result.results.map(card=>card.id),[movie.id,movie.id+1]);
 profile.id=2;result=null;build.preview(ANIME_HISTORY,row=>result=row);
 assert.equal(calls[0].profile,2);assert.equal(result,null);
 profile.id=3;assert.equal(respond(1,[anime(90)],1),2);assert.equal(result,null);
 assert.equal(respond(1,[anime(95)],1),3);assert.deepEqual(result.results.map(card=>card.id),[95]);
});

test('anime history is inserted once near the start of Standard, Shikimori and Trakt catalogues',()=>{
 const {default:install}=mod('collections'),url='minimal:anime-history';
 const anime={id:2000000003,name:'Anime history',source:'tmdb',minimal_anime:true,watch_history:{watched_at:10}};
 for(const [mode,source] of [['standard','cub'],['shikimori','tmdb'],['standard','trakt']]){
  const store={minimal_anime_catalogue:mode,source};let history=[anime],id=2000001000;
  const result=ok=>ok({page:1,total_pages:1,results:[{id:id++,title:'Editorial',source:'tmdb'}]});
  const L={Storage:{get:(key,fallback)=>store[key]??fallback,set:(key,value)=>store[key]=value},Favorite:{get:()=>history},
   SettingsApi:{addParam(){}},Utils:{createInstance(){}},Maker:{get(){}},
   Api:{main(){},category(p,ok){ok([{url:'trakt-row',title:'Editorial',results:[{id:id++}]}]);},sources:{
    cub:{list:(p,ok)=>result(ok)},tmdb:{get:(route,p,ok)=>result(ok)}
   }}};
  install(L,{list:(p,ok)=>result(ok)});
  const object={component:'category',url:'anime',source};let rows;
  const next=L.Api.category({...object},value=>rows=value);
  assert.equal(rows[1].url,url);assert.deepEqual(rows[1].results.map(card=>[card.id,card.source,card.watch_history.watched_at]),[[anime.id,'tmdb',10]]);
  assert.equal(rows.filter(row=>row.url===url).length,1);
  if(next)next(value=>assert.ok(!value.some(row=>row.url===url)));
  history=[];L.Api.category({...object},value=>rows=value);assert.ok(!rows.some(row=>row.url===url));
 }
});

test('native Anime history More opens the filtered grid and retains the original card source',async()=>{
 const n=await native({built:true}),{w,L}=n;
 try{
  for(let i=0;i<21;i++)L.Favorite.add('history',{id:2000100000+i,name:'History anime '+i,original_name:'History anime '+i,first_air_date:'2025-01-01',genre_ids:[16],original_language:'ja',minimal_anime:true,poster_path:'/poster.jpg',source:'tmdb'});
  L.Api.sources.cub.list=(params,ok)=>w.setTimeout(()=>ok({page:1,total_pages:1,results:[{id:2000200000,title:'Editorial',source:'cub'}]}),0);
  L.Activity.push({component:'category',url:'anime',source:'cub',page:1});
  await new Promise(resolve=>setTimeout(resolve,200));
  const row=L.Activity.active().activity.component.items.find(item=>item.data?.url==='minimal:anime-history');
  assert.ok(row);assert.equal(row.data.results.length,20);assert.equal(row.data.total_pages,2);
  row.visible();const more=row.render(true).querySelector('.items-line__more');assert.ok(more);
  more.dispatchEvent(new w.CustomEvent('hover:enter',{bubbles:true}));
  await new Promise(resolve=>setTimeout(resolve,150));
  const active=L.Activity.active();assert.equal(active.component,'category_full');assert.equal(active.source,'minimal_continue');assert.equal(active.url,'minimal:anime-history');
  const data=active.activity.component.items[0].data;assert.equal(data.id,2000100020);assert.equal(data.source,'tmdb');
  let route;L.Activity.push=params=>route=params;
  active.activity.render(true).querySelector('.card').dispatchEvent(new w.CustomEvent('hover:enter',{bubbles:true}));
  assert.equal(route.source,'tmdb');assert.equal(route.id,data.id);assert.deepEqual(n.errors,[]);
 }finally{n.close();}
});

test('native history grid keeps loading when the filtered CUB page count grows beyond two pages',async()=>{
 const n=await native({built:true}),{w,L}=n;
 try{
  const records=Array.from({length:45},(_,i)=>({id:2000300000+i,name:'Cloud anime '+i,original_name:'Cloud anime '+i,source:'tmdb',minimal_anime:true,first_air_date:'2025-01-01',poster_path:'/poster.jpg'}));
  L.Account.Timeline.update=()=>{};
  L.Storage.set('account',{token:'fixture',profile:{id:1}},true);L.Storage.set('account_use','true',true);
  w.lampa_settings.account_use=true;w.lampa_settings.account_sync=true;
  L.Account.Api.watchHistory=(params,ok)=>w.setTimeout(()=>ok({page:params.page,total_pages:3,results:records.slice((params.page-1)*20,params.page*20)}),0);
  L.Activity.push({component:'category_full',url:'minimal:anime-history',source:'minimal_continue',page:1,title:'Anime history'});
  await new Promise(resolve=>setTimeout(resolve,150));
  const grid=L.Activity.active().activity.component;
  assert.equal(grid.total_pages,2);
  for(const page of [2,3]){
   grid.builded_time=0;grid.emit('loadNext');
   await new Promise(resolve=>setTimeout(resolve,100));
   while(grid.loaded.length)grid.emit('pushLoaded');
   assert.equal(grid.object.page,page);assert.equal(grid.total_pages,3);
  }
  assert.equal(grid.items.length,45);assert.equal(grid.items.at(-1).data.id,records.at(-1).id);assert.deepEqual(n.errors,[]);
 }finally{n.close();}
});

test('new episodes appear only beyond a verified completion, survive a restart and never return after viewing',()=>{
 const alerts=mod('episode-alerts').default,profile={id:1},saved={},card={id:36,name:'Series',seasons:[{season_number:1,episode_count:11}]};
 const host=()=>({Storage:{get:(k,d)=>saved[k]??d,set:(k,v)=>saved[k]=JSON.parse(JSON.stringify(v))},Utils:{hash:x=>x},Account:{Permit:{sync:true,account:{profile}}}});
 let read=alerts(host()),watched=2,next=0;
 const online={reader:()=>((s,e)=>({percent:e<=(s===1?watched:next)?90:0}))};
 const count=(n,s=1)=>read(card,n?{count:n,season:s}:null,online);
 assert.equal(count(8),0);assert.equal(count(9),0);assert.deepEqual(saved,{});
 watched=8;assert.equal(count(8),0);read=alerts(host());assert.equal(count(9),1);
 assert.equal(count(null),1);assert.equal(count(8),1);
 watched=9;assert.equal(count(9),0);assert.equal(count(11),2);
 watched=10;assert.equal(count(11),1);read=alerts(host());assert.equal(count(11),1);
 watched=11;assert.equal(count(null),0);watched=9;assert.equal(count(11),0);
 assert.equal(count(1,2),1);profile.id=2;assert.equal(count(1,2),0);
 profile.id=1;assert.equal(count(1,2),1);next=1;assert.equal(count(1,2),0);
});
test('unreleased episodes, incomplete seasons and short-lived provider failures never create badges',()=>{
 const {updateAlerts}=mod('episode-alerts'),{releaseStatus}=mod('series-status');
 const today='2026-12-12',data={last_episode_to_air:{season_number:1,episode_number:9,air_date:'2026-12-13'}};
 assert.equal(releaseStatus(data,[],today),null);
 const read=(s,e)=>({percent:s===1 && e===5?89:100});
 assert.equal(updateAlerts(null,{season:2,count:1},[{season_number:1,episode_count:8}],read,10),undefined);
 assert.equal(updateAlerts(null,{season:2,count:1},[],read,10),undefined);
 const prev={season:1,count:8,caughtUp:9,pending:[]};
 for(const value of [null,{season:1,count:0},{season:1,count:7},{season:3,count:1}])assert.equal(updateAlerts(prev,value,[],read,10),prev);
});
test('anime releases with local and published season numbers preserve the same notification state',()=>{
 const read=mod('episode-alerts').default({Storage:{get:(k,d)=>d}}),show={source:'minimal_shiki',id:55};
 let watched=2;
 const online={reader:()=>((s,e)=>({percent:s===3 && e<=watched?100:0}))};
 assert.equal(read(show,{season:3,count:2},online),0);assert.equal(read(show,{season:3,count:3},online),1);
 watched=3;assert.equal(read(show,{season:3,count:3},online),0);
});

test('pre-upgrade completion on TMDB 146339 is reconstructed only before the next broadcast',()=>{
 const {updateAlerts}=mod('episode-alerts'),{releaseStatus}=mod('series-status');
 const seasons=[12,12,16].map((episode_count,i)=>({season_number:i+1,episode_count}));
 const dates=['2026-12-05','2026-12-12','2026-12-19'].map((air_date,i)=>({air_date,episode_number:i+12,season_number:3}));
 const release=releaseStatus({seasons,last_episode_to_air:dates[0]},dates,'2026-12-12');
 assert.deepEqual(release,{season:3,count:13,total:16});
 const now=Date.parse('2026-12-12T19:00Z'),time=Date.parse('2026-12-06T09:00Z');
 const read=(s,e)=>({percent:s<3||e<11?100:e===11?94:e===12?93:0,updated:time});
 const migrate=fn=>updateAlerts(null,release,seasons,fn,now,dates);
 const saved=migrate(read);
 assert.deepEqual(saved,{season:3,count:13,pending:[[3,13]],caughtUp:time});
 assert.equal(migrate((s,e)=>s===3&&e===3?{}:read(s,e)),undefined);
 for(const updated of [0,now,now+1000])assert.equal(migrate((s,e)=>({...read(s,e),updated})),undefined);
 const clear=updateAlerts(JSON.parse(JSON.stringify(saved)),release,seasons,()=>({percent:90}),now,dates);
 assert.deepEqual(clear.pending,[]);
 assert.equal(updateAlerts(clear,release,seasons,read,now,dates),clear);
});
test('migration ignores a partial back catalogue, a same-day batch and missing dates',()=>{
 const {updateAlerts}=mod('episode-alerts'),now=Date.parse('2026-12-12T11:00Z');
 const dates=Array.from({length:9},(_,i)=>({season_number:1,episode_number:i+1,air_date:i===8?'2026-12-12':'2026-12-01'}));
 const count=(n,rows)=>updateAlerts(undefined,{season:1,count:9},[],(s,e)=>({percent:e<=n?90:0,updated:Date.parse('2026-12-01T10:00Z')/1000}),now,rows);
 assert.equal(count(2,dates),undefined);
 assert.equal(count(8,dates.slice(0,8)),undefined);
 assert.deepEqual(count(8,dates).pending,[[1,9]]);
});

test('Apothecary Diaries TMDB 220542 keeps a single timeline and three broadcast seasons',()=>{
 const card={id:220542,media_type:'tv',source:'tmdb',minimal_anime:true,seasons:[{season_number:0,episode_count:60},{season_number:1,episode_count:60}]};
 const {broadcastGroups}=mod('episode-metadata');
 const parts=broadcastGroups(card,Array.from({length:60},(_,i)=>i+1));
 assert.deepEqual(parts.map(group=>[group.number,group.episodes[0],group.count]),[[1,1,24],[2,25,24],[3,49,12]]);
 assert.deepEqual(parts.flatMap(group=>group.episodes),Array.from({length:60},(_,i)=>i+1));
});

test('a whole season premieres once and starts its own release tracking after catching up',()=>{
 const {updateAlerts}=mod('episode-alerts'),seasons=[8,12].map((episode_count,i)=>({season_number:i+1,episode_count}));
 let n=0,partial=false;
 const read=(s,e)=>({percent:s===1 || e<=n?93:partial && e===1?3:0});
 const tick=(old,count)=>updateAlerts(old,{season:2,count},seasons,read,1000);
 const first=tick(null,1);assert.deepEqual(first.pending,[[2,1]]);
 let batch=tick(JSON.parse(JSON.stringify(first)),8);
 assert.deepEqual(batch.pending,[[2,1]]);
 partial=true;batch=tick(batch,8);assert.deepEqual(batch.pending,[]);
 assert.deepEqual(tick(batch,9).pending,[]);
 n=9;const caught=tick(batch,9);assert.deepEqual(caught.pending,[]);
 assert.deepEqual(tick(caught,11).pending,[[2,10],[2,11]]);
});

test('protocol-less parser addresses inherit TLS and releases require the selected TV season',()=>{
 const {parserBase,matchesSeason}=mod('quality');
 assert.equal(parserBase('example.org/','https:'),'https://example.org');
 assert.equal(parserBase('//example.org/a','https:'),'https://example.org/a');
 assert.equal(parserBase('http://localhost:9000','http:'),'http://localhost:9000');
 assert.equal(parserBase('ftp://example.org','https:'),'');
 const card={id:146339,last_episode_to_air:{season_number:3}};
 for(const title of ['Сезон 1 WEB-DL','S02E13 4K','1080p'])assert.equal(matchesSeason(card,title),false);
 for(const title of ['Сезон 3 WEB-DL','S03E13 4K','S01-S03 1080p','3 сезон'])assert.equal(matchesSeason(card,title),true);
});
test('sparse previews fill in source order across pages with duplicate IDs, including movie and TV namesakes',async()=>{
 const {fillPreview}=mod('preview-fill'),row={source:'minimal_discovery',url:'test',page:1,total_pages:2,results:[{id:1,media_type:'tv'}]};
 const pages=[[],[],[{id:1,media_type:'tv'},{id:1,media_type:'movie'}],Array.from({length:24},(_,i)=>({id:i+2,media_type:'tv'}))],requests=[];
 const L={Api:{sources:{minimal_discovery:{list:({page},ok)=>{requests.push(page);ok({page,total_pages:page+1,results:pages[page]});}}}}};
 await new Promise(resolve=>fillPreview(L,row,()=>true,add=>{row.results.push(...add);if(row.results.length===20)resolve();}));
 assert.deepEqual(requests,[2,3]);assert.equal(row.results[1].media_type,'movie');assert.equal(row.results[19].id,19);
});

test('a home grid keeps its opening row across a reordered backend snapshot and paginates without duplicates',()=>{
 const {rememberPreview,openedPreview}=mod('preview-fill'),L={},cards=Array.from({length:44},(_,i)=>({id:i+1,media_type:'movie',title:'Фильм '+i}));
 const row={source:'tmdb',url:'feed',minimal_home_preview:true,results:cards.slice(0,20)};
 const params={source:'tmdb',url:'feed',component:'category_full',page:1};
 rememberPreview(L,row);assert.equal(openedPreview(L,{...params,url:'another'},()=>{}),undefined);
 const load=({page},ok)=>ok({results:page===1?[cards[23],...cards.slice(0,19).reverse()]:cards.slice(19),page,total_pages:2});
 const ids=[];for(let page=1;page<=3;page++){
  params.page=page;openedPreview(L,params,load)(params,r=>ids.push(...r.results.map(c=>c.id)));
 }
 assert.deepEqual(ids.slice(0,20),row.results.map(c=>c.id));assert.equal(ids.length,44);assert.equal(new Set(ids).size,44);
 assert.equal(openedPreview(L,{...params,page:1},load),undefined);
});

test('release promotion is profile-specific, stays behind later plays and mute keeps history',()=>{
 const rows=[{id:1,title:'Film',media_type:'movie'},{id:2,name:'Show'}],data={},profile={id:1};
 const L={Storage:{get:(k,d)=>data[k]??d,set:(k,v)=>data[k]=v},Favorite:{get:()=>rows},
  Account:{Permit:{sync:true,account:{profile}}}};
 const history=mod('watch-history').default(L),ids=()=>history.cards().map(row=>row.id);
 history.boost(rows[1],true);assert.deepEqual(ids(),[2,1]);
 rows.unshift({id:3,title:'Later'});assert.deepEqual(ids(),[3,2,1]);
 history.mute(rows[2],true);assert.deepEqual(ids(),[3,1,2]);
 history.boost(rows[2],true);assert.deepEqual(ids(),[3,1,2]);
 profile.id=2;assert.equal(history.muted(rows[2]),false);
 profile.id=1;assert.equal(history.muted(rows[2]),true);
 history.mute(rows[2],false);assert.deepEqual(ids(),[3,1,2]);
});

test('native grouped history promotes from the second page without duplicating cards or changing timestamps',()=>{
 const rows=[1,2,3,4].map(id=>({id,name:'Series '+id,watch_history:{watched_at:200-id}}));
 const L={Storage:{get:(k,d)=>d},Account:{Permit:{sync:true,account:{profile:{id:5}}},
  Api:{watchHistory:({page},ok)=>ok({results:rows.slice((page-1)*2,page*2),page,total_pages:2})}}};
 const history=mod('watch-history').default(L),read=page=>{
  let result;L.Account.Api.watchHistory({page,component:'watch_history',group:'card'},r=>result=r);return result.results;
 };
 read(2);history.boost(rows[3],true);
 assert.deepEqual([...read(1),...read(2)].map(row=>row.id),[4,1,2,3]);
 assert.equal(rows[3].watch_history.watched_at,196);
 history.mute(rows[3],true);assert.deepEqual(read(1).map(row=>row.id),[1,2]);
});

test('an existing episode badge promotes once, a later release promotes again',()=>{
 const card={id:99,name:'Show',media_type:'tv',seasons:[{season_number:1,episode_count:12}]};
 const storage={lampa_view_episode_alerts_v1_local:[['tv:99',{season:1,count:11,pending:[[1,11]],caughtUp:10}]]};
 let events=0;
 const L={Storage:{get:(k,d)=>storage[k]??d,set:(k,v)=>storage[k]=v},Favorite:{get:()=>[card]},
  Listener:{send:key=>{if(key==='minimal:release-order')events++;}}};
 const alerts=mod('episode-alerts').default(L);
 const read=count=>alerts(card,{season:1,count},{reader:()=>()=>null});
 assert.equal(read(11),1);assert.equal(events,1);
 assert.equal(read(11),1);assert.equal(events,1);
 assert.equal(read(12),2);assert.equal(events,2);
 assert.equal(read(12),2);assert.equal(events,2);
});
test('dismissed coordinates survive storage, cloud merge, later arrivals and do not touch watch progress',()=>{
 const saved={},profile={id:1};
 const host=()=>({Storage:{get:(k,d)=>saved[k]??d,set:(k,v)=>saved[k]=JSON.parse(JSON.stringify(v))},Utils:{hash:x=>x},Account:{Permit:{sync:true,account:{profile}}}});
 const L=host(),alerts=mod('episode-alerts').default(L),card={id:105009,name:'Токийские мстители',source:'tmdb',media_type:'tv'};
 const online={reader:()=>((s,e)=>({percent:e<=11?100:0}))};
 const tick=(n,api=alerts)=>api(card,{season:1,count:n},online);
 assert.equal(tick(11),0);assert.equal(tick(13),2);
 const snapshot=alerts.pending(card);
 alerts.dismiss(card,[snapshot[1]]);
 assert.deepEqual(alerts.pending(card),[[1,12]]);
 assert.equal(tick(13,mod('episode-alerts').default(host())),1);
 assert.equal(tick(14),2);alerts.dismiss(card,snapshot);
 assert.deepEqual(alerts.pending(card),[[1,14]]);
 alerts.dismiss(card,alerts.pending(card));assert.equal(tick(14),0);
 assert.equal(tick(15),1);
 assert.ok(Object.keys(saved).every(key=>/release_order|episode_alerts/.test(key)));
 const choices=Object.values(saved).find(row=>row.choices).choices;
 assert.equal(choices.length,3);
 const remote=mod('watch-history').default({Storage:{get:(k,d)=>d}});
 assert.equal(remote.mergeChoices(choices),null);
 assert.equal(remote.muted(card),false);assert.equal(remote.dismissed(card,1,13),true);
 assert.equal(remote.dismissed(card,1,15),false);
 profile.id=2;assert.deepEqual(alerts.pending(card),[]);
});

test('a caught-up season is still recognised after an intervening release while the screen was closed',()=>{
 const {updateAlerts}=mod('episode-alerts');
 for(const [season,watched,count] of [[4,11,13],[2,12,13],[3,14,15]]){
  const read=(s,e)=>({percent:s===season && e<=watched?100:0});
  const old={season,count:watched,trackingPaused:true,pending:[],caughtUp:10};
  const next=updateAlerts(old,{season,count},[],read,20);
  assert.deepEqual(next.pending,Array.from({length:count-watched},(_,i)=>[season,watched+i+1]));
 }
});
test('a dated current anime season can start tracking without prior seasons on this device',()=>{
 const {updateAlerts}=mod('episode-alerts'),now=Date.parse('2026-12-26');
 const date={season_number:4,episode_number:11,air_date:'2026-12-12'};
 const read=(s,e)=>({percent:s===4 && e<=11?100:0});
 const first=updateAlerts(null,{season:4,count:11},[],read,now,[date]);
 assert.deepEqual(first.pending,[]);
 assert.deepEqual(updateAlerts(first,{season:4,count:13},[],read,now).pending,[[4,12],[4,13]]);
 assert.equal(updateAlerts(null,{season:4,count:11},[],(s,e)=>e===2?{}:read(s,e),now,[date]),undefined);
});
test('Tokyo 61→63 counts E13 independently of dismissed E12, E13 and completed E12',()=>{
 const card={id:105009,source:'tmdb',media_type:'tv',name:'Токийские мстители',number_of_seasons:1,seasons:[{season_number:1,episode_count:63}]};
 const date=[{season_number:1,episode_number:63,air_date:'2026-01-03'}];
 for(const dismissed of [0,12,13]){
  const storage={},api=mod('episode-alerts').default({Storage:{get:(k,d)=>storage[k]??d,set:(k,v)=>storage[k]=v}});
  let watched=11;
  const online={reader:()=>((s,e)=>({percent:s===4 && e<=watched || s<4?100:0,updated:Date.parse('2026-01-01')}))};
  assert.equal(api(card,{season:4,count:11},online),0);
  assert.equal(api(card,{season:4,count:13},online,date),2);
  if(dismissed)api.dismiss(card,[[4,dismissed]]);
  watched=12;
  assert.equal(api(card,{season:4,count:13},online,date),dismissed===13?0:1);
  assert.deepEqual(api.pending(card),dismissed===13?[]:[[4,13]]);
 }
 const api=mod('episode-alerts').default({Storage:{get:(k,d)=>d}});
 const online={reader:()=>((s,e)=>({percent:s===4 && e===12?100:0,updated:Date.parse('2026-01-01')}))};
 assert.equal(api(card,{season:4,count:13},online,date),1);
 assert.deepEqual(api.pending(card),[[4,13]]);
});
