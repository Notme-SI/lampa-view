import {animeBroadcastRanges,broadcastEpisode} from './anime-index.js';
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
 const started=s=>{
  const n=s===season?count:totals.get(s);
  for(let e=1;e<=n;e++){const mark=read(s,e);if(mark?.percent>0 || mark?.time>0)return true;}
  return false;
 };
 const completeThrough=n=>{
  for(let e=1;e<=n;e++)if(!watched(season,e))return false;
  return true;
 };
 const complete=s=>{
  const n=s===season?count:totals.get(s);
  if(!positive(n))return false;
  for(let e=1;e<=n;e++)if(!watched(s,e))return false;
  return true;
 };
 // One season premiere is one event, even for a whole-season drop.
 if(season>1 && (!previous || season>previous.season || previous.premiere ||
    previous.pending.length===previous.count && previous.pending.every(([s])=>s===season))){
  const prior=totals.get(season-1);
  const known=previous?.premiere && previous.season===season ||
   previous?.season===season-1 && previous.count===prior && !previous.pending.length ||
   complete(season-1);
  if(!known && previous && season>previous.season)return previous;
  const begun=known && started(season);
  if(known && !begun){
   if(previous?.premiere && previous.season===season && previous.count===count)return previous;
   return {season,count,premiere:true,pending:[[season,1]],caughtUp:previous?.caughtUp || now};
  }
  if(previous && begun && !complete(season)){
   // An episode may air between sessions, before the next refresh observed
   // completion. Reconcile against the old frontier, not the enlarged season.
   if(previous.season===season && count>previous.count && completeThrough(previous.count))
    return updateAlerts({...previous,premiere:false,pending:[]},release,seasons,read,now,dates);
   return {season,count,trackingPaused:true,pending:[],caughtUp:previous?.caughtUp || now};
  }
 }
 if(previous?.trackingPaused && season===previous.season){
  if(complete(season))return {season,count,pending:[],caughtUp:now};
  if(count>previous.count && completeThrough(previous.count))
   return updateAlerts({season,count:previous.count,pending:[],caughtUp:previous.caughtUp},release,seasons,read,now,dates);
  return previous;
 }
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
  // A dated, fully watched current run is a sufficient starting point for
  // its next episode. Older seasons can be absent on a second device.
  if(season>1 && complete(season) && dates.some(row=>Number(row.season_number)===season &&
   Number(row.episode_number)===count && Date.parse(row.air_date)<=now))
   return {season,count,pending:[],caughtUp:now};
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
 const keyFor=card=>(card.source==='minimal_shiki'?'shiki:':'tv:')+card.id;
 function save(id,next){
  records.delete(id);records.set(id,next);
  if(records.size>800)records.delete(records.keys().next().value);
  L.Storage?.set?.(key,Array.from(records));
 }
 function alerts(card,release,online,dates=[]){
  if(!card.id || !online?.reader)return 0;
  load();
  const id=keyFor(card);
  const old=records.get(id);
  const history=watchHistory(L),choice=history.alertChoice(card);

  if(!release?.count){
   if(!old?.pending.length)return 0;
   // A local completion can still clear an existing alert during an outage.
   release={season:old.season,count:old.count};
  }
  const raw=online.reader(card);
  const shiki=card.source==='minimal_shiki';
  const ranges=shiki?[]:animeBroadcastRanges(card);
  const seasons=ranges.length>1?ranges.map(r=>({season_number:r.season,episode_count:r.total})):card.seasons;
  if(ranges.length>1)dates=dates.map(row=>{
   const local=broadcastEpisode(card,Number(row.season_number),Number(row.episode_number),ranges);
   return {...row,season_number:local.season,episode_number:local.episode};
  });
  let next=updateAlerts(old,shiki?{...release,season:1}:release,seasons,
   shiki?(s,e)=>raw(Number(release.season)||s,e)?.percent>=WATCHED_PERCENT?{percent:100}:raw(s,e):raw,Date.now(),shiki?[]:dates);
  // A device may only have the last completed timecode (e.g. S4E12).
  // Never synthesize watched marks for the rest of the season. Only the
  // immediately following dated broadcast qualifies, not a future total.
  if(!shiki && (!old || old.trackingPaused || old.premiere) && !next?.pending.length &&
     positive(release.season) && positive(release.count) && release.count>1 &&
     (!old || old.season===release.season && old.count<=release.count)){
   const s=release.season,e=release.count,prior=raw(s,e-1),current=raw(s,e);
   const date=dates.find(row=>Number(row.season_number)===s && Number(row.episode_number)===e)?.air_date;
   const now=Date.now(),stamp=Number(prior?.updated),time=stamp<1e11?stamp*1000:stamp;
   if(prior?.percent>=WATCHED_PERCENT && time>0 && Date.parse(date)>time && Date.parse(date)<=now &&
      !(current?.percent>=WATCHED_PERCENT) && !history.dismissed(card,s,e))
    next={season:s,count:e,pending:[[s,e]],caughtUp:time};
  }
  if(next?.pending.length){
   const pending=next.pending.filter(([s,e])=>!history.dismissed(card,s,e));
   if(pending.length!==next.pending.length)next={...next,pending,premiere:false};
  }
  if(next && (choice>0 || choice<0 && old?.choice!==choice && !(old?.choice>0))){
   // A previous badge must not reappear after opt-in, even on another device.
   if(next.pending.length || next!==old || old.choice!==choice)next={season:next.season,count:next.count,pending:[],caughtUp:Date.now()};
  }
  if(next && next!==old && choice)next={...next,choice};
  if(next?.pending.length && !next.promoted)next={...next,promoted:true};
  if(next && next!==old){
   const fresh=next.pending.some(([s,e])=>!old?.pending.some(([a,b])=>a===s && b===e));
   if(fresh || !next.pending.length || !old?.promoted)history.boost(card,!!next.pending.length,!fresh);
   if(next.pending.length)next.promoted=true;
   save(id,next);
  }
  return choice>0?0:next?.pending.length || 0;
 }
 alerts.pending=card=>{
  load();
  const history=watchHistory(L);
  return history.muted(card)?[]:(records.get(keyFor(card))?.pending || []).filter(([s,e])=>!history.dismissed(card,s,e));
 };
 alerts.dismiss=(card,rows)=>{
  load();
  const id=keyFor(card),old=records.get(id);
  if(!old || !rows.length)return;
  // Leave releases that arrived while the menu was open untouched.
  const removed=[],pending=old.pending.filter(pair=>{
   if(!rows.some(([s,e])=>s===pair[0] && e===pair[1]))return true;
   removed.push(pair);return false;
  });
  if(!removed.length)return;
  save(id,{...old,pending,premiere:false});
  const history=watchHistory(L);
  if(!pending.length)history.boost(card,false);
  history.dismiss(card,removed);
 };
 instances.set(L,alerts);
 return alerts;
}
