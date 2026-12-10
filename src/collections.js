import {text as lampaViewText} from './i18n.js';
import {catalogueCards,presentableCards} from './tmdb.js';
import cataloguePages from './catalogue-pages.js';
import traktMetadata from './trakt-metadata.js';
import {locale} from './i18n.js';
import catalogue,{animeMode,cataloguePlan,catalogueRow,SHIKI_WATCH} from './catalogue.js';
import {traktPlan} from './trakt.js';
import animeStatus from './anime-tabs.js';
import continueWatching,{CONTINUE,ANIME_HISTORY,isWatching} from './continue-watching.js';
import watchHistory from './watch-history.js';
import discoverySource from './discovery-source.js';
import {DISCOVERY_KINDS,discoveryState,discoverySelected} from './discovery-model.js';
export function rowKey(row){return String(row.minimal_row_id || row.url || row.title || lampaViewText("Без названия"));}
export function removedHomeRow(row){
 if([row.minimal_row_id,row.id,row.url].includes('minimal:annual:current_anime') || row.name==='mpv_plus_current_anime')return true;
 const route=String(row.url || row.id || ''),query=new URLSearchParams(route.split('?')[1] || '');
 // Only the general CUB latest row, never UHD releases or category feeds.
 return /^\?/.test(route) && query.get('sort')==='latest' && !query.has('cat') && !query.has('uhd')
  || /^(?:Последнее добавление|Последние добавления|Last addition|Latest additions)$/i.test(String(row.title || '').trim());
}
const isMyShowsUnwatched=row=>row.url==='myshows://unwatched' || row.line_type==='myshows_unwatched';
export function homeOrder(rows){
 const rank=row=>isMyShowsUnwatched(row)?-1:isWatching(row)?0:row.url===CONTINUE?1:({'minimal:annual:new_movies':2,'minimal:annual:popular_series':3,'minimal:annual:popular_movies':4}[rowKey(row)] ?? 6);
 return rows.filter(row=>!removedHomeRow(row)).map((row,i)=>({row,i})).sort((a,b)=>rank(a.row)-rank(b.row) || a.i-b.i).map(entry=>entry.row);
}
function annualKey(id){
 const match=String(id).match(/^discover\/(movie|tv)\?(.+)$/);if(!match)return '';
 const q=new URLSearchParams(match[2]),field=match[1]==='movie'?'primary_release_date':'first_air_date';
 if(!q.has(field+'.gte') || !q.has(field+'.lte'))return '';
 const key=match[1]==='tv' && q.get('sort_by')==='popularity.desc' && q.get('vote_count.gte')==='20'?'popular_series':match[1]==='movie' && q.get('sort_by')==='popularity.desc' && q.get('vote_count.gte')==='50'?'popular_movies':match[1]==='movie' && q.get('sort_by')==='primary_release_date.desc' && q.get('vote_count.gte')==='20'?'new_movies':'';
 return key?'minimal:annual:'+key:'';
}
function defaultHidden(row,p){return !!row.minimal_default_hidden && !(p.shown || []).some(id=>matchesRow(row,id)) && !(p.order || []).some(id=>matchesRow(row,id));}
function matchesRow(row,id){return rowKey(row)===id || row.url===id || (row.minimal_row_aliases || []).includes(id) || String(row.minimal_row_id || row.id || '').startsWith('minimal:annual:') && annualKey(id)===rowKey(row) || isWatching(row) && ['mixed/trending','movies/trending','shows/trending','?sort=now_playing','movie/now_playing'].includes(id);}
export function arrange(rows,prefs){
 const order=prefs.order || [],hidden=prefs.hidden || [];
 const matches=matchesRow;
 const position=(row,i)=>{if(row.url===SHIKI_WATCH)return -1;const at=order.findIndex(id=>matches(row,id));return at<0?10000+i:at;};
 return rows.filter(row=>!hidden.some(id=>matches(row,id)) && !defaultHidden(row,prefs)).map((row,i)=>({row,i})).sort((a,b)=>{
  return position(a.row,a.i)-position(b.row,b.i);
 }).map(x=>x.row);
}
export default function collections(L,shiki,kino,kinoFeeds){
 discoverySource(L);
 const localized=traktMetadata(L);
 const cubSource=L.Api.sources && L.Api.sources.cub;
 if(cubSource && cubSource.list && !cubSource._minimalLocalized){
  const list=cubSource.list;cubSource._minimalLocalized=true;
  const animePages=cataloguePages((params,ok,fail)=>list.call(cubSource,params,json=>{
   if(!Array.isArray(json?.results))return fail();
   const ready=cards=>ok({...json,results:cards});
   const cards=json.results.map(card=>({...card,media_type:card.media_type || (card.name || card.first_air_date?'tv':'movie')}));
   if(locale()==='ru' && catalogueCards(cards,true).length===cards.length)return ready(cards);
   localized.enrich(cards,ready,{language:locale(),prime:false,timeout:8000});
  },fail),cards=>catalogueCards(cards).map(card=>({...card,source:'cub',minimal_anime:true})),locale);
  cubSource.list=function(params,ok,fail){
   if(/^\?/.test(params.url || '') && new URLSearchParams(params.url).get('cat')==='anime')return animePages(params,ok,fail);
   return list.call(this,params,json=>{
   if(locale()==='ru' || !json || !Array.isArray(json.results))return ok(json);
   const lang=locale(),cards=json.results.map(card=>({...card,media_type:card.media_type || (card.name || card.first_air_date?'tv':'movie')}));
   localized.enrich(cards,results=>ok({...json,results}),{language:lang,prime:false,timeout:8000});
  },fail);};
 }

 const key='minimal_collections',knownKey='minimal_collection_rows_v2';
 const read=()=>L.Storage.get(key,{}) || {},known=()=>L.Storage.get(knownKey,{}) || {};
 const captured=new Set(),homeRows=continueWatching(L),history=watchHistory(L);
 let mainSource=null;
 const labels={'main:':lampaViewText("Главная"),'category:movie':lampaViewText("Фильмы"),'category:tv':lampaViewText("Сериалы"),'category:tvshow':lampaViewText("ТВ-шоу"),'category:cartoon':lampaViewText("Мультфильмы"),'category:anime':lampaViewText("Аниме")};
 const animeContext=o=>'category:anime:'+animeMode(L,o);
 const context=o=>{o=o || {};const component=o.component || 'main';if(component==='main')return 'main:';const kind=o.url || o.cat;return component==='category' && ['movie','tv','cartoon','anime','dorama','tvshow'].includes(kind)?kind==='anime'?animeContext(o):'category:'+kind:null;};
 function remember(ctx,rows,append=false){
  if(!ctx)return;const names=known(),before=JSON.stringify(names),previous=append?(names[ctx] || []).filter(row=>ctx!=='main:' || !removedHomeRow(row)):[],next=previous.slice();
  rows.filter(row=>row && row.title && (ctx!=='main:' || !removedHomeRow(row)) && !/^(shots|спорт|расписание)$/i.test(String(row.title).trim()) && ((row.results || []).length || row.minimal_hidden || row.minimal_configurable)).forEach(row=>{const id=rowKey(row),entry={id,title:row.title,...(row.minimal_row_aliases?{aliases:row.minimal_row_aliases}:{}),...(row.minimal_empty?{subtitle:lampaViewText("Появится после добавления в историю")}:{})};const index=next.findIndex(old=>old.id===id);if(index<0)next.push(entry);else next[index]=entry;});
  captured.add(ctx);if(ctx==='main:' && mainSource)names[ctx+mainSource]=next;
  if(before!==JSON.stringify({...names,[ctx]:next})){names[ctx]=next;L.Storage.set(knownKey,names);}
 }
 function prefs(ctx){
  const all=read(),p=all[ctx] || (ctx==='category:anime:standard'?all['category:anime']:null) || {};
  const kind=String(ctx).replace('category:','');
  if(L.Storage.get('source','cub')!=='trakt' && ['movie','tv','cartoon','tvshow'].includes(kind) && (p.order || []).length && p.watching_first_revision!==1){
   const watch=cataloguePlan(kind).find(row=>row.key==='now-watching');
   if(watch){p.order=[rowKey(watch),...p.order.filter(id=>!matchesRow(watch,id))];p.watching_first_revision=1;save(ctx,p);}
  }
  if(!(p.order || []).length)return p;
  if(ctx.startsWith('category:anime:') && !p.order.includes(ANIME_HISTORY)){
   const order=p.order.slice();order.splice(1,0,ANIME_HISTORY);return {...p,order};
  }
  if(ctx!=='main:' || p.order.includes(CONTINUE))return p;
  const rows=known()[ctx] || [],watch=rows.find(isWatching),order=p.order.slice(),index=watch?order.findIndex(id=>matchesRow({url:watch.id,title:watch.title,minimal_row_aliases:watch.aliases},id)):-1;
  order.splice(index+1,0,CONTINUE);return {...p,order};
 }
 function save(ctx,p){const all=read();all[ctx]=p;L.Storage.set(key,all);}
 function select(title,items,onSelect,onBack){L.Select.show({title,items,onSelect,onBack:onBack || (()=>L.Controller.toggle('settings'))});}
 function contextName(ctx){return labels[ctx] || (ctx==='category:anime:shikimori'?lampaViewText("Аниме · Shikimori"):lampaViewText("Аниме · Стандартные"));}
 function hiddenIds(ctx,object){const p=prefs(ctx),kind=object.url || object.cat;return [...(p.hidden || []),...cataloguePlan(kind,animeMode(L,object),new Date(),object.minimal_discovery || {}).map(job=>catalogueRow(job,kind,object.source || L.Storage.get('source','cub'),!!(L.Api.sources && L.Api.sources.cub))).filter(row=>defaultHidden(row,p)).map(rowKey)];}
 function edit(ctx){
  const kind=String(ctx).replace('category:','').split(':')[0],selected=L.Storage.get('source','cub'),source=ctx==='main:'?mainSource || selected:selected;
  const mode=ctx==='category:anime:shikimori'?'shikimori':ctx==='category:anime:standard'?'standard':animeMode(L),trakt=source==='trakt' && (ctx==='main:' || ['movie','tv','cartoon','anime'].includes(kind) && !(kind==='anime' && mode==='shikimori'));
  const plan=trakt?traktPlan(ctx==='main:'?undefined:kind):['movie','tv','cartoon','tvshow','anime'].includes(kind)?cataloguePlan(kind,mode).map(job=>catalogueRow(job,kind,source,!!(L.Api.sources && L.Api.sources.cub))):null;
  let definitions=plan && plan.map(row=>({id:rowKey(row),title:row.title,aliases:row.minimal_row_aliases || [],minimal_default_hidden:row.minimal_default_hidden}));
  if(ctx==='main:' && definitions)definitions.splice(1,0,{id:CONTINUE,title:lampaViewText('История просмотра')});
  if(kind==='anime' && definitions)definitions.splice(1,0,{id:ANIME_HISTORY,title:lampaViewText('История аниме')});
  if(ctx==='main:' && (known()[ctx+source] || []).length)definitions=known()[ctx+source].slice();
  const p=prefs(ctx),rows=(definitions || (known()[ctx==='main:'?ctx+source:ctx] || []).slice()).filter(row=>ctx!=='main:' || !removedHomeRow(row)),order=p.order || [];
  const matches=(r,id)=>matchesRow({minimal_row_id:r.id,minimal_row_aliases:r.aliases,title:r.title},id),hidden=r=>(p.hidden || []).some(id=>matches(r,id)) || defaultHidden({minimal_row_id:r.id,minimal_row_aliases:r.aliases,minimal_default_hidden:r.minimal_default_hidden},p),position=r=>{if(r.id===SHIKI_WATCH)return -1;const index=order.findIndex(id=>matches(r,id));return index<0?10000:index;};
  rows.sort((a,b)=>position(a)-position(b));
  const items=rows.length?rows.map(r=>({...r,title:(hidden(r)?'○ ':'● ')+lampaViewText(r.title)})).concat([{id:'reset',title:lampaViewText("Сбросить порядок и видимость")}]):[{title:lampaViewText("Список пока не загружен"),subtitle:lampaViewText("Откройте раздел, чтобы получить актуальные подборки."),noenter:true}];
  select(lampaViewText("Подборки: {0}", [contextName(ctx)]),items,r=>{
   if(r.noenter)return;
   if(r.id==='reset'){save(ctx,{});return edit(ctx);}
   const first=rows[0].id===SHIKI_WATCH?1:0;
   const actions=[{id:'toggle',title:hidden(r)?lampaViewText("Показать"):lampaViewText("Скрыть")}];
   if(r.id!==SHIKI_WATCH)actions.push({id:'up',title:lampaViewText("Выше")},{id:'down',title:lampaViewText("Ниже")},{id:'first',title:lampaViewText("В начало")});
   select(r.title,actions,action=>{
    const wasHidden=hidden(r);p.hidden=rows.filter(hidden).map(x=>x.id);p.shown=rows.filter(x=>!hidden(x)).map(x=>x.id);p.order=rows.map(x=>x.id);
    if(action.id==='toggle'){p.hidden=wasHidden?p.hidden.filter(id=>!matches(r,id)):p.hidden.concat(r.id);p.shown=wasHidden?p.shown.concat(r.id):p.shown.filter(id=>!matches(r,id));}
    else {const i=p.order.indexOf(r.id),to=action.id==='first'?first:Math.max(first,Math.min(rows.length-1,i+(action.id==='up'?-1:1)));p.order.splice(i,1);p.order.splice(to,0,r.id);}
    save(ctx,p);edit(ctx);
   },()=>edit(ctx));
  },menu);
 }
 function menu(){select(lampaViewText("Подборки (изменения при следующем открытии)"),['main:','category:anime:standard','category:anime:shikimori'].map(id=>({id,title:contextName(id)})),r=>edit(r.id));}
 L.SettingsApi.addParam({component:'lampa_view',param:{name:'minimal_catalogue_filters_reset',type:'button'},field:{name:lampaViewText('Сбросить фильтры каталогов'),description:lampaViewText('Подборка, жанр, сортировка и годы фильмов, сериалов, мультфильмов и ТВ-шоу. История и подборки главной сохраняются.')},onChange(){['movie','tv','cartoon','tvshow'].forEach(kind=>L.Storage.set('minimal_catalogue_filters_'+kind,{}));L.Noty.show(lampaViewText('Фильтры каталогов сброшены'));}});
 L.SettingsApi.addParam({component:'lampa_view',param:{name:'minimal_rows',type:'button'},field:{name:lampaViewText("Подборки главной и аниме"),description:lampaViewText("Порядок и видимость рядов главной и двух каталогов аниме. Фильмы, сериалы, мультфильмы и ТВ-шоу настраиваются фильтрами внутри разделов.")},onChange:menu});
 const main=L.Api.main;
 L.Api.main=function(object,ok,fail){
  const ctx=context(object),compact=(!object.component || object.component==='main');
  function process(rows){if(compact)return homeRows.preview(CONTINUE,preview=>render(rows,preview));render(rows);}
  function render(rows,preview){if(compact){mainSource=object.source || L.Storage.get('source','cub');rows=rows.filter(row=>!/недавние.*(?:эпизод|сери)|recent.*episode/i.test(String(row.title || '')));}rows=rows.map(row=>({...row,results:isMyShowsUnwatched(row)?(row.results || []):presentableCards(row.results || [])}));const selected=(compact?homeOrder(homeRows(homeOrder(rows),preview)):rows).map(row=>({...row,results:isMyShowsUnwatched(row)?(row.results || []):presentableCards(row.results || [],locale()==='ru')}));remember(ctx,selected);const visible=arrange(selected,prefs(ctx)).filter(row=>!row.minimal_empty);
   if(locale()==='ru')return ok(visible);
   const cards=visible.flatMap(row=>isMyShowsUnwatched(row)?[]:(row.results || []).filter(card=>!card.source || ['cub','tmdb','trakt','minimal_continue'].includes(card.source)).map(card=>({...card,media_type:card.media_type || (card.name || card.first_air_date?'tv':'movie')})));
   localized.enrich(cards,translated=>{const byId=new Map(translated.map(card=>[card.media_type+':'+card.id,card]));ok(visible.map(row=>isMyShowsUnwatched(row)?row:{...row,results:(row.results || []).map(card=>{const value=byId.get((card.media_type || (card.name || card.first_air_date?'tv':'movie'))+':'+card.id);return value?{...card,...value}:card;})}));});}
  const next=main.call(this,object,process,fail);
  return !compact && typeof next==='function'?function(resolve,reject){return next(rows=>{remember(ctx,rows,true);resolve(arrange(rows,prefs(ctx)));},reject);}:undefined;
 };
 // Recheck the visible history after local changes and when returning to an
 // archived activity that was opened under a different profile.
 let historyTimer,profileRefresh=false;
 const activityProfiles=new WeakMap(),changedHistory=new WeakSet();
 function activeHistory(active){
  if(active.component==='main')return CONTINUE;
  if(active.component==='category' && (active.url || active.cat)==='anime')return ANIME_HISTORY;
  if(active.component==='category_full' && active.source==='minimal_continue')return active.url;
  if(active.component==='watch_history' && !active.friend_id || active.component==='favorite' && active.type==='history')return CONTINUE;
 }
 const separateHistory=active=>['category_full','watch_history','favorite'].includes(active.component);
 function hideHistoryCard(active,url,key){
  const component=active.activity?.component;
  const owner=separateHistory(active)?active.activity:component?.items?.find(item=>item.data?.url===url);
  const rendered=owner?.render?.(true),root=rendered?.nodeType?rendered:rendered?.[0];
  if(!root)return;
  for(const node of root.querySelectorAll('.card')){
   const card=node.card_data || node._minimalCardData;
   if(card?.id && history.cardKey(card)===key)node.classList.add('hide');
  }
 }
 function refreshHistory(profileChanged=false){
  profileRefresh=profileRefresh || profileChanged;
  clearTimeout(historyTimer);
  const refresh=()=>{
   const active=L.Activity && L.Activity.active && L.Activity.active();
   const url=active && activeHistory(active);
   if(!url || !L.Activity.replace){profileRefresh=false;return;}
   if(L.Select && L.Select.opened && L.Select.opened()){historyTimer=setTimeout(refresh,500);return;}
   if(profileRefresh || changedHistory.has(active) && separateHistory(active)){
    changedHistory.delete(active);
    profileRefresh=false;activityProfiles.set(active,homeRows.profile());return L.Activity.replace({page:1});
   }
   if(separateHistory(active) || (prefs(context(active)).hidden || []).includes(url))return;
   const component=active.activity && active.activity.component,items=component && component.items;
   if(!items)return;
   const row=items.find(item=>item.data && item.data.url===url);
   const signature=data=>JSON.stringify([(data?.results || []).map(card=>[card.source,card.media_type || (card.name?'tv':'movie'),card.id]),(data?.total_pages || 1)>1]);
   homeRows.preview(url,preview=>{
    if(L.Activity.active()!==active || L.Select?.opened?.())return;
    changedHistory.delete(active);
    if(signature(row?.data)!==signature(preview))L.Activity.replace({page:1});
   });
  };
  historyTimer=setTimeout(refresh,400);
 }
 if(L.Listener && L.Listener.follow){
  L.Listener.follow('state:changed',event=>{if(event.target==='favorite' && event.reason!=='sync')refreshHistory(event.reason==='profile');});
  L.Listener.follow('state:changed',event=>{
   if(event.target!=='watch-history')return;
   const active=L.Activity.active?.();
   for(const screen of new Set([...(L.Activity.all?.() || []),active])){
    const url=screen && activeHistory(screen);if(!url)continue;
    changedHistory.add(screen);
    if(event.reason==='remove')hideHistoryCard(screen,url,event.key);
   }
   refreshHistory();
  });
  L.Listener.follow('activity',event=>{
   const active=event.object;
   if(event.type!=='start' || !active || !activeHistory(active))return;
   const profile=homeRows.profile(),previous=activityProfiles.get(active);activityProfiles.set(active,profile);
   if(previous!==undefined && previous!==profile)refreshHistory(true);
   else if(changedHistory.has(active))refreshHistory();
  });
 }
 const category=L.Api.category;
 if(category)L.Api.category=function(object,ok,fail){
  const kind=object.url || object.cat,ctx=context({...object,component:'category'});
  if(!['movie','tv','cartoon','anime','dorama','tvshow'].includes(kind))return category.apply(this,arguments);
  function withAnimeHistory(rows,accept){
   if(kind!=='anime' || (prefs(ctx).hidden || []).includes(ANIME_HISTORY))return accept(rows);
   homeRows.preview(ANIME_HISTORY,row=>{
    if(object.minimal_catalogue_cancelled)return;
    if(!row.minimal_empty){rows=rows.slice();rows.splice(1,0,row);}
    accept(rows);
   });
  }
  const selected=DISCOVERY_KINDS.includes(kind) && discoverySelected(discoveryState(kind,object.minimal_discovery || {}));
  if(!selected && (object.source || L.Storage.get('source','cub'))==='trakt' && !['dorama','tvshow'].includes(kind) && !(kind==='anime' && animeMode(L,object)==='shikimori')){
   const status=object.minimal_catalogue_status={state:'loading'};
   function accept(rows){withAnimeHistory(rows,initial=>{status.state=initial.some(row=>row.results && row.results.length)?'ready':'empty';remember(ctx,initial);ok(arrange(initial,prefs(ctx)));});}
   function reject(error){withAnimeHistory([],initial=>{status.state='error';if(initial.length){remember(ctx,initial);ok(initial);}else if(fail)fail(error);});}
   return category.call(this,{...object,source:'trakt'},accept,reject);
  }
  const shikiHome=kind==='anime' && animeMode(L,object)==='shikimori';
  let cursor=0,busy=false,finished=false,remembered=false,delivered=false,waiters=[];
  const load=(resolve,reject,append)=>{if(finished || object.minimal_catalogue_cancelled){if(reject)reject();return;}waiters.push({resolve,reject});if(busy)return;busy=true;
   function batch(){object.minimal_catalogue_offset=cursor;object.minimal_catalogue_limit=shikiHome?cataloguePlan(kind,'shikimori').length:3;object.minimal_catalogue_order=prefs(ctx).order || [];
    catalogue(L,shiki,object,hiddenIds(ctx,object),rows=>{
     if(object.minimal_catalogue_cancelled)return;
     cursor=object.minimal_catalogue_next;finished=cursor>=object.minimal_catalogue_total;
     remember(ctx,rows,remembered);remembered=true;
     let visible=arrange(rows.filter(row=>!row.minimal_hidden),prefs(ctx));
     const status=object.minimal_catalogue_status;
     if(shikiHome){
      const seen=new Set();
      visible=visible.map(row=>{
       const results=[];
       for(const card of row.results){
        const id=card.shikimori_id || card.id;
        if(seen.has(id))continue;
        seen.add(id);results.push(card);
        if(results.length===20)break;
       }
       return {...row,results,minimal_has_more:results.length<row.results.length};
      }).filter(row=>row.results.length);
     }
     if(!visible.length && !finished && status.state!=='error')return batch();
     function emit(initial){
      const history=initial.find(row=>row.url===ANIME_HISTORY);
      if(history){remember(ctx,[history],true);if(status.state!=='error')status.state='ready';}
      delivered=true;busy=false;
      const ready=waiters.splice(0);ready.forEach(w=>{if(initial.length || !append)w.resolve(initial);else if(w.reject)w.reject();});
     }
     if(delivered)return emit(visible);
     withAnimeHistory(visible,initial=>emit(arrange(initial,prefs(ctx))));
    });
   }batch();
  };
  load(ok,fail,false);return (resolve,reject)=>load(resolve,reject,true);
 };
 // Register other catalogue rows and synchronize DOM order with remote navigation.
 const create=L.Utils.createInstance,Main=L.Maker.get('Main',{}),attached=new WeakSet();
 L.Utils.createInstance=function(Base,object){
  const item=create.apply(this,arguments);
  if(Base===Main)attach(item,object);return item;
 };
 function attach(item,object={}){
  if(item && item.use && !attached.has(item) && (!object || !object.component || ['main','category','category_full','search','minimal_filtered'].includes(object.component))){
   const ctx=context(object);if(!ctx)return item;attached.add(item);if(ctx==='main:')mainSource=object.source || L.Storage.get('source','cub');
   if((object.url || object.cat)==='anime')animeStatus(L,item,object);
   if(object && object.component==='category' && ['movie','tv','cartoon','tvshow','anime','dorama'].includes(object.url || object.cat))item.use({onDestroy(){object.minimal_catalogue_cancelled=true;}});
   item.use({onBuild:sort,onPushLoaded:sort});
   function sort(){
    if(ctx==='main:' && item.loaded)item.loaded=item.loaded.map(rows=>homeOrder(rows).filter(row=>!/(?:недавние.*(?:эпизод|сери)|recent.*episode)/i.test(String(row.title || ''))));
    if(!item.items || !item.items.length)return;
    if(ctx==='main:'){
     const recent=item.items.filter(line=>line.data && (removedHomeRow(line.data) || line.data.name==='timetable_recently' || /недавние.*(?:эпизод|сери)|recent.*episode/i.test(String(line.data.title || ''))));
     if(recent.length){item.items=item.items.filter(line=>!recent.includes(line));recent.forEach(line=>line.destroy && line.destroy());item.active=Math.min(item.active || 0,Math.max(0,item.items.length-1));}
    }
    if(ctx==='main:' || !captured.has(ctx))remember(ctx,item.items.map(i=>i.data || {}),ctx==='main:');
    const active=item.items[item.active],p=prefs(ctx),all=item.items.slice();
    if(ctx!=='main:' && !(p.order || []).length && !(p.hidden || []).length)return;
    const data=all.map(i=>i.data || {}),arranged=arrange(ctx==='main:'?homeOrder(data):data,p);
    item.items=arranged.map(data=>all.find(i=>i.data===data));
    all.filter(i=>!item.items.includes(i)).forEach(i=>i.destroy && i.destroy());
    if(all.length!==item.items.length || all.some((value,index)=>item.items[index]!==value))item.items.forEach(i=>{const node=i.render(true),el=node && (node.nodeType?node:node[0]);if(el && el.parentNode)el.parentNode.appendChild(el);});
    item.active=Math.max(0,item.items.indexOf(active));
   }
   sort();
  }
  return item;
 }
 const active=L.Activity && L.Activity.active && L.Activity.active();
 if(active && active.component==='main' && active.activity)attach(active.activity.component,active);
 return {menu};
}
