const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const native=require('./fixtures/native-lampa.cjs');
const until=require('./fixtures/until.cjs');

async function experiment(options){
 const build=process.env.ANINET_BUILD;
 if(!build)return native(options);
 const runtime=await native({...options,deferPlugin:true});
 runtime.w.eval(fs.readFileSync(build,'utf8'));
 return runtime;
}

const setting='minimal_aninet_experiment';
const title='Пощади меня, великий господин!';
const related=[[44406,1,12],[51898,2,12],[60597,3,16]].map(([animeId,seasonNumber,episodes])=>({
 animeId,seasonNumber,episodes,name:'Da Wang Rao Ming'+(seasonNumber===1?'':' '+seasonNumber)
}));
const movie={id:146339,source:'tmdb',media_type:'tv',name:title,original_name:'大王饶命',number_of_seasons:3,
 seasons:related.map(row=>({season_number:row.seasonNumber,episode_count:row.episodes}))};
const voices=[['LightFamily','39330',1167],['Unmatched','99999',null],['СВ-Дубль','50941',4395],['Animy','40633',3580],['AnimeVost','39292',2]];
const studios=voices.filter(row=>row[2]!=null).map(([studioName,id,popularity])=>({studioName,kodikId:'serial-'+id,popularity,isInternal:false}));
studios.push({studioName:'AnimeVost',kodikId:'internalAnimeVost',popularity:6110,isInternal:true});

function screen(n,card=movie){
 const {w,L}=n,$=w.jQuery;
 const root=$('<div class="explorer"><div class="explorer__files"><div class="explorer__files-head"></div><div class="explorer__files-body"><div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div></div></div></div>').appendTo(w.document.body);
 const filter=new L.Filter({search:false,sort:true,filter:true});
 let voiceSeason=1;
 const component={render:()=>root,changeBalanser(){},request(){},parseJsonDate(body,selector){
  return selector==='.videos__button'?voices.map(([text,id])=>({text,method:'link',url:'https://online.example.test/lite/kodik?s='+voiceSeason+'&kid=serial-'+id})):[];
 }};
 root.find('.explorer__files-head').append(filter.render());
 root.find('.scroll__body').append('<div class="online-prestige online-prestige--full selector"><div class="online-prestige__title">Серия 1</div><div class="online-prestige__episode-number">1</div></div>');
 L.Activity.active=()=>({component:'online_test',movie:card,activity:{render:()=>root,component}});
 L.Listener.send('activity',{type:'start'});
 function source(name,seasons,selected=1){
  voiceSeason=selected;
  filter.set('sort',[{title:name,source:name,selected:true}]);
  filter.set('filter',[{stype:'season',title:'Сезон',items:seasons.map((number,index)=>({title:'Сезон '+number,index,selected:number===selected}))},
   ...(name==='kodik'?[{stype:'voice',title:'Озвучка',items:voices.map(([title],index)=>({title,index,selected:index===0}))}]:[])]);
  component.request('https://online.example.test/lite/'+name+'?s='+selected);
  component.parseJsonDate('','.videos__button');
  L.Listener.send('activity',{type:'start'});
 }
 return {root,filter,component,source,close(){L.Listener.send('activity',{type:'destroy'});root.remove();}};
}

test('an exactly indexed Kodik season can receive AniNet percentages with an ongoing release count of zero',async()=>{
 const releases=[
  {animeId:34572,seasonNumber:1,episodes:170,name:'Black Clover'},
  {animeId:61967,seasonNumber:2,episodes:0,name:'Black Clover 2nd Season'}
 ];
 const requests=[];
 const n=await experiment({prepare(w,L){
  L.Storage.set('nova_plus_enabled',true);
  L.Storage.set('nova_plus_meta',false);
  L.Storage.set(setting,true);
  w.fetch=async url=>{
   const id=Number(new URL(url).searchParams.get('id'));
   requests.push(id);
   return {ok:true,json:async()=>({...releases.find(row=>row.animeId===id),related:releases,kodikStudios:studios})};
  };
 }});
 let online;
 try{
  online=screen(n,{id:73223,source:'tmdb',media_type:'tv',name:'Чёрный клевер',number_of_seasons:2,seasons:[{season_number:1,episode_count:170},{season_number:2,episode_count:0}]});
  await until(()=>online.component.nova_host_hooked,'Kodik component hooks');
  online.source('kodik',[1,2],2);
  await until(()=>online.root.find('[data-nova-focus=voice]').length,'voice menu');
  online.root.find('[data-nova-focus=voice]').trigger('hover:enter');
  await until(()=>n.L.Select.render().text().includes('%'),'matching season 2 voice percentages');
  assert.deepEqual(requests,[34572,61967]);
  assert.equal((n.L.Select.render().text().match(/\d+%/g) || []).length,4);
  n.L.Storage.set(setting,false);
  assert.doesNotMatch(n.L.Select.render().text(),/\d+%/);
 }finally{if(online)online.close();n.close();}
});

