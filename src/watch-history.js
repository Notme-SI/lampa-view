import cardInfo from './card-info.js';
import {animeBroadcastRanges,broadcastEpisode} from './anime-index.js';
import {watchKind} from './watch-kind.cjs';
import {linkFor} from './timeline-meta.cjs';
const instances=new WeakMap();
const PAGE_TTL=30000;
const HIDDEN_KEY='minimal_watch_history_hidden_v1:';
const watchedAt=value=>{
 const time=typeof value==='string' && !/^\d+$/.test(value)?Date.parse(value):Number(value);
 return time>=1e9 && time<1e11?time*1000:time || 0;
};

export function latestEpisode(card,online,entry){
 const progress=online?.lastWatched?.(card);
 const season=Number(entry?.last?.season ?? 0),episode=Number(entry?.last?.episode);
 if(!Number.isInteger(season) || season<0 || !Number.isInteger(episode) || episode<1)return progress || null;
 if(progress){
  const ranges=animeBroadcastRanges(card),stored=broadcastEpisode(card,Number(progress.season),Number(progress.episode),ranges);
  const reported=broadcastEpisode(card,season,episode,ranges);
  if(stored.season===reported.season && stored.episode===reported.episode)return progress;
 }
 const timestamp=watchedAt(entry.last?.watched_at || entry.watched_at);
 // CUB can identify a later episode even when the device has not received its timecode.
 if(progress && !(timestamp>Number(progress.updated || 0)))return progress;
 const saved=online?.reader?.(card)?.(season,episode);
 if(saved?.found && (saved.time>0 || saved.percent>0))return {...saved,season,episode};
 return {season,episode};
}

