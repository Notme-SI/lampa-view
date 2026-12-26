const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),esbuild=require('esbuild'),{JSDOM}=require('jsdom');
const code=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/series-status.js')],bundle:true,write:false,format:'iife',globalName:'SeriesStatus'}).outputFiles[0].text;
test('release counts belong to the latest aired season and do not count future episodes or specials',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'});try{d.window.eval(code);const api=d.window.SeriesStatus,episodes=[{season_number:0,episode_number:99,air_date:'2020-01-01'},{season_number:1,episode_number:10,air_date:'2020-01-01'},{season_number:2,episode_number:6,air_date:'2026-10-29'},{season_number:2,episode_number:7,air_date:'2026-11-05'}];
 assert.deepEqual({...api.releaseStatus({seasons:[{season_number:2,episode_count:10}]},episodes,'2026-10-30')},{season:2,count:6,total:10});assert.equal(api.releaseStatus({},[]),null);assert.doesNotThrow(()=>api.releaseStatus({seasons:2,last_episode_to_air:episodes[2]},[],'2026-10-30'));assert.equal(api.episodeLabel('6 - Эпизод 6'),'Серия 6');assert.equal(api.episodeLabel('Эпизод 8'),'Серия 8');
 }finally{d.window.close();}
});
test('focused series gets readable watch and release status, preserves native progress and shares metadata across duplicate cards',()=>{
 const d=new JSDOM('<body></body>',{runScripts:'outside-only'}),w=d.window;try{w.eval(code);let requests=0;const table=[{season_number:2,episode_number:8,air_date:'2020-01-01'}],L={Utils:{hash:x=>x},Storage:{get:()=>({Original:{season:1,episode:6}})},TimeTable:{get:()=>table},Timeline:{view:()=>({time:969,percent:40})},Api:{sources:{tmdb:{get(path,p,ok){requests++;ok({id:7,seasons:[{season_number:2,episode_count:10}],last_episode_to_air:table[0]});}}}}};
 const api=w.SeriesStatus.default(L,node=>api.paint(node)),card=()=>{const n=w.document.createElement('div');n.className='card focus';n.innerHTML='<div class="card__view"><div class="card-watched"><div class="card-watched__item"><span>6 - Эпизод 6</span><div class="time-line"><div style="width:40%"></div></div></div></div></div>';w.document.body.appendChild(n);api.track(n,{id:7,name:'Сериал',original_title:'Original',media_type:'tv'});return n;};
 const one=card();api.paint(one);api.paint(one);const two=card();api.paint(two);
 assert.equal(one.querySelector('.pt-series-status').textContent,'Серия 8/10 · Сезон 2');assert.equal(one.querySelector('.card__view>.pt-card-watch__meter .time-line>div').style.width,'40%');assert.equal(one.querySelector('.pt-series-status .time-line'),null);assert.equal(requests,1);assert.equal(one.querySelectorAll('.pt-series-status').length,1);assert.equal(one.querySelector('.card-watched__item > span').textContent,'6 - Эпизод 6','Native history is preserved');
 assert.equal(one.querySelector('.card__view .card-watched'),null,'Watch history cannot cover poster titles');assert.ok(one.querySelector('.pt-card-watch>.card-watched'));
 assert.equal(one.querySelector('.pt-card-watch__label').textContent,'6 серия · 1 сезон');assert.equal(one.querySelector('.pt-card-watch__time').textContent,'16:09');
 const timeline=one.querySelector('.time-line');api.paint(one);assert.equal(one.querySelector('.time-line'),timeline,'Move, never replace the native progress node');

 }finally{w.close();}
});