test('isolated AniNet build changes only known online choices and can be disabled from an open menu',async()=>{
 const calls=[];
 const n=await experiment({prepare(w,L){
  L.Storage.set('nova_plus_enabled',true);
  L.Storage.set('nova_plus_meta',false);
  w.fetch=(url,options)=>new Promise((resolve,reject)=>calls.push({url:new URL(url),options,resolve,reject}));
 }});
 const {w,L}=n;
 let online;
 const titleNodes=()=>Array.from(L.Select.render().find('.selectbox-item__title'),node=>Array.from(node.childNodes).filter(child=>!child.classList?.contains('minimal-aninet-popularity')).map(child=>child.textContent).join('').trim());
 const percentages=()=>L.Select.render().text().match(/\d+%/g) || [];
 const ref=()=>online.root.find('[data-nova-focus=aninet]');
 try{
  const api=w.LampaView.aniNet;
  assert.equal(api.enabled(),false);
  assert.equal(L.SettingsApi.getParam('minimal_settings_playback').find(row=>row.param.name===setting).param.default,false);
  online=screen(n);
  await until(()=>online.component.nova_plus_patched || online.root.find('.nova-plus-root').length,'Online adapter');
  online.source('kodik',[1,2,3]);
  await until(()=>online.root.find('[data-nova-focus=voice]').length,'voice menu');
  assert.equal(calls.length,0);
  assert.equal(ref().length,0);
  online.root.find('[data-nova-focus=voice]').trigger('hover:enter');
  assert.deepEqual(titleNodes(),voices.map(row=>row[0]));

  L.Storage.set(setting,true);
  await until(()=>calls.length===1,'anonymous catalogue request');
  assert.equal(calls[0].options.credentials,'omit');
  assert.equal(calls[0].options.referrerPolicy,'no-referrer');
  assert.equal(calls[0].url.searchParams.get('id'),'44406');
  calls[0].resolve({ok:true,json:async()=>({...related[0],related:[related[2],related[0],related[1]],kodikStudios:studios})});
  await until(()=>titleNodes()[0]==='AnimeVost' && percentages().length,'ranked open voice menu');
  assert.deepEqual(titleNodes(),['AnimeVost','Unmatched','СВ-Дубль','Animy','LightFamily']);
  assert.equal(percentages().length,4);
  L.Storage.set(setting,false);
  assert.deepEqual(titleNodes(),voices.map(row=>row[0]),'the open voice menu immediately returns to its native order');
  assert.equal(percentages().length,0);
  assert.equal(ref().length,0);
  L.Select.hide();

  L.Storage.set(setting,true);
  await until(()=>calls.length===2,'second catalogue request');
  L.Storage.set(setting,false);
  assert.equal(calls[1].options.signal.aborted,true);
  calls[1].resolve({ok:true,json:async()=>({...related[0],related,kodikStudios:studios})});
  await new Promise(resolve=>setTimeout(resolve,220));
  assert.equal(ref().length,0);
  assert.equal(calls.length,2);

  L.Storage.set(setting,true);
  await until(()=>calls.length===3,'offline catalogue request');
  calls[2].reject(Error('offline'));
  await new Promise(resolve=>setTimeout(resolve,300));
  assert.equal(ref().length,0);
  assert.equal(calls.length,3,'failure does not trigger a retry loop');
  online.root.find('[data-nova-focus=voice]').trigger('hover:enter');
  assert.deepEqual(titleNodes(),voices.map(row=>row[0]));
  L.Select.hide();

  L.Storage.set(setting,false);
  L.Storage.set(setting,true);
  await until(()=>calls.length===4,'new catalogue request after explicit re-enable');
  calls[3].resolve({ok:true,json:async()=>({...related[0],related,kodikStudios:studios})});
  online.root.find('[data-nova-focus=voice]').trigger('hover:enter');
  await until(()=>percentages().length,'AniNet popularity metadata');
  L.Select.hide();
  online.source('animedia',[1,3]);
  await until(()=>online.root.find('[data-nova-focus=season]').length,'AniMedia native season menu');
  online.root.find('[data-nova-focus=season]').trigger('hover:enter');
  assert.deepEqual(Array.from(L.Select.render().find('.selectbox-item__title'),node=>node.textContent.trim()),['Сезон 1','Сезон 3']);
  L.Select.hide();
  assert.equal(ref().length,0,'no separate AniNet control');
  assert.equal(calls.length,4,'no comments endpoint is requested');

  online.close();
  online=screen(n,{id:95396,source:'tmdb',media_type:'tv',name:'Разделение',number_of_seasons:2});
  await new Promise(resolve=>setTimeout(resolve,260));
  assert.equal(ref().length,0);
  assert.equal(calls.length,4,'unmapped live action title never reaches AniNet');
  assert.deepEqual(n.errors,[]);
 }finally{if(online)online.close();n.close();}
});

