import {readCache,writeCache} from './transient-cache.js';
import {cardReleaseQuality,qualityLabel,releaseTypeLabel} from './online-quality.js';

export function historyQualityKey(card,tv){
 const source=card.source,id=source==='minimal_shiki'?card.shikimori_id ?? card.id:source==='trakt'?card.tmdb_id:card.id,release=card.minimal_anime_release?.mal;
 if(card.minimal_history_source_unverified || typeof source!=='string' || !/^[a-z0-9_-]+$/.test(source) ||
    ['minimal_continue','minimal_search'].includes(source) || !/^[1-9]\d*$/.test(String(id)) ||
    card.media_type && !['tv','movie'].includes(card.media_type))return '';
 if(card.minimal_anime_release && !/^[1-9]\d*$/.test(String(release)))return '';
 // CUB and TMDB use the same title IDs. The source of a saved card depends
 // on whether the viewer arrived from CUB's catalogue or TMDB search.
 return `${source==='cub' || source==='trakt'?'tmdb':source}:${tv?'tv':'movie'}:${id}${release?':mal:'+release:''}`;
}

export function cubHistoryQuality(L,card,tv,done){
 const cub=L.Api?.sources?.cub,key=L.TMDB?.key?.();
 const identity=/^tmdb:(tv|movie):([1-9]\d*)$/.exec(historyQualityKey(card,tv));
 if(!identity || typeof cub?.list!=='function' || !key)return done('');
 const [,type,id]=identity,locale=L.Storage.field?.('tmdb_lang') || L.Storage.get('tmdb_lang','ru');
 const images=[String(locale).split(/[-_]/)[0],'en','null'].filter((value,index,list)=>list.indexOf(value)===index);
 const fields='content_ratings,release_dates,external_ids,keywords,alternative_titles,images';
 const query=`api_key=${encodeURIComponent(key)}&append_to_response=${fields}&include_image_language=${images.join(',')}&language=${encodeURIComponent(locale)}`;
 let settled=false;
 function finish(q){if(!settled){settled=true;clearTimeout(timer);done(q);}}
 const timer=setTimeout(()=>finish(''),5000);
 // CUB supplies release_quality on its native detail query even when a
 // plain request to the same title does not contain that field.
 try{cub.list({url:`3/${type}/${id}?${query}`},result=>{
  const match=result && !result.status_code && String(result.id)===id && (!result.media_type || result.media_type===type);
  finish(match?cardReleaseQuality(result):'');
 },()=>finish(''));}catch(error){finish('');}
 return settled?null:()=>{settled=true;clearTimeout(timer);};
}

export default function historyQuality(L,changed){
 const storage='minimal_history_quality_v1',cache=new Map();let timer;
 const pending=new Map(),queue=[],running=new Set();
 let feedUntil=0,cancelFeed;
 const fresh=entry=>entry && Number.isFinite(entry.time) && entry.time<=Date.now() &&
  Date.now()-entry.time<(entry.q || entry.conflict?21600000:120000);
 const saved=readCache(L,storage,[]);
 if(Array.isArray(saved))for(const [key,entry] of saved.slice(-400).filter(Array.isArray)){
  if(typeof key!=='string' || !fresh(entry) || typeof entry.q!=='string' || qualityLabel(entry.q)!==entry.q || !entry.q && !entry.conflict)continue;
  const canonical=key.replace(/^cub:/,'tmdb:'),previous=cache.get(canonical);
  if(!previous)cache.set(canonical,entry);
  else if(entry.exact && !previous.exact)cache.set(canonical,entry);
  else if(Boolean(entry.exact)===Boolean(previous.exact) && (entry.conflict || previous.q!==entry.q)){
   cache.set(canonical,{q:'',time:Math.max(previous.time,entry.time),conflict:true,exact:Boolean(entry.exact)});
  }
 }
 const get=key=>{const entry=cache.get(key);return fresh(entry)?entry:null;};
 const getExact=key=>{const entry=get(key);return entry?.exact?entry:null;};
 function set(key,q,exact=false){
  if(!key)return;
  const old=get(key);
  if(old && (old.exact && !exact && (old.q || old.conflict) || !q && old.q))return;
  const comparable=old && Boolean(old.exact)===exact;
  if(comparable && (old.conflict || old.q===q))return;
  const compatible=exact && comparable && old.q &&
   ([old.q,q].some(value=>['WEB-DL','WEBRip','BDRip'].includes(value)) && [old.q,q].some(value=>!releaseTypeLabel(value)));
  if(compatible)q=releaseTypeLabel(q)?old.q:q;
  if(q===old?.q && comparable)return;
  const entry=comparable && old.q && !compatible?{q:'',time:Date.now(),conflict:true,exact}:{q,time:Date.now(),exact};
  cache.delete(key);cache.set(key,entry);
  if(cache.size>400)cache.delete(cache.keys().next().value);
  clearTimeout(timer);timer=setTimeout(()=>writeCache(L,storage,Array.from(cache)),250);
  if(q)changed(key);
 }
 function pump(){
  if(cancelFeed)return;
  while(running.size<2 && queue.length){
   const job=queue.shift();
   if(!job.callbacks.some(({active})=>active())){pending.delete(job.key);continue;}
   const selected=getExact(job.key);
   if(selected){pending.delete(job.key);for(const {done,active} of job.callbacks)if(active())done(selected.q);continue;}
   running.add(job);
   job.cancel=cubHistoryQuality(L,job.card,job.tv,q=>{
    running.delete(job);pending.delete(job.key);set(job.key,q,true);
    for(const {done,active} of job.callbacks)if(active())done(getExact(job.key)?.q || '');
    pump();
   });
  }
 }
 function primeFeed(){
  const cub=L.Api.sources.cub;
  if(cancelFeed || feedUntil>Date.now() || typeof cub.main!=='function' || !['cub','tmdb','trakt'].includes(L.Storage.get('source')))return;
  function finish(data){
   if(cancelFeed!==cancel)return;
   cancel();cancelFeed=null;
   feedUntil=Date.now()+(Array.isArray(data?.results)?30*60*1000:120000);
   for(const row of Array.isArray(data?.results)?data.results.slice(0,100):[]){
    const type=row?.media_type || (row?.first_air_date && !row.release_date?'tv':row?.release_date && !row.first_air_date?'movie':'');
    const q=cardReleaseQuality(row);
    if(q && ['movie','tv'].includes(type))set(historyQualityKey({...row,source:'cub',media_type:type},type==='tv'),q,true);
   }
   pump();
  }
  const timeout=setTimeout(()=>finish(null),1700);
  const cancel=()=>clearTimeout(timeout);
  cancelFeed=cancel;
  try{cub.list({url:'?sort=now_playing',page:1},finish,()=>finish(null));}catch(error){finish(null);}
 }
 function resolve(card,tv,done,active=()=>true){
  const key=historyQualityKey(card,tv);
  if(!/^tmdb:(tv|movie):[1-9]\d*$/.test(key) || !L.Api?.sources?.cub?.list || !L.TMDB?.key?.())return done('');
  const saved=getExact(key);
  if(saved)return done(saved.q);
  if(pending.has(key)){pending.get(key).callbacks.push({done,active});return;}
  if(queue.length>=40)return done('');
  const job={key,card,tv,callbacks:[{done,active}]};
  pending.set(key,job);queue.push(job);primeFeed();pump();
 }
 return {get,getExact,set,resolve,clear(){clearTimeout(timer);cancelFeed?.();cancelFeed=null;feedUntil=0;queue.length=0;pending.clear();for(const job of running)job.cancel?.();running.clear();cache.clear();writeCache(L,storage,[]);}};
}
