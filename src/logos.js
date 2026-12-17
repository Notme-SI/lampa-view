import {isAnime} from './metadata.js';
import tmdbGet from './tmdb.js';
import cardInfo from './card-info.js';
import {watchKind} from './watch-kind.cjs';
export function chooseLogo(images,language){
 // This uploaded Odyssey logo has a damaged alpha edge and a white fringe.
 const damaged='/5ekYPqAipzW5uO6t6wtlBxrZbhw.png';
 const choices=(images || []).filter(image=>image && image.file_path!==damaged && /^\/[^\s]+\.(png|webp|svg)$/i.test(image.file_path || ''));
 const priority=lang=>String(lang || '').toLowerCase().split(/[-_]/)[0]===language?0:lang==='en'?1:!lang?2:3;
 const quality=image=>Number(image.vote_count)>0?Number(image.vote_average)||0:-1;
 choices.sort((a,b)=>priority(a.iso_639_1)-priority(b.iso_639_1) || Number(/\.svg$/i.test(b.file_path))-Number(/\.svg$/i.test(a.file_path)) || Number((b.width || 0)>=600)-Number((a.width || 0)>=600) || quality(b)-quality(a) || (b.vote_count || 0)-(a.vote_count || 0) || (b.width || 0)-(a.width || 0));
 return choices[0] || null;
}
export function localizedAnimeTitle(card,language){
 return language==='ru' && /[а-яё]/i.test(card.title || card.name || '') && isAnime(card);
}
export function pickLogo(images,language){const logo=chooseLogo(images,language);return logo && logo.file_path || '';}
const normal=s=>String(s || '').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]/g,'');
export function pickStudio(data,kind){
 const candidates=[...(kind==='tv'?(data.networks || []).map(company=>({...company,kind:'network'})):[]),...(data.production_companies || []).map(company=>({...company,kind:'company'}))];
 const studio=candidates.find(company=>company && /^\/[^\s]+\.(png|webp|svg)$/i.test(company.logo_path || ''));
 if(!studio){
  const company=candidates.find(row=>row.kind==='company' && !row.logo_path && /^[1-9]\d*$/.test(row.id) && typeof row.name==='string' && row.name.trim());
  return company?{id:company.id,name:company.name,kind:'company',path:'',fallback:true}:null;
 }
 return studio?{path:studio.logo_path,name:studio.name || '',id:studio.id,kind:studio.kind}:null;
}
export function matchCatalogue(card,results){
 const date=String(card.first_air_date || card.release_date || ''),year=date.slice(0,4),names=[card.title,card.original_title,card.name,card.original_name].map(normal).filter(Boolean),all=results || [];
 const images=all.filter(c=>(card.poster_path && c.poster_path===card.poster_path)||(card.backdrop_path && c.backdrop_path===card.backdrop_path));
 if(images.length)return images.length===1?images[0].id:null;
 const titled=all.filter(c=>[c.title,c.original_title,c.name,c.original_name].some(n=>names.includes(normal(n))));
 const dated=/^\d{4}-\d{2}-\d{2}$/.test(date)?titled.filter(c=>(c.first_air_date || c.release_date)===date):[];
 if(dated.length)return dated.length===1?dated[0].id:null;
 const matched=titled.filter(c=>!year || String(c.first_air_date || c.release_date || '').slice(0,4)===year);
 return matched.length===1?matched[0].id:null;
}
export default function logoLoader(L){
 const cache=new Map(),queue=[];let running=0;
 function drain(){while(running<2 && queue.length){running++;queue.shift()(()=>{running--;drain();});}}
 return function load(card,callback){
  const kind=watchKind(card),source=card.source || 'tmdb';
  const id=source==='tmdb'?card.id:card.tmdb_id;
  if(!L.TMDB || (!id && source!=='cub'))return callback('',null,null);
  const language=String(L.Storage.get('language','ru') || 'ru').slice(0,2),key=source+':'+kind+':'+(id || card.id)+':'+language;
  if(cache.has(key)){const value=cache.get(key);if(value.callbacks)value.callbacks.push(callback);else callback(value.path,value.studio,value.language,value.runtime);return;}
  const pending={callbacks:[callback]};cache.set(key,pending);
  queue.push(done=>{
   function finish(json,expected){
    const matched=json && Number(json.id)===Number(expected);
    if(matched)cardInfo(L).remember({...card,...json,id:card.id,source:card.source || 'tmdb',media_type:kind});
    const selected=chooseLogo(json && (json.images && json.images.logos || json.logos),language);
    const path=selected?.file_path || '',studio=json?pickStudio(json,kind):null,logoLanguage=selected?.iso_639_1 || null;
    const runtime=matched && kind==='movie'?Number(json.runtime) || 0:0;
    if(json)cache.set(key,{path,studio,language:logoLanguage,runtime});else cache.delete(key);
    pending.callbacks.forEach(fn=>fn(path,studio,logoLanguage,runtime));
    if(cache.size>64)for(const [old,value] of cache){if(!value.callbacks){cache.delete(old);break;}}
    done();
   }
   function images(tmdbId){if(!tmdbId || !/^\d+$/.test(String(tmdbId)))return finish(null);tmdbGet(L,kind+'/'+tmdbId+'?append_to_response=images&include_image_language='+encodeURIComponent(language+',en,null'),{langs:language},json=>{
    if(json?.id && Number(json.id)!==Number(tmdbId))return finish(null);
    if(!localizedAnimeTitle(card,language))return finish(json,tmdbId);
    const logos=[...(json?.images?.logos || json?.logos || []),...(Number(id)===Number(tmdbId)?card.images?.logos || []:[])];
    const complete=extra=>finish({...json,images:{...json?.images,logos:[...logos,...extra]}},tmdbId);
    if(/^ru(?:[-_]|$)/i.test(chooseLogo(logos,language)?.iso_639_1 || ''))return complete([]);
    // A translated detail payload can omit images present in the full gallery.
    tmdbGet(L,kind+'/'+tmdbId+'/images?include_image_language=ru',{langs:'ru'},gallery=>
     complete(Number(gallery?.id)===Number(tmdbId) && Array.isArray(gallery?.logos)?gallery.logos:[]),()=>complete([]),{life:60*24});
   },()=>finish(null),{life:60*24});}
   if(id)return images(id);
   const query=card.original_title || card.original_name || card.title || card.name;
   if(!query)return finish(null);
   tmdbGet(L,'search/'+kind+'?query='+encodeURIComponent(query),{langs:language},json=>images(matchCatalogue(card,json.results)),()=>finish(null));
  });drain();
 };
}