// Current CUB viewing history is separate from the old 'history' bookmark.
// Read it through the host API, preserving server order and native pagination.
export default function watchHistory(L){
 if(instances.has(L))return instances.get(L);
 const info=cardInfo(L),favorite=L.Favorite,get=favorite && favorite.get;
 const accountApi=L.Account?.Api,nativeHistory=accountApi?.watchHistory;
 const pages=new Map(),requests=new Map(),members=new Map(),listeners=new Set();
 let scope='',cloud=null,busy=false,generation=0,revision=0,settled=false,waiters=[];
 let lastSuccess=0,failed=false;
 const notify=()=>listeners.forEach(listener=>listener());
 const enabled=()=>!L.Storage || ![false,'false',0,'0'].includes(L.Storage.get('lampa_view_enabled',true));
 function context(){
  const p=L.Account && L.Account.Permit,a=p && p.account;
  return p && p.sync && a && a.profile?String(a.email || L.Storage.get('account',{})?.email || L.Storage.get('account_email','')).trim().toLowerCase()+'|'+a.profile.id:'';
 }
 function ensure(){
  const next=context();
  if(scope!==next){
   const pending=waiters;
   scope=next;cloud=null;busy=false;settled=false;waiters=[];lastSuccess=0;failed=false;
   pages.clear();requests.clear();members.clear();generation++;revision++;
   pending.forEach(done=>done());
  }
  return next;
 }
 function cardKey(card){
  const source=card.source || L.Storage.get('source','cub'),space=['cub','tmdb','trakt','minimal_search','minimal_continue'].includes(source)?'tmdb':source;
  return space+':'+(watchKind(card)==='tv'?'tv':'movie')+':'+card.id;
 }
 const hidden=()=>scope?L.Storage.get(HIDDEN_KEY+scope,{}) || {}:{};
 const visible=(records,excluded=hidden())=>records.filter(card=>!excluded[cardKey(card)]);
 function historyChanged(reason,card){
  revision++;
  L.Listener?.send?.('state:changed',{target:'watch-history',reason,card,key:card && cardKey(card)});
  notify();
 }
 function restoreFromCloud(records){
  const excluded=hidden();
  let changed=false;
  for(const card of records){
   const key=cardKey(card),data=card.watch_history;
   if(excluded[key] && Math.max(watchedAt(data?.last?.watched_at),watchedAt(data?.watched_at))>excluded[key].cloudAfter){
    delete excluded[key];changed=true;
   }
  }
  if(changed)L.Storage.set(HIDDEN_KEY+scope,excluded);
  return changed;
 }
 function displayed(card){
  ensure();
  if(!card?.id)return null;
  const key=cardKey(card),matches=row=>!!row?.id && cardKey(row)===key;
  if(hidden()[key])return null;
  if(scope && nativeHistory){
   for(const {result} of pages.values()){
    const row=result.results.find(matches);if(row)return row;
   }
   if(card.watch_history)return card;
   const known=members.get(key);
   if(known && Date.now()-known.at<PAGE_TTL && known.card)return known.card;
   if(cloud)return null;
  }
  return get?.call(favorite,{type:'history'})?.find(matches) || null;
 }
 function lookupDisplayed(card,done){
  const owner=ensure(),key=cardKey(card);
  if(!owner || !nativeHistory || hidden()[key] || !accountApi?.watchHistoryCard || !enabled())return false;
  const known=members.get(key);
  if(known && Date.now()-known.at<PAGE_TTL)return false;
  const id=linkFor(L,card,1,1)?.card;if(!id)return false;
  let delivered=false;
  const deliver=()=>{if(delivered)return;delivered=true;clearTimeout(timer);done();};
  const timer=setTimeout(deliver,1600);
  accountApi.watchHistoryCard(id,rows=>{
   if(ensure()===owner){
    const records=Array.isArray(rows)?rows:[];
    const time=records.reduce((max,row)=>Math.max(max,watchedAt(row?.watched_at)),0);
    members.set(key,{at:Date.now(),card:records.length?{...card,watch_history:{watched_at:time}}:null});
    if(members.size>100)members.delete(members.keys().next().value);
   }
   deliver();
  },deliver);
  return true;
 }
 function remove(card,profile){
  if(ensure()!==profile)return null;
  const row=displayed(card);if(!row)return null;
  if(L.Account?.Permit?.sync){
   if(!scope || !L.Storage?.set)return null;
   const data=row.watch_history;
   const at=Date.now();
   const cloudAfter=Math.max(at,watchedAt(data?.last?.watched_at),watchedAt(data?.watched_at));
   L.Storage.set(HIDDEN_KEY+scope,{...hidden(),[cardKey(row)]:{at,cloudAfter}});
   historyChanged('remove',row);
   return 'hidden';
  }
  if(!favorite?.remove)return null;
  favorite.remove('history',row);
  historyChanged('remove',row);
  return 'removed';
 }
 function recordPlayback(card,started){
  if(!card?.id || !ensure())return;
  const key=cardKey(card),excluded=hidden();
  if(!excluded[key] || started<=excluded[key].at)return;
  delete excluded[key];
  L.Storage.set(HIDDEN_KEY+scope,excluded);
  historyChanged('restore',card);
 }
 function normalize(records){
  const rows=new Map();
  for(const card of records || []){
   info.remember(card);
   const key=cardKey(card);
   const first=rows.get(key);
   if(!first)rows.set(key,card);
   else if(!first.watch_history && card.watch_history)rows.set(key,{...first,watch_history:card.watch_history});
  }
  return [...rows.values()].map(card=>info.read({...card,...(!card.source?{minimal_history_source_unverified:true}:{}),source:card.source || L.Storage.get('source','cub')}));
 }
 function page(number,ok,fail,stale,fresh=false){
  if(!enabled() || !ensure() || !nativeHistory)return false;
  const saved=pages.get(number);
  if(!fresh && saved && Date.now()-saved.at<PAGE_TTL){ok(saved.result);return true;}
  const version=generation,requested=scope,pageRevision=revision;
  const existing=requests.get(number),waiter={ok,fail,stale};
  if(existing && existing.revision===pageRevision){existing.waiters.push(waiter);return true;}
  const request={revision:pageRevision,waiters:[waiter]};
  requests.set(number,request);
  let completed=false;
  function finish(result,error){
   if(completed)return;
   completed=true;
   if(requests.get(number)===request)requests.delete(number);
   const expired=requested!==ensure() || version!==generation || number!==1 && pageRevision!==revision;
   let restored=false;
   if(!expired && result){
    result={...result,results:normalize(result.results || [])};
    restored=restoreFromCloud(result.results);
    pages.set(number,{result,at:Date.now()});
    if(pages.size>64)for(const key of pages.keys()){if(key!==1){pages.delete(key);break;}}
    if(number!==1)notify();
   }
   for(const entry of request.waiters){
    if(expired){if(entry.stale)entry.stale();}
    else if(result)entry.ok(result);
    else if(entry.fail)entry.fail(error);
   }
   if(restored)historyChanged('restore');
  }
  nativeHistory.call(accountApi,{page:number,group:'card'},result=>finish(result),error=>finish(null,error));
  return true;
 }
 function finish(){settled=true;const callbacks=waiters;waiters=[];callbacks.forEach(callback=>callback());}
 function ready(callback){
  ensure();if(settled || !enabled() || !scope || !nativeHistory)return callback();
  let delivered=false;const done=()=>{if(delivered)return;delivered=true;clearTimeout(timer);callback();};
  const timer=setTimeout(done,5000);waiters.push(done);refresh();
 }
 function refresh(force=false){
  ensure();if(busy || !enabled() || !scope || !nativeHistory)return;
  busy=true;
  page(1,result=>{
   busy=false;
   const signature=value=>JSON.stringify([value?.total_pages,value?.total,(value?.results || []).map(card=>[cardKey(card),card.watch_history])]);
   const changed=signature(cloud)!==signature(result);
   if(changed || force){
    revision++;
    for(const key of pages.keys())if(key!==1)pages.delete(key);
   }
   cloud=result;lastSuccess=Date.now();failed=false;finish();
   if(changed)L.Listener?.send?.('state:changed',{target:'favorite',reason:'sync'});
   notify();
  },()=>{busy=false;failed=true;finish();notify();},null,true);
 }
 function filteredPage(number,size,include,ok,fail){
  const requested=ensure(),version=generation;
  if(!enabled() || !requested || !nativeHistory)return false;
  const cards=[],seen=new Set(),end=number*size;
  let finished=false,timer,pageRevision;
  const current=()=>requested===ensure() && version===generation && (pageRevision===undefined || pageRevision===revision);
  function finish(result,error){
   if(finished)return;
   finished=true;clearTimeout(timer);
   if(!current()){
    if(!filteredPage(number,size,include,ok,fail))fail({stale:true});
   }else if(result)ok(result);
   else fail(error);
  }
  function read(result,index){
   if(finished)return;
   if(!current())return finish();
   for(const card of visible(result.results)){
    const key=cardKey(card);
    if(include(card) && !seen.has(key)){seen.add(key);cards.push(card);}
   }
   // Filter before slicing. The extra match tells the native grid whether
   // it can load another page without exposing gaps in the server pages.
   if(cards.length>end || index>=(Number(result.total_pages)||1)){
    return finish({results:cards.slice(end-size,end),page:number,total_pages:Math.max(1,Math.ceil(cards.length/size))});
   }
   clearTimeout(timer);timer=setTimeout(()=>finish(null,{timeout:true}),5000);
   if(!page(index+1,next=>read(next,index+1),error=>finish(null,error),()=>finish()))finish(null,{offline:true});
  }
  if(settled && !cloud)settled=false;
  ready(()=>{
   if(!current())return finish();
   pageRevision=revision;
   if(cloud)read(cloud,1);
   else finish(null,{offline:true});
  });
  return true;
 }
 if(get)favorite.get=function(params){
  const records=get.apply(this,arguments);
  if(!enabled() || params?.type!=='history')return records;
  ensure();
  return visible(normalize(records));
 };
 if(nativeHistory)accountApi.watchHistory=function(params,ok,fail){
  const active=L.Activity?.active?.();
  if(enabled() && ensure() && typeof ok==='function' && params?.group==='card' &&
    !params.friend_id && !active?.friend_id && (params.component==='watch_history' || active?.component==='watch_history') &&
    Object.keys(hidden()).length){
   const include=card=>!['tv','movie'].includes(params.filter) || watchKind(card)===params.filter;
   const fallback=error=>{
    if(error?.decode_code===403){fail?.(error);return;}
    nativeHistory.call(this,params,result=>ok({...result,results:visible(result.results || [])}),fail);
   };
   if(filteredPage(Math.max(1,Number(params.page)||1),20,include,ok,fallback))return;
  }
  return nativeHistory.apply(this,arguments);
 };
 L.Account?.listener?.follow?.('profile_select',()=>{ensure();notify();});
 const api={
  cards(){ensure();return visible(cloud?cloud.results:favorite?.get?.({type:'history'}) || []);},
  entry(card){
   ensure();
   if(!cloud)return card?.watch_history || null;
   const key=cardKey(card);
   for(const {result} of pages.values()){
    const entry=result.results.find(row=>cardKey(row)===key);
    if(entry?.watch_history)return entry.watch_history;
   }
   return card?.watch_history || null;
  },
  contains(card){
   ensure();
   if(!card?.id)return false;
   if(hidden()[cardKey(card)])return false;
   if(card.watch_history)return true;
   const key=cardKey(card);
   const matches=row=>!!row?.id && cardKey(row)===key;
   for(const {result} of pages.values())if(result.results.some(matches))return true;
   return !!get?.call(favorite,{type:'history'})?.some(matches);
  },
  status(){ensure();return {lastSuccess,failed,busy,cloud:!!scope && !!nativeHistory};},
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  refresh,page,ready,filteredPage,profile:ensure,cardKey,displayed,lookupDisplayed,remove,recordPlayback
 };
 instances.set(L,api);return api;
}
