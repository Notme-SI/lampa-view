import {animeRecords,animeBroadcastRanges} from './anime-index.js';
import flag from './storage-flag.js';
import {commentSpoiler} from './comments.js';

export const ANINET_SETTING='minimal_aninet_experiment';
export const ANINET_HIDE_NATIVE='minimal_aninet_hide_native_comments';
const endpoint='https://api.aninetapi.com/api/';
const COMMENT_PAGE_SIZE=5;
const COMMENT_PAGE_LIMIT=3;
const positive=value=>Number.isSafeInteger(Number(value)) && Number(value)>0?Number(value):0;
const titleKey=value=>String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const vote=value=>Number.isSafeInteger(value) && value>=0?value:null;

function avatarUrl(value){
 if(typeof value!=='string' || value.length>2048)return '';
 try{
  const url=new URL(value);
  if(url.protocol!=='https:' || url.username || url.password || url.port)return '';
  return (url.hostname==='nya.gagl.art' && url.pathname.startsWith('/images/') ||
          url.hostname==='lh3.googleusercontent.com' && /^\/a(?:-\/|\/)/.test(url.pathname))?url.href:'';
 }catch(error){return '';}
}

function uniqueSeasons(rows,numberOf){
 const byNumber=new Map();
 for(const row of rows){
  const number=positive(numberOf(row));
  if(number)byNumber.set(number,byNumber.has(number)?null:row);
 }
 return byNumber;
}

function identity(card){
 if(!card || card.media_type==='movie')return null;
 const targets=new Set(animeRecords(card).filter(row=>row.tv && !row.offset && !row.absolute).map(row=>row.tv));
 if(targets.size!==1)return null;
 const tmdb=targets.values().next().value;
 const records=animeRecords({source:'tmdb',media_type:'tv',tmdb_id:tmdb}).filter(row=>!row.offset && !row.absolute);
 const ranges=animeBroadcastRanges(card);
 const local=ranges.length>1?new Map(ranges.map(r=>[r.season,animeRecords({mal_id:r.mal}).find(row=>row.tv===tmdb)])):uniqueSeasons(records,row=>row.season),anchor=local.get(1);
 return anchor?{anchor,local}:null;
}

function seasonCatalogue(card,index,detail){
 const root=detail.card;
 if(root.id!==index.anchor.mal)return [];
 const catalogue=uniqueSeasons(Array.isArray(card.seasons)?card.seasons:[],row=>row.season_number);
 // AniNet uses an explicit season 0 with no related rows for standalone anime.
 // Confirm the exact indexed TV release against the sole native season first.
 if(detail.standalone){
  const native=catalogue.get(1),date=String(native?.air_date || '').slice(0,10);
  if(catalogue.size!==1 || index.local.size!==1 || positive(card.number_of_seasons)>1 ||
     !['tv','ona'].includes(index.anchor.kind) || index.anchor.rules.length ||
     !root.count || positive(native?.episode_count)!==root.count || !date || date!==root.date)return [];
  return [{...root,number:1}];
 }
 if(root.number!==1)return [];
 const related=uniqueSeasons(detail.related.filter(row=>!index.local.get(row.number)?.mal || index.local.get(row.number).mal===row.id),row=>row.number);
 if(related.get(1)?.id!==root.id)return [];
 const confirmed=[];
 const rootTitle=titleKey(root.original);
 if(!rootTitle)return [];
 for(const [number,release] of related){
  const native=index.local.get(number);
  if(!release?.id)continue;
  if(native?.mal===release.id){confirmed.push(release);continue;}
  if(!release.count || index.local.has(number))continue;
  // An extra related release needs a distinct catalogue season and a matching title.
  // The number of releases in a franchise does not establish a provider's availability.
  const expected=catalogue.get(number),expectedDate=String(expected?.air_date || '').slice(0,10);
  if(positive(expected?.episode_count)===release.count && (!expectedDate || expectedDate===release.date) &&
     titleKey(release.original)===rootTitle+' '+number &&
     animeRecords({source:'minimal_shiki',id:release.id}).some(row=>!row.tv || row.tv===index.anchor.tv))confirmed.push(release);
 }
 return confirmed.sort((left,right)=>left.number-right.number);
}

function releaseRows(body){
 const release=row=>({id:positive(row.animeId),number:positive(row.seasonNumber),count:positive(row.episodes),original:row.name,date:String(row.date || '').slice(0,10)});
 return {
  card:release(body),
  standalone:body.seasonNumber===0 && Array.isArray(body.related) && body.related.length===0,
  related:Array.isArray(body.related)?body.related.filter(row=>row && typeof row==='object').slice(0,40).map(release):[],
  studios:Array.isArray(body.kodikStudios)?body.kodikStudios.filter(row=>row && typeof row==='object').slice(0,200):[]
 };
}

