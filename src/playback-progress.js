import {identity} from './identity.cjs';
import {linkFor,profileScope,torrentHash} from './timeline-meta.cjs';
import {animeBroadcastRanges,broadcastEpisode} from './anime-index.js';
import {absoluteRangeSeasons} from './episode-metadata.js';

export function closingSegment(segments,duration,time){
 if(!Array.isArray(segments?.skip) || !(duration>0) || !Number.isFinite(time))return null;
 const reference=Number(segments.duration_ms)/1000 || duration;
 for(const segment of segments.skip){
  let start=Number(segment.start),end=Number(segment.end);
  if(!Number.isFinite(start) || !Number.isFinite(end) || end<=start || start<reference*.7 || Math.abs(end-reference)>15)continue;
  const slack=duration-reference,length=end-start;
  if(slack>2){start=duration-length-(slack<length?Math.floor(slack*.3):0);end=duration;}
  if(start>=duration*.7 && end>=duration-15 && time>=start && time<Math.min(end,duration)-.4)return {end:Math.min(end,duration)};
 }
 return null;
}

// Save the native player's measured position while it is still playing. Its
// two-minute save interval can leave another screen/device on the last manual
// mark. Never create progress merely because a file was opened.
export default function playbackProgress(L,enabled,torrents,online){
 const bindings=new Map(),wrapped=new WeakSet(),torrentPlayback=new WeakMap(),bindingKey='minimal_playback_links_v1',limit=2000;
 const explicitTorrents=new WeakMap(),positionRoutes=new WeakSet(),replayTimelines=new WeakSet();
 let current=null,stopped=false,media=null,timelineUpdate=null,skipPressed=false,creditNext=null,selectedOnline=null,replayOnline=null,filmResume=null;
 const active=()=>!stopped && enabled();
 function coordinates(card,video){
  if(!card)return null;
  const {season,episode}=identity(card,video);
  return Number.isInteger(season) && Number.isInteger(episode)?linkFor(L,card,season,episode):null;
 }
 function selectEpisode(card,video){
  if(!active())return;
  const meta=coordinates(card,video);
  if(meta?.episode)selectedOnline={meta,card,hash:video.timeline?.hash,scope:profileScope(L),expires:Date.now()+90000};
 }
 function replayEpisode(video,hash){
  if(!active())return;
  const owner=L.Activity?.active?.()?.activity;
  const key=video?.timeline?.hash || hash;
  replayOnline=owner && (key || video)?{owner,hash:key,video,scope:profileScope(L),expires:Date.now()+90000}:null;
 }
 function resumeFilm(checkpoint){
  const owner=L.Activity?.active?.()?.activity;
  if(active() && owner && checkpoint?.hash)
   filmResume={...checkpoint,owner,scope:profileScope(L),expires:Date.now()+15000};
 }
 function resumeFilmLaunch(video){
  const resume=filmResume;
  if(!resume)return video;
  filmResume=null;
  if(!active() || !video?.timeline || video.torrent_hash || resume.expires<Date.now() ||
     L.Activity?.active?.()?.activity!==resume.owner || resume.scope!==profileScope(L) ||
     String(video.timeline.hash)!==String(resume.hash))return video;
  const {time,duration,percent}=resume,timeline={...video.timeline,time,duration,percent};
  return {...video,timeline,...(video.alc_tl0?{alc_tl0:{...video.alc_tl0,time,duration,percent}}:{})};
 }
 function replayLaunch(video){
  if(!video?.timeline || video.torrent_hash || !active())return video;
  const replay=replayOnline;
  if(!replay || replay.scope!==profileScope(L) || replay.expires<Date.now() || L.Activity?.active?.()?.activity!==replay.owner)return video;
  replayOnline=null;
  if(replay.hash?String(replay.hash)!==String(video.timeline.hash):video!==replay.video)return video;
  // Only the launch payload starts at zero. Keep the existing saved mark and time.
  const timeline={...video.timeline,time:0,percent:0,stop_recording:true,handler(){}};
  replayTimelines.add(timeline);
  return {...video,timeline,...(video.alc_tl0?{alc_tl0:{...video.alc_tl0,time:0,percent:0}}:{})};
 }
 if(typeof L.Player?.play==='function'){
  const nativePlay=L.Player.play;
  L.Player.play=function(video,...args){return nativePlay.call(this,replayLaunch(resumeFilmLaunch(video)),...args);};
 }
 function selectedEpisode(video){
  if(!active() || !video?.timeline?.hash)return null;
  const selection=video.torrent_hash?explicitTorrents.get(video):selectedOnline;
  if(!selection || selection.scope!==profileScope(L) || selection.expires<Date.now())return null;
  const activity=L.Activity?.active?.(),card=video.card || activity?.movie || activity?.card || selection.card;
  const chosen=selection.meta,sameHash=selection.hash && String(selection.hash)===String(video.timeline.hash);
  if(selection.hash && !sameHash)return null;
  const actual=coordinates(card,video);
  const meta=actual || (sameHash?linkFor(L,card,chosen.season,chosen.episode):null);
  if(!meta || meta.card!==chosen.card || meta.season!==chosen.season || meta.episode!==chosen.episode)return null;
  const {season,episode}=meta,ranges=animeBroadcastRanges(card);
  let display=broadcastEpisode(card,season,episode,ranges);
  // A season label can accompany an absolute file number.
  if(display.episode===episode && season>1){
   const absolute=broadcastEpisode(card,1,episode,ranges);
   if(absolute.season===season)display=absolute;
   else if(!ranges.length && Array.isArray(video.playlist)){
    const numbers=Array.from(new Set(video.playlist.filter(row=>Number(row?.season)===season).map(row=>Number(row.episode))));
    const groups=absoluteRangeSeasons(card,numbers);
    const match=groups?.find(group=>group.number===season)?.coordinates.find(row=>row.number===episode);
    if(match)display={season,episode:match.episode};
   }
  }
  return {...meta,season:display.season,episode:display.episode};
 }
 function clearSelection(video){
  if(video.torrent_hash)explicitTorrents.delete(video);else selectedOnline=null;
 }
 function restoreOnlinePosition(video,selected){
  const timeline=video?.timeline;
  if(!active() || !online || !video?.isonline || video.torrent_hash || !timeline?.hash || Number(timeline.time)>0 || Number(timeline.percent)>0)return;
  const activity=L.Activity?.active?.(),card=video.card || activity?.movie || activity?.card;
  const episode=selected || coordinates(card,video);
  if(!card || !episode?.episode)return;
  const saved=online.reader(card)(episode.season,episode.episode,timeline.hash);
  if(!(saved.time>0 && saved.percent>0))return;
  // The host checks this launch payload for resume independently of the card's progress.
  for(const field of ['time','percent','duration'])timeline[field]=saved[field];
  if(video.alc_tl0)video.alc_tl0={percent:saved.percent,time:saved.time,duration:saved.duration};
 }
 function markExternalSelection(video){
  if(replayTimelines.has(video?.timeline)){clearSelection(video);return;}
  const meta=selectedEpisode(video);
  if(!meta)return;
  clearSelection(video);
  if(!L.Platform?.is?.('apple') || positionRoutes.has(video))return;
  const release=torrentHash(video.torrent_hash),timeline=video.timeline;
  if(typeof video.url!=='string' || !video.url.trim() || video.torrent_hash && !release)return;
  const stream=L.Torserver?.toPlayUrl?.(video.url) || video.url;
  let url;try{url=new URL(stream,window.location.href);}catch(error){return;}
  if(!/^https?:$/.test(url.protocol))return;
  const read=L.Timeline.view?.(timeline.hash);
  const time=Number(read?.time || timeline.time)||0,duration=Number(read?.duration || timeline.duration)||0;
  // Direct web handoff has no report. Keep any already measured position.
  L.Timeline.update({...meta,...(release?{torrentHash:release}:{}),
   hash:timeline.hash,percent:100,time,duration,profile:read?.profile ?? timeline.profile});
 }
 const cached=L.Storage && L.Storage.get?L.Storage.get(bindingKey,[]):[];
 if(Array.isArray(cached))for(const row of cached.slice(-limit)){
  if(row && /^[a-zA-Z0-9_.:-]{1,128}$/.test(String(row.hash)) && typeof row.scope==='string' && row.meta && /^[a-z0-9_]{1,64}$/.test(row.meta.card || '') && Date.now()-row.at<7*86400000)bindings.set(String(row.hash),row);
 }
 function persist(){
  if(L.Storage && L.Storage.set)L.Storage.set(bindingKey,Array.from(bindings,([hash,row])=>({hash,...row})));
 }
 function bindingFor(hash){const row=bindings.get(String(hash));return row && row.scope===profileScope(L)?row:null;}
 // Older host builds drop card/episode fields inside Timeline.update(). Enrich
 // the actual persisted road before sync/UI listeners read the native event.
 if(L.Timeline && L.Timeline.listener && L.Timeline.listener.follow)L.Timeline.listener.follow('update',event=>{
  if(!active() || !event || !event.data)return;
  const {hash,road}=event.data,binding=bindingFor(hash);
  const meta=timelineUpdate && String(timelineUpdate.hash)===String(hash)?timelineUpdate.meta:binding?.meta;
  if(!meta || !road || Object.keys(meta).every(key=>road[key]===meta[key]))return;
  Object.assign(road,meta);
  const file=L.Timeline.filename && L.Timeline.filename(),records=file && L.Storage && L.Storage.get?L.Storage.get(file,{}):null;
  if(records && records[hash] && L.Storage.set){Object.assign(records[hash],meta);L.Storage.set(file,records);}
 });
 function track(video,selected){
  if(!active() || !video || !video.timeline || !video.timeline.hash)return null;
  const activity=L.Activity && L.Activity.active && L.Activity.active() || {};
  const card=video.card || activity.movie || activity.card;
  const coordinates=identity(card || {},video),meta=selected || linkFor(L,card,coordinates.season,coordinates.episode);
  const release=torrentHash(video.torrent_hash);
  if(meta && release)meta.torrentHash=release;
  const timeline=video.timeline,scope=profileScope(L);
  if(meta){
   // The native handler captures its linkage when Timeline.view() creates it.
   // Make file-based torrent checkpoints reach CUB with their card identity.
   if(release && !wrapped.has(timeline) && typeof L.Timeline?.link==='function' &&
      (timeline.card!==meta.card || timeline.season!==meta.season || timeline.episode!==meta.episode)){
    const linked=L.Timeline.view?.(timeline.hash,meta);
    if(linked?.card===meta.card && typeof linked.handler==='function')timeline.handler=linked.handler;
   }
   Object.assign(timeline,meta);
   bindings.delete(String(timeline.hash));bindings.set(String(timeline.hash),{scope,meta,at:Date.now()});
   if(bindings.size>limit)bindings.delete(bindings.keys().next().value);
  }
  if(!wrapped.has(timeline) && typeof timeline.handler==='function'){
   const handler=timeline.handler;
   timeline.handler=function(percent,time,duration){
    if(scope!==profileScope(L))return;
    const result=handler.apply(this,arguments);
    const linked=bindingFor(timeline.hash)?.meta || meta;
    if(active() && linked && L.Timeline && L.Timeline.update){
     const file=L.Timeline.filename && L.Timeline.filename();
     const records=file && L.Storage && L.Storage.get?L.Storage.get(file,{}) || {}:{};
     const saved=records[timeline.hash];
     if(!saved || Object.keys(linked).some(key=>saved[key]!==linked[key])){
      L.Timeline.update({hash:timeline.hash,percent,time,duration,profile:timeline.profile,...linked});
     }
    }
    return result;
   };
   wrapped.add(timeline);
  }
  return {video,scope,savedAt:0,sample:null};
 }
 if(L.Timeline && L.Timeline.update){
  const update=L.Timeline.update;
  L.Timeline.update=function(params){
   if(!params)return update.apply(this,arguments);
   if(torrents){params=torrents.androidCompletion(params);if(!params)return;}
   const binding=params && bindings.get(String(params.hash));
   let meta=typeof params.card==='string' && params.card?{card:params.card,...(params.episode!==undefined?{season:params.season,episode:params.episode}:{})}:null;
   if(active() && binding && !params.received){
    if(binding.scope!==profileScope(L))return;
    meta={...binding.meta,...meta};
   }
   const release=torrentHash(params.torrentHash);
   if(release)meta={...meta,torrentHash:release};
   const previous=timelineUpdate;
   timelineUpdate={hash:params.hash,meta};
   try{return update.apply(this,[meta?{...params,...meta}:params,...Array.prototype.slice.call(arguments,1)]);}
   finally{timelineUpdate=previous;}
  };
 }
 function save(state=current,flush=true){
  if(!active() || !state?.sample || state.scope!==profileScope(L))return;
  const timeline=state.video.timeline;
  if(!timeline || timeline.stop_recording || timeline.waiting_for_user || typeof timeline.handler!=='function')return;
  // The host may have completed the file after our last periodic sample.
  // Closing or auto-next must not replace that result with an older checkpoint.
  const sample=Number(timeline.percent)===100 && Number(timeline.duration)>0 && Number(timeline.time)>=Number(timeline.duration)?{percent:100,time:Number(timeline.time),duration:Number(timeline.duration)}:state.sample;
  Object.assign(timeline,sample);
  timeline.handler(sample.percent,sample.time,sample.duration);
  state.savedAt=Date.now();
  saveTorrent(state,sample.time,flush);
  return true;
 }
 function saveTorrent(state,time,flush){
  const position=Math.round(time),now=Date.now();
  if(state.torrent && position!==state.serverPosition && (flush || !state.serverSavedAt || now-state.serverSavedAt>=30000) &&
     torrents.checkpoint(state.torrent,position)){
   state.serverPosition=position;
   state.serverSavedAt=now;
  }
 }
 function bindTorrent(state){
  const {video}=state;
  state.torrent=torrents?.playbackTarget(video);
  if(!state.torrent)return;
  if(!torrentPlayback.has(video) && typeof video.viewed==='function'){
   const viewed=video.viewed;
   video.viewed=function(time){
    const last=torrentPlayback.get(video);
    if(!active())return viewed.apply(this,arguments);
    // The host calls viewed() as it tears down the media, when currentTime
    // can be reset. Retain a measured position or a confirmed completion.
    if(last.scope===profileScope(L))saveTorrent(last,last.sample?.time ?? time,true);
   };
  }
  torrentPlayback.set(video,state);
 }
 function complete(state,duration){
  if(!Number.isFinite(duration) || duration<=0)return;
  state.sample={percent:100,time:duration,duration};return save(state);
 }
 function finishCredits(state,duration){
  if(state.completedCredits || !complete(state,duration))return false;
  state.completedCredits=true;
  if(!state.torrent)state.video.viewed?.(Math.round(duration));
  return true;
 }
 const playlistControl=L.PlayerPlaylist;
 function creditAction(event){
  if(!current || !active() || !event.target?.closest?.('.player .player-skip:not(.hide):not(.player-skip--preview)'))return;
  skipPressed=true;Promise.resolve().then(()=>{skipPressed=false;});
 }
 if(typeof playlistControl?.next==='function' && typeof playlistControl.position==='function'){
  const next=playlistControl.next;
  document.addEventListener('hover:enter',creditAction,true);
  playlistControl.next=function(){
   // The native skip button invokes next() only for the closing segment.
   // An intro skip seeks inside the current file instead.
   if(skipPressed && current){
    const state=current,element=L.PlayerVideo?.video?.(),duration=Number(element?.duration || state.sample?.duration);
    const marker=closingSegment(state.video.segments,duration,Number(element?.currentTime));
    const canNext=playlistControl.canNext?.(),advance=canNext && (!L.Storage?.field || L.Storage.field('playlist_next'));
    if(marker && !advance && L.Player.playdata?.()===state.video){
     // A confirmed final marker can finish the current episode even when
     // auto-next is off (or there is no following file).
     try{element.currentTime=marker.end;}catch{return;}
     if(element.currentTime>=marker.end-.25)finishCredits(state,duration);
     return;
    }
    const video=canNext && playlistControl.get?.()[playlistControl.position()+1];
    if(video && video!==current.video){
     creditNext={video,state,duration};
    }
   }
   return next.apply(this,arguments);
  };
 }
 const listener=L.Player && L.Player.listener;
 L.Listener?.follow?.('torrent_file',event=>{
  if(!active() || event.type!=='render')return;
  const video=event.element,timeline=video?.timeline;
  const item=event.item?.nodeType?event.item:event.item?.[0],card=video?.card || event.params?.movie;
  if(item && video?.torrent_hash && timeline?.hash)item.addEventListener('hover:enter',()=>{
   if(!active())return;
   const meta=coordinates(card,video);
   if(meta?.episode)explicitTorrents.set(video,{meta,card,hash:timeline.hash,scope:profileScope(L),expires:Date.now()+90000});
  },true);
  const release=torrentHash(video?.torrent_hash),meta=linkFor(L,video?.card,video?.season,video?.episode);
  if(!release || !meta || !timeline?.hash || !(timeline.time>0))return;
  const file=L.Timeline.filename?.(),saved=file && L.Storage?.get?.(file,{})?.[timeline.hash];
  // The actual file row identifies older positions that were saved without a card.
  if(saved && !saved.card && Number(saved.time)>0){
   L.Timeline.update({...saved,hash:timeline.hash,...meta,torrentHash:release,received:true});
  }
 });
 if(listener && listener.follow){
  listener.follow('create',event=>{
   const data=event && event.data;if(!data)return;
   // Android serializes the complete playlist inside play(), before the host
   // calls Player.playlist(). Bind auto-next files before that serialization.
   if(Array.isArray(data.playlist))data.playlist.slice(0,limit).forEach(item=>track(item));
   track(data,selectedEpisode(data));if(active())persist();
  });
  listener.follow('start',video=>{
   save();
   const previous=creditNext;creditNext=null;
   if(previous?.video===video)finishCredits(previous.state,previous.duration);
   const selected=selectedEpisode(video);
   if(!replayTimelines.has(video?.timeline))restoreOnlinePosition(video,selected);
   if(selected)clearSelection(video);
   current=track(video,selected);
   if(current)bindTorrent(current);
  });
   listener.follow('infuse_build_url',event=>{
    if(event?.data && event.data.infuse_mode!=='save')positionRoutes.add(event.data);
   });
   listener.follow('external_url',event=>{
    if(!event?.data)return;
    // A host that presents a position-aware launch URI keeps ownership of its report.
    try{const params=new URL(event.url).searchParams;if(params.has('position') && params.has('x-success'))positionRoutes.add(event.data);}catch(error){}
   });
   listener.follow('external',video=>{save();current=null;markExternalSelection(video);});
  listener.follow('close',()=>{save();current=null;creditNext=null;});
  listener.follow('destroy',()=>{save();current=null;});
 }
 if(L.Player && typeof L.Player.playlist==='function'){
  const playlist=L.Player.playlist;
  L.Player.playlist=function(items){
   if(Array.isArray(items)){items.slice(0,limit).forEach(item=>track(item));if(active())persist();}
   return playlist.apply(this,arguments);
  };
 }
 const video=L.PlayerVideo && L.PlayerVideo.listener;
 function ended(){
  if(!active() || !current || current.scope!==profileScope(L) || L.Player.playdata?.()!==current.video)return;
  complete(current,Number(media?.duration));
 }
 function bindMedia(){
  const next=L.PlayerVideo?.video?.();if(next===media)return;
  media?.removeEventListener?.('ended',ended,true);media=next;
  // Capture EOF before the native playlist handler switches to the next file.
  media?.addEventListener?.('ended',ended,true);
 }
 if(video && video.follow)video.follow('loadeddata',bindMedia);
 function position(event,flush=false){
  if(!active() || !current || !event || !L.Player.playdata || L.Player.playdata()!==current.video)return;
  const time=Number(event.current),duration=Number(event.duration);
  if(!Number.isFinite(time) || time<=0 || !Number.isFinite(duration) || duration<=0 || time>duration+2)return;
  const timeline=current.video.timeline;
  const resumeMode=L.Storage && L.Storage.field && L.Storage.field('player_timecode');
  // The first frame can arrive before the native resume seek completes.
  if(!current.sample && resumeMode!=='again' && !timeline.continued_bloc && Number(timeline.time)>time+2 && Number(timeline.time)<duration)return;
  current.sample={time:Math.min(time,duration),duration,percent:Math.min(100,Math.round(time/duration*100))};
  if(flush || !current.savedAt || Date.now()-current.savedAt>=10000)save(current,flush);
 }
 video?.follow?.('timeupdate',event=>{
  position(event);
  const state=current,element=L.PlayerVideo?.video?.(),time=Number(event?.current),duration=Number(event?.duration);
  if(!state || !element || state.completedCredits || !active() || L.Player.playdata?.()!==state.video ||
     L.Storage?.get?.('player_segments_skip','auto')!=='auto')return;
  const credits=closingSegment(state.video.segments,duration,time);if(!credits)return;
  // The native host dispatches its timeupdate immediately before checking
  // segments. Only credit the episode after that handler actually seeks.
  Promise.resolve().then(()=>{
   if(current!==state || state.completedCredits || L.Player.playdata?.()!==state.video ||
      element.currentTime<credits.end-.25 || element.currentTime-time<.4)return;
   if(!finishCredits(state,duration))return;
   if(L.Storage?.field?.('playlist_next') && playlistControl?.canNext?.() && !L.Select?.opened?.())playlistControl.next();
  });
 });
 video?.follow?.('pause',()=>{
  const element=L.PlayerVideo?.video?.();
  if(element && Number.isFinite(element.currentTime) && element.currentTime>0 && Number.isFinite(element.duration) && element.duration>0){
   position({current:element.currentTime,duration:element.duration},true);
  }else save();
 });
 const hide=()=>save();
 window.addEventListener('pagehide',hide);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
 return {selectEpisode,replayEpisode,resumeFilm,save(){save();},stop(){save();stopped=true;current=null;creditNext=null;selectedOnline=null;replayOnline=null;filmResume=null;media?.removeEventListener?.('ended',ended,true);media=null;bindings.clear();window.removeEventListener('pagehide',hide);document.removeEventListener('hover:enter',creditAction,true);}};
}
