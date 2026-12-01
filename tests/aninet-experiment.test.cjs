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
const studios=voices.filter(row=>row[2]!=null).map(([,id,popularity])=>({kodikId:'serial-'+id,popularity,isInternal:false}));
studios.push({kodikId:'internalAnimeVost',popularity:6110,isInternal:true});

function screen(n,card=movie){
 const {w,L}=n,$=w.jQuery;
 const root=$('<div class="explorer"><div class="explorer__files"><div class="explorer__files-head"></div><div class="explorer__files-body"><div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div></div></div></div>').appendTo(w.document.body);
 const filter=new L.Filter({search:false,sort:true,filter:true});
 const controls=voices.map(([text,id])=>({text,method:'link',url:'https://online.example.test/lite/kodik?s=1&kid=serial-'+id}));
 const component={render:()=>root,changeBalanser(){},request(){},parseJsonDate(body,selector){return selector==='.videos__button'?controls:[];}};
 root.find('.explorer__files-head').append(filter.render());
 root.find('.scroll__body').append('<div class="online-prestige online-prestige--full selector"><div class="online-prestige__title">Серия 1</div><div class="online-prestige__episode-number">1</div></div>');
 L.Activity.active=()=>({component:'online_test',movie:card,activity:{render:()=>root,component}});
 L.Listener.send('activity',{type:'start'});
 function source(name,seasons){
  filter.set('sort',[{title:name,source:name,selected:true}]);
  filter.set('filter',[{stype:'season',title:'Сезон',items:seasons.map((number,index)=>({title:'Сезон '+number,index,selected:number===1}))},
   ...(name==='kodik'?[{stype:'voice',title:'Озвучка',items:voices.map(([title],index)=>({title,index,selected:index===0}))}]:[])]);
  component.request('https://online.example.test/lite/'+name+'?s=1');
  component.parseJsonDate('','.videos__button');
  L.Listener.send('activity',{type:'start'});
 }
 return {root,filter,component,source,close(){L.Listener.send('activity',{type:'destroy'});root.remove();}};
}

test('isolated AniNet build changes only known online choices and can be disabled from an open menu',async()=>{
 const calls=[],links=[];
 const n=await experiment({prepare(w,L){
  L.Storage.set('nova_plus_enabled',true);
  L.Storage.set('nova_plus_meta',false);
  w.fetch=(url,options)=>new Promise((resolve,reject)=>calls.push({url:new URL(url),options,resolve,reject}));
  w.open=(...args)=>links.push(args);
 }});
 const {w,L}=n;
 let online;
 const titleNodes=()=>Array.from(L.Select.render().find('.selectbox-item__title'),node=>node.textContent);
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
  await until(()=>ref().length && titleNodes()[0]==='СВ-Дубль','ranked open voice menu');
  assert.deepEqual(titleNodes(),['СВ-Дубль','Unmatched','Animy','LightFamily','AnimeVost']);
  L.Storage.set(setting,false);
  assert.deepEqual(titleNodes(),voices.map(row=>row[0]),'the open voice menu immediately returns to its native order');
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
  await until(()=>ref().length,'AniNet catalogue reference');
  online.source('animedia',[1,3]);
  await until(()=>online.root.find('[data-nova-focus="season:1"]').text().includes('3'),'AniMedia native S1/S3');
  assert.equal(online.root.find('[data-nova-group=season]').text().includes('Сезон 2'),false);
  ref().trigger('hover:enter');
  assert.deepEqual(titleNodes(),['Сезон 1','Сезон 2','Сезон 3']);
  assert.deepEqual(Array.from(L.Select.render().find('.selectbox-item__subtitle'),node=>parseInt(node.textContent,10)),[12,12,16]);
  assert.equal(links.length,0);
  L.Select.render().find('.selectbox-item').eq(1).trigger('hover:enter');
  assert.deepEqual(links,[['https://web.aninet.app/anime/51898','_blank','noopener,noreferrer']]);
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
  const rank=n.w.LampaView.aniNet.orderKodikVoices,request='https://online.example.test/lite/kodik?s=1';
  const choices=voices.map(([title],index)=>({title,index,selected:index===0}));
  const controls=voices.map(([text,id])=>({text,url:request+'&kid=serial-'+id}));
  const indexes=rows=>Array.from(rows,row=>row.index);
  assert.deepEqual(indexes(rank(choices,controls,request,1,studios)),[2,1,3,0,4]);
  const ties=studios.map(row=>({...row,popularity:1}));
  assert.deepEqual(indexes(rank(choices,controls,request,1,ties)),[0,1,2,3,4]);
  assert.strictEqual(rank(choices,controls,request,1,ties.map(row=>({...row,popularity:0}))),choices);
  assert.deepEqual(indexes(rank(choices,controls,request,1,[...studios,studios[1]])),[3,1,2,0,4]);
  assert.strictEqual(rank(choices,controls,request,2,studios),choices);
  assert.strictEqual(rank(choices,controls,request.replace('kodik','animedia'),1,studios),choices);
 }finally{n.close();}
});
