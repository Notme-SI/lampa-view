import {text as t} from './i18n.js';
import tmdbGet from './tmdb.js';
import {profileScope} from './timeline-meta.cjs';
import {animeTarget} from './anime-index.js';
import {shikiReleaseStatus} from './series-status.js';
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

export function filterLampacCardOption(L,enabled){
 if(!L.Listener?.send)return;
 const send=L.Listener.send;
 L.Listener.send=function(topic,event){
  const result=send.apply(this,arguments);
  if(topic==='full' && event?.type==='options' && Array.isArray(event.options) && enabled()){
   for(let index=event.options.length-1;index>=0;index--){
    if(/^lampac$/i.test(String(event.options[index]?.title || '').trim()))event.options.splice(index,1);
   }
  }
  return result;
 };
}

export function manualWatchOption(L,card){
 const online=window.LampaView?.online;
 if(!online?.setManualWatch || !L.Timeline?.update || !card?.id)return null;
 const series=card.media_type!=='movie' && Boolean(card.name || card.original_name || card.media_type==='tv');
 const restore=()=>L.Controller.toggle('content');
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
