import {WATCHED_PERCENT} from './watch-threshold.js';
import watchHistory from './watch-history.js';

const store='lampa_view_episode_alerts_v1';
const positive=n=>Number.isSafeInteger(n) && n>0 && n<=5000;

// Keep the release frontier and only the still unseen coordinates. Once a
// coordinate has been consumed a stale timeline cannot resurrect its badge.
export function updateAlerts(previous,release,seasons,read,now,dates=[]){
 const season=Number(release?.season),count=Number(release?.count);
 if(!positive(season) || !positive(count) || typeof read!=='function')return previous;
 if(previous && (season<previous.season || season===previous.season && count<previous.count))return previous;
 const watched=(s,e)=>Number(read(s,e)?.percent)>=WATCHED_PERCENT;
 const totals=new Map((Array.isArray(seasons)?seasons:[]).map(s=>[Number(s.season_number),Number(s.episode_count)]));
 if(!previous){
  // A pre-upgrade timeline may already have been complete before the
  // next release. Reconstruct that day only from dated, contiguous marks.
  if(dates.length && !watched(season,count)){
   const released=new Map(dates.map(row=>[Number(row.season_number)+':'+Number(row.episode_number),Date.parse(row.air_date)]));
   let last=0;
   const pending=[];
   // Legacy progress may be limited to the currently selected season.
   for(let e=1;e<=count;e++){
    const mark=read(season,e),date=released.get(season+':'+e);
    if(!pending.length && Number(mark?.percent)>=WATCHED_PERCENT){
     const time=Number(mark.updated)*(Number(mark.updated)<1e11?1000:1);
     if(!(time>0 && time<=now) || date>time)return;
     last=Math.max(last,time);
    }else{
     if(!last || !(date>last && date<=now))return;
     if(!(Number(mark?.percent)>=WATCHED_PERCENT))pending.push([season,e]);
    }
   }
   if(pending.length)return {season,count,pending,caughtUp:last};
  }
  // Do not infer completion of earlier seasons from the most recent episode.
  for(let s=season;s>=1;s--){
   const end=s===season?count:totals.get(s);
   if(!positive(end))return;
   for(let e=end;e>=1;e--)if(!watched(s,e))return;
  }
  return {season,count,pending:[],caughtUp:now};
 }
 const pending=previous.pending.filter(([s,e])=>!watched(s,e));
 for(let s=previous.season;s<=season;s++){
  const end=s===season?count:totals.get(s);
  if(!positive(end) || s===previous.season && end<previous.count)return previous;
  for(let e=s===previous.season?previous.count+1:1;e<=end;e++)if(!watched(s,e))pending.push([s,e]);
 }
 if(season===previous.season && count===previous.count && pending.length===previous.pending.length)return previous;
 return {season,count,pending,caughtUp:pending.length?previous.caughtUp:now};
}

const instances=new WeakMap();
export default function episodeAlerts(L){
 if(instances.has(L))return instances.get(L);
 let scope,records,key;
 function load(){
  const profile=watchHistory(L).profile() || 'local';
  if(scope===profile)return;
  scope=profile;key=store+'_'+(L.Utils?.hash?L.Utils.hash(scope):scope);
  const rows=L.Storage?.get?.(key,[]);
  records=new Map(Array.isArray(rows)?rows.filter(row=>Array.isArray(row)&&positive(row[1]?.season)&&positive(row[1]?.count)&&Array.isArray(row[1]?.pending)&&row[1].pending.every(p=>Array.isArray(p)&&positive(p[0])&&positive(p[1]))):[]);
 }
 function alerts(card,release,online,dates=[]){
  if(!card.id || !online?.reader)return 0;
  load();
  const id=(card.source==='minimal_shiki'?'shiki:':'tv:')+card.id;
  const old=records.get(id);

  if(!release?.count){
   if(!old?.pending.length)return 0;
   // A local completion can still clear an existing alert during an outage.
   release={season:old.season,count:old.count};
  }
  const raw=online.reader(card);
  const shiki=card.source==='minimal_shiki';
  const next=updateAlerts(old,shiki?{...release,season:1}:release,card.seasons,
   shiki?(s,e)=>raw(Number(release.season)||s,e)?.percent>=WATCHED_PERCENT?{percent:100}:raw(s,e):raw,Date.now(),shiki?[]:dates);
  if(next && next!==old){
   records.delete(id);records.set(id,next);
   if(records.size>800)records.delete(records.keys().next().value);
   L.Storage?.set?.(key,Array.from(records));
  }
  return next?.pending.length || 0;
 }
 instances.set(L,alerts);
 return alerts;
}
