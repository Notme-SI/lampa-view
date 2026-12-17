import {animeBroadcastRanges,broadcastEpisode} from './anime-index.js';
import {WATCHED_PERCENT} from './watch-threshold.js';
import tmdbGet from './tmdb.js';
import cardInfo from './card-info.js';
import {linkFor} from './timeline-meta.cjs';
import {watchKind} from './watch-kind.cjs';
import timelineIndex,{MANUAL_WATCH} from './timeline-index.js';
// Selected metadata/progress fixes adapted from the user-provided community interface.
// Read the host's timeline; opening the online screen never rewrites watch history.
const number=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
const stamp=value=>typeof value==='string' && !/^\d+$/.test(value)?Date.parse(value) || 0:number(value);
// Resolve a provider's search folder only when it identifies this title.
// Ambiguous results and a different season remain a manual choice.
const titleClean=value=>String(value || '').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9\u3040-\u30ff\u3400-\u9fff]+/g,' ').trim();
const seasonWords=['первый','второй','третий','четвертый','пятый','шестой','седьмой','восьмой','девятый','десятый'];
function providerRelease(row,card){
 const title=String(row.title || row.name || row.text || ''),names=[card.name,card.title,card.original_name,card.original_title].filter(Boolean),family=new Set(names.flatMap(v=>String(v).split(/\s+[\/|]\s+/).map(titleClean)));
 const marker=title.match(/\[(?:тв|tv)(?:\s*[- ]\s*(\d+))?(?:\s*,[^\]]*)?\]/i);
 const seasonLabel=/(?:сезон|season)\s*(\d+)|(\d+)(?:st|nd|rd|th|[-–]й)?\s*(?:сезон|season)|\bs(\d+)\b/gi;
 const explicit=seasonLabel.exec(title);
 const wordLabel=/\((первый|второй|третий|четв[её]ртый|пятый|шестой|седьмой|восьмой|девятый|десятый)\s+сезон\)/gi;
 const named=wordLabel.exec(title),namedSeason=named?seasonWords.indexOf(named[1].toLowerCase().replace(/ё/g,'е'))+1:0;
 const exact=family.has(titleClean(title));
 const part=exact?0:Number((title.match(/(?:часть|part|cour)\s*(\d+)/i) || [])[1]) || 0;
 let season=Number((marker && marker[1]) || (explicit && (explicit[1] || explicit[2] || explicit[3])) || namedSeason || row.season) || 0;
 if((card.name || card.original_name) && !exact && /\b(?:ova|ona[- ]?special|movie|film|special)\b|спецвыпуск|фильм/i.test(title))return null;
 const base=title.replace(/\[(?:тв|tv)(?:\s*[- ]\s*\d+)?(?:\s*,[^\]]*)?\]/gi,' ')
  .replace(seasonLabel,' ').replace(wordLabel,' ').replace(/\[\s*\d+(?:\s*[-–]\s*\d+)?\s*(?:из\s*\d+\+?|(?:серия|эпизод)\s*[-–][^\]]+)\s*\]/gi,' ')
  .replace(/(?:часть|part|cour)\s*\d+(?=[\s.)]*(?:[\/|]|$))/gi,' ').replace(/\b(?:19|20)\d{2}\b/g,' ');
 const match=exact || base.split(/\s+[\/|]\s+/).some(value=>{
  let name=titleClean(value);if(family.has(name))return true;
  const roman=value.match(/\s+(II|III|IV|V|VI|VII|VIII|IX|X)\s*$/i);if(roman){name=titleClean(value.slice(0,roman.index));if(family.has(name)){if(!season)season=({II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9,X:10})[roman[1].toUpperCase()];return true;}}
  return [...family].some(alias=>{const tail=name.startsWith(alias+' ')?name.slice(alias.length+1):'';if(!/^[1-9]\d?$/.test(tail) || Number(tail)>60)return false;if(!season)season=Number(tail);return true;});
 });
 if(!match)return null;
 const param=String(row.url || '').match(/[?&](?:s|season)=(\d+)/);season=season || Number(param && param[1]) || 1;
 const year=Number(String(card.first_air_date || card.release_date || '').slice(0,4)),ownYear=Number(String(row.year || row.start_date || '').slice(0,4)) || (!exact && Number((title.match(/\b(?:19|20)\d{2}\b/) || [])[0]));
 if(year && ownYear && (season===1?Math.abs(year-ownYear)>1:ownYear<year))return null;
 return {season,part,explicit:!!marker || !!explicit || !!named};
}
export function folderTarget(rows,card,season=1){
 if(!card || !Array.isArray(rows) || rows.some(row=>/^(play|call)$/.test(row.method)))return '';
 // Exact title search hits identify a project before its season menu.
 const titles=rows.filter(row=>row.similar && row.method==='link' && /^(?:https?:\/\/|\/)/i.test(row.url || '') && !/[?&](?:s|season)=/i.test(row.url || '') && row.season==null && row.s==null && [card.name,card.title,card.original_name,card.original_title].filter(Boolean).some(name=>titleClean(name)===titleClean(row.title || row.name || row.text)) && providerRelease(row,card) && !/(?:сезон|season|\[(?:тв|tv))/i.test(row.title || row.name || row.text || ''));
 if(titles.length===1)return titles[0].url;
 const matches=rows.filter(row=>row.method==='link' && /^(?:https?:\/\/|\/)/i.test(row.url || '')).map(row=>({row,release:providerRelease(row,card)})).filter(v=>v.release?.season===Number(season)),strong=matches.filter(v=>v.release.explicit),choice=strong.length?strong:matches;
 return choice.length===1 && new Set(matches.map(v=>v.release.part)).size<=1?choice[0].row.url:'';
}
export function folderSeasons(rows,card){
 if(!card || !(card.name || card.original_name) || !Array.isArray(rows))return [];
 const found=new Map();
 for(const release of folderReleases(rows,card)){
  const old=found.get(release.season);if(old){if(old.url===release.url)continue;if(old.part!==release.part)return [];if(old.explicit && !release.explicit)continue;if(!old.explicit && release.explicit){found.delete(release.season);}else return [];}
  found.set(release.season,{...release,title:'Сезон '+release.season,method:'link'});
 }
 return found.size>1?[...found.values()].sort((a,b)=>a.season-b.season).map(({explicit,part,...row})=>row):[];
}
export function folderReleases(rows,card){
 if(!card || !Array.isArray(rows))return [];
 return rows.flatMap(row=>{
  if(!row.similar || row.method!=='link' || !/^(?:https?:\/\/|\/)/i.test(row.url || ''))return [];
  const release=providerRelease(row,card);
  return release?[{...release,url:row.url}]:[];
 });
}
// Preserve native voice/file responses and filter only provider search folders.
export function relevantFolders(rows,card){
 if(!card || !Array.isArray(rows) || !rows.some(row=>row.similar))return rows;
 return rows.filter(row=>!row.similar || row.method==='link' && /^(?:https?:\/\/|\/)/i.test(row.url || '') && providerRelease(row,card));
}
// Some provider replies mix dub choices and actual episodes. Coordinates
// come from the provider, never from the card's position in the returned list.
export function episodeRows(rows,voices=[]){
 const video=row=>row.method==='call' || row.method==='play';
 const coordinate=value=>value!=null && value!=='' && Number.isSafeInteger(Number(value)) && Number(value)>=0;
 const seen=new Set();
 const normalized=rows.map(row=>{
  if(!video(row))return row;
  const label=String(row.text || row.name || row.title || '').trim();
  const match=label.match(/^(?:(?:серия|эпизод|episode)\s+(\d+)|(\d+)\s+(?:серия|эпизод|episode))(?=\s|$|[:.])/i);
  const episode=coordinate(row.episode)?row.episode:coordinate(row.e)?Number(row.e):match?Number(match[1] || match[2]):undefined;
  const season=coordinate(row.season)?row.season:coordinate(row.s)?Number(row.s):undefined;
  return episode!==row.episode || season!==row.season?{...row,episode,season}:row;
 });
 const numbered=normalized.some(row=>video(row) && coordinate(row.episode));
 const controls=new Set(voices.filter(row=>row.method==='link' && row.url).map(row=>row.url));
 return normalized.flatMap(row=>{
  if(!video(row))return [row];
  // Repeated catalogue entries can share a number but contain different videos.
  // Only collapse an identical playback instruction.
  if(coordinate(row.episode)){
   const key=JSON.stringify([row.season,row.episode,row.method,row.url,row.stream,row.voice_name,row.translation,row.quality,row.qualitys]);
   if(seen.has(key))return [];
   seen.add(key);return [row];
  }
  return row.url && (!numbered || !controls.has(row.url))?[{...row,lampa_unassigned_episode:true}]:[];
 });
}
// Native season navigation is shared by every source. Digits in a studio name
// or a translation URL do not identify a season.
export function seasonNavigation(rows){
 if(!Array.isArray(rows) || rows.length<2 || rows.length>100)return null;
 const links={};for(const row of rows){
  if(row.method!=='link' || row.similar || !row.url)return null;
  const label=String(row.text || row.title || row.name || '').trim(),match=label.match(/^(?:(?:сезон|season)\s*(\d+)|(\d+)\s*(?:сезон|season))(?:\s|$)/i);
  const explicit=row.season!==undefined && row.season!==null && row.season!==''?Number(row.season):null;
  const number=explicit===null?(match?Number(match[1] || match[2]):NaN):explicit;
  if(!Number.isInteger(number) || number<0 || links[number] || !match && /[?&](?:t|translation|voice|dub)=/i.test(row.url))return null;
  links[number]=row.url;
 }return links;
}
// Filmix renders its internal playlist id -1 with the same label as season 1.
// Only compare that entry when the matching canonical route is also offered.
export function filmixSeasonAlias(rows,base){
 if(!Array.isArray(rows) || rows.length<2 || rows.some(row=>row.method!=='link' || row.similar))return null;
 try{
  const origin=new URL(base);
  if(!/^https?:$/.test(origin.protocol) || origin.username || origin.password || !/^\/lite\/filmix$/i.test(origin.pathname))return null;
  const routes=rows.map(row=>new URL(row.url,origin));
  const candidate=routes.findIndex((url,index)=>url.origin===origin.origin && url.pathname===origin.pathname &&
   !url.username && !url.password && url.searchParams.get('s')==='-1' && Number(rows[index].id)===-1);
  if(candidate<0)return null;
  const alias=routes[candidate],expected=new URL(alias);
  expected.searchParams.set('s','1');expected.searchParams.sort();
  const canonical=routes.findIndex((url,index)=>{
   url.searchParams.sort();return Number(rows[index].id)===1 && url.href===expected.href;
  });
  return canonical<0?null:{candidate,canonical,url:alias.href};
 }catch(error){return null;}
}
export function veoveoUnnumberedDefault(body,base){
 let route;
 try{route=new URL(base);}catch(error){return null;}
 if(!/^https?:$/.test(route.protocol) || route.username || route.password || !/^\/lite\/veoveo$/i.test(route.pathname))return null;
 const params=route.searchParams;
 if(params.has('s') || params.has('season') || Number(params.get('movieid'))>0 || Number(params.get('kinopoisk_id'))>0 || /^(?:tt)?[1-9]\d*$/i.test(params.get('imdb_id') || ''))return null;
 const rows=htmlRows(body),row=rows[0];
 // A title-only match may return a movie instead of the series. Only reject
 // VeoVeo's single DEFAULT movie entry with no episode or season coordinate.
 return rows.length===1 && row.method==='play' && !row.similar && row.translate==='DEFAULT' && /\(DEFAULT\)\s*$/i.test(row.title || '') && row.episode==null && row.season==null?route:null;
}
export function folderRows(body){
 let json=body;
 if(typeof body==='string'){try{json=JSON.parse(body);}catch(error){json=null;}}
 if(json && typeof json==='object')return /^(similar|season)$/.test(json.type) && Array.isArray(json.data)?json.data:[];
 if(typeof body!=='string' || !/\bvideos__season\b|\bsimilar\b/.test(body))return [];
 return htmlRows(body).filter(row=>row.method==='link');
}
export function sourceMatches(body,card,providerUrl,movieCard=false){
 if(!card)return null;
 let base;
 try{base=new URL(providerUrl,document.baseURI);}catch(error){return null;}
 if(!/^https?:$/.test(base.protocol) || base.username || base.password || !/^\/lite\/[\w-]+$/i.test(base.pathname))return null;
 const filmixMovie=movieCard && /^\/lite\/filmix$/i.test(base.pathname);
 let json=body;
 if(typeof body==='string'){try{json=JSON.parse(body);}catch(error){json=null;}}
 if(json?.rch || json?.accsdb || json?.blocked || json?.error || json?.error_details)return null;
 const similar=json?.type==='similar',seasonList=json?.type==='season';
 const html=!json && /\bvideos__season\b|\bsimilar\b/.test(body)?htmlRows(body):null;
 if(html?.some(row=>/^(play|call)$/.test(row.method)))return null;
 const folders=html?html.filter(row=>row.method==='link'):folderRows(body);
 const nativeEmpty=filmixMovie && availability(body).state==='empty';
 const aliases=new Set([card.title,card.original_title,card.name,card.original_name].flatMap(value=>String(value || '').split(/\s*[\/|]\s*/).map(titleClean)).filter(Boolean));
 const namesTitle=row=>String(row.text || row.title || row.name || '').trim().split(/\s*[\/|]\s*/).some(part=>aliases.has(titleClean(part.replace(/\s*[([–-]?\s*(?:19|20)\d{2}[)\]]?\s*$/,''))));
 const plainTitleFolder=!seasonList && folders.length===1 && namesTitle(folders[0]) && folders[0].season==null && folders[0].s==null;
 if(!similar && !(filmixMovie && (seasonList || folders.length || nativeEmpty)) && !plainTitleFolder && !folders.some(row=>row?.similar))return null;
 const rows=new Map();
 const extractYear=value=>String(value ?? '').trim().match(/^((?:18|19|20)\d{2})(?=$|[-/.]|\s)/)?.[1] || '';
 const cardYear=extractYear(card.release_date || card.first_air_date || card.year);
 base.hash='';
 const root=new URL(base.href);root.searchParams.sort();
 for(const raw of folders){
  if(raw?.method!=='link' || !filmixMovie && !similar && !plainTitleFolder && !raw.similar || typeof raw.url!=='string' || !raw.url.trim())continue;
  const title=String(raw.text || raw.title || raw.name || '').trim();
  if(!title)continue;
  let url;
  try{url=new URL(raw.url,base);}catch(error){continue;}
  if(filmixMovie && base.protocol==='https:' && url.protocol==='http:' && url.hostname===base.hostname && !url.port)url.protocol='https:';
  if(url.origin!==base.origin || url.pathname!==base.pathname || url.username || url.password)continue;
  url.hash='';
  const year=[raw.start_date,raw.year,raw.release_year,raw.release_date,raw.first_air_date].map(extractYear).find(Boolean) ||
   (title.match(/\s*(?:\(|\[|\s[-–—]\s)\s*((?:18|19|20)\d{2})\s*[)\]]?(?=\s*[\/|]|\s*$)/)?.[1] || '');
  const img=typeof raw.img==='string' && /^(?:https?:\/\/[^/]|\/(?!\/))/i.test(raw.img)?raw.img:'';
  const sameTitle=namesTitle(raw);
  const release=!movieCard && providerRelease(raw,card);
  const rawKind=String(raw.media_type || raw.mediaType || raw.kind || raw.type || '').toLowerCase();
  const kind=/^(movie|film)$/.test(rawKind)?'movie':/^(tv|series|serial|show)$/.test(rawKind)?'tv':'';
  const otherKind=!!kind && kind!==(movieCard?'movie':'tv');
  const identity=sourceIdentity(raw,card,otherKind);
  const laterSeason=release?.season>1 && (release.explicit || raw.season!=null || /[?&](?:s|season)=/i.test(url.search)) && Number(year)>=Number(cardYear);
  const otherYear=Boolean(cardYear && year && cardYear!==year && !laterSeason);
  if(identity==='conflict' || identity==='different' || identity!=='confirmed' && (otherKind || otherYear))continue;
  const detail=[raw.original_title || raw.original_name,raw.country || raw.countries,raw.quality,raw.translation || raw.translate]
   .filter(value=>typeof value==='string' && value.trim() && titleClean(value)!==titleClean(title));
  const ref=['postid','pick','uri','news','orid','link','id'].map(key=>url.searchParams.get(key)).find(value=>/^[\w-]{1,24}$/.test(value || ''));
  const route=new URL(url.href);route.searchParams.sort();
  if(route.href===root.href)continue;
  const previous=rows.get(route.href);
  const confirmed=identity==='confirmed' || !movieCard && sameTitle && Boolean(year) && year===cardYear && !/[?&](?:s|season)=/i.test(url.search);
  const entry={text:title,year,img,url:url.href,detail:[...new Set(detail)],ref,
   knownRelease:!!release,confirmed:previous?previous.confirmed && confirmed:confirmed};
  rows.set(route.href,entry);
 }
 // Movie search still requires an external ID from the result. A unique
 // series title with its exact release year can identify the project folder.
 const options=[...rows.values()],choice=options[0];
 return {rows:options,target:options.length===1 && choice.confirmed?choice.url:null};
}
function sourceIdentity(row,card,otherKind){
 const ids=[
  [row.tmdb_id,card.tmdb_id || (card.source==='tmdb'?card.id:''),/^[1-9]\d*$/],
  [row.imdb_id,card.imdb_id,/^tt[1-9]\d*$/i],
  [row.kinopoisk_id,card.kinopoisk_id,/^[1-9]\d*$/]
 ].filter(([a,b,pattern],index)=>(!otherKind || index>0) && pattern.test(String(a || '')) && pattern.test(String(b || '')));
 if(!ids.length)return 'unknown';
 const matches=ids.filter(([a,b])=>String(a).toLowerCase()===String(b).toLowerCase()).length;
 return matches===ids.length?'confirmed':matches?'conflict':'different';
}
function htmlRows(body){
 if(typeof body!=='string')return [];
 const clean=body.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,''),tags=clean.match(/<(?:div|span|a)\b[^>]*>/gi) || [],decoder=document.createElement('textarea'),rows=[];
 for(const tag of tags){
  const cls=tag.match(/\bclass\s*=\s*(["'])([\s\S]*?)\1/i),data=tag.match(/\bdata-json\s*=\s*(["'])([\s\S]*?)\1/i);
  if(!cls || !/(^|\s)videos__item(\s|$)/.test(cls[2]) || !data)continue;
  try{decoder.innerHTML=data[2].replace(/</g,'&lt;');const row=JSON.parse(decoder.value);if(row && /^(play|call)$/.test(row.method)){for(const [attribute,field] of [['s','season'],['e','episode']]){const value=tag.match(new RegExp('\\s'+attribute+'\\s*=\\s*([\"\'])([0-9]+)\\1','i'));if(value)row[field]=Number(value[2]);else if(row[field]===undefined && row[attribute]!==undefined)row[field]=Number(row[attribute]);}}if(row && typeof row.url==='string' && row.url.trim() && /^(play|call|link)$/.test(row.method))rows.push(row);}catch(error){}
 }
 return rows;
}
export function catalogueRows(body){return htmlRows(body).filter(row=>!row.similar);}
export function availability(body){
 let json=body,count=0,visited=0,searchFolders=false;
 if(typeof body==='string'){try{json=JSON.parse(body);}catch(error){json=null;}}
 if(json && typeof json==='object'){
  if(json.rch || json.accsdb || json.blocked || json.error || json.error_details)return {state:'unknown',count:0};
  function walk(value,depth){
   if(!value || typeof value!=='object' || depth>6 || ++visited>500)return;
   if(typeof value.url==='string' && value.url.trim()){if(value.similar && value.method==='link')searchFolders=true;else if(!value.similar && /^(play|call|link)$/.test(value.method))count++;}
   if(Array.isArray(value))value.forEach(row=>walk(row,depth+1));else for(const key of ['data','results','items','list','playlists'])walk(value[key],depth+1);
  }
  walk(json,0);return {state:count?'ok':searchFolders?'unknown':Array.isArray(json) || Array.isArray(json.data) || Array.isArray(json.results)?'empty':'unknown',count};
 }
 if(typeof body!=='string' || !body.trim())return {state:'unknown',count:0};
 // Inspect attributes without inserting provider HTML or starting image/iframe loads.
 const rows=htmlRows(body);count=rows.filter(row=>!row.similar).length;searchFolders=rows.some(row=>row.similar && row.method==='link');
 const clean=body.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 return {state:count?'ok':searchFolders?'unknown':/\bvideos__(?:item|line|empty|body)\b/.test(clean)?'empty':'unknown',count};
}
export default function onlineState(L){
 let revision=0,batching=0;const snapshots=new Map();
 const watchRuntimes=new Map(),runtimeRequests=new Set();
 const file=()=>L.Timeline && L.Timeline.filename?L.Timeline.filename():'file_view';
 const index=timelineIndex(L,file),hash=index.hash;
 const info=L.Storage && L.Storage.get?cardInfo(L):null;
 const names=card=>Array.from(new Set([card.original_title,card.original_name,card.title,card.name,...(info?info.names(card):[])].filter(value=>typeof value==='string' && value.trim()).map(value=>value.trim())));
 // A manual mark is a separate native Timeline record. Playback and server
 // checkpoints can keep their real position without replacing the mark.
 function manualPrefix(card){
  const identity=linkFor(L,card,1,1);
  if(identity)return MANUAL_WATCH+identity.card+':';
  const title=names(card)[0];
  return title?MANUAL_WATCH+'title-'+L.Utils.hash(title)+':':'';
 }
 function manualKey(card,season,episode){
  const prefix=manualPrefix(card);
  return prefix?prefix+number(season)+':'+number(episode):'';
 }
 function manuallyWatched(records,key){
  const mark=key && records[key];
  return number(typeof mark==='number'?mark:mark?.percent)>=WATCHED_PERCENT;
 }
 function writeManual(records,key,watched){
  const mark=records[key];
  if(key && (manuallyWatched(records,key)!==watched || !watched && (number(mark?.percent) || number(mark?.time))))
   writeTimeline({hash:key,percent:watched?100:0,time:0,duration:0});
 }
 // The existing profile-scoped marker also records a removal. Its checkpoint
 // keeps a later read of an older completion from restoring the manual mark.
 function afterUnmark(mark,best,key){
  if(!mark || typeof mark!=='object' || number(mark.percent)>=WATCHED_PERCENT)return best;
  const updated=stamp(mark.updated),time=number(mark.time),duration=number(mark.duration);
  const percent=duration && time?Math.min(100,Math.round(time/duration*100)):number(mark.percent);
  if(best && (best.updated>updated || best.updated===updated && best.percent===percent && best.time===time ||
     !time && !percent && best.percent<WATCHED_PERCENT))return best;
  return {key:best?.key || key,hash:best?.hash || key,found:true,percent,time,duration,updated};
 }
 function linkedRecords(card,snapshot){
  const identity=linkFor(L,card,1,1);
  return identity?snapshot.linked.get(identity.card) || []:[];
 }
 function hasExactProgress(card){
  const snapshot=index.read(revision),prefix=manualPrefix(card);
  return linkedRecords(card,snapshot).some(([,row])=>number(row.time)>0 || number(row.percent)>0) ||
   (snapshot.manual.get(prefix) || []).some(key=>manuallyWatched(snapshot.records,key));
 }
 function reader(card){
  const snapshot=index.read(revision),{records}=snapshot,titles=names(card),identity=linkFor(L,card,1,1);
  const prefix=manualPrefix(card);
  const linked=new Map();
  for(const [key,value] of linkedRecords(card,snapshot)){
   const coordinate=number(value.season)+':'+number(value.episode),old=linked.get(coordinate);
   if(!old || stamp(value.updated)>stamp(old.value.updated))linked.set(coordinate,{key,value});
  }
  const ranges=animeBroadcastRanges(card);
  const read=(season=0,episode=0,explicit)=>{
   const keys=titles.map(title=>hash(title,season,episode)),match=linked.get(season+':'+episode);if(match)keys.push(match.key);if(explicit && String(explicit)!==String(hash('',season,episode)))keys.push(explicit);
   let best=null,playback=null;
   for(const key of new Set(keys)){
    const value=records[key],raw=typeof value==='number'?{percent:value}:value;
    if(!raw || typeof raw!=='object' || raw.card && identity && raw.card!==identity.card)continue;
    const row={hash:key,found:true,percent:Math.min(100,number(raw.percent)),time:number(raw.time),duration:number(raw.duration),updated:stamp(raw.updated)};
    if(!best || row.updated>best.updated || row.updated===best.updated && row.percent>best.percent)best=row;
    if((row.time>0 || row.percent>0 && row.percent<WATCHED_PERCENT) &&
       (!playback || row.updated>playback.updated || row.updated===playback.updated && row.percent>playback.percent))playback=row;
   }
   const key=prefix && prefix+number(season)+':'+number(episode);
   if(manuallyWatched(records,key)){
    const mark=records[key];
    return {...best,hash:playback?.hash || best?.hash || keys[0],found:true,percent:100,time:playback?.time || 0,
     duration:playback?.duration || 0,updated:Math.max(best?.updated || 0,stamp(mark.updated)),
     manual:true,playbackPercent:playback?.percent<WATCHED_PERCENT?playback.percent:null};
   }
   if(season || episode)best=afterUnmark(records[key],best,keys[0] || explicit);
   return best || {found:false,percent:0,time:0,duration:0,updated:0};
  };
  if(ranges.length<2)return read;
  return (season=0,episode=0,explicit)=>{
   const current=read(season,episode,explicit);
   if(current.found || !episode)return current;
   const range=ranges[season-1];
   if(season>1 && range && episode<=range.total)return read(1,range.offset+Number(episode));
   const local=broadcastEpisode(card,Number(season),Number(episode),ranges);
   return season===1 && local.season>1?read(local.season,local.episode):current;
  };
 }
 function lastWatched(card){
  const snapshot=index.read(revision),{records}=snapshot,titles=names(card);
  const seasons=Array.isArray(card.seasons)?card.seasons:[];
  const key=JSON.stringify([snapshot.scope,card.source || 'tmdb',card.id || '',card.media_type,seasons.map(row=>[row.season_number,row.episode_count]),titles]);
  const old=snapshots.get(key);
  if(old && old.snapshot===snapshot.id)return old.value;
  const counts=new Map(seasons.map(row=>[Number(row.season_number),number(row.episode_count)]));
  const limit=season=>Math.min(index.maxEpisodes,Math.max(100,counts.get(season)||0));
  const episodes=new Map();
  function consider(key,season,episode,raw){
   const percent=Math.min(100,number(typeof raw==='number'?raw:raw.percent)),time=number(raw.time),updated=stamp(raw.updated);
   const coordinate=season+':'+episode,old=episodes.get(coordinate);
   if(!old || updated>old.updated || updated===old.updated && percent>old.percent)episodes.set(coordinate,{key,season,episode,percent,time,updated,duration:number(raw.duration)});
  }
  for(const [key,raw] of linkedRecords(card,snapshot)){
   const season=Number(raw.season),episode=Number(raw.episode);
   if(Number.isInteger(season) && season>0 && Number.isInteger(episode) && episode>0)consider(key,season,episode,raw);
  }
  for(const title of titles){
   for(const {key,season,episode} of index.legacyEpisodes(title,snapshot,limit))consider(key,season,episode,records[key]);
  }
  const prefix=manualPrefix(card);
  let read;
  for(const key of snapshot.manual.get(prefix) || []){
   const mark=records[key];
   const [season,episode]=key.slice(prefix.length).split(':').map(Number);
   if(!Number.isInteger(season) || season<=0 || !Number.isInteger(episode) || episode<=0)continue;
   const coordinate=season+':'+episode,old=episodes.get(coordinate);
   if(!manuallyWatched(records,key)){
    const updated=afterUnmark(mark,old,hash(titles[0] || '',season,episode));
    if(updated && updated!==old)episodes.set(coordinate,{...updated,season,episode});
    continue;
   }
   read ||= reader(card);
   const actual=read(season,episode);
   episodes.set(coordinate,{...actual,key:actual.hash,season,episode});
  }
  let latest=null;
  for(const record of episodes.values()){
   const {season,episode,percent,time,updated}=record;
   if(!percent && !time)continue;
   if(!latest || updated>latest.record.updated || updated===latest.record.updated &&
      (season>latest.season || season===latest.season && (episode>latest.episode || episode===latest.episode && percent>latest.record.percent))){
    latest={season,episode,total:counts.get(season)||0,record};
   }
  }
  const value=latest?{season:latest.season,episode:latest.episode,total:latest.total,max:index.maxSeasons,hash:latest.record.key,time:latest.record.time,duration:latest.record.duration,percent:latest.record.percent,updated:latest.record.updated}:null;
  snapshots.set(key,{snapshot:snapshot.id,value});if(snapshots.size>100)snapshots.delete(snapshots.keys().next().value);return value;
 }
 function displayProgress(card,progress){
  if(!progress || !number(progress.time) || number(progress.percent))return progress;
  const seconds=number(progress.duration);
  if(seconds)return {...progress,percent:Math.min(100,Math.round(progress.time/seconds*100))};
  const season=number(progress.season),episode=number(progress.episode);
  const series=watchKind(card)==='tv';
  if(series && !episode)return progress;
  const matches=row=>Number(row?.season_number)===season && Number(row?.episode_number)===episode;
  let minutes=series?
   number(matches(card.last_episode_to_air) && card.last_episode_to_air.runtime) ||
    number((L.TimeTable?.get?.(card) || []).find(row=>matches(row) && number(row.runtime))?.runtime):
   number(card.runtime);
  const id=Number(card.id);
  if(!minutes && Number.isSafeInteger(id) && id>0 && (!card.source || ['tmdb','cub','trakt','minimal_search','minimal_continue'].includes(card.source))){
   const route=series?'tv/'+id+'/season/'+season+'/episode/'+episode:'movie/'+id;
   const cached=watchRuntimes.get(route);
   if(cached && Date.now()-cached.at<(cached.minutes?86400000:120000))minutes=cached.minutes;
   else if(!runtimeRequests.has(route) && runtimeRequests.size<4){
    runtimeRequests.add(route);
    const finish=value=>{
     runtimeRequests.delete(route);
     const runtime=number((series?matches(value):Number(value?.id)===id) && value.runtime);
     watchRuntimes.set(route,{minutes:runtime,at:Date.now()});
     if(watchRuntimes.size>128)watchRuntimes.delete(watchRuntimes.keys().next().value);
     if(runtime)setTimeout(()=>L.Listener?.send?.('state:changed',{target:'timeline',reason:'runtime',card}),0);
    };
    tmdbGet(L,route,{},finish,()=>finish(),{life:86400000});
   }
  }
  // A catalogue runtime is a display fallback. It never changes the saved
  // position or records that the episode has been completed.
  const total=minutes*60;
  return total>=progress.time?{...progress,percent:Math.min(99,Math.round(progress.time/total*100))}:progress;
 }
 function seasonWatched(card,season,total){
  if(!Number.isInteger(total) || total<1 || total>500)return false;
  const read=reader(card);
  // Credits may be skipped: use the same threshold as resume, for every episode.
  for(let episode=1;episode<=total;episode++)if(read(season,episode).percent<WATCHED_PERCENT)return false;
  return true;
 }
 function resume(card){
  const last=lastWatched(card);if(!last)return null;
  const value={season:last.season,episode:last.episode,time:last.time,percent:last.percent};
  if(value.percent>=WATCHED_PERCENT){
   const aired=card.last_episode_to_air,seasons=Array.isArray(card.seasons)?card.seasons:[];
   const released=date=>!!date && Number.isFinite(Date.parse(date)) && Date.parse(date)<=Date.now();
   // TMDB may still call today's broadcast "next" until its daily refresh.
   let bound=null;
   for(const row of [aired,card.next_episode_to_air,...(L.TimeTable?.get?.(card) || [])]){
    const s=Number(row?.season_number),e=Number(row?.episode_number);
    if(!(s>0 && e>0) || !released(row.air_date))continue;
    if(!bound || s>Number(bound.season_number) || s===Number(bound.season_number) && e>Number(bound.episode_number))bound=row;
   }
   value.episode++;value.time=0;value.percent=0;
   if(last.total && value.episode>last.total){
    const next=seasons.find(season=>Number(season.season_number)===value.season+1);
    // A planned season count is not evidence that its episodes are available.
    const nextReleased=bound?Number(bound.season_number)>value.season:next && Number(next.episode_count)>0 && released(next.air_date);
    if(nextReleased){value.season++;value.episode=1;}
    else value.complete=true;
   }
   if(bound && (value.season>Number(bound.season_number) || value.season===Number(bound.season_number) && value.episode>Number(bound.episode_number)))value.complete=true;
   if(value.complete){value.season=last.season;value.episode=last.episode;}
  }
  return value;
 }

 if(L.Timeline && L.Timeline.listener)for(const event of ['update','read'])L.Timeline.listener.follow(event,()=>{revision++;snapshots.clear();});
 // CUB/profile reads may replace storage independently of Timeline's in-memory cache.
 if(L.Listener && L.Listener.follow)L.Listener.follow('state:changed',event=>{if(event.target==='timeline'){revision++;snapshots.clear();}});
 if(L.Storage && L.Storage.listener)L.Storage.listener.follow('change',event=>{if(event.name===file()){revision++;snapshots.clear();}});
 function writeTimeline(value){
  const current=L.Timeline.view?L.Timeline.view(value.hash):{};
  const permit=L.Account && L.Account.Permit,profile=permit && permit.sync && permit.account && permit.account.profile;
  L.Timeline.update({...value,profile:current && current.profile || profile && profile.id || 0});
 }
 function seasonIndex(body,season){
  const rows=catalogueRows(body);if(rows.some(row=>row.method==='play' || row.method==='call'))return -1;
  const links=rows.filter(row=>row.method==='link');if(links.length<2)return -1;
  return links.findIndex(row=>{const param=row.url.match(/[?&](?:s|season)=(\d+)/),name=String(row.name || row.title || '').match(/(?:сезон|season)\s*(\d+)|(\d+)\s*(?:сезон|season)/i);return Number(row.season || (param?param[1]:name?name[1] || name[2]:0))===Number(season);});
 }
 function clearLast(card,season,episode){
  const saved=L.Storage.get('online_watched_last',{}) || {},next={...saved};let changed=false;
  for(const title of names(card)){
   const key=L.Utils.hash(title),row=saved[key];
   if(row && (season===undefined || Number(row.season)===Number(season) && Number(row.episode)===Number(episode))){delete next[key];changed=true;}
  }
  if(changed)L.Storage.set('online_watched_last',next);
 }
 // Never zero a different title that happens to share a legacy title hash.
 function ownsRecord(card,row){
  if(!row?.card)return true;
  return row.card===linkFor(L,card,1,1)?.card;
 }
 function clearProgress(card,season=0,episode=0,explicit,clearMark=false){
  if(!L.Timeline || !L.Timeline.update)return;
  const records=L.Storage.get(file(),{}) || {},keys=names(card).map(title=>hash(title,season,episode));
  const supplied=[].concat(explicit || []).filter(Boolean);
  keys.push(...supplied);
  for(const [key,row] of linkedRecords(card,index.read(revision))){
   if(number(row.season)===season && number(row.episode)===episode)keys.push(key);
  }
  const marker=manualKey(card,season,episode);
  if(clearMark || !manuallyWatched(records,marker)){
   clearLast(card,season,episode);
   writeManual(records,marker,false);
  }
  for(const key of new Set(keys))if((records[key] || supplied.includes(key)) && ownsRecord(card,records[key]))writeTimeline({hash:key,percent:0,time:0,duration:0});
  revision++;snapshots.clear();
  if(L.Timeline.read)L.Timeline.read();
 }
 function setWatched(card,season,episode,watched,explicit){
  if(!L.Timeline || !L.Timeline.update)return;
  const titles=names(card),records=L.Storage.get(file(),{}) || {},keys=new Set();
  if(titles.length)keys.add(hash(titles[0],season,episode));
  if(explicit)keys.add(explicit);
  for(const title of titles){const key=hash(title,season,episode);if(records[key])keys.add(key);}
  if(!watched)for(const [key,row] of linkedRecords(card,index.read(revision))){
   if(number(row.season)===season && number(row.episode)===episode)keys.add(key);
  }
  for(const key of keys)if(!ownsRecord(card,records[key]))keys.delete(key);
  const marker=manualKey(card,season,episode),wasManual=manuallyWatched(records,marker);
  if(!watched && (season || episode) && marker){
   let checkpoint;
   for(const key of keys){
    const raw=records[key];
    if(!raw)continue;
    const percent=number(typeof raw==='number'?raw:raw.percent),time=number(raw.time),duration=number(raw.duration),updated=stamp(raw.updated);
    const playback=percent<WATCHED_PERCENT?{percent,time,duration,updated}:wasManual && time?
     {percent:duration?Math.min(100,Math.round(time/duration*100)):0,time,duration,updated}:null;
    if(playback && (playback.time || playback.percent) &&
       (!checkpoint || updated>checkpoint.updated || updated===checkpoint.updated && playback.percent>checkpoint.percent))
     checkpoint=playback;
    if(percent>=WATCHED_PERCENT)writeTimeline({hash:key,percent:playback?.percent || 0,time:playback?.time || 0,duration});
   }
   const previous=records[marker];
   if(!wasManual && previous){
    const saved=afterUnmark(previous,checkpoint);
    if(saved?.percent<WATCHED_PERCENT)checkpoint=saved;
   }
   writeTimeline({hash:marker,percent:checkpoint?.percent<WATCHED_PERCENT?checkpoint.percent:0,time:checkpoint?.time || 0,duration:checkpoint?.duration || 0});
   clearLast(card,season,episode);
   revision++;snapshots.clear();
   if(!batching)L.Timeline.read?.();
   return;
  }
  const playback=watched && marker?reader(card)(season,episode,explicit):null;
  const retainPlayback=playback && (playback.time>0 || playback.playbackPercent>0 || !playback.manual && playback.percent>0);
  writeManual(records,marker,watched);
  if(watched && season && !batching){
   const saved={...(L.Storage.get('online_watched_last',{}) || {})};
   for(const title of titles.slice(0,2)){const key=L.Utils.hash(title);saved[key]={...saved[key],season,episode};}
   L.Storage.set('online_watched_last',saved);
  }else if(!watched)clearLast(card,season,episode);
  for(const key of keys){
   const raw=records[key],percent=typeof raw==='number'?raw:number(raw && raw.percent);
   if(!watched && !raw)continue;
   if(watched || wasManual || percent>=WATCHED_PERCENT){
    const duration=number(raw && raw.duration),time=number(raw && raw.time);
    if(watched && marker && (retainPlayback || time>0 || percent>0))continue;
    if(!watched && wasManual && (time>0 || percent>0 && percent<WATCHED_PERCENT)){
     if(percent>=WATCHED_PERCENT && duration>0 && time>0){
      const recorded=Math.min(100,Math.round(time/duration*100));
      if(recorded!==percent)writeTimeline({hash:key,percent:recorded,time,duration});
     }
     continue;
    }
    writeTimeline({...linkFor(L,card,season,episode),hash:key,percent:watched?100:0,time:watched?time:0,duration});
   }
  }
  revision++;snapshots.clear();
  if(!batching && L.Timeline.read)L.Timeline.read();
 }
 function manualWatch(card,season,episode){
  return manuallyWatched(L.Storage.get(file(),{}) || {},manualKey(card,season,episode));
 }
 function setManualWatch(card,season,episodes,watched){
  // A new completion uses the host's canonical hash. An existing partial
  // checkpoint stays intact so removing the check restores the real position.
  batching++;
  try{for(const episode of episodes)setWatched(card,season,episode,watched);}
  finally{batching--;}
  L.Timeline.read?.();
 }
 function markRows(card,rows){
  batching++;
  try{for(const row of rows)setWatched(card,row.season,row.episode,true,row.hash);}finally{batching--;}
  const last=rows[rows.length-1];
  if(last){const saved={...(L.Storage.get('online_watched_last',{}) || {})};for(const title of names(card).slice(0,2)){const key=L.Utils.hash(title);saved[key]={...saved[key],season:last.season,episode:last.episode};}L.Storage.set('online_watched_last',saved);}
  if(L.Timeline.read)L.Timeline.read();
 }
 function setPreviousWatched(card,season,episode,done,explicit=[]){
  season=Number(season);episode=Number(episode);
  if(!Number.isInteger(season) || season<1 || season>100 || !Number.isInteger(episode) || episode<1 || episode>500){if(done)done(0);return;}
  const supplied=new Map(explicit.map(row=>[Number(row.episode),row]));
  const rows=Array.from({length:episode},(_,i)=>({season,episode:i+1,hash:supplied.get(i+1) && supplied.get(i+1).hash})).filter(row=>!(supplied.get(row.episode) || {}).soon);
  markRows(card,rows);if(done)done(rows.length);
 }
 function setAllWatched(card,done){
  const scope=file();
  const mark=details=>{
   if(file()!==scope){if(done)done(0);return;}
   const full={...card,...details},table=L.TimeTable && L.TimeTable.get?L.TimeTable.get(full) || []:[];
   const today=new Date().toISOString().slice(0,10),last=full.last_episode_to_air;
   const aired=last && last.air_date && String(last.air_date).slice(0,10)<=today?last:null;
   const episodes=new Map();
   for(const row of table)if(row.air_date && String(row.air_date).slice(0,10)<=today && Number(row.season_number)>0)episodes.set(row.season_number+':'+row.episode_number,row);
   if(aired)for(const season of Array.isArray(full.seasons)?full.seasons:[]){
    const n=Number(season.season_number);if(n<=0 || n>Number(aired.season_number))continue;
    const count=n===Number(aired.season_number)?Number(aired.episode_number):Number(season.episode_count);
    for(let e=1;e<=Math.min(count,500);e++)if(!episodes.has(n+':'+e))episodes.set(n+':'+e,{season_number:n,episode_number:e});
   }
   markRows(full,Array.from(episodes.values()).map(row=>({season:Number(row.season_number),episode:Number(row.episode_number)})).sort((a,b)=>a.season-b.season || a.episode-b.episode));
   if(done)done(episodes.size);
  };
  if(Number(card.id)>0 && (!card.source || ['tmdb','cub','trakt'].includes(card.source)))tmdbGet(L,'tv/'+card.id,{},value=>mark(value && Number(value.id)===Number(card.id)?value:{}),()=>mark({}),{life:60});
  else mark({});
 }
 function clearTitleProgress(card,explicit=[]){
  if(!L.Timeline || !L.Timeline.update)return;
  const records=L.Storage.get(file(),{}) || {},titles=names(card),keys=new Set(explicit.filter(Boolean));
  for(const [key] of linkedRecords(card,index.read(revision)))keys.add(key);
  const serial=watchKind(card)==='tv';
  if(serial){
   const seasons=Array.isArray(card.seasons)?card.seasons:[],limits=new Map();
   const remember=(season,total)=>{season=number(season);if(season>0 && season<=100)limits.set(season,Math.min(5000,Math.max(100,limits.get(season)||0,number(total))));};
   for(const row of seasons)remember(row.season_number,row.episode_count);
   const table=L.TimeTable && L.TimeTable.get?L.TimeTable.get(card) || []:[];
   for(const row of table)remember(row.season_number,row.episode_number);
   const last=L.Storage.get('online_watched_last',{}) || {};
   for(const title of titles){const row=last[L.Utils.hash(title)];if(row)remember(row.season,row.episode);}
   const max=Math.min(100,Math.max(1,number(card.number_of_seasons),...limits.keys()));
   for(let season=1;season<=max;season++)for(let episode=1;episode<=(limits.get(season)||100);episode++)for(const title of titles)keys.add(hash(title,season,episode));
  }else for(const title of titles)keys.add(hash(title));
  // Zero via the native API so the active profile and its normal sync are kept.
  // Never clear the complete timeline store or another title's history.
  clearLast(card);
  const prefix=manualPrefix(card);
  if(prefix)for(const key of Object.keys(records))if(key.startsWith(prefix))writeManual(records,key,false);
  for(const key of keys){const row=records[key];if(row && ownsRecord(card,row) && (typeof row==='number'?row:row.percent || row.time))writeTimeline({hash:key,percent:0,time:0,duration:0});}
  revision++;snapshots.clear();
  if(L.Timeline.read)L.Timeline.read();
 }

 return {availability,reader,resume,seasonIndex,folderTarget,folderRows,sourceMatches,seasonNavigation,filmixSeasonAlias,veoveoUnnumberedDefault,folderSeasons,folderReleases,relevantFolders,episodeRows,clearProgress,clearTitleProgress,setWatched,setAllWatched,setPreviousWatched,setWatchedRows:markRows,manualWatch,setManualWatch,lastWatched,seasonWatched,displayProgress,hasExactProgress};
}