function kodikId(url,request,season){
 try{
  const base=new URL(request,location.href),target=new URL(url,base);
  if(!/^https?:$/.test(base.protocol) || target.origin!==base.origin || target.pathname!==base.pathname ||
     !/^\/lite\/kodik(?:_snack)?$/i.test(base.pathname) || positive(base.searchParams.get('s'))!==season ||
     positive(target.searchParams.get('s'))!==season || target.searchParams.getAll('kid').length!==1 ||
     target.username || target.password || ['imdb_id','kinopoisk_id','pick'].some(key=>
      base.searchParams.has(key) && base.searchParams.get(key)!==target.searchParams.get(key)))return '';
  const id=target.searchParams.get('kid');
  return /^serial-\d+$/.test(id)?id:'';
 }catch(error){return '';}
}

export function reorderKnown(items,score,descending=false){
 const positions=[],matched=[];
 items.forEach((item,index)=>{
  const value=score(item,index);
  if(value==null)return;
  positions.push(index);
  matched.push({item,index,value});
 });
 if(matched.length<2 || !matched.some(row=>row.value>0))return items;
 matched.sort((left,right)=>(descending?right.value-left.value:left.value-right.value) || left.index-right.index);
 const sorted=items.slice();
 positions.forEach((position,index)=>{sorted[position]=matched[index].item;});
 return sorted;
}

function studioShares(studios){
 const nameOf=studio=>titleKey(studio.studioName);
 const rows=studios.map(studio=>({...studio,value:typeof studio.popularity==='number' && Number.isFinite(studio.popularity) && studio.popularity>=0?studio.popularity:null}));
 // AniNet assigns the joined value to both provider rows before adding the denominator.
 for(const [internal,names] of [['internalAnimeVost',['animevost']],['internalAnilibria',['anilibria.tv','anilibria','aniliberty (anilibria)','анилибрия (kodik)']]]){
  const first=rows.filter(row=>row.kodikId===internal),second=rows.filter(row=>row.isInternal===false && names.includes(nameOf(row)));
  if(first.length===1 && second.length===1 && first[0].value!==null && second[0].value!==null){
   first[0].value=second[0].value=first[0].value+second[0].value;
  }
 }
 const total=rows.reduce((sum,row)=>sum+(row.value ?? 0),0),complete=rows.every(row=>row.value!==null),known=new Map();
 if(!total || !Number.isFinite(total))return known;
 for(const studio of rows){
  const id=studio.kodikId;
  if(studio.isInternal!==false || !/^serial-\d+$/.test(id || ''))continue;
  known.set(id,!known.has(id) && studio.value!==null?{value:studio.value,percent:complete && studio.value/total>.01?Math.round(studio.value/total*100):null}:null);
 }
 return known;
}

export function kodikVoiceChoices(items,controls,request,season,studios){
 if(!Array.isArray(controls) || !Array.isArray(studios))return {items,percent:new Map()};
 const popularity=studioShares(studios);
 const ids=items.map((item,position)=>{
  const row=controls[typeof item.index==='number'?item.index:position];
  return row && titleKey(row.text || row.title || row.name)===titleKey(item.title)?kodikId(row.url,request,season):'';
 });
 const duplicate=new Set(ids.filter((id,index)=>id && ids.indexOf(id)!==index));
 const confirmed=new Map();
 items.forEach((item,index)=>{
  const share=duplicate.has(ids[index])?null:popularity.get(ids[index]);
  if(share)confirmed.set(item,share);
 });
 return {items:reorderKnown(items,item=>confirmed.get(item)?.value,true),percent:new Map([...confirmed].map(([item,share])=>[item,share.percent]))};
}

