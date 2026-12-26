import voicePreferences from './voice-preferences.js';
import cardInfo from './card-info.js';
import {animeBroadcastRanges,broadcastEpisode} from './anime-index.js';
const instances=new WeakMap();
const PAGE_TTL=30000;

export function latestEpisode(card,online,entry){
 const progress=online?.lastWatched?.(card);
 const season=Number(entry?.last?.season ?? 0),episode=Number(entry?.last?.episode);
 if(!Number.isInteger(season) || season<0 || !Number.isInteger(episode) || episode<1)return progress || null;
 if(progress){
  const ranges=animeBroadcastRanges(card),stored=broadcastEpisode(card,Number(progress.season),Number(progress.episode),ranges);
  const reported=broadcastEpisode(card,season,episode,ranges);
  if(stored.season===reported.season && stored.episode===reported.episode)return progress;
 }
 const date=entry.last.watched_at || entry.watched_at;
 const watchedAt=typeof date==='string' && !/^\d+$/.test(date)?Date.parse(date):Number(date);
 const timestamp=watchedAt>=1e9 && watchedAt<1e11?watchedAt*1000:watchedAt;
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
 const locations=new Map(),pages=new Map(),requests=new Map(),listeners=new Set();
 let byCard=null;
 function loadedCards(){
  if(byCard)return byCard;
  const index=new Map();
  for(const {result} of pages.values())for(const row of result.results){
   if(!row?.id)continue;
   const key=cardKey(row);
   if(!index.has(key) || !index.get(key) && row.watch_history)index.set(key,row.watch_history || null);
  }
  return byCard=index;
 }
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
   byCard=null;locations.clear();pages.clear();requests.clear();generation++;revision++;
   pending.forEach(done=>done());
  }
  return next;
 }
 function cardKey(card){
  const tv=card.media_type==='movie'?false:card.media_type==='tv' || card.name || card.original_name || card.first_air_date || card.number_of_seasons;
  const source=card.source || L.Storage.get('source','cub'),space=['cub','tmdb','trakt','minimal_search','minimal_continue'].includes(source)?'tmdb':source;
  return space+':'+(tv?'tv':'movie')+':'+card.id;
 }
 // Keep notification ordering separate from actual CUB viewing dates.
 let alertScope,boosts,choices;
 const orders=new Map();
 const alertId=card=>(card.source==='minimal_shiki'?'shiki:':'tv:')+card.id;
 function preferences(){
  const profile=ensure() || 'local';
  const key='lampa_view_release_order_'+(L.Utils?.hash?L.Utils.hash(profile):profile);
  if(alertScope!==key){
   alertScope=key;orders.clear();
   const data=L.Storage?.get?.(key,{}) || {};
   boosts=new Map(Array.isArray(data.order)?data.order.filter(item=>Array.isArray(item) && item[1]?.time>0):[]);
   choices=new Map(validChoices(data.choices));

  }
 }
 function validChoices(rows){
  return Array.isArray(rows)?rows.filter(row=>Array.isArray(row) && /^(tv|shiki):[0-9]+(?::[1-9][0-9]{0,3}:[1-9][0-9]{0,3})?$/.test(row[0]) &&
   Number.isSafeInteger(row[1]) && row[1]!==0 && Math.abs(row[1])<=Date.now()+86400000):[];
 }
 function savePreferences(){
  L.Storage?.set?.(alertScope,{order:Array.from(boosts),choices:Array.from(choices)});
 }
 function boost(card,active,legacy=false){
  preferences();
  const id=alertId(card);
  if(!active || choices.get(id)>0){
   if(boosts.delete(id))savePreferences();
   return;
  }
  if(legacy && boosts.has(id))return;
  const key=cardKey(card);
  let page=locations.get(key)||1;
  for(const [index,entry] of pages)if(entry.result.results.some(row=>cardKey(row)===key)){page=index;break;}
  boosts.delete(id);
  const first=cloud?.results[0] || get?.call(favorite,{type:'history'})?.[0];
  boosts.set(id,{time:Date.now(),page,head:first && cardKey(first)});
  if(boosts.size>800)boosts.delete(boosts.keys().next().value);
  savePreferences();
  L.Listener?.send?.("minimal:release-order",{order});
 }
 function order(rows,snapshot){
  preferences();
  const events=snapshot || boosts;
  if(!events.size)return rows;
  const promoted=[],rest=[];
  for(const card of rows){
   const event=cardKey(card).includes(':tv:') && events.get(alertId(card));
   if(event)promoted.push({card,event});else rest.push(card);
  }
  if(!promoted.length)return rows;
  for(const {card,event} of promoted.sort((a,b)=>a.event.time-b.event.time)){
   let dated=false;
   let index=rest.findIndex(row=>{
    const value=row.watch_history?.watched_at || row.watch_history?.last?.watched_at;
    const time=Number(value) || Date.parse(value);
    if(time>0)dated=true;
    return time>0?(time<1e11?time*1000:time)<=event.time:cardKey(row)===event.head;
   });
   rest.splice(index<0 && dated?rest.length:Math.max(0,index),0,card);
  }
  return rest;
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
 const nativeHistory=()=>L.Account && L.Account.Api && L.Account.Api.watchHistory;
 // Current Lampa's full history bypasses Favorite.get. Repartition the
 // affected prefix once per opening, keeping page lengths and day data.
 const hostRead=nativeHistory();
 let grouped;
 if(typeof hostRead==='function')L.Account.Api.watchHistory=function(params,ok,fail,...args){
  if(!enabled() || params?.component!=='watch_history' || params.group!=='card' || !ensure())
   return hostRead.apply(this,arguments);
  preferences();
  const number=Number(params.page)||1;
  if(number===1)grouped=null;
  if(grouped?.scope===scope && grouped.version===generation && grouped.pages.has(number))return ok(grouped.pages.get(number));
  const owner=scope,version=generation;
  const prefix=[];
  const read=index=>hostRead.call(this,{...params,page:index},result=>{
   if(owner!==ensure() || version!==generation)return fail?.({stale:true});
   const rows=result.results || [];
   for(const card of rows)if(card?.id)locations.set(cardKey(card),index);
   if(number!==1 || !boosts.size)return ok(result);
   prefix.push(result);
   const through=Math.max(1,...Array.from(boosts.values(),item=>Math.min(64,Number(item.page)||1)));
   if(index<through && index<result.total_pages)return read(index+1);
   const sorted=order(prefix.flatMap(data=>data.results));
   const snapshot=new Map();
   let offset=0;
   prefix.forEach((data,i)=>{
    const count=data.results.length;
    snapshot.set(i+1,{...data,results:sorted.slice(offset,offset+count)});
    offset+=count;
   });
   grouped={scope:owner,version,pages:snapshot};
   ok(snapshot.get(1));
  },error=>prefix.length && owner===ensure() && version===generation?ok(prefix[0]):fail?.(error),...args);
  return read(number);
 };
 function page(number,ok,fail,stale,fresh=false){
  if(!enabled() || !ensure() || !nativeHistory())return false;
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
   if(!expired && result){
    result={...result,results:normalize(result.results || [])};
    byCard=null;
    pages.set(number,{result,at:Date.now()});
    if(pages.size>64)for(const key of pages.keys()){if(key!==1){pages.delete(key);break;}}
    if(number!==1)notify();
   }
   for(const entry of request.waiters){
    if(expired){if(entry.stale)entry.stale();}
    else if(result)entry.ok(result);
    else if(entry.fail)entry.fail(error);
   }
  }
  nativeHistory().call(L.Account.Api,{page:number,group:'card'},result=>finish(result),error=>finish(null,error));
  return true;
 }
 function finish(){settled=true;const callbacks=waiters;waiters=[];callbacks.forEach(callback=>callback());}
 function ready(callback){
  ensure();if(settled || !enabled() || !scope || !nativeHistory())return callback();
  let delivered=false;const done=()=>{if(delivered)return;delivered=true;clearTimeout(timer);callback();};
  const timer=setTimeout(done,5000);waiters.push(done);refresh();
 }
 function refresh(force=false){
  ensure();if(busy || !enabled() || !scope || !nativeHistory())return;
  busy=true;
  page(1,result=>{
   busy=false;
   const signature=value=>JSON.stringify([value?.total_pages,value?.total,(value?.results || []).map(card=>[cardKey(card),card.watch_history])]);
   const changed=signature(cloud)!==signature(result);
   if(changed || force){
    revision++;
    byCard=null;
    for(const key of pages.keys())if(key!==1)pages.delete(key);
   }
   cloud=result;lastSuccess=Date.now();failed=false;finish();
   if(changed)L.Listener?.send?.('state:changed',{target:'favorite',reason:'sync'});
   notify();
  },()=>{busy=false;failed=true;finish();notify();},null,true);
 }
 function filteredPage(number,size,include,ok,fail,kind){
  const requested=ensure(),version=generation;
  if(!enabled() || !requested || !nativeHistory())return false;
  preferences();
  if(number===1 || !orders.has(kind))orders.set(kind,new Map(boosts));
  const snapshot=orders.get(kind);
  const through=Math.max(1,...Array.from(snapshot.values(),item=>Math.min(64,Number(item.page)||1)));
  const cards=[],seen=new Set(),end=number*size;
  let finished=false,timer,pageRevision;
  const current=()=>requested===ensure() && version===generation && (pageRevision===undefined || pageRevision===revision);
  function finish(result,error){
   if(finished)return;
   finished=true;clearTimeout(timer);
   if(!current()){
    if(!filteredPage(number,size,include,ok,fail,kind))fail({stale:true});
   }else if(result)ok(result);
   else fail(error);
  }
  function read(result,index){
   if(finished)return;
   if(!current())return finish();
   for(const card of result.results){
    const key=cardKey(card);
    if(include(card) && !seen.has(key)){seen.add(key);cards.push(card);}
   }
   // Filter before slicing. The extra match tells the native grid whether
   // it can load another page without exposing gaps in the server pages.
   if(cards.length>end && index>=through || index>=(Number(result.total_pages)||1)){
    return finish({results:order(cards,snapshot).slice(end-size,end),page:number,total_pages:Math.max(1,Math.ceil(cards.length/size))});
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
  return enabled() && params && params.type==='history'?order(normalize(records)):records;
 };
 L.Account?.listener?.follow?.('profile_select',()=>{ensure();notify();});
 // The native bookmark queue owns deletion. Retire our copy immediately
 // and discard any in-flight response from before the local removal.
 favorite?.listener?.follow?.('remove',event=>{
  if(!enabled() || event.where!=='history' || !event.card?.id || event.method && event.method!=='id')return;
  ensure();
  const key=cardKey(event.card);
  if(key.includes(':tv:'))boost(event.card,false);
  const omit=result=>{
   if(!result)return result;
   const results=result.results.filter(row=>cardKey(row)!==key);
   if(results.length===result.results.length)return result;
   return {...result,results,...(Number.isFinite(result.total)?{total:Math.max(0,result.total-1)}:{})};
  };
  grouped=null;generation++;revision++;busy=false;requests.clear();
  byCard=null;
  cloud=omit(cloud);
  for(const entry of pages.values())entry.result=omit(entry.result);
  finish();notify();
 });
 const api={
  cards(){ensure();return cloud?order(cloud.results):favorite?.get?.({type:'history'}) || [];},
  boost,voices:voicePreferences(L,ensure),
  alertChoice(card){preferences();return choices.get(alertId(card)) || 0;},
  muted(card){return api.alertChoice(card)>0;},
  dismissed(card,s,e){preferences();return choices.has(alertId(card)+':'+s+':'+e);},
  dismiss(card,rows){
   preferences();
   const id=alertId(card);
   for(const [s,e] of rows)choices.set(id+':'+s+':'+e,Date.now());
   savePreferences();
   L.Listener?.send?.('state:changed',{target:'favorite',reason:'release-alert',card});
   api.syncChoices?.();
  },
  mute(card,value){
   preferences();
   const id=alertId(card);
   choices.set(id,(value?1:-1)*Math.max(Date.now(),Math.abs(choices.get(id)||0)+1));
   boosts.delete(id);savePreferences();
   L.Listener?.send?.('state:changed',{target:'favorite',reason:'release-alert',card});
   api.syncChoices?.();
  },
  // Signed timestamps retain explicit opt-ins as well as opt-outs.
  mergeChoices(rows){
   preferences();
   const remote=new Map(validChoices(rows));
   let changed=false;
   for(const [id,value] of remote){
    if(Math.abs(value)<=Math.abs(choices.get(id)||0))continue;
    choices.set(id,value);boosts.delete(id);changed=true;
   }
   if(changed){
    savePreferences();
    L.Listener?.send?.('state:changed',{target:'favorite',reason:'release-alert'});
   }
   for(const [id,value] of choices)if(remote.get(id)!==value)return Array.from(choices);
   return null;
  },
  entry(card){
   ensure();
   if(!scope || !nativeHistory())return card?.watch_history || null;
   return card?.id?loadedCards().get(cardKey(card)) || null:null;
  },
  contains(card){
   ensure();
   if(!card?.id)return false;
   const key=cardKey(card);
   const matches=row=>!!row?.id && cardKey(row)===key;
   if(loadedCards().has(key))return true;
   if(scope && nativeHistory())return false;
   if(card.watch_history)return true;
   return !!get?.call(favorite,{type:'history'})?.some(matches);
  },
  status(){ensure();return {lastSuccess,failed,busy,cloud:!!scope && !!nativeHistory()};},
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  refresh,page,ready,filteredPage,profile:ensure
 };
 instances.set(L,api);return api;
}
