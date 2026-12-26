import watchHistory from './watch-history.js';
import {confirmWatchReset} from './watch-menu.js';
import {text as t} from './i18n.js';
import tmdbGet from './tmdb.js';
import {profileScope} from './timeline-meta.cjs';
import {animeTarget} from './anime-index.js';
import episodeAlerts from './episode-alerts.js';
import {episodeCaption,shikiReleaseStatus} from './series-status.js';
import {WATCHED_PERCENT} from './watch-threshold.js';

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
 let activePoster;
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
  const reset=historyResetOption(L,card,options.onBack);
  if(mark){
   const bookmark=actions.findIndex(item=>item?.where==='book' || item?.type==='book');
   const position=bookmark>0 && actions[bookmark-1]?.separator?bookmark-1:bookmark;
   const alerts=releaseAlertOption(L,card,options.onBack);
   actions.splice(position,0,mark,...(reset?[reset]:[]),...dismissAlertOptions(L,card,options.onBack),...(alerts?[alerts]:[]));
  }
  return show.call(this,{...options,items:actions},...args);
 };
}

export function dismissAlertOptions(L,card,back){
 if(!card?.id || card.media_type==='movie' || L.Activity?.active?.()?.friend_id)return [];
 const history=watchHistory(L),scope=history.profile(),alerts=episodeAlerts(L),rows=alerts.pending(card);
 if(!rows.length)return [];
 const close=()=>{L.Select.hide();if(typeof back==='function')back();else L.Controller.toggle('content');};
 function dismiss(selected){
  if(scope===history.profile() && !history.muted(card))alerts.dismiss(card,selected);
  close();
 }
 const title=t('Убрать уведомление о серии');
 return [{title,onSelect(){
  L.Select.show({title,items:rows.map(pair=>({title:episodeCaption(card.source==='minimal_shiki'?0:pair[0],pair[1]),pair})),
   onSelect:item=>dismiss([item.pair]),onBack:close});
 }},{title:t('Убрать все текущие уведомления'),onSelect:()=>dismiss(rows)}];
}

export function releaseAlertOption(L,card,back){
 if(!card?.id || card.media_type==='movie' || !(card.name || card.original_name || card.media_type==='tv'))return null;
 const history=watchHistory(L),scope=history.profile(),muted=history.muted(card);
 return {title:t(muted?'Включить уведомления о новых сериях':'Отключить уведомления о новых сериях'),onSelect(){
  if(history.profile()===scope)history.mute(card,!muted);
  if(typeof back==='function')back();else L.Controller.toggle('content');
 }};
}

export function historyResetOption(L,card,back){
 const {online,watchHistory}=window.LampaView || {};
 if(!card?.id || !online?.clearTitleProgress || !L.Favorite?.remove)return null;
 const activity=L.Activity.active?.();
 if(activity?.friend_id)return null;
 const bookmark=L.Favorite.check?.(card)?.history;
 const inHistory=bookmark || watchHistory?.contains(card);
 if(!inHistory && !online.hasExactProgress?.(card) && !online.lastWatched?.(card))return null;
 const scope=profileScope(L);
 const restore=()=>{L.Select.hide();if(typeof back==='function')back();else L.Controller.toggle('content');};
 const option={title:inHistory?t('Убрать из истории и сбросить прогресс'):t('Сбросить прогресс'),
  warning:t('Время просмотра и отметки этого произведения будут сброшены. Другие закладки сохранятся.'),
  onSelect(){
   confirmWatchReset(L,option,restore,()=>{
    if(profileScope(L)===scope && activity===L.Activity.active?.()){
     online.clearTitleProgress(card);
     if(inHistory)L.Favorite.remove('history',card);
    }
    restore();
   });
  }};
 return option;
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