test('movie footer preserves native progress, has no release pill and ignores future timetable rows',()=>{
 const d=new JSDOM('<body></body>',{runScripts:'outside-only'}),w=d.window;try{
  w.eval(code);let movieTime={time:969,percent:40};const api=w.SeriesStatus.default({Timeline:{watched:()=>movieTime}},()=>{}),node=w.document.createElement('div');
  node.className='card focus';node.innerHTML='<div class="card__view"><div class="card-watched"><div class="card-watched__item"><span>Просмотрено 16 м.</span><div class="time-line"><div style="width:40%"></div></div></div><div class="card-watched__item"><span>Осталось дней: 2</span></div></div></div>';w.document.body.appendChild(node);
  api.track(node,{media_type:'movie',title:'Фильм'});api.paint(node);api.paint(node);
  assert.equal(node.querySelector('.pt-series-status'),null);assert.equal(node.querySelector('.pt-card-watch__label').textContent,'');assert.equal(node.querySelector('.pt-card-watch__time').textContent,'16:09');assert.equal(node.querySelector('.pt-card-watch__row').title,'16:09');assert.equal(node.querySelectorAll('.pt-card-watch__row').length,1);
  assert.equal(node.querySelectorAll('.pt-card-watch__current').length,1);assert.equal(node.querySelector('.pt-card-watch__current').textContent.includes('Осталось дней'),false);
  movieTime={time:2400,percent:100};api.paint(node);assert.ok(node.querySelector('.pt-card-watch--complete'));assert.equal(node.querySelector('.pt-card-watch__label').textContent,'Фильм просмотрен');
  const empty=w.document.createElement('div');empty.className='card focus';empty.innerHTML='<div class="card__view"></div>';api.track(empty,{media_type:'movie',title:'Не смотрели'});api.paint(empty);assert.ok(empty.querySelector('.pt-card-watch'));assert.equal(empty.querySelector('.card-watched'),null,'No invented watch history');
 }finally{w.close();}
});

test('cleared storage hides cached native watch history even if native memory and episode labels remain stale',()=>{
 const d=new JSDOM('<body></body>',{runScripts:'outside-only'}),w=d.window;try{
  w.eval(code);const saved={file_view:{'16Original':{time:900,percent:50}},online_watched_last:{Original:{season:1,episode:6}}};
  const L={Utils:{hash:x=>x},Storage:{get:key=>saved[key]},Timeline:{filename:()=> 'file_view',view:()=>({time:900,percent:50})}},api=w.SeriesStatus.default(L,()=>{}),node=w.document.createElement('div');
  node.className='card focus';node.innerHTML='<div class="card__view"><div class="card-watched"><div class="card-watched__item"><span>6 - Эпизод 6</span><div class="time-line" data-hash="16Original"><div style="width:50%"></div></div></div></div></div>';w.document.body.appendChild(node);api.track(node,{original_title:'Original',media_type:'tv'});api.paint(node);
  const wrap=node.querySelector('.card-watched');assert.equal(wrap.classList.contains('pt-card-watch--empty'),false);assert.equal(node.querySelector('.pt-card-watch__label').textContent,'6 серия · 1 сезон');
  saved.file_view['16Original']={percent:0,time:0};api.paint(node);assert.equal(wrap.classList.contains('pt-card-watch--empty'),true,'An old episode number is not proof of progress');
  saved.file_view['16Original']={percent:30,time:450};api.paint(node);assert.equal(wrap.classList.contains('pt-card-watch--empty'),false,'A new playback restores the caption');
  saved.file_view={};api.paint(node);assert.equal(wrap.classList.contains('pt-card-watch--empty'),true,'Global timecode reset overrides stale native timeline memory');
 }finally{w.close();}
});

test('movie progress is restored from saved title aliases without a native hover overlay',()=>{
 const d=new JSDOM('<body></body>',{runScripts:'outside-only'}),w=d.window;try{
  w.eval(code);let saved={hash:'Localized',time:969,percent:40,duration:2400};
  w.LampaView={online:{reader:()=>()=>saved}};
  const L={Timeline:{render:value=>{const line=w.document.createElement('div');line.className='time-line';line.dataset.hash=value.hash;line.innerHTML='<div></div>';return line;}}},api=w.SeriesStatus.default(L,()=>{}),node=w.document.createElement('div');
  node.className='card focus';node.innerHTML='<div class="card__view"></div>';w.document.body.appendChild(node);api.track(node,{title:'Localized',original_title:'Original',media_type:'movie'});api.paint(node);
  assert.equal(node.querySelector('.pt-card-watch__time').textContent,'16:09');assert.equal(node.querySelector('.time-line>div').style.width,'40%');
  saved={...saved,percent:100,time:2400};api.paint(node);assert.equal(node.querySelector('.pt-card-watch__label').textContent,'Фильм просмотрен');assert.ok(node.querySelector('.pt-card-watch--complete'));
  saved={found:false,time:0,percent:0};api.paint(node);assert.equal(node.querySelector('.pt-card-watch--has-progress'),null,'Cleared saved progress cannot persist as a footer');
 }finally{w.close();}
});

