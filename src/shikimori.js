import {locale} from './i18n.js';
import snapshot from './shikimori-feeds.json';
import shikimoriMatch from './shikimori-match.js';
import shikiSeason from './shiki-season.js';
import cataloguePages from './catalogue-pages.js';
import tmdbGet,{catalogueCards} from './tmdb.js';
import {animeTarget} from './anime-index.js';
const BASE='https://shikimori.io';
export const SHIKI_ALL='minimal:shikimori:all';
export function shikiCard(a,base=BASE){
 const title=locale()==='ru'?(a.russian || a.name):(a.name || a.russian);
 const tv=a.kind!=='movie',date=a.aired_on || '',img=a.image && (a.image.original || a.image.preview) || '';
 const url=value=>value?(value.startsWith('http')?value:base+value):'';
 const posterSources={high:url(img),medium:url(img || a.image && a.image.preview)};
 return {id:a.id,shikimori_id:a.id,episodes:Number(a.episodes)||0,episodes_aired:Number(a.episodes_aired)||0,status:a.status || '',title,original_title:a.name,...(tv?{name:title,original_name:a.name,first_air_date:date,minimal_anime_kind:a.kind}:{release_date:date}),media_type:tv?'tv':'movie',source:'minimal_shiki',img:url(img),minimalPosterSources:posterSources,vote_average:Number(a.score) || 0};
}
export default function shikimori(L){
 // Only resolve exact, unambiguous ID links. A sequel and an unrelated
 // title can have the same localized name. Never use titles as join keys.
 const titles=new Map(),waiting=new Map(),lookups=[];
 let active=0;
 function drain(){
  while(active<4 && lookups.length){
   const {key,type,id}=lookups.shift();active++;
   let settled=false;
   const finish=data=>{
    if(settled)return;
    settled=true;active--;
    const listeners=waiting.get(key);waiting.delete(key);
    let card;
    if(Number(data?.id)===id && (type==='tv'?data.name:data.title)){
     const {name,title,original_name,original_title,poster_path,backdrop_path,overview,vote_average,vote_count,first_air_date,release_date,original_language,origin_country,genres,number_of_seasons,number_of_episodes,seasons,last_episode_to_air,next_episode_to_air}=data;
     card={id,source:'tmdb',media_type:type,minimal_anime:true,minimal_catalogue_origin:'shikimori',name,title,original_name,original_title,poster_path,backdrop_path,overview,vote_average,vote_count,first_air_date,release_date,original_language,origin_country,genre_ids:genres?.map(g=>g.id),number_of_seasons,number_of_episodes,seasons:seasons?.map(({season_number,episode_count,air_date})=>({season_number,episode_count,air_date})),last_episode_to_air,next_episode_to_air};
     titles.set(key,{at:Date.now(),card});
     if(titles.size>240)titles.delete(titles.keys().next().value);
    }
    listeners.forEach(fn=>fn(card));drain();
   };
   tmdbGet(L,type+'/'+id,{},finish,()=>finish(null),{life:60});
  }
 }
 function resolve(rows,done){
  const targets=new Map();
  for(const a of rows){
   const target=animeTarget({mal_id:a.id,media_type:a.kind==='movie'?'movie':'tv'});
   if(!target)continue;
   const identity=locale()+'|'+target.type+':'+target.id;
   if(!targets.has(identity))targets.set(identity,target);
  }
  if(!targets.size)return done([]);
  const results=[];let left=targets.size;
  Array.from(targets).forEach(([key,target],index)=>{
   const finish=card=>{results[index]=card;if(!--left)done(results.filter(Boolean));};
   const hit=titles.get(key);
   if(hit && Date.now()-hit.at<900000)return finish(hit.card);
   if(waiting.has(key))return waiting.get(key).push(finish);
   waiting.set(key,[finish]);lookups.push({key,...target});
  });
  drain();
 }
 const cache=new Map(),pending=new Map(),queue=[];let timer=null,running=0,lastStart=0;
 const hosts=[BASE,'https://shikimori.one'];let preferred=0,unavailableUntil=0,retryVersion=0,successVersion=0;
 function api(path,ok,fail,postData,valid=Array.isArray){
  if(!postData && Date.now()<unavailableUntil)return fail();
  const first=preferred,revision=retryVersion,successAtStart=successVersion;let attempt=0;
  function send(){
   const index=(first+attempt)%hosts.length,request=new L.Reguest();request.timeout(7000);let settled=false;
   function error(){
    if(settled)return;settled=true;attempt++;
    if(attempt<hosts.length && revision===retryVersion)return send();
    if(!postData && revision===retryVersion && successAtStart===successVersion)unavailableUntil=Date.now()+30000;
    fail();
   }
   const accept=json=>{
    if(settled)return;if(!valid(json))return error();settled=true;
    if(revision===retryVersion){preferred=index;unavailableUntil=0;successVersion++;}
    ok(json,hosts[index]);
   };
   // Some host builds rewrite external API requests. Retry this public
   // endpoint as a simple HTTPS GET without host headers or credentials.
   function fallback(){
    if(settled)return;
    if(postData || index!==0 || !path.startsWith('/api/animes?') || typeof window==='undefined' || !window.fetch || !window.AbortController)return error();
    const controller=new window.AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    window.fetch(BASE+path,{credentials:'omit',signal:controller.signal}).then(response=>response.ok?response.json():null).then(accept,error).finally(()=>clearTimeout(timer));
   }
   request.silent(hosts[index]+path,accept,fallback,postData);
  }
  send();
 }
 function deliver(json,ok){
  ok({...json,results:json.results.map(card=>({...card}))});
 }
 function reserve(job){
  // Verified API order, never synthesized from a different catalogue.
  const ids=snapshot.feeds[job.query],offset=(job.page-1)*24;
  if(!Array.isArray(ids) || offset>=ids.length || Date.now()>Date.parse(snapshot.date)+30*86400000)return;
  return {rows:ids.slice(offset,offset+24).map(([id,movie])=>({id,kind:movie?'movie':'tv'})),last:Math.ceil(ids.length/24)};
 }
 function pump(){
  if(timer!==null || !queue.length || running>=2)return;
  const wait=350-(Date.now()-lastStart);if(wait>0){timer=setTimeout(()=>{timer=null;pump();},wait);return;}
  const job=queue.shift();lastStart=Date.now();running++;let settled=false;
  function finish(json){if(settled)return;settled=true;running--;pending.delete(job.key);if(json){cache.set(job.key,{time:Date.now(),json});if(cache.size>40)cache.delete(cache.keys().next().value);}job.listeners.forEach(([ok,fail,params])=>json?deliver(json,ok,params):fail());pump();}
  let started=false;
  const backup=reserve(job);
  function fallback(){
   if(started)return;
   started=true;
   if(!backup)return finish(null);
   resolve(backup.rows,results=>finish(results.length?{results,page:job.page,total_pages:backup.last}:null));
  }
  const deadline=backup?setTimeout(fallback,2400):null;
  api('/api/animes?limit=24&page='+job.page+'&'+job.query,json=>{
   if(started)return;
   started=true;clearTimeout(deadline);
   resolve(json,results=>finish(results.length || !json.length?{results,page:job.page,total_pages:json.length===24?job.page+1:job.page}:null));
  },()=>{clearTimeout(deadline);fallback();});pump();
 }
 function rawList(params,ok,fail){
  // Keep All independently configurable but share unfiltered popularity pages.
  const query=params.url===SHIKI_ALL?'order=popularity':String(params.url || 'order=popularity').replace(/^\?/,''),page=Math.max(1,Number(params.page)||1),key=locale()+'|'+query+'|'+page,cached=cache.get(key);
  if(cached && Date.now()-cached.time<900000)return deliver(cached.json,ok,params);
  cache.delete(key);const listener=[ok,fail || (()=>{}),params];if(pending.has(key)){pending.get(key).listeners.push(listener);return;}
  const job={key,query,page,params,listeners:[listener]};pending.set(key,job);queue.push(job);pump();
 }
 const list=cataloguePages(rawList,cards=>catalogueCards(cards),locale,24,false);
 const full=shikimoriMatch(L,(id,ok,fail)=>/^\d+$/.test(id)?api('/api/animes/'+id,ok,fail,null,json=>!!(json && Number(json.id)===Number(id))):fail());
 function retry(){cache.clear();list.clear();retryVersion++;unavailableUntil=0;preferred=0;}
 function genres(ok,fail){api('/api/genres',ok,fail);}
 function posters(ids,ok,fail){
  const clean=Array.from(new Set(ids.map(String).filter(id=>/^\d+$/.test(id)))).slice(0,12);if(!clean.length)return ok([]);
  const query='{ animes(ids: "'+clean.join(',')+'", limit: 12) { id poster { originalUrl mainUrl previewUrl } } }';
  api('/api/graphql',json=>ok(json.data.animes),fail,{query},json=>!!(json && json.data && Array.isArray(json.data.animes)));
 }
 const metadataCache=new Map(),metadataPending=new Map();
 const metadata=(id,ok,fail=()=>{})=>{
  id=String(id);if(!/^\d+$/.test(id))return fail();const hit=metadataCache.get(id);
  if(hit && Date.now()-hit.at<900000)return ok({...hit.json});
  if(metadataPending.has(id)){metadataPending.get(id).push([ok,fail]);return;}
  metadataPending.set(id,[[ok,fail]]);
  const finish=json=>{const listeners=metadataPending.get(id) || [];metadataPending.delete(id);if(json){metadataCache.set(id,{at:Date.now(),json});if(metadataCache.size>80)metadataCache.delete(metadataCache.keys().next().value);}for(const [success,error] of listeners)if(json)success({...json});else error();};
  api('/api/animes/'+id,finish,()=>finish(null),null,json=>!!(json && Number(json.id)===Number(id)));
 };
 const relationQueue=[];let relationBusy=false,relationLast=0;
 function relationPump(){
  if(relationBusy || !relationQueue.length)return;relationBusy=true;
  setTimeout(()=>{const [id,ok,fail]=relationQueue.shift();relationLast=Date.now();const done=(callback,value)=>{relationBusy=false;callback(value);relationPump();};api('/api/animes/'+id+'/related',rows=>done(ok,rows),()=>done(fail));},Math.max(0,350-(Date.now()-relationLast)));
 }
 const resolveSeason=shikiSeason((id,ok,fail)=>{if(relationQueue.length>=16)return fail();relationQueue.push([id,ok,fail]);relationPump();});
 const release=(id,ok,fail)=>metadata(id,json=>resolveSeason(json,season=>ok({...json,minimal_release_season:season})),fail);
 const franchiseCache=new Map(),franchisePending=new Map(),franchiseQueue=[];let franchiseBusy=false,franchiseLast=0,franchiseRevision=0;
 function franchisePump(){
  if(franchiseBusy || !franchiseQueue.length)return;franchiseBusy=true;const job=franchiseQueue.shift();
  setTimeout(()=>{if(job.revision!==franchiseRevision)return;franchiseLast=Date.now();const finish=value=>{if(job.revision!==franchiseRevision)return;franchiseBusy=false;job.done(value);franchisePump();};api(job.path,finish,()=>finish(null),null,job.valid);},Math.max(0,350-(Date.now()-franchiseLast)));
 }
 function franchiseRequest(path,valid,done){if(franchiseQueue.length>=16)return done(null);franchiseQueue.push({path,valid,done,revision:franchiseRevision});franchisePump();}
 function franchise(id,ok,fail=()=>{}){
  id=String(id);if(!/^[1-9]\d{0,8}$/.test(id))return fail();const hit=franchiseCache.get(id);if(hit && Date.now()-hit.at<900000)return ok(hit.value);
  if(franchisePending.has(id)){franchisePending.get(id).push([ok,fail]);return;}franchisePending.set(id,[[ok,fail]]);const revision=franchiseRevision;
  const finish=value=>{if(revision!==franchiseRevision)return;const callbacks=franchisePending.get(id)||[];franchisePending.delete(id);if(value){franchiseCache.set(id,{at:Date.now(),value});while(franchiseCache.size>24)franchiseCache.delete(franchiseCache.keys().next().value);}callbacks.forEach(([success,error])=>value?success(value):error());};
  franchiseRequest('/api/animes/'+id+'/franchise',json=>!!(json && Number(json.current_id)===Number(id) && Array.isArray(json.nodes) && Array.isArray(json.links) && json.nodes.length<=240),graph=>{
   if(!graph)return finish(null);const ids=[...new Set(graph.nodes.map(n=>Number(n.id)).filter(n=>Number.isSafeInteger(n) && n>0))],metadata=[];let cursor=0;
   function next(){if(revision!==franchiseRevision)return;if(cursor>=ids.length)return finish({graph,metadata});const batch=ids.slice(cursor,cursor+50);cursor+=batch.length;
    franchiseRequest('/api/animes?ids='+batch.join(',')+'&limit=50',Array.isArray,rows=>{if(!rows)return finish(null);metadata.push(...rows.filter(n=>batch.includes(Number(n.id))));next();});
   }next();
  });
 }
 function clear(){list.clear();titles.clear();cache.clear();franchiseRevision++;franchiseBusy=false;franchiseLast=0;franchiseCache.clear();franchiseQueue.splice(0);const waiters=[...franchisePending.values()];franchisePending.clear();waiters.forEach(rows=>rows.forEach(([,fail])=>fail()));}
 L.Api.sources.minimal_shiki={list,full,genres,posters,metadata,release,franchise,retry,clear};
 return {list,genres,posters,metadata,franchise,retry,clear};
}
