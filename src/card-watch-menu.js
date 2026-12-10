import {text as t} from './i18n.js';
import tmdbGet from './tmdb.js';
import {profileScope} from './timeline-meta.cjs';
import {animeTarget} from './anime-index.js';
import {shikiReleaseStatus} from './series-status.js';
import {WATCHED_PERCENT} from './watch-threshold.js';
import watchHistory from './watch-history.js';

const integer=value=>Number.isInteger(Number(value)) && Number(value)>0?Number(value):0;
const aired=date=>/^\d{4}-\d{2}-\d{2}/.test(String(date || '')) && Date.parse(date)<=Date.now();
const range=length=>Array.from({length:Math.min(length,5000)},(_,index)=>index+1);

export function releasedEpisodes(series,season,details,timetable=[]){
 const table=new Map();
 for(const entry of [...timetable,...(Array.isArray(details?.episodes)?details.episodes:[])]){
  if(Number(entry.season_number || season)!==season || !integer(entry.episode_number))continue;
  if(entry.air_date)table.set(Number(entry.episode_number),aired(entry.air_date));
 }
 const last=series.last_episode_to_air;
 if(aired(last?.air_date)){
  const airedSeason=integer(last.season_number);
  const known=Array.isArray(series.seasons)?series.seasons.find(entry=>Number(entry.season_number)===season):null;
  const count=season===airedSeason?integer(last.episode_number):
   season<airedSeason && aired(known?.air_date)?integer(known.episode_count):0;
  for(const episode of range(count))if(!table.has(episode))table.set(episode,true);
 }
 return [...table].filter(([,released])=>released).map(([episode])=>episode).sort((a,b)=>a-b);
}

function replaceLampacOption(L,items){
 const title=t('Онлайн');
 const lampac=item=>/^lampac$/i.test(String(item?.title || '').trim()) && typeof item.onSelect==='function';
 const nativeTitle=L.Lang?.translate?.('title_online');
 let hasOnline=items.some(item=>[title,nativeTitle,'Онлайн','Online'].includes(item?.title) && typeof item?.onSelect==='function');
 for(let index=0;index<items.length;index++){
  const item=items[index];
  if(!lampac(item) && !/^lampac$/i.test(String(item?.title || '').trim()))continue;
  if(!hasOnline && lampac(item)){items[index]={...item,title,subtitle:undefined};hasOnline=true;}
  else items.splice(index--,1);
 }
}

export function installCardWatchMenu(L,enabled){
 if(L.Listener?.send){
  const send=L.Listener.send;
  L.Listener.send=function(topic,event){
   const result=send.apply(this,arguments);
   if(topic==='full' && event?.type==='options' && Array.isArray(event.options) && enabled())replaceLampacOption(L,event.options);
   return result;
  };
 }
 if(!L.Select?.show)return;
 let activePoster, menuRevision=0;
 function rememberPoster(event){
  if(event.type==='hover:enter' && !event.target?.closest?.('.card__more,.card__menu'))return;
  const poster=event.target?.closest?.('.card');
  if(!poster || !enabled())return;
  activePoster=poster;
  queueMicrotask(()=>{if(activePoster===poster)activePoster=null;});
 }
 document.addEventListener('hover:long',rememberPoster,true);
 document.addEventListener('hover:enter',rememberPoster,true);
 const show=L.Select.show;
 L.Select.show=function(options,...args){
  const revision=++menuRevision;
  const poster=activePoster;
  const card=poster?.card_data || poster?._minimalCardData;
  const items=options?.items;
  if(!card || !enabled() || options.title!==L.Lang?.translate?.('title_action') ||
     !Array.isArray(items) || !items.some(item=>item?.where==='book' || item?.type==='book')){
   return show.call(this,options,...args);
  }
  activePoster=null;
  const onlineTitles=new Set([t('Онлайн'),L.Lang?.translate?.('title_online'),'Онлайн','Online','Lampac'].filter(Boolean).map(title=>title.toLowerCase()));
  const actions=items.filter(item=>!onlineTitles.has(String(item?.title || '').trim().toLowerCase()));
  const mark=manualWatchOption(L,card,options.onBack);
  const history=watchHistory(L),profile=history.profile(),screen=L.Activity?.active?.();
  const display=()=>{
   if(revision!==menuRevision || !poster.isConnected || screen!==L.Activity?.active?.() || profile!==history.profile())return;
   const remove=!screen?.friend_id && history.displayed(card)?{
    title:t('Убрать из истории просмотра'),
    onSelect(){
     const result=history.remove(card,profile);
     if(result==='hidden')L.Noty?.show?.(t('Скрыто из истории на этом устройстве'));
     if(typeof options.onBack==='function')options.onBack();
    }
   }:null;
   if(mark || remove){
    const bookmark=actions.findIndex(item=>item?.where==='book' || item?.type==='book');
    const position=bookmark>0 && actions[bookmark-1]?.separator?bookmark-1:bookmark;
    actions.splice(position,0,...[mark,remove].filter(Boolean));
   }
   return show.call(this,{...options,items:actions},...args);
  };
  if(!screen?.friend_id && !history.displayed(card) && history.lookupDisplayed(card,display))return;
  return display();
 };
}