test('persisted progress overrides stale native memory after a profile sync',()=>{
 const d=new JSDOM('<body></body>',{runScripts:'outside-only'}),w=d.window;try{
  w.eval(code);const records={Original:{time:720,percent:30,duration:2400}},L={Utils:{hash:x=>x},Storage:{get:()=>records},Timeline:{filename:()=> 'file_view',view:()=>({time:0,percent:0})}},api=w.SeriesStatus.default(L,()=>{}),node=w.document.createElement('div');
  node.className='card focus';node.innerHTML='<div class="card__view"><div class="card-watched"><div class="card-watched__item"><div class="time-line" data-hash="Original"><div></div></div></div></div></div>';w.document.body.appendChild(node);api.track(node,{original_title:'Original',media_type:'movie'});api.paint(node);
  assert.equal(node.querySelector('.pt-card-watch__time').textContent,'12:00');assert.equal(node.querySelector('.time-line>div').style.width,'30%');
 }finally{w.close();}
});

test('only the native viewed status marks a movie complete; independent lists never invent playback',()=>{
 const d=new JSDOM('<body><div class="card focus"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=d.window;try{
  w.eval(code);let marks={history:true},refresh;const node=w.document.querySelector('.card'),L={Utils:{hash:x=>x},Favorite:{check:()=>marks},Listener:{follow:(event,fn)=>{if(event==='state:changed')refresh=fn}},Timeline:{view:()=>({}),render:row=>{const n=w.document.createElement('div');n.className='time-line';n.dataset.hash=row.hash;n.innerHTML='<div></div>';return n;}}},api=w.SeriesStatus.default(L,n=>api.paint(n));
  api.track(node,{title:'Вышка 2',media_type:'movie'});api.paint(node);assert.equal(node.querySelector('.card-watched'),null,'Adding to history does not invent a timecode');
  for(const mark of ['book','like','wath','history','look','scheduled','continued','thrown']){marks={[mark]:true};refresh({target:'favorite',reason:'read'});assert.equal(node.querySelector('.pt-card-watch--has-progress'),null,mark+' is not completion');}
  marks={viewed:true};refresh({target:'favorite',reason:'read'});assert.equal(node.querySelector('.pt-card-watch__label').textContent,'Фильм просмотрен');assert.equal(node.querySelector('.pt-card-watch__time').textContent,'');assert.ok(node.querySelector('.pt-card-watch--complete'));
  marks={history:true};refresh({target:'favorite',reason:'read'});assert.equal(node.querySelector('.pt-card-watch--has-progress'),null);
 }finally{w.close();}
});

test('release badge labels the published group number as a season without changing canonical coordinates',()=>{
 const d=new JSDOM('<body><div class="card focus"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=d.window;try{w.eval(code);const facts={id:96677,number_of_seasons:3,seasons:[{season_number:3,name:'Часть 4',episode_count:8}],last_episode_to_air:{season_number:3,episode_number:8,air_date:'2020-01-01'}},L={Storage:{get:(k,f)=>f,set(){}},Api:{sources:{tmdb:{get:(url,p,ok)=>ok(facts)}}}};const api=w.SeriesStatus.default(L,n=>api.paint(n)),node=w.document.querySelector('.card');api.track(node,{id:96677,name:'Люпен',media_type:'tv',source:'tmdb'});api.paint(node);assert.equal(node.querySelector('.pt-series-status').textContent,'Серий 8 · Сезон 4');assert.match(node.querySelector('.pt-series-status').title,/Сезон 4/);assert.equal(facts.last_episode_to_air.season_number,3);
 }finally{w.close();}
});


