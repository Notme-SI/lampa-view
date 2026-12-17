import torrserverProgress from './torrserver-progress.js';
import sharedTimeline from './shared-timeline.js';
import watchHistory from './watch-history.js';
import playbackProgress from './playback-progress.js';
// CUB owns bookmarks and history. Lampac shares the actual native Timeline.
export default function progressSync(L,enabled,online){
 const torrents=torrserverProgress(L,enabled);
 const playback=playbackProgress(L,enabled,torrents,online),history=watchHistory(L),shared=sharedTimeline(L,enabled,history);
 let refreshed=0,timer,pending=false;
 function refresh(force=false,card){
  pending=false;
  if(!enabled() || document.hidden || !L.Account?.Permit?.sync)return;
  const controller=L.Controller && L.Controller.enabled && L.Controller.enabled();
  if(/player/.test(controller && controller.name || ''))return;
  if(document.body.matches('.pt-tv-busy,.pt-wheel-active')){pending=true;return;}
  if(force===true && card)torrents.refresh(card,true);
  shared.refresh();
  if(!force && Date.now()-refreshed<5000)return;
  refreshed=Date.now();
  history.refresh(force);
  if(L.Account.Timeline && L.Account.Timeline.update)L.Account.Timeline.update();
  // Bookmark writes and refreshes belong to the host queue. An independent
  // refresh can race its pending save/cache update and repaint stale marks.
 }
 const refreshWhenIdle=()=>{if(pending)refresh();};
 const idleEvents=['minimal:tv-idle','minimal:wheel-idle'];
 for(const event of idleEvents)document.addEventListener(event,refreshWhenIdle);
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(refresh,350);};
 window.addEventListener('focus',schedule);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 if(L.Listener && L.Listener.follow)L.Listener.follow('activity',event=>{if(event.type==='start')schedule();});
 if(L.Account && L.Account.listener && L.Account.listener.follow)L.Account.listener.follow('profile_select',()=>{refreshed=0;schedule();});
 // Long-open TV home screens need updates even when no focus/visibility changes.
 const interval=setInterval(refresh,30000);
 schedule();
 return {refresh,selectEpisode:playback.selectEpisode,replayEpisode:playback.replayEpisode,resumeFilm:playback.resumeFilm,status:shared.status,stop(){
  playback.stop();torrents.stop();clearInterval(interval);clearTimeout(timer);shared.stop();
  for(const event of idleEvents)document.removeEventListener(event,refreshWhenIdle);
 }};
}