test('ranked Kodik rows keep native indexes, unknown slots, ties, conflicting IDs and zero totals',async()=>{
 const n=await experiment();
 try{
  const rank=n.w.LampaView.aniNet.kodikVoiceChoices,request='https://online.example.test/lite/kodik?s=1';
  const choices=voices.map(([title],index)=>({title,index,selected:index===0}));
  const controls=voices.map(([text,id])=>({text,url:request+'&kid=serial-'+id}));
  const indexes=({items})=>Array.from(items,row=>row.index);
  assert.deepEqual(indexes(rank(choices,controls,request,1,studios)),[4,1,2,3,0]);
  assert.equal(rank(choices,controls,request,1,studios).percent.has(choices[1]),false);
  const ties=studios.filter(row=>row.isInternal===false).map(row=>({...row,popularity:1}));
  assert.deepEqual(indexes(rank(choices,controls,request,1,ties)),[0,1,2,3,4]);
  assert.strictEqual(rank(choices,controls,request,1,ties.map(row=>({...row,popularity:0}))).items,choices);
  assert.deepEqual(indexes(rank(choices,controls,request,1,[...studios,studios[1]])),[4,1,2,3,0]);
  assert.strictEqual(rank(choices,controls,request,1,[...studios,studios[1]]).percent.has(choices[2]),false);
  assert.strictEqual(rank(choices,controls,request,2,studios).items,choices);
  assert.strictEqual(rank(choices,controls,request.replace('kodik','animedia'),1,studios).items,choices);
 }finally{n.close();}
});

