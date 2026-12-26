import episodeAlerts from './episode-alerts.js';
import {readCache,writeCache} from './transient-cache.js';
import flag from './storage-flag.js';
import {activeCard} from './card-activity.js';
import {WATCHED_PERCENT} from './watch-threshold.js';
import {text as lampaViewText} from './i18n.js';
import tmdbGet from './tmdb.js';
import {namedSeason} from './episode-metadata.js';
import {animeSeasonTitle,groupedAnimeRelease} from './anime-release.js';
import {animeBroadcastRanges,animeTarget,broadcastEpisode} from './anime-index.js';
import {isAnime} from './metadata.js';
import watchHistory,{latestEpisode} from './watch-history.js';
export const watchedCheckIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>';
const day=value=>String(value || '').slice(0,10);
function absoluteAnimeId(card){
 const target=animeTarget(card);
 return target?.type==='tv' && target.release.absolute && !target.release.season?target.id:0;
}
export function shikiReleaseStatus(data={},linkedSeries){
 const absoluteId=data.source==='minimal_shiki'?absoluteAnimeId(data):0;
 if(absoluteId && Number(linkedSeries?.id)===absoluteId){
  const status=canonicalReleaseStatus({...linkedSeries,minimal_anime:true},[]);
  if(status)return status;
 }
 const kind=data.kind || data.minimal_anime_kind;
 const mainSeries=data.media_type!=='movie' && (!kind || ['tv','tv_13','tv_24','ona'].includes(kind));
 // An entry with absolute episode numbering spans multiple seasons.
 const season=mainSeries && !absoluteId?
  Number(data.minimal_franchise_season || data.minimal_release_season) ||
   animeSeasonTitle(data.original_name || data.original_title || data.name) || animeSeasonTitle(data.russian || data.title):0;
 const total=Math.max(0,Number(data.episodes)||0),count=Math.max(0,Number(data.episodes_aired)||0) || (data.status==='released'?total:0);
 return season || count?{season,count,total:Math.max(total,count)}:null;
}
export function requestShikiRelease(L,card,done){
 const api=L.Api?.sources?.minimal_shiki,id=card.shikimori_id || card.id;
 const absoluteId=absoluteAnimeId(card),read=absoluteId?api?.metadata:api?.release || api?.metadata;
 function receive(json){
  const data=Number(json?.id)===Number(card.id)?{...card,...json,source:'minimal_shiki'}:card;
  const finish=linked=>done(json,shikiReleaseStatus(data,linked));
  if(absoluteId)tmdbGet(L,'tv/'+absoluteId,{},finish,()=>finish(),{life:60});
  else finish();
 }
 if(read)read(id,receive,()=>receive(null));
 else receive(null);
}
export function episodeCaption(season,episode){
 return season>0?lampaViewText('{0} серия · {1} сезон',[episode,season]):lampaViewText('Серия {0}',[episode]);
}
export function detailEpisodeCaption(season,episode){
 return [season>0?lampaViewText('Сезон {0}',[season]):'',episode>0?lampaViewText('Серия {0}',[episode]):''].filter(Boolean).join(' · ');
}
export function releaseCaption({count,total,season},displaySeason=season){
 const partial=total>count;
 const episodes=count?(partial?lampaViewText('Серия ')+count+'/'+total:lampaViewText('Серий ')+count):'';
 return [episodes,displaySeason?lampaViewText('Сезон {0}',[displaySeason]):''].filter(Boolean).join(' · ');
}
export function releaseStatus(data={},episodes=[],today=day(new Date().toISOString())){
 if(data.source==='minimal_shiki')return shikiReleaseStatus(data);
 return canonicalReleaseStatus(data,episodes,today);
}
function canonicalReleaseStatus(data={},episodes=[],today=day(new Date().toISOString())){
 const aired=episodes.filter(e=>Number(e.season_number)>0 && Number(e.episode_number)>0 && e.air_date && day(e.air_date)<=today);
 const last=data.last_episode_to_air;
 if(last && Number(last.season_number)>0 && last.air_date && day(last.air_date)<=today)aired.push(last);
 if(!aired.length)return null;
 const ranges=animeBroadcastRanges(data);
 if(ranges.length>1 && aired.every(row=>Number(row.season_number)===1)){
  const latest=Math.max(...aired.map(row=>Number(row.episode_number)||0)),broadcast=broadcastEpisode(data,1,latest,ranges);
  if(broadcast.total)return {season:broadcast.season,count:broadcast.episode,total:broadcast.total};
 }
 const season=Math.max(...aired.map(e=>Number(e.season_number))),rows=aired.filter(e=>Number(e.season_number)===season);
 let count=Math.max(...rows.map(e=>Number(e.episode_number)));const detail=(Array.isArray(data.seasons)?data.seasons:[]).find(s=>Number(s.season_number)===season);
 const total=Number(detail && detail.episode_count)||0;
 if(isAnime(data) && total>0 && count>total){const before=(data.seasons || []).filter(s=>Number(s.season_number)>0 && Number(s.season_number)<season),offset=before.reduce((sum,s)=>sum+(Number(s.episode_count)||0),0);if(before.length===season-1 && before.every(s=>Number(s.episode_count)>0) && count-offset>0 && count-offset<=total)count-=offset;}
 return {season,count,total:Math.max(count,total)};
}
export function episodeLabel(text){
 const value=String(text || '').trim(),match=value.match(/^(\d+)\s*[-–]\s*|^(?:Эпизод|Серия|Episode)\s*(\d+)/i);
 return match?lampaViewText("Серия {0}", [Number(match[1] || match[2])]):value;
}
export const watchClock=value=>{
 const seconds=Math.floor(Number(value)||0);if(seconds<=0)return '00:00';
 const minutes=Math.floor(seconds/60),tail=String(seconds%60).padStart(2,'0');
 return minutes>=60?Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')+':'+tail:String(minutes).padStart(2,'0')+':'+tail;
};
export function completedSeason(L,card,online,progress){
 const total=progress?.total || (Array.isArray(card.seasons)?Number(card.seasons.find(row=>Number(row.season_number)===progress?.season)?.episode_count)||0:0);
 if(!progress || !total || !online?.seasonWatched || Number(card.next_episode_to_air?.season_number)===progress.season)return false;
 const released=canonicalReleaseStatus(card,L.TimeTable?.get?.(card) || []);
 const ended=released && (released.season>progress.season || released.season===progress.season && released.count>=total);
 return !!ended && online.seasonWatched(card,progress.season,total);
}
export function bannerSeriesCompletion(L,card,online,season,visibleSeen){
 const seasons=(Array.isArray(card.seasons)?card.seasons:[]).filter(row=>Number(row.season_number)>0);
 const selected=seasons.find(row=>Number(row.season_number)===season);
 const total=Number(selected?.episode_count);
 const seen=new Set(visibleSeen);
 const currentComplete=Number.isInteger(total) && total>0 && total<=500 &&
  Number(card.next_episode_to_air?.season_number)!==season &&
  (Array.from({length:total},(_,i)=>i+1).every(episode=>seen.has(episode)) ||
   completedSeason(L,card,online,{season,total}));
 if(!currentComplete)return 'Доступные серии просмотрены';
 const terminal=/^(?:ended|canceled|cancelled)$/i.test(String(card.status || '').trim());
 const count=Number(card.number_of_seasons);
 const allSeasons=terminal && !card.next_episode_to_air && Number.isInteger(count) && count>0 && seasons.length===count &&
  Array.from({length:count},(_,i)=>i+1).every(number=>{
   if(number===season)return true;
   const episodes=Number(seasons.find(row=>Number(row.season_number)===number)?.episode_count);
   return !!online?.seasonWatched?.(card,number,episodes);
  });
 return allSeasons?'Сериал просмотрен':'Сезон просмотрен';
}
function restoreWatchMeter(node){
 // Return the original timeline to its owner before reconciling native history.
 // Moving this node preserves Timeline.update and its data-hash subscriptions.
 for(const overlay of node.querySelectorAll('.card__view>.pt-card-watch__meter,.card__view>.pt-card-watch__badge')){
  if(overlay.ptWatchRow?.isConnected)overlay.ptWatchRow.appendChild(overlay);else overlay.remove();
 }
}
function watchFooter(L,node,data,series){
 const slot=node.querySelector('.pt-card-watch');let wrap=node.querySelector('.card-watched');
 if(!slot)return;
 restoreWatchMeter(node);
 function clearProgress(){
  slot.classList.toggle('pt-card-watch--has-progress',false);
  slot.classList.toggle('pt-card-watch--complete',false);
  slot.removeAttribute('data-watch-state');
 }
 const state=window.LampaView && window.LampaView.online;
 const shared=series?latestEpisode(data,state,watchHistory(L).entry(data)):null;
 const savedBadge=node.querySelector('.pt-card-watch__episode-only');
 if(series && shared && !shared.hash){
  if(wrap)wrap.classList.add('pt-card-watch--empty');clearProgress();
  const coords=broadcastEpisode(data,shared.season,shared.episode),badge=savedBadge || document.createElement('div');
  badge.className='pt-card-watch__badge pt-card-watch__episode-only';badge.textContent=episodeCaption(coords.season,coords.episode);
  if(!savedBadge)node.querySelector('.card__view')?.appendChild(badge);
  slot.classList.add('pt-card-watch--has-progress');return;
 }
 savedBadge?.remove();
 const target=shared;
 const title=data.original_title || data.original_name || data.title || data.name || '';
 const targetHash=target && (target.season!==shared.season || target.episode!==shared.episode)?L.Utils.hash([target.season,target.season>10?':':'',target.episode,title].join('')):shared && shared.hash;
 // Manual completion and native playback use the same persisted timeline.
 // They must remain visible even when native timetable has no watched overlay.
 if(series && state && state.lastWatched && !shared){if(wrap)wrap.classList.toggle('pt-card-watch--empty',true);clearProgress();return;}
 const hash=value=>L.Utils && L.Utils.hash?L.Utils.hash(value):value;
 const view=key=>{
  // A cached native card/timeline can outlive a cleared storage record.
  // Storage is authoritative when the host exposes its active profile file.
  if(L.Timeline && L.Timeline.filename && L.Storage && L.Storage.get){
   const records=L.Storage.get(L.Timeline.filename(),{}) || {},raw=records[key];
   if(!raw || !(typeof raw==='number'?raw:Number(raw.percent) || Number(raw.time)))return null;
   const saved=typeof raw==='number'?{percent:raw,time:0,duration:0}:raw;
   return {...(L.Timeline.view?L.Timeline.view(key):{}),...saved,hash:key};
  }
  return L.Timeline && L.Timeline.view?L.Timeline.view(key):null;
 };
 // Movie progress must not depend on the native hover overlay already existing.
 const movieSaved=!series && (state && state.reader?state.reader(data)(0,0):[data.original_title,data.title].filter(Boolean).map(title=>view(hash(title))).find(value=>value && (value.percent || value.time)));
 const favorite=L.Favorite,synced=L.Account && L.Account.Permit && L.Account.Permit.sync;
 // check() is the local list even while CUB sync is enabled. cloud() follows
 // the current profile's bookmarks, including removal on another device.
 const marks=!series && favorite?(synced && favorite.cloud?favorite.cloud(data):favorite.check?favorite.check(data):null):null;
 // Native `wath` is the independent Watch later list, never a watched mark.
 const movieMarked=marks && marks.viewed;
 const movieTime=movieMarked?{hash:hash(title),percent:100,time:0,duration:0}:movieSaved && (movieSaved.percent || movieSaved.time)?movieSaved:null;
 if((shared || movieTime) && !wrap){wrap=document.createElement('div');wrap.className='card-watched';wrap.innerHTML='<div class="card-watched__inner"><div class="card-watched__body"></div></div>';slot.appendChild(wrap);}
 if(!wrap){clearProgress();return;}
 for(const other of slot.querySelectorAll('.card-watched'))if(other!==wrap)other.remove();
 // Move the original timeline, keeping its native updates and destroy lifecycle.
 if(wrap.parentNode!==slot)slot.appendChild(wrap);
 let row=Array.from(wrap.querySelectorAll('.card-watched__item')).find(item=>{const line=item.querySelector('.time-line');return line && (!shared || line.getAttribute('data-hash')===String(targetHash));});
 if(movieTime && !row && L.Timeline && L.Timeline.render){
  const rendered=L.Timeline.render(movieTime),line=rendered && (rendered.nodeType?rendered:rendered[0]);
  if(line){row=document.createElement('div');row.className='card-watched__item';row.appendChild(line);(wrap.querySelector('.card-watched__body') || wrap).appendChild(row);}
 }
 if(shared && !row && L.Timeline && L.Timeline.render){
  const rendered=L.Timeline.render({...L.Timeline.view(targetHash),hash:targetHash,...(target?{percent:target.percent,time:target.time}:{})}),line=rendered && (rendered.nodeType?rendered:rendered[0]);
  if(line){row=document.createElement('div');row.className='card-watched__item';const span=document.createElement('span');span.textContent=lampaViewText("Серия {0}", [shared.episode]);row.appendChild(span);row.appendChild(line);(wrap.querySelector('.card-watched__body') || wrap).appendChild(row);}
 }
 // Native timetable slicing can drop an older-season watch row entirely.
 // Restore only an existing saved timeline, using Lampa's own render/updates.
 if(!row && series && L.Timeline && L.Timeline.render){
  const last=L.Storage && L.Storage.get?L.Storage.get('online_watched_last','{}') || {}:{},history=last[hash(data.original_title)];
  if(history && Number(history.season)>0 && Number(history.episode)>0){
   const season=Number(history.season),episode=Number(history.episode),time=view(hash([season,season>10?':':'',episode,data.original_title].join('')));
   if(time && time.percent){
    const rendered=L.Timeline.render(time),line=rendered && (rendered.nodeType?rendered:rendered[0]);
    if(line){row=document.createElement('div');row.className='card-watched__item';const span=document.createElement('span');span.textContent=lampaViewText("Серия {0}", [episode]);row.appendChild(span);row.appendChild(line);(wrap.querySelector('.card-watched__body') || wrap).appendChild(row);}
   }
  }
 }
 if(!row){wrap.classList.toggle('pt-card-watch--empty',true);clearProgress();return;}
 wrap.querySelectorAll('.card-watched__item').forEach(item=>item.classList.toggle('pt-card-watch__current',item===row));
 let summary=row.querySelector('.pt-card-watch__row');
 if(!summary){summary=document.createElement('div');summary.className='pt-card-watch__row pt-card-watch__badge';summary.innerHTML='<span class="pt-card-watch__icon" aria-hidden="true"></span><span class="pt-card-watch__copy"><span class="pt-card-watch__label"></span><span class="pt-card-watch__time"></span></span>';row.insertBefore(summary,row.firstChild);}
 const nativeLabel=row.querySelector(':scope > span'),text=nativeLabel && nativeLabel.textContent || '';
 let label='',timeline=null,watchSeason=0,watchEpisode=0;
 const progressHash=row.querySelector('.time-line').getAttribute('data-hash');
 if(progressHash)timeline=view(progressHash);
 if(shared){watchSeason=shared.season;watchEpisode=shared.episode;timeline=shared;}else if(series){
  const match=text.match(/^(\d+)\s*[-–]|(?:Эпизод|Серия|Episode)\s*(\d+)/i),episode=match && Number(match[1] || match[2]);
  const table=L.TimeTable && L.TimeTable.get?L.TimeTable.get(data) || []:[];
  let season=0;
  for(const ep of table){
   if(Number(ep.episode_number)!==episode)continue;
   const key=hash([ep.season_number,ep.season_number>10?':':'',episode,data.original_title].join(''));
   if(progressHash && String(key)!==progressHash)continue;
   const time=view(key);
   if(time && (time.percent || time.time)){season=Number(ep.season_number);timeline=time;}
  }
  if(!season && episode){
   const last=L.Storage && L.Storage.get?L.Storage.get('online_watched_last','{}') || {}:{};
   const history=last[hash(data.original_title)];
   if(history && Number(history.episode)===episode){const key=hash([Number(history.season),Number(history.season)>10?':':'',episode,data.original_title].join(''));if(!progressHash || String(key)===progressHash){season=Number(history.season)||0;timeline=view(key);}}
  }
  watchSeason=season;watchEpisode=episode;
  if(!episode)label=lampaViewText("Просмотрено");
 }else{
  if(movieTime)timeline=movieTime;
  else if(!progressHash)timeline=L.Timeline && L.Timeline.filename?view(hash(data.original_title)):L.Timeline && L.Timeline.watched?L.Timeline.watched(data,true):view(hash(data.original_title));
  if(Array.isArray(timeline))timeline=view(hash(data.original_title));
 }
 if(!timeline || !(Number(timeline.percent)>0 || Number(timeline.time)>0)){wrap.classList.toggle('pt-card-watch--empty',true);clearProgress();return;}
 wrap.classList.toggle('pt-card-watch--empty',false);
 slot.classList.toggle('pt-card-watch--has-progress',true);
 const seasonComplete=series && completedSeason(L,data,state,shared);
 const complete=series?seasonComplete:Number(timeline.percent)>=WATCHED_PERCENT;
 const episodeComplete=series && Number(timeline.percent)>=WATCHED_PERCENT;
 const hideProgress=complete || episodeComplete;
 slot.classList.toggle('pt-card-watch--complete',hideProgress);
 const savedProgress=target || timeline;
 const shown=state?.displayProgress?.(data,savedProgress) || savedProgress;
 const broadcast=series && broadcastEpisode(data,watchSeason,watchEpisode);
 if(complete)label=series?lampaViewText("Сезон {0} просмотрен", [broadcast.season]):lampaViewText("Фильм просмотрен");
 else if(watchEpisode)label=episodeCaption(broadcast.season,broadcast.episode);
 slot.dataset.watchState=complete?'complete':'progress';
 // Keep the native timeline node and subscriptions. Only the status and its
 // real saved time move into the small poster badge.
 const line=row.querySelector('.time-line');let meter=row.querySelector('.pt-card-watch__meter');
 if(!meter){meter=document.createElement('div');meter.className='pt-card-watch__meter';row.appendChild(meter);}
 if(line.parentNode!==meter)meter.appendChild(line);
 const timestamp=row.querySelector('.pt-card-watch__time'),copy=summary.querySelector('.pt-card-watch__copy');if(timestamp.parentNode!==copy)copy.appendChild(timestamp);
 line.classList.toggle('hide',false);
 const fill=row.querySelector('.time-line>div'),width=(hideProgress?100:Math.min(100,Math.max(0,Number(shown.percent)||0)))+'%';
 if(fill && fill.style.width!==width)fill.style.width=width;
 const time=hideProgress || !Number(shown.time)?'':watchClock(shown.time),name=summary.querySelector('.pt-card-watch__label'),stamp=row.querySelector('.pt-card-watch__time'),icon=summary.querySelector('.pt-card-watch__icon');
 if(name.textContent!==label)name.textContent=label;
 // Finishing one episode is enough for its check mark. A partial episode has
 // a real timecode and no history/clock icon, regardless of the series status.
 icon.hidden=!hideProgress || !label;
 if(icon.dataset.state!=='complete'){icon.dataset.state='complete';icon.innerHTML=watchedCheckIcon;}
 if(stamp.textContent!==time)stamp.textContent=time;
 meter.ptWatchRow=row;
 if(!hideProgress)node.querySelector('.card__view')?.appendChild(meter);
 const summaryTitle=[label,time].filter(Boolean).join(', ');
 if(summary.title!==summaryTitle)summary.title=summaryTitle;
 summary.hidden=!label && !time;
 summary.dataset.watchState=hideProgress?'complete':'progress';
 summary.ptWatchRow=row;
 node.querySelector('.card__view')?.appendChild(summary);
}
// Focused and history series share metadata and bounded request slots.
// Native timetable data and native watch history remain authoritative.
export default function seriesStatus(L,schedule,inHistory=()=>false,shareRelease=()=>false){
 const alerts=episodeAlerts(L);
 const cards=new WeakMap(),cache=new Map(),pending=new Map(),queue=[];let running=0,saveTimer;
 const storage='minimal_series_release_v5',lifetime=900000,retention=86400000;
 const snapshots='minimal_release_snapshot_v1';
 let disk=[];
 try{disk=JSON.parse(window.localStorage.getItem(snapshots) || '[]');}catch(e){}
 const session=L.Storage && L.Storage.get?readCache(L,storage,[]):[];
 const saved=[...(Array.isArray(disk)?disk:[]),...(Array.isArray(session)?session:[])].filter(pair=>
  Array.isArray(pair) && Number.isFinite(pair[1]?.at) && pair[1].at<=Date.now() && pair[1].details &&
  (!pair[1].dates || Array.isArray(pair[1].dates))).sort((a,b)=>a[1].at-b[1].at);
 // A previous session can paint immediately but must revalidate in the background.
 for(const [key,entry] of saved){
  if(typeof key!=='string' || Date.now()-entry.at>=retention)continue;
  cache.delete(key);cache.set(key,entry);
  if(cache.size>80)cache.delete(cache.keys().next().value);
 }
 const cold=new Set(cache.keys());
 if(Array.isArray(session))for(const pair of session){
  if(Array.isArray(pair) && pair[1]?.at===cache.get(pair[0])?.at)cold.delete(pair[0]);
 }
 const cacheKey=data=>(data.source==='minimal_shiki'?'shiki-seasoned':'tmdb')+':'+data.id+':'+(L.Storage && L.Storage.get?L.Storage.get('language','ru'):'ru');
 function persist(){
  clearTimeout(saveTimer);saveTimer=null;
  const rows=Array.from(cache).filter(([,entry])=>entry.details).slice(-80);
  writeCache(L,storage,rows);
  // Only release metadata, never viewer progress. Bound the persistent copy.
  let size=0;
  const compact=[];
  for(const [key,entry] of rows.reverse()){
   const row=[key,{at:entry.at,value:entry.value,details:entry.details,dates:(entry.dates || []).slice(-64)}];
   const length=JSON.stringify(row).length;
   if(size+length<=320000){compact.unshift(row);size+=length;}
  }
  try{window.localStorage.setItem(snapshots,JSON.stringify(compact));}catch(e){}
 }
 function save(){clearTimeout(saveTimer);saveTimer=setTimeout(persist,150);}
 if(typeof window!=='undefined')window.addEventListener?.('pagehide',()=>{if(saveTimer)persist();});
 function detailsOnly(json){if(json.source==='minimal_shiki')return {id:json.id,source:json.source,episodes:json.episodes,episodes_aired:json.episodes_aired,status:json.status,minimal_release_season:json.minimal_release_season};return {id:json.id,number_of_seasons:json.number_of_seasons,seasons:(Array.isArray(json.seasons)?json.seasons:[]).map(s=>({season_number:s.season_number,name:s.name,episode_count:s.episode_count,air_date:s.air_date})),last_episode_to_air:json.last_episode_to_air,next_episode_to_air:json.next_episode_to_air,episode_run_time:json.episode_run_time};}
 function paint(node){
  const data=cards.get(node),focused=node.matches('.focus,.hover,.pt-card-pointer,.pt-card-touch');
  if(!data)return;
  const view=node.querySelector('.card__view');if(!view)return;
  const series=data.media_type!=='movie' && !!(data.name || data.original_name || data.first_air_date || data.media_type==='tv');
  const history=series && inHistory(node);
  const key=cacheKey(data),entry=cache.get(key),age=entry?Date.now()-entry.at:Infinity;
  const fresh=entry && !cold.has(key) && (age<(entry.details?(history?120000:lifetime):60000) || entry.retryAt>Date.now());
  const known=age<retention && entry,facts=known?.value;
  const details=known?.details,historyData=details?{...data,last_episode_to_air:details.last_episode_to_air || data.last_episode_to_air,next_episode_to_air:details.next_episode_to_air,episode_run_time:details.episode_run_time || data.episode_run_time,number_of_seasons:details.number_of_seasons || data.number_of_seasons,seasons:Array.from(new Map([...(Array.isArray(data.seasons)?data.seasons:[]),...(Array.isArray(details.seasons)?details.seasons:[])].map(season=>[Number(season.season_number),season])).values())}:data;
  const fetchable=series && (!data.source || ['cub','tmdb','trakt','minimal_shiki'].includes(data.source)) && Number(data.id)>0;
  // Saved coordinates are useful immediately. A finished episode is not proof
  // of a finished season; only verified season metadata may upgrade its label.
  watchFooter(L,node,historyData,series);
  const badge=node.querySelector('.pt-release-count');
  if(!history)badge?.remove();
  if(!series || !focused && !history)return;
  const table=L.TimeTable && L.TimeTable.get?L.TimeTable.get(data) || []:[];
  const dates=[...table,...(known?.dates || [])];
  if(historyData.last_episode_to_air)dates.push(historyData.last_episode_to_air);
  const local=releaseStatus(historyData,dates);
  const available=!facts || local && (local.season>facts.season || local.season===facts.season && local.count>facts.count)?local:facts;
  if(history){
   const count=alerts(historyData,available,window.LampaView?.online,dates);
   if(count){
    const indicator=badge || document.createElement('span');
    if(!badge){indicator.className='pt-release-count';(node.querySelector('.card__view') || node).appendChild(indicator);}
    if(indicator.textContent!==String(count)){
     indicator.textContent=String(count);
     indicator.setAttribute('aria-label',lampaViewText('Новые серии: {0}',[count]));
    }
   }else badge?.remove();
  }
  let box=view.querySelector('.pt-series-status');
  if((focused || history) && available && flag(L,'card_episodes',true)){
   if(!box){box=document.createElement('div');box.className='pt-series-status';view.appendChild(box);}
   const group=namedSeason(historyData,available.season),published=group?Number((group.match(/\d+/)||[])[0]):0;
   const text=releaseCaption(available,published || available.season);
   if(box.textContent!==text)box.textContent=text;
   if(box.title!==text)box.title=text;
  }else if(box)box.remove();
  // Release metadata stays independent of the native watch timeline below the cover.
  if(!fresh && !pending.has(key) && fetchable && queue.length<(history?48:8)){const task={key,data,nodes:new Set([node])};pending.set(key,task);if(focused)queue.unshift(task);else queue.push(task);pump();}
  else if(pending.has(key)){
   const task=pending.get(key);task.nodes.add(node);
   if(focused){
    const i=queue.indexOf(task);
    if(i>0){queue.splice(i,1);queue.unshift(task);}
   }
  }
 }
 function pump(){
  while(running<(document.body.classList.contains('pt-tv')?1:2) && queue.length){const task=queue.shift();
   if(![...task.nodes].some(activeCard)){pending.delete(task.key);continue;}
   running++;let done=false;
   const finish=(json,display,dates=[])=>{
    if(done)return;
    done=true;running--;pending.delete(task.key);cold.delete(task.key);
    const table=L.TimeTable?.get?.(task.data) || [],old=cache.get(task.key);
    const valid=json && Number(json.id)===Number(task.data.id);
    const details=valid?detailsOnly(json):null;
    const value=display || releaseStatus(valid?{...task.data,...json}:task.data,table);
    const keep=old?.details && Date.now()-old.at<retention;
    if(keep && (!valid || !value?.count && old.value?.count)){
     old.retryAt=Date.now()+60000;
    }else{
     if(keep && details && !details.seasons?.length && old.details.seasons?.length)details.seasons=old.details.seasons;
     cache.delete(task.key);
     cache.set(task.key,{at:Date.now(),dates:dates.length?dates:keep && old.dates || [],details,value});
    }
    if(cache.size>80)cache.delete(cache.keys().next().value);
    save();
    for(const node of task.nodes)if(activeCard(node) && (inHistory(node) || node.matches('.focus,.hover,.pt-card-pointer,.pt-card-touch')))schedule(node);
    pump();
   };
   if(task.data.source==='minimal_shiki'){requestShikiRelease(L,task.data,(json,status)=>finish(json && {...json,source:'minimal_shiki'},status));continue;}
   const receive=json=>{
    const card={...task.data,...json};
    // A season book may be much slower than the title. Paint dated facts
    // immediately when the broadcast mapping is known, then refine the result.
    if(json && Number(json.id)===Number(task.data.id) && json.last_episode_to_air &&
       (!isAnime(card) || Number(json.number_of_seasons)!==1 || animeBroadcastRanges(card).length>1)){
     const value=releaseStatus(card),previous=cache.get(task.key);
     if(value?.count && (!previous?.value || value.season>previous.value.season ||
       value.season===previous.value.season && value.count>previous.value.count)){
      cache.set(task.key,{at:Date.now(),details:detailsOnly(json),dates:previous?.dates || [],value});
      save();
      for(const node of task.nodes)if(activeCard(node) && (inHistory(node) || node.matches('.focus,.hover,.pt-card-pointer,.pt-card-touch')))schedule(node);
     }
    }
    const airDates=(rows,season)=>Number(rows?.season_number)===season && Array.isArray(rows.episodes_original || rows.episodes)?
     (rows.episodes_original || rows.episodes).filter(e=>Number(e.season_number)===season && e.air_date).map(({season_number,episode_number,air_date})=>({season_number,episode_number,air_date})):[];
    if(json && Number(json.id)===Number(task.data.id) && isAnime(card) && Number(json.number_of_seasons)===1 && L.Utils && L.Utils.splitEpisodesIntoSeasons){
     tmdbGet(L,'tv/'+task.data.id+'/season/1',{},season=>{const base=window.LampaView && window.LampaView.animeBase;
      const complete=status=>finish(json,status || groupedAnimeRelease(L,card,season),airDates(season,1));
      if(base && base.status)base.status(card,season,complete);else complete();},()=>finish(json),{life:60});
    }else if(json && Number(json.id)===Number(task.data.id) && [...task.nodes].some(inHistory)){
     const next=card.next_episode_to_air,latest=card.last_episode_to_air;
     const due=next?.air_date && day(next.air_date)<=day(new Date().toISOString());
     const season=Number((due?next:latest)?.season_number);
     const read=window.LampaView?.online?.reader?.(card);
     const n=Number(latest?.episode_number);
     const needDates=read && n>1 && !(read(season,n)?.percent>=WATCHED_PERCENT) &&
      !(read(season,n-1)?.percent>=WATCHED_PERCENT) && read(season,1)?.percent>=WATCHED_PERCENT;
     if(!season || !due && !needDates){finish(json);return;}
     tmdbGet(L,'tv/'+task.data.id+'/season/'+season,{},rows=>{
      const dates=airDates(rows,season);
      finish(json,null,dates);
     },()=>finish(json),{life:60});
    }else finish(json);
   };
   const direct=()=>tmdbGet(L,'tv/'+task.data.id,{},receive,()=>finish(null),{life:60});
   if(!shareRelease(task.data,json=>json?receive(json):direct()))direct();
  }
 }
 // Reconcile existing captions after sync/removal without fetching metadata
 // for every card. A newly changed native favorite also gets its first caption.
 if(L.Listener && L.Listener.follow){
  let scheduled=false,all=false;
  const changed=new Set();
  const refreshWatchCards=event=>{
   if(event.card?.id)changed.add(String(event.card.id));else all=true;
   if(scheduled)return;
   scheduled=true;
   (typeof requestAnimationFrame==='function'?requestAnimationFrame:fn=>fn())(()=>{
    scheduled=false;
    const current=L.Activity?.active?.()?.movie;
    if(current?.id && (current.name || current.media_type==='tv') && (all || changed.has(String(current.id)))){
     const snapshot=cache.get(cacheKey(current));
     const known=snapshot?.details && Date.now()-snapshot.at<lifetime?snapshot.details:null;
     const card=known?{...current,...known}:current;
     const aired=releaseStatus(card,L.TimeTable?.get?.(card) || []);
     if(aired)alerts(card,aired,window.LampaView?.online,[...(L.TimeTable?.get?.(card) || []),...(known && snapshot.dates || []),...(card.last_episode_to_air?[card.last_episode_to_air]:[])]);
    }
    const nodes=new Set();
    for(const element of document.querySelectorAll('.card.focus,.card.hover,.card.pt-card-pointer,.card.pt-card-touch,.card__view>.pt-card-watch__meter,.pt-release-count,.pt-card-watch')){
     const node=element.closest('.card'),data=cards.get(node);
     if(!data || !activeCard(node))continue;
     if(!element.classList.contains('pt-card-watch') || element.classList.contains('pt-card-watch--has-progress') ||
        changed.has(String(data.id)) || all && inHistory(node))nodes.add(node);
    }
    changed.clear();all=false;
    for(const node of nodes)schedule(node);
   });
  };
  L.Listener.follow('state:changed',event=>{
   if(event.target==='timeline' || event.target==='favorite')refreshWatchCards(event);
  });
  L.Listener.follow('activity',event=>{
   if(event.type==='start')refreshWatchCards(event);
  });
 }
 return {track(node,data){
  cards.set(node,data);
  if(!node.querySelector('.pt-card-watch')){const slot=document.createElement('div');slot.className='pt-card-watch';node.appendChild(slot);}
 },paint};
}