export function manualWatchOption(L,card,back){
 const online=window.LampaView?.online;
 if(!online?.setManualWatch || !L.Timeline?.update || !card?.id)return null;
 const series=card.media_type!=='movie' && Boolean(card.name || card.original_name || card.media_type==='tv');
 const restore=()=>typeof back==='function'?back():L.Controller.toggle('content');
 if(!series){
  const marked=online.manualWatch(card,0,0);
  return {title:t(marked?'Снять отметку о просмотре фильма':'Отметить фильм просмотренным'),
   checked:marked,onSelect(){online.setManualWatch(card,0,[0],!marked);restore();}};
 }
 return {title:t('Отметить сезон просмотренным…'),onSelect:chooseSeason};

 function chooseSeason(){
  const profile=profileScope(L),activity=L.Activity.active?.();
  const current=()=>profileScope(L)===profile && L.Activity.active?.()===activity;
  const ready=fn=>setTimeout(()=>{if(current())fn();},0);
  const missing=()=>{L.Noty.show(t('Нет данных о вышедших сериях'));restore();};
  const shiki=card.source==='minimal_shiki';
  const tmdbId=integer(card.tmdb_id) || (shiki?integer(animeTarget(card)?.id):integer(card.id));
  const shikiRelease=shiki && shikiReleaseStatus(card);
  function show(full){
   const seasons=Array.isArray(full.seasons)?full.seasons.filter(row=>integer(row.season_number) &&
    (!row.air_date || aired(row.air_date))):[];
   if(!seasons.length && shikiRelease?.count)seasons.push({season_number:shikiRelease.season || 1});
   if(!seasons.length)return missing();
   const timetable=L.TimeTable?.get?.(full) || [];
   L.Select.show({title:t('Отметить сезон просмотренным…'),items:seasons.map(row=>{
    const season=integer(row.season_number);
    const episodes=releasedEpisodes(full,season,null,timetable);
    const read=online.reader(card),complete=episodes.length && episodes.every(episode=>read(season,episode).percent>=WATCHED_PERCENT);
    return {season,title:t('Сезон {0}',[season]),subtitle:complete?t('Просмотрено'):'',checked:!!complete};
   }),onSelect({season}){
    restore();
    function finish(details){
     if(!current())return;
     const episodes=releasedEpisodes(full,season,details,timetable);
     if(!episodes.length && shikiRelease?.count && season===(shikiRelease.season || 1))episodes.push(...range(shikiRelease.count));
     if(!episodes.length)return missing();
     const marked=episodes.every(episode=>online.manualWatch(card,season,episode));
     online.setManualWatch(card,season,episodes,!marked);
     L.Noty.show(t(marked?'Отметка сезона снята':'Сезон отмечен просмотренным'));
    }
    if(tmdbId)tmdbGet(L,'tv/'+tmdbId+'/season/'+season,{},details=>finish(Number(details?.season_number)===season?details:null),()=>finish(null),{life:60});
    else finish(null);
   },onBack:restore});
  }
  if(Array.isArray(card.seasons) && card.seasons.length && card.last_episode_to_air || !tmdbId)ready(()=>show(card));
  else tmdbGet(L,'tv/'+tmdbId,{},data=>ready(()=>show(Number(data?.id)===tmdbId?{...card,...data}:card)),()=>ready(()=>show(card)),{life:60});
 }
}