test('AniNet season zero supplies popularity only for the exact standalone S1',async()=>{
 const calls=[];
 const n=await experiment({prepare(w,L){
  L.Storage.set('nova_plus_enabled',true);
  w.fetch=url=>new Promise(resolve=>calls.push({url:new URL(url),resolve}));
 }});
 const {w,L}=n;
 const card={id:313346,source:'tmdb',media_type:'tv',number_of_seasons:1,seasons:[{season_number:1,episode_count:12,air_date:'2026-10-07'}]};
 const standalone={animeId:63431,seasonNumber:0,episodes:12,date:'2026-10-07T00:00:00',related:[],kodikStudios:studios};
 async function load(response,index){
  const updated=new Promise(resolve=>assert.equal(w.LampaView.aniNet.view(card,1,true,resolve),null));
  await until(()=>calls.length===index+1,'exact AniNet release request');
  assert.equal(calls[index].url.searchParams.get('id'),'63431');
  calls[index].resolve({ok:true,json:async()=>response});
  await updated;
 }
 try{
  L.Storage.set(setting,true);
  await load(standalone,0);
  const view=(value=card,season=1)=>w.LampaView.aniNet.view(value,season,true,()=>{});
  assert.deepEqual(Array.from(view().seasons,row=>[row.id,row.number]),[[63431,1]]);
  assert.equal(view().studios.length,studios.length);
  assert.equal(view(card,2).studios,null);
  assert.equal(view({...card,seasons:[...card.seasons,{season_number:2,episode_count:12}]}).studios,null);
  assert.equal(view({...card,seasons:[{...card.seasons[0],air_date:'2026-10-08'}]}).studios,null);
  assert.equal(view({...card,seasons:[{...card.seasons[0],episode_count:8}]}).studios,null);
  assert.equal(view({...card,shikimori_id:44406}),null);
  L.Storage.set(setting,false);
  L.Storage.set(setting,true);
  await load({...standalone,related:[{animeId:44406,seasonNumber:2}]},1);
  assert.equal(view().studios,null);
  L.Storage.set(setting,false);
  L.Storage.set(setting,true);
  await load({...standalone,seasonNumber:undefined},2);
  assert.equal(view().studios,null);
 }finally{n.close();}
});

