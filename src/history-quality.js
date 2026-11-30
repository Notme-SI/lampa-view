import {readCache,writeCache} from './transient-cache.js';
import {qualityLabel} from './online-quality.js';

export function historyQualityKey(card,tv){
 const source=card.source,id=source==='minimal_shiki'?card.shikimori_id ?? card.id:card.id,release=card.minimal_anime_release?.mal;
 if(card.minimal_history_source_unverified || typeof source!=='string' || !/^[a-z0-9_-]+$/.test(source) ||
    ['minimal_continue','minimal_search'].includes(source) || !/^[1-9]\d*$/.test(String(id)) ||
    card.media_type && !['tv','movie'].includes(card.media_type))return '';
 if(card.minimal_anime_release && !/^[1-9]\d*$/.test(String(release)))return '';
 return `${source}:${tv?'tv':'movie'}:${id}${release?':mal:'+release:''}`;
}

export default function historyQuality(L,changed){
 const storage='minimal_history_quality_v1',cache=new Map();let timer;
 const fresh=entry=>entry && Number.isFinite(entry.time) && entry.time<=Date.now() &&
  Date.now()-entry.time<(entry.q || entry.conflict?21600000:120000);
 const saved=readCache(L,storage,[]);
 if(Array.isArray(saved))for(const [key,entry] of saved.slice(-400).filter(Array.isArray)){
  if(typeof key==='string' && fresh(entry) && typeof entry.q==='string' && qualityLabel(entry.q)===entry.q)cache.set(key,entry);
 }
 const get=key=>{const entry=cache.get(key);return fresh(entry)?entry:null;};
 function set(key,q){
  if(!key)return;
  const old=get(key);
  if(old && (old.conflict || old.q===q || old.q && !q))return;
  const entry=old?.q?{q:'',time:Date.now(),conflict:true}:{q,time:Date.now()};
  cache.delete(key);cache.set(key,entry);
  if(cache.size>400)cache.delete(cache.keys().next().value);
  clearTimeout(timer);timer=setTimeout(()=>writeCache(L,storage,Array.from(cache)),250);
  if(q)changed(key);
 }
 return {get,set,clear(){clearTimeout(timer);cache.clear();writeCache(L,storage,[]);}};
}
