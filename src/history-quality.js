import {readCache,writeCache} from './transient-cache.js';
import {qualityLabel} from './online-quality.js';

export function historyQualityKey(card,tv){
 const source=card.source,id=source==='minimal_shiki'?card.shikimori_id ?? card.id:card.id,release=card.minimal_anime_release?.mal;
 if(card.minimal_history_source_unverified || typeof source!=='string' || !/^[a-z0-9_-]+$/.test(source) ||
    ['minimal_continue','minimal_search'].includes(source) || !/^[1-9]\d*$/.test(String(id)) ||
    card.media_type && !['tv','movie'].includes(card.media_type))return '';
 if(card.minimal_anime_release && !/^[1-9]\d*$/.test(String(release)))return '';
 // CUB and TMDB use the same title IDs. The source of a saved card depends
 // on whether the viewer arrived from CUB's catalogue or TMDB search.
 return `${source==='cub'?'tmdb':source}:${tv?'tv':'movie'}:${id}${release?':mal:'+release:''}`;
}

export function cubHistoryQuality(L,card,tv,done){
 const cub=L.Api?.sources?.cub,key=L.TMDB?.key?.();
 if(!['cub','tmdb'].includes(card.source) || card.minimal_anime_release || typeof cub?.list!=='function' || !key)return done('');
 const type=tv?'tv':'movie',locale=L.Storage.field?.('tmdb_lang') || L.Storage.get('tmdb_lang','ru');
 const images=[String(locale).split(/[-_]/)[0],'en','null'].filter((value,index,list)=>list.indexOf(value)===index);
 const fields='content_ratings,release_dates,external_ids,keywords,alternative_titles,images';
 const query=`api_key=${encodeURIComponent(key)}&append_to_response=${fields}&include_image_language=${images.join(',')}&language=${encodeURIComponent(locale)}`;
 let settled=false;
 function finish(q){if(!settled){settled=true;clearTimeout(timer);done(q);}}
 const timer=setTimeout(()=>finish(''),5000);
 // CUB supplies release_quality on its native detail query even when a
 // plain request to the same title does not contain that field.
 try{cub.list({url:`3/${type}/${card.id}?${query}`},result=>{
  const match=result && !result.status_code && String(result.id)===String(card.id) && (!result.media_type || result.media_type===type);
  finish(match?(qualityLabel(result.release_quality) || qualityLabel(result.quality)):'');
 },()=>finish(''));}catch(error){finish('');}
 return settled?null:()=>{settled=true;clearTimeout(timer);};
}

export default function historyQuality(L,changed){
 const storage='minimal_history_quality_v1',cache=new Map();let timer;
 const fresh=entry=>entry && Number.isFinite(entry.time) && entry.time<=Date.now() &&
  Date.now()-entry.time<(entry.q || entry.conflict?21600000:120000);
 const saved=readCache(L,storage,[]);
 if(Array.isArray(saved))for(const [key,entry] of saved.slice(-400).filter(Array.isArray)){
  if(typeof key!=='string' || !fresh(entry) || typeof entry.q!=='string' || qualityLabel(entry.q)!==entry.q || !entry.q && !entry.conflict)continue;
  const canonical=key.replace(/^cub:/,'tmdb:'),previous=cache.get(canonical);
  if(!previous)cache.set(canonical,entry);
  else if(entry.conflict || previous.q!==entry.q)cache.set(canonical,{q:'',time:Math.max(previous.time,entry.time),conflict:true});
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
