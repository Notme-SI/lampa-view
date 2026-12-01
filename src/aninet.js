import {animeRecords} from './anime-index.js';
import flag from './storage-flag.js';

export const ANINET_SETTING='minimal_aninet_experiment';
const endpoint='https://api.aninetapi.com/api/GetDescription';
const releaseUrl=id=>'https://web.aninet.app/anime/'+id;
const positive=value=>Number.isSafeInteger(Number(value)) && Number(value)>0?Number(value):0;
const titleKey=value=>String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');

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
 const local=uniqueSeasons(records,row=>row.season),anchor=local.get(1);
 return anchor?{anchor,local}:null;
}

function seasonCatalogue(card,index,detail){
 const root=detail.card;
 if(root.number!==1 || root.id!==index.anchor.mal)return [];
 const catalogue=uniqueSeasons(Array.isArray(card.seasons)?card.seasons:[],row=>row.season_number);
 const related=uniqueSeasons(detail.related,row=>row.number);
 if(related.get(1)?.id!==root.id)return [];
 const confirmed=[];
 const rootTitle=titleKey(root.original);
 if(!rootTitle)return [];
 for(const [number,release] of related){
  const native=index.local.get(number);
  if(!release || !release.id || !release.count)continue;
  if(native?.mal===release.id){confirmed.push(release);continue;}
  if(index.local.has(number))continue;
  // An extra related release needs a distinct catalogue season and a matching title.
  // The number of releases in a franchise does not establish a provider's availability.
  if(positive(catalogue.get(number)?.episode_count)===release.count &&
     titleKey(release.original)===rootTitle+' '+number &&
     animeRecords({source:'minimal_shiki',id:release.id}).some(row=>!row.tv || row.tv===index.anchor.tv))confirmed.push(release);
 }
 return confirmed.sort((left,right)=>left.number-right.number).map(release=>({...release,url:releaseUrl(release.id)}));
}

function releaseRows(body){
 const release=row=>({id:positive(row.animeId),number:positive(row.seasonNumber),count:positive(row.episodes),original:row.name});
 return {
  card:release(body),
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

export function orderKodikVoices(items,controls,request,season,studios){
 if(!Array.isArray(controls) || !Array.isArray(studios))return items;
 const popularity=new Map();
 for(const studio of studios){
  const id=studio.kodikId;
  if(studio.isInternal!==false || !/^serial-\d+$/.test(id || ''))continue;
  const value=studio.popularity;
  popularity.set(id,!popularity.has(id) && typeof value==='number' && Number.isFinite(value) && value>=0?value:null);
 }
 const ids=items.map((item,position)=>{
  const row=controls[typeof item.index==='number'?item.index:position];
  return row && titleKey(row.text || row.title || row.name)===titleKey(item.title)?kodikId(row.url,request,season):'';
 });
 const duplicate=new Set(ids.filter((id,index)=>id && ids.indexOf(id)!==index));
 return reorderKnown(items,(_,index)=>duplicate.has(ids[index])?null:popularity.get(ids[index]),true);
}

export default function aniNet(L){
 const cache=new Map();
 let pending=null;
 const enabled=()=>flag(L,'lampa_view_enabled') && flag(L,'nova_plus_enabled') && flag(L,ANINET_SETTING,false);
 function cancel(){
  if(!pending)return;
  const job=pending;
  pending=null;
  clearTimeout(job.timer);
  job.controller.abort();
 }
 function invalidate(event){
  if([ANINET_SETTING,'lampa_view_enabled','nova_plus_enabled'].includes(event.name) && !enabled()){
   cancel();
   cache.clear();
  }
 }
 L.Storage.listener?.follow('change',invalidate);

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
   let data=null;
   const timeout=setTimeout(()=>job.controller.abort(),4000);
   try{
    const url=new URL(endpoint);
    for(const [key,value] of Object.entries({id,userId:0,newVersion:true,isBlocked:false,showAllVideos:true,isWeb:true}))url.searchParams.set(key,value);
    const response=await window.fetch(url,{signal:job.controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
    if(response.ok){
     const parsed=releaseRows(await response.json());
     if(parsed.card.id===id)data=parsed;
    }
   }catch(error){}finally{clearTimeout(timeout);}
   if(pending!==job || !enabled())return;
   pending=null;
   cache.set(id,{data,expires:Date.now()+(data?5*60000:30000)});
   if(cache.size>24)cache.delete(cache.keys().next().value);
   job.updated();
  },150);
  return null;
 }

 function view(card,number,voices,updated){
  if(!enabled())return null;
  const index=identity(card);
  if(!index){cancel();return null;}
  const anchor=read(index.anchor.mal,updated);
  if(!anchor){if(pending && pending.id!==index.anchor.mal)cancel();return null;}
  const seasons=seasonCatalogue(card,index,anchor);
  const current=seasons.find(release=>release.number===number);
  const release=current && voices?(current.id===anchor.card.id?anchor:read(current.id,updated)):null;
  if(!current || !voices || release || pending && pending.id!==current.id)cancel();
  return {seasons,studios:release?.card.number===number?release.studios:null};
 }
 return {view,cancel,enabled,reorderKnown,orderKodikVoices,key:ANINET_SETTING};
}