export default function aniNet(L){
 const cache=new Map();
 const commentJobs=new Set();
 let pending=null;
 const enabled=()=>flag(L,'lampa_view_enabled') && flag(L,ANINET_SETTING,false);
 function cancel(){
  if(!pending)return;
  const job=pending;
  pending=null;
  clearTimeout(job.timer);
  job.controller.abort();
 }
 function invalidate(event){
  if(event.name==='nova_plus_enabled' && !flag(L,'nova_plus_enabled'))cancel();
  if([ANINET_SETTING,'lampa_view_enabled'].includes(event.name) && !enabled()){
   cancel();
   commentJobs.forEach(job=>job.abort());
   commentJobs.clear();
   cache.clear();
  }
 }
 L.Storage.listener?.follow('change',invalidate);

 async function get(path,params,controller){
  const timeout=setTimeout(()=>controller.abort(),4000);
  try{
   const url=new URL(path,endpoint);
   for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
   const response=await window.fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
   return response.ok?await response.json():null;
  }catch(error){return null;}finally{clearTimeout(timeout);}
 }

 function commentReleases(card,updated){
  const index=identity(card);
  if(!index)return [];
  const detail=updated && enabled()?read(index.anchor.mal,updated):cache.get(index.anchor.mal)?.data;
  const checked=detail?seasonCatalogue(card,index,detail):[];
  const catalog=uniqueSeasons(Array.isArray(card.seasons)?card.seasons:[],row=>row.season_number);
  const known=[...index.local].filter(([number,release])=>release && (number===1 || catalog.has(number)));
  const releases=new Map(known.map(([number,release])=>[number,{number,id:release.mal}]));
  for(const release of checked)releases.set(release.number,release);
  return [...releases.values()].sort((a,b)=>a.number-b.number);
 }

 async function commentRows(card,id,params,controller){
  if(!enabled() || !window.fetch || !controller ||
     !commentReleases(card).some(release=>release.id===id))return null;
  commentJobs.add(controller);
  const data=await get('AnimeCommentsForList',{id,...params},controller);
  commentJobs.delete(controller);
  if(!enabled() || controller.signal.aborted || !Array.isArray(data))return null;
  return data;
 }
 const availableComment=(entry,id)=>entry && Number(entry.animeId)===id && !entry.isTrash && !entry.isToxic;
 async function commentText(card,id,key,controller){
  const data=await commentRows(card,id,{commentId:key},controller);
  const entry=data?.find(row=>availableComment(row,id) && positive(row.id)===key);
  return commentSpoiler(entry?.text,true).message;
 }
 async function comments(card,id,page,controller){
  if(page<0 || page>=COMMENT_PAGE_LIMIT)return null;
  const data=await commentRows(card,id,{translation:'ru',skip:page*COMMENT_PAGE_SIZE,take:COMMENT_PAGE_SIZE,orderBy:''},controller);
  if(!data)return null;
  const rows=[];
  for(const entry of data.slice(0,COMMENT_PAGE_SIZE)){
   if(!availableComment(entry,id))continue;
   const key=positive(entry.id),{message:text,spoiler}=commentSpoiler(entry.text,entry.containsSpoilers===true);
   if(key && (text || spoiler))rows.push({key,text,author:typeof entry.userName==='string'?entry.userName.trim().slice(0,80):'',spoiler,
    avatar:avatarUrl(entry.imageUrl),likes:vote(entry.likes),dislikes:vote(entry.disLikes),published:typeof entry.date==='string'?entry.date:''});
  }
  return {rows,more:data.length===COMMENT_PAGE_SIZE && page+1<COMMENT_PAGE_LIMIT};
 }

 function read(id,updated){
  const saved=cache.get(id);
  if(saved && saved.expires>Date.now())return saved.data;
  if(pending?.id===id){pending.updated=updated;return null;}
  cancel();
  if(!window.fetch || !window.AbortController)return null;
  const job={id,updated,controller:new window.AbortController()};
  pending=job;
  job.timer=setTimeout(async()=>{
   if(pending!==job || !enabled())return;
   const body=await get('GetDescription',{id,userId:0,newVersion:true,isBlocked:false,showAllVideos:true,isWeb:true},job.controller);
   const parsed=body && typeof body==='object'?releaseRows(body):null;
   const data=parsed?.card.id===id?parsed:null;
   if(pending!==job || !enabled())return;
   pending=null;
   cache.set(id,{data,expires:Date.now()+(data?5*60000:30000)});
   if(cache.size>24)cache.delete(cache.keys().next().value);
   job.updated();
  },150);
  return null;
 }

 function view(card,number,voices,updated){
  if(!enabled() || !flag(L,'nova_plus_enabled'))return null;
  const index=identity(card);
  if(!index){cancel();return null;}
  const anchor=read(index.anchor.mal,updated);
  if(!anchor){if(pending && pending.id!==index.anchor.mal)cancel();return null;}
  const seasons=seasonCatalogue(card,index,anchor);
  const current=seasons.find(release=>release.number===number);
  const release=current && voices?(current.id===anchor.card.id?anchor:read(current.id,updated)):null;
  if(!current || !voices || release || pending && pending.id!==current.id)cancel();
  return {seasons,studios:release && (release===anchor || release.card.number===number)?release.studios:null};
 }
 return {view,cancel,enabled,reorderKnown,kodikVoiceChoices,commentReleases,comments,commentText,key:ANINET_SETTING,
  hideNativeKey:ANINET_HIDE_NATIVE,hideNative:()=>enabled() && flag(L,ANINET_HIDE_NATIVE,false)};
}