test('comments use native rows, preserve write, and restore native cards on pending, empty and failed seasons',async()=>{
 const calls=[];
 const n=await experiment({prepare(w){
  w.fetch=(url,options)=>new Promise(resolve=>calls.push({url:new URL(url),options,resolve}));
 }});
 const {w,L}=n;
 try{
  const nativePreview=[];
  const template=L.Template.js;
  L.Template.js=function(name,data){
   if(name==='full_review')nativePreview.push(data.text);
   return template.apply(this,arguments);
  };
  L.Api.full=(params,ok)=>ok({movie:{...movie,production_countries:[],production_companies:[],spoken_languages:[],genres:[{id:16}]},
   persons:{cast:[],crew:[]},discuss:{result:[
    {id:1,email:'Native',comment:'Lampa comment',published:new Date(2026,10,9,12).getTime()},
    {id:2,email:'Other',comment:'No publication date',updatedAt:1794253791561},
    {id:3,email:'Native spoiler',comment:'[spoiler]Native private payload[/spoiler]',text:'Native private preview'},
    {id:4,email:'Native marker',comment:'Спойлер',containsSpoilers:true}
   ]},images:{logos:[]},videos:{results:[]},simular:{results:[]},recomend:{results:[]}});
  L.Activity.push({component:'full',id:146339,method:'tv',source:'tmdb',card:movie});
  const comments=()=>w.document.querySelector('.minimal-aninet-comments');
  const own=()=>w.document.querySelector('.minimal-comments-native:not(.minimal-aninet-comments)');
  const date=new Date();
  const priorDay=offset=>new Date(date.getFullYear(),date.getMonth(),date.getDate()-offset,23,59).toISOString();
  const rows=(id,offset=0)=>Array.from({length:5},(_,i)=>({id:offset+i+1,animeId:id,userName:'<b>Author</b>',text:'<img src=x> Public comment',...(i===0?{imageUrl:'https://nya.gagl.art/images/avatar.png',likes:1,disLikes:0,date:new Date(2026,10,28,12).toISOString().replace('.000Z','.573743Z')}:i===1?{imageUrl:'https://wrong.test/img',date:'2026-02-31T12:10:58.573743Z',updatedAt:'2026-11-28T18:10:58Z'}:i===2?{text:'[spoiler]Reveal-only payload[/spoiler]',containsSpoilers:true,date:priorDay(1)}:i===3?{text:'Спойлер',containsSpoilers:true,date:priorDay(2)}:{date:priorDay(0)})}));
  const byPath=name=>calls.filter(call=>call.url.pathname.endsWith('/'+name));
  const commentPages=()=>byPath('AnimeCommentsForList').filter(call=>!call.url.searchParams.has('commentId'));
  const commentDetails=()=>byPath('AnimeCommentsForList').filter(call=>call.url.searchParams.has('commentId'));
  await until(()=>own(),'native comments section');
  assert.equal(comments(),null);
  assert.equal(calls.length,0);
  L.Storage.set(setting,true);
  await until(()=>comments(),'AniNet native line');
  const component=L.Activity.active().activity.component;
  component.items.find(item=>item.render(true)===comments()).toggle();
  await until(()=>commentPages().length===1 && byPath('GetDescription').length===1,'anonymous first page and season catalogue');
  assert.equal(commentPages()[0].url.searchParams.get('id'),'44406');
  assert.equal(commentPages()[0].options.credentials,'omit');
  byPath('GetDescription')[0].resolve({ok:true,json:async()=>({...related[0],related,kodikStudios:studios})});
  commentPages()[0].resolve({ok:true,json:async()=>rows(44406)});
  const entries=()=>comments().querySelectorAll('.minimal-aninet-comments__entry');
  const hidden=()=>own().classList.contains('minimal-comments-hide-native');
  await until(()=>entries().length===5,'five sanitized comments');
  assert.match(entries()[0].textContent,/<img src=x>/);
  assert.equal(entries()[0].querySelectorAll('img').length,1);
  assert.equal(entries()[0].querySelector('img').src,'https://nya.gagl.art/images/avatar.png');
  assert.match(entries()[1].querySelector('img').src,/\/img\/actor\.svg$/);
  const votes=entries()[0].querySelector('.minimal-aninet-comments__votes');
  assert.deepEqual(Array.from(votes.querySelectorAll('.full-review__like-counter'),count=>count.textContent),['1','0']);
  assert.equal(votes.querySelectorAll('svg').length,2);
  assert.equal(votes.querySelectorAll('.minimal-comment-vote-down').length,1);
  assert.equal(entries()[1].querySelector('.minimal-aninet-comments__votes'),null);
  assert.equal(own().querySelector('time')?.dateTime,'2026-11-09');
  assert.equal(own().querySelectorAll('time').length,1);
  assert.equal(entries()[0].querySelector('time')?.dateTime,'2026-11-28');
  assert.equal(entries()[1].querySelector('time'),null);
  assert.equal(entries()[2].querySelector('time')?.textContent,'Вчера');
  assert.equal(entries()[3].querySelector('time')?.textContent,'Позавчера');
  assert.equal(entries()[4].querySelector('time')?.textContent,'Сегодня');
  const preview='.minimal-comment-spoiler-preview';
  const reader=()=>w.document.querySelector('.minimal-comment-reader');
  const nativeCards=own().querySelectorAll('.full-review');
  assert.equal(nativePreview.length,4);
  assert.ok(nativePreview.every(text=>!text.includes('Native private')));
  assert.doesNotMatch(own().innerHTML,/Native private/);
  assert.equal(nativeCards[2].querySelector(preview)?.getAttribute('aria-label'),'Спойлер');
  const enter=card=>card.dispatchEvent(new w.Event('hover:enter',{bubbles:true}));
  enter(nativeCards[2]);
  assert.equal(reader().querySelector('.minimal-comment-text').textContent,'Native private payload');
  L.Controller.back();
  enter(nativeCards[3]);
  assert.equal(reader().querySelector('.minimal-comment-text').textContent,'Текст спойлера недоступен.');
  L.Controller.back();
  assert.equal(entries()[2].querySelector(preview)?.getAttribute('aria-label'),'Спойлер');
  assert.doesNotMatch(entries()[2].innerHTML,/Reveal-only payload/);
  entries()[2].click();
  assert.equal(reader().querySelector('.minimal-comment-text').textContent,'Reveal-only payload');
  assert.doesNotMatch(reader().innerHTML,/<b>Author<\/b>/);
  L.Controller.back();
  assert.equal(commentDetails().length,0,'text from the list needs no additional request');
  entries()[3].click();
  const detail=commentDetails()[0];
  assert.equal(detail.url.searchParams.get('id'),'44406');
  assert.equal(detail.url.searchParams.get('commentId'),'4');
  assert.equal(detail.options.credentials,'omit');
  detail.resolve({ok:true,json:async()=>[{id:4,animeId:44406,text:'Recovered full payload',containsSpoilers:true}]});
  await until(()=>reader().querySelector('.minimal-comment-text').textContent==='Recovered full payload','full text in the same modal');
  L.Controller.back();
  entries()[3].click();
  commentDetails()[1].resolve({ok:true,json:async()=>[
   {id:4,animeId:51898,text:'Another season'},
   {id:99,animeId:44406,text:'Another comment'},
   {id:4,animeId:44406,text:'Спойлер'}
  ]});
  await until(()=>reader().querySelector('.minimal-comment-text').textContent==='Текст спойлера недоступен.','the exact reply still has only a marker');
  assert.equal(reader().querySelector('button.minimal-comment-reveal'),null);
  assert.match(reader().textContent,/Текст спойлера недоступен/);
  L.Controller.back();
  assert.equal(own().nextElementSibling.querySelector('.items-line__head .minimal-aninet-comments__season')?.textContent,'Сезон 1');
  assert.equal(hidden(),false);
  L.Storage.set('minimal_aninet_hide_native_comments',true);
  assert.equal(hidden(),true);
  assert.ok(own().querySelector('.items-line__head .full-review-add'));
  entries()[4].dispatchEvent(new w.Event('hover:focus',{bubbles:true}));
  await until(()=>commentPages().length===2,'next page at the row edge');
  assert.equal(commentPages()[1].url.searchParams.get('skip'),'5');
  commentPages()[1].resolve({ok:true,json:async()=>rows(44406,4)});
  await until(()=>entries().length===9,'deduplicated page');
  const season=number=>{comments().querySelector('.minimal-aninet-comments__season').click();
   L.Select.render().find('.selectbox-item').filter((i,node)=>node.textContent.trim()==='Сезон '+number)[0].dispatchEvent(new w.Event('hover:enter',{bubbles:true}));};
  season(3);
  assert.equal(hidden(),false);
  assert.equal(commentPages()[2].url.searchParams.get('id'),'60597');
  commentPages()[2].resolve({ok:true,json:async()=>[]});
  await until(()=>comments().textContent.includes('Нет комментариев'),'selectable empty S3');
  assert.equal(hidden(),false);
  season(2);
  assert.equal(commentPages()[3].url.searchParams.get('id'),'51898');
  commentPages()[3].resolve({ok:false});
  await until(()=>comments().textContent.includes('недоступны'),'network failure');
  assert.equal(hidden(),false);
  season(1);
  const late=commentPages()[4];
  L.Storage.set(setting,false);
  assert.equal(late.options.signal.aborted,true);
  late.resolve({ok:true,json:async()=>rows(44406)});
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(comments(),null);
  assert.equal(hidden(),false);
  assert.ok(own().querySelector('.full-review-add'));
 }finally{n.close();}
});

