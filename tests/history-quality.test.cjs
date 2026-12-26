const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('esbuild'),{JSDOM}=require('jsdom');
const code=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/quality.js')],bundle:true,write:false,format:'iife',globalName:'Quality'}).outputFiles[0].text;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const bucket='minimal_history_quality_v1';

function fixture(saved=[],parse,metadata,cub,feed){
 const dom=new JSDOM('<body></body>',{url:'https://lampa.example.invalid',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
 const storage={favorite:{book:[{id:51}],history:[{id:51}]}},requests=[];
 if(parse)storage.jackett_url='https://parser.example.invalid';
 w.sessionStorage.setItem(bucket,JSON.stringify(saved));
 let line;
 const L={Storage:{get:(key,def)=>storage[key]??def},Listener:{follow:(_name,callback)=>line=callback},
  Reguest:function(){this.timeout=()=>{};this.silent=(url,ok)=>{
   const title=new URL(url).searchParams.get('title');requests.push(title);ok({Results:parse?.(title) || []});
  };}};
 if(cub){L.TMDB={key:()=> 'fixture'};L.Api={sources:{cub:{list:({url},ok)=>ok(cub(url)),...(feed?{main(){}}:{})}}};}
 if(feed)storage.source='tmdb';
 if(metadata)w.alc_auto_api={metadataQuality:(card,ok)=>{ok({data:{quality:metadata(card)}});return ()=>{};}};
 w.eval(code);const detail=w.Quality.default(L);
 function row(cards,url='',source='cub'){
  const items=cards.map(data=>{
   const node=w.document.createElement('div');node.className='card';node.innerHTML='<div class="card__view"></div><div class="card__title"></div>';
   node.getBoundingClientRect=()=>({width:120,height:180,left:0,right:120,top:0,bottom:180});
   w.document.body.appendChild(node);return {data,render:()=>node};
  });
  line({type:'append',data:{url,source,results:cards},items});
  return ()=>items.map(item=>item.render().querySelector('.pt-quality')?.textContent || '');
 }
 return {row,detail,requests,storage,close:()=>w.close()};
}

const film={id:51,media_type:'movie',source:'cub',title:'Quiet Film',release_date:'2025-01-01',genre_ids:[18]};
const serial={id:51,media_type:'tv',source:'cub',name:'Night Serial',first_air_date:'2025-01-01',genre_ids:[18]};
const anime={id:87,media_type:'tv',source:'cub',name:'Изгнанный читер-чародей',original_name:'The Laid-Off Mage',
 first_air_date:'2026-10-07',genre_ids:[16],minimal_anime:true};
const history={source:'minimal_continue',regular:'minimal:continue',anime:'minimal:anime-history'};

test('catalogue and history rows share exact quality evidence even when data arrives after rendering',async()=>{
 const f=fixture();
 try{
  const progress={last:{season:1,episode:5},episodes:[{season:1,episode:5}]};
  const watched={...anime,source:'tmdb',watch_history:progress};
  const a=f.row([watched],history.anime,history.source),h=f.row([film,serial],history.regular,history.source);
  const favorites=f.row([film,serial,anime],'bookmarks','cub');
  const other=f.row([anime],'popular','cub');
  await wait(110);assert.deepEqual(a(),['']);assert.deepEqual(h(),['','']);
  const catalogue=f.row([{...film,quality:'WEB-DL'},{...serial,quality:'WEBRip'},{...anime,quality:'WEB-DL'}],'watch','cub');
  await wait(230);
  assert.deepEqual(catalogue(),['WEB-DL','WEBRip','WEB-DL']);assert.deepEqual(a(),['WEB-DL']);assert.deepEqual(h(),['WEB-DL','WEBRip']);
  assert.deepEqual(favorites(),['WEB-DL','WEBRip','WEB-DL']);assert.deepEqual(other(),['WEB-DL']);
  assert.deepEqual(watched.watch_history,{last:{season:1,episode:5},episodes:[{season:1,episode:5}]});
  assert.deepEqual(f.storage.favorite,{book:[{id:51}],history:[{id:51}]});
  const later=f.row([anime],history.anime,history.source);await wait(150);assert.deepEqual(later(),['WEB-DL']);
 }finally{f.close();}
});

test('history rejects stale and ambiguous evidence, unverified sources, and other exact IDs and MAL releases',async()=>{
 const now=Date.now(),known=[['cub:movie:51',{q:'WEB-DL',time:now}],['cub:tv:51',{q:'1080p',time:now-21600001}],
  ['cub:tv:87:mal:63431',{q:'WEBRip',time:now}],['tmdb:tv:90',{q:'WEB-DL',time:now}]];
 const f=fixture(known);
 try{
  const variants=[film,serial,{...film,source:'tmdb'}, {...film,id:52},{...film,minimal_history_source_unverified:true},
   anime,{...anime,minimal_anime_release:{mal:63431}},{...anime,minimal_anime_release:{mal:63432}}];
  const only=f.row(variants,history.regular,history.source);
  await wait(180);assert.deepEqual(only(),['WEB-DL','','WEB-DL','','','','WEBRip','']);
  const catalogue=f.row([{...film,id:52,quality:'WEB-DL'}],'watch','cub');
  await wait(130);assert.equal(only()[3],'WEB-DL');
  f.row([{...film,id:52,release_quality:'WEBRip'}],'trending','cub');
  await wait(160);assert.equal(only()[3],'');assert.deepEqual(catalogue(),['WEB-DL']);
 }finally{f.close();}
});

test('cold history can use the configured parser with exact title evidence and leaves unknown results blank',async()=>{
 const f=fixture([], title=>title==='Quiet Film'?[{Title:'[Group] Quiet Film 2025 WEB-DL'},{Title:'Another Quiet Film 2025 4K'}]:title==='Night Serial'?
  [{Title:'Night Serial 2025 S01 WEBRip'},{Title:'Night Serial Another Title 2025 4K'}]:title==='Изгнанный читер-чародей'?
   [{Title:'Изгнанный читер-чародей 2026 S01 WEB-DL'}]:[]);
 try{
  const a=f.row([anime,{...anime,id:91,name:'Монолог фармацевта',original_name:'Apothecary Diaries'}],history.anime,history.source);
  const h=f.row([film,serial],history.regular,history.source);
  await wait(360);assert.deepEqual(a(),['WEB-DL','']);assert.deepEqual(h(),['WEB-DL','WEBRip']);
  assert.ok(f.requests.includes('Night Serial'));assert.ok(f.requests.includes('Монолог фармацевта'));
 }finally{f.close();}
});

test('title-level online metadata cannot be assigned to an explicit MAL release',async()=>{
 const calls=[],f=fixture([],null,card=>{calls.push(card.id);return 'WEB-DL';});
 try{
  const release={...anime,minimal_anime_release:{mal:63431}};
  const watched=f.row([anime,release],history.anime,history.source);
  await wait(140);assert.deepEqual(watched(),['WEB-DL','']);assert.deepEqual(calls,[anime.id]);
  const catalogue=f.row([release],'watch','cub');
  await wait(170);assert.deepEqual(catalogue(),['WEB-DL']);assert.deepEqual(watched(),['WEB-DL','']);
 }finally{f.close();}
});

test('a cold saved card queries CUB by type and ID and displays only the matching response',async()=>{
 const calls=[],f=fixture([],null,null,path=>{
  const query=new URL(path,'https://fixture.invalid/').searchParams;
  assert.equal(query.get('append_to_response'),'content_ratings,release_dates,external_ids,keywords,alternative_titles,images');
  assert.equal(query.get('include_image_language'),'ru,en,null');
  calls.push(path.split('?')[0]);
  if(path.startsWith('3/tv/87?'))return {id:87,release_quality:'webdl'};
  if(path.startsWith('3/tv/88?'))return {id:88,media_type:'movie',release_quality:'WEB-DL'};
  if(path.startsWith('3/tv/89?'))return {id:90,release_quality:'WEBRip'};
  return {id:91};
 });
 try{
  const cards=[{...anime,source:'tmdb'},...([88,89,91].map(id=>({...anime,source:'tmdb',id}))),
   {...anime,source:'tmdb',id:92,minimal_anime_release:{mal:63431}}];
  const watched=f.row(cards,history.anime,history.source);
  await wait(240);
  assert.deepEqual(watched(),['WEB-DL','','','','']);
  assert.deepEqual(calls,['3/tv/87','3/tv/88','3/tv/89','3/tv/91']);
 }finally{f.close();}
});

test('cold CUB, TMDB and Trakt listings and detail resolve the same exact identities without giving quality to namesakes',async()=>{
 for(const source of ['cub','tmdb','trakt']){
  const calls=[],f=fixture([],null,null,url=>{
   const route=url.split('?')[0];calls.push(route);
   if(route==='3/movie/51')return {id:51,media_type:'movie',release_quality:'webdl'};
   if(route==='3/tv/51')return {id:51,media_type:'tv',quality:'4K',release_quality:'webrip'};
   if(route==='3/movie/52')return {id:51,media_type:'movie',quality:'4K'};
   return {id:53,media_type:'movie'};
  });
  try{
   const cards=[film,serial,{...film,id:52},{...film,id:53}].map(card=>source==='trakt'?{...card,source:'trakt',tmdb_id:card.id,id:card.id+1000}:{...card,source});
   const hero=await new Promise(resolve=>{const value=f.detail(cards[0],null,source,false,resolve);if(value)resolve(value);});
   assert.equal(hero,'WEB-DL');
   const current=f.row(cards,'trending',source),saved=f.row(cards,history.regular,history.source);
   await wait(240);
   assert.deepEqual(current(),['WEB-DL','4K','','']);
   assert.deepEqual(saved(),['WEB-DL','4K','','']);
   assert.equal(f.detail(cards[1],null,source,true),'4K');
   assert.deepEqual(calls.sort(),['3/movie/51','3/movie/52','3/movie/53','3/tv/51']);
  }finally{f.close();}
 }
});

test('a legacy history quality has no authority over a different catalogue view until the exact release is confirmed',async()=>{
 const date=Date.now(),f=fixture([['tmdb:movie:51',{q:'4K',time:date}]],null,null,()=>({id:51,media_type:'movie',release_quality:'webdl'}));
 try{
  const saved=f.row([film],history.regular,history.source);
  await wait(100);assert.deepEqual(saved(),['4K']);
  assert.equal(f.detail(film,null,film.source,false),'');
  const exact=await new Promise(resolve=>f.detail(film,null,film.source,false,resolve));
  assert.equal(exact,'WEB-DL');
  await wait(100);assert.deepEqual(saved(),['WEB-DL']);
 }finally{f.close();}
});

test('a cold alternate catalogue reads native CUB resolution once and falls back by type and ID',async()=>{
 const calls=[],f=fixture([],null,null,url=>{
  calls.push(url.split('?')[0]);
  if(url==='?sort=now_playing')return {results:[{id:51,first_air_date:'2025-01-01',quality:'4K'},
   {id:52,release_date:'2025-01-01',first_air_date:'2025-01-01',quality:'1080p'}]};
  if(url.startsWith('3/movie/51?'))return {id:51,media_type:'movie',release_quality:'webdl'};
 },true);
 try{
  const cards=[film,serial,{...film,id:52}].map(card=>({...card,source:'tmdb'}));
  const rail=f.row(cards,'trending','tmdb');await wait(170);
  assert.deepEqual(rail(),['WEB-DL','4K','']);
  assert.equal(f.detail(cards[1],null,'tmdb',true),'4K');
  assert.deepEqual(calls,['','3/movie/51','3/movie/52']);
 }finally{f.close();}
});

test('a cold detail keeps the known release format and can display a separately confirmed resolution',async()=>{
 const f=fixture([],null,null,url=>url==='?sort=now_playing'?{results:[{id:51,media_type:'tv',quality:'4K'}]}:null,true);
 try{
  const card={...serial,release_quality:'webrip'},seen=[];
  assert.equal(f.detail(card,null,'cub',true,value=>seen.push(value)),'WEBRip');
  assert.deepEqual(seen,['4K']);
  assert.equal(f.detail(card,null,'cub',true),'4K');
 }finally{f.close();}
});

test('a detail missing CUB resolution can use enabled online metadata for the exact title',()=>{
 const offered=[],f=fixture([],null,card=>{offered.push(card.id);return '1080p';},()=>({id:51,media_type:'tv',release_quality:'webrip'}));
 try{
  const updates=[],card={...serial,source:'tmdb',release_quality:'webrip'};
  f.storage.minimal_quality_fallback=false;
  assert.equal(f.detail(card,null,'tmdb',true,value=>updates.push(value)),'WEBRip');
  assert.deepEqual(offered,[]);
  f.storage.minimal_quality_fallback=true;
  assert.equal(f.detail(card,null,'tmdb',true,value=>updates.push(value)),'WEBRip');
  assert.deepEqual(updates,['1080p']);
  assert.deepEqual(offered,[51]);
  f.detail({...card,id:52},null,'tmdb',true,value=>updates.push(value),()=>false);
  assert.deepEqual(offered,[51]);
 }finally{f.close();}
});
test('a saved episode keeps its explicit quality on a sparse response without leaking to the next episode',async()=>{
 const f=fixture();
 try{
  const card=episode=>({...anime,watch_history:{last:{season:3,episode}}});
  const first=f.row([{...card(14),quality:'SD'}],history.anime,history.source);
  await wait(120);assert.deepEqual(first(),['SD']);
  const next=f.row([card(14),card(15)],history.anime,history.source);
  await wait(150);assert.deepEqual(next(),['SD','']);
 }finally{f.close();}
});