test('Shikimori posters combine released episode counts with verified or explicitly named seasons',()=>{
 const d=new JSDOM('<body><div class="card pt-card-touch"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=d.window;
 try{w.eval(code);const node=w.document.querySelector('.card'),pending=[],L={Storage:{get:(k,f)=>f},Api:{sources:{tmdb:{get:()=>assert.fail('Shikimori ID sent to TMDB')},minimal_shiki:{release:(id,ok)=>pending.push({id,ok})}}}};const api=w.SeriesStatus.default(L,n=>api.paint(n));api.track(node,{id:777,name:'Anime',original_name:'Anime',source:'minimal_shiki',media_type:'tv',episodes:12,episodes_aired:6,status:'ongoing'});api.paint(node);assert.equal(node.querySelector('.pt-series-status').textContent,'Серия 6/12');assert.equal(pending.length,1);pending[0].ok({id:777,episodes:12,episodes_aired:12,status:'released',minimal_release_season:2});assert.equal(node.querySelector('.pt-series-status').textContent,'Серий 12 · Сезон 2');api.paint(node);assert.equal(pending.length,1);
 const release=w.SeriesStatus.shikiReleaseStatus;
 assert.equal(release({original_name:'Anime 2nd Season',episodes:12,status:'released'}).season,2);
 assert.equal(release({original_name:'Anime 86',episodes:12,status:'released'}).season,0);
 assert.equal(release({original_name:'Anime 2nd Season',kind:'ova',episodes:12,status:'released'}).season,0);
 assert.equal(release({original_name:'Anime',episodes:12,status:'anons'}),null);
 assert.equal(w.SeriesStatus.releaseCaption(release({original_name:'Anime 2nd Season',episodes:12,status:'anons'})),'Сезон 2');
 assert.equal(node.querySelector('.pt-card-watch--has-progress'),null,'Release counts must never create viewing progress');
 }finally{w.close();}
});

test('an absolute-numbered Shikimori title uses the latest aired season of its verified TMDB series',()=>{
 const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
 try{
  w.eval(code);
  const {requestShikiRelease,shikiReleaseStatus,releaseCaption}=w.SeriesStatus;
  const card={id:21,media_type:'tv',source:'minimal_shiki',minimal_release_season:1,episodes_aired:1180};
  const media={id:37854,seasons:[{season_number:23,episode_count:24}],last_episode_to_air:{season_number:23,episode_number:12,air_date:'2020-01-01'}};
  const calls=[];
  const L={Api:{sources:{
   tmdb:{get:(path,_params,ok)=>{calls.push(path);ok(media);}},
   minimal_shiki:{metadata:(id,ok)=>ok({id,kind:'tv',episodes_aired:1180})}
  }}};
  assert.equal(releaseCaption(shikiReleaseStatus(card)),'Серий 1180');
  assert.equal(releaseCaption(shikiReleaseStatus(card,{...media,id:21})),'Серий 1180');
  assert.equal(releaseCaption(shikiReleaseStatus(card,media)),'Серия 12/24 · Сезон 23');
  let result;
  requestShikiRelease(L,card,(_json,status)=>{result=status;});
  assert.deepEqual(calls,['tv/37854']);
  assert.equal(releaseCaption(result),'Серия 12/24 · Сезон 23');
 }finally{w.close();}
});

test('absolute anime episode count is local to the latest complete arc',()=>{
 const d=new JSDOM('',{runScripts:'outside-only'});try{d.window.eval(code);const counts=[32,21,18,17,24,31,8,24,21,25,21,33,20,25,28,13,11,21,20,87],data={minimal_anime:true,seasons:counts.map((n,i)=>({season_number:i+1,episode_count:n})),last_episode_to_air:{season_number:20,episode_number:500,air_date:'2017-03-23'}};
 assert.deepEqual({...d.window.SeriesStatus.releaseStatus(data,[])},{season:20,count:87,total:87});assert.equal(data.last_episode_to_air.episode_number,500);
 }finally{d.window.close();}
});

test('a completed episode clears the poster meter while season metadata is pending',()=>{
 const dom=new JSDOM('<body><div class="card focus"><div class="card__view"></div></div></body>',{runScripts:'outside-only'});
 const w=dom.window;
 try{
  w.eval(code);
  const saved={hash:'11Series',season:1,episode:1,percent:40,time:915,duration:2287};
  w.LampaView={online:{lastWatched:()=>saved}};
  const L={
   Timeline:{
    view:()=>saved,
    render(value){
     const line=w.document.createElement('div');
     line.className='time-line';
     line.dataset.hash=value.hash;
     line.innerHTML='<div></div>';
     return line;
    }
   },
   Api:{sources:{tmdb:{get(){}}}}
  };
  const api=w.SeriesStatus.default(L,()=>{});
  const card=w.document.querySelector('.card');
  api.track(card,{id:800,name:'Series',source:'tmdb',media_type:'tv'});
  api.paint(card);
  const line=card.querySelector('.card__view .time-line');
  assert.ok(line,'Partial progress is rendered on the poster');
  card.classList.remove('focus');
  Object.assign(saved,{percent:95,time:2287});
  api.paint(card);
  assert.equal(card.querySelector('.card__view .pt-card-watch__meter'),null);
  assert.equal(card.querySelector('.pt-card-watch .time-line'),line,'The native timeline remains available');
  assert.ok(card.querySelector('.pt-card-watch--has-progress'),'Verified episode coordinates remain visible without season metadata');
  assert.equal(card.querySelector('.pt-card-watch__label').textContent,'1 серия · 1 сезон');
  assert.equal(card.querySelector('.pt-card-watch').dataset.watchState,'progress','A finished episode is not a finished season');
 }finally{w.close();}
});

test('an unfocused saved series prepares full coordinates without requesting release metadata',()=>{
 const dom=new JSDOM('<body><div class="card"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=dom.window;
 try{
  w.eval(code);const saved={hash:'35Series',season:3,episode:5,time:915,percent:40};
  w.LampaView={online:{lastWatched:()=>saved}};
  const L={Timeline:{view:()=>saved,render:()=>{const line=w.document.createElement('div');line.className='time-line';line.dataset.hash=saved.hash;line.innerHTML='<div></div>';return line;}},Api:{sources:{tmdb:{get:()=>assert.fail('Unfocused captions must not start network requests')}}}};
  const api=w.SeriesStatus.default(L,()=>{}),node=w.document.querySelector('.card');api.track(node,{id:91,name:'Series',source:'tmdb',media_type:'tv'});api.paint(node);
  assert.equal(node.querySelector('.pt-card-watch__label').textContent,'5 серия · 3 сезон');assert.equal(node.querySelector('.pt-card-watch').dataset.watchState,'progress');assert.equal(node.querySelector('.pt-card-watch__icon').hidden,true,'Partial episodes use their saved time, never a history icon');assert.ok(node.querySelector('.card__view>.pt-card-watch__badge'));
 }finally{w.close();}
});
test('open history refreshes after two minutes without focus and retains captions on transient failure',()=>{
 const d=new JSDOM('<body><div class="card"><div class="card__view"></div></div></body>',{runScripts:'outside-only'}),w=d.window;
 try{
  w.eval(code);
  let now=Date.now(),count=14,requests=0;
  w.Date.now=()=>now;
  const node=w.document.querySelector('.card'),L={Storage:{get:(key,f)=>f},Api:{sources:{tmdb:{get:(path,p,ok,fail)=>{
   requests++;if(!count)return fail();
   ok({id:146339,seasons:[{season_number:3,episode_count:16}],last_episode_to_air:{season_number:3,episode_number:count,air_date:'2020-01-01'}});
  }}}}};
  w.LampaView={online:{reader:()=>((s,e)=>({percent:e<=14?100:0,updated:Date.parse('2019-01-01')}))}};
  const api=w.SeriesStatus.default(L,n=>api.paint(n),()=>true);
  api.track(node,{id:146339,name:'Пощади меня, великий господин!',source:'tmdb',media_type:'tv'});
  api.paint(node);assert.equal(requests,1);
  now+=120001;count=15;api.paint(node);
  assert.equal(requests,2);assert.equal(node.querySelector('.pt-release-count')?.textContent,'1');
  node.classList.add('focus');now+=120001;count=0;api.paint(node);
  assert.equal(requests,3);assert.equal(node.querySelector('.pt-series-status').textContent,'Серия 15/16 · Сезон 3');
 }finally{w.close();}
});
test('a new browser session paints saved releases before slow season details and refreshes without focus',async()=>{
 const make=()=>new JSDOM('<body><div class="card"><div class="card__view"></div></div></body>',{url:'https://test.invalid/',runScripts:'outside-only'});
 const card={id:105009,source:'tmdb',name:'Токийские мстители',media_type:'tv',minimal_anime:true};
 const first=make(),second=make();
 try{
  for(const [w,n] of [[first.window,62],[second.window,63]]){
   w.eval(code);
   const node=w.document.querySelector('.card');let receive,book;
   const L={Utils:{splitEpisodesIntoSeasons:()=>({})},Storage:{get:(k,d)=>d,set(){}},Api:{sources:{tmdb:{get:(path,p,ok)=>{if(path.endsWith('/season/1'))book=ok;else receive=ok;}}}}};
   w.LampaView={online:{reader:()=>((s,e)=>({percent:s===4 && e===12?100:0,updated:Date.parse('2026-01-01')}))}};
   const api=w.SeriesStatus.default(L,e=>api.paint(e),()=>true);
   api.track(node,card);api.paint(node);
   if(n===63)assert.match(node.querySelector('.pt-series-status').textContent,/12\/13/);
   receive({...card,number_of_seasons:1,seasons:[{season_number:1,episode_count:63}],last_episode_to_air:{season_number:1,episode_number:n,air_date:'2026-01-03'}});
   if(n===63)assert.equal(node.querySelector('.pt-release-count')?.textContent,'1');
   book?.({season_number:1,episodes:[]});
   if(n===62){
    w.dispatchEvent(new w.Event('pagehide'));
    const snapshot=w.localStorage.getItem('minimal_release_snapshot_v1');
    assert.ok(snapshot && !snapshot.includes('percent'));second.window.localStorage.setItem('minimal_release_snapshot_v1',snapshot);
   }
  }
 }finally{first.window.close();second.window.close();}
});