test('Tokyo Revengers keeps the exact MAL releases when another show also claims season one',async()=>{
 const rows=[[59091,1,18],[42249,1,24],[50608,2,13],[54918,3,13],[59088,4,13]].map(([animeId,seasonNumber,episodes])=>({animeId,seasonNumber,episodes,name:animeId===59091?'Douwa Revenger':'Tokyo Revengers'}));
 const calls=[];
 const n=await experiment({prepare(w,L){
  L.Storage.set('nova_plus_enabled',true);
  w.fetch=async url=>{
   const id=Number(new URL(url).searchParams.get('id'));calls.push(id);
   return {ok:true,json:async()=>({...rows.find(r=>r.animeId===id),related:rows,kodikStudios:studios})};
  };
 }});
 try{
  n.L.Storage.set(setting,true);
  const card={source:'tmdb',media_type:'tv',id:105009,number_of_seasons:1,seasons:[{season_number:1,episode_count:63}]};
  const api=n.w.LampaView.aniNet;
  for(const season of [1,2,3,4]){
   await new Promise(resolve=>api.view(card,season,true,resolve));
   const view=api.view(card,season,true,()=>{});
   assert.deepEqual(Array.from(view.seasons,row=>row.id),[42249,50608,54918,59088]);
   assert.equal(view.studios.length,studios.length);
  }
  assert.deepEqual(calls,[42249,50608,54918,59088]);
 }finally{n.close();}
});
