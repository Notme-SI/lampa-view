// Share the host's real Timeline through the already configured Lampac TimeCode.
// The native CUB bookmark transport remains responsible for title-level marks.
import {torrentHash} from './timeline-meta.cjs';

const namespace='lampa_view_timeline_v1';
const number=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
const stamp=value=>typeof value==='string' && !/^\d+$/.test(value)?Date.parse(value) || 0:number(value);
const validHash=value=>/^[a-zA-Z0-9_.:-]{1,128}$/.test(String(value)) && !['__proto__','constructor','prototype'].includes(String(value));
function metadata(value){
 if(!value || !/^[a-z0-9_]{1,64}$/.test(value.card || ''))return {};
 if(value.season===undefined && value.episode===undefined)return {card:value.card};
 const season=Number(value.season),episode=Number(value.episode);
 return Number.isInteger(season) && season>=0 && season<=999 && Number.isInteger(episode) && episode>0 && episode<=9999?{card:value.card,season,episode}:{};
}
function remoteMetadata(value){
 if(typeof value!=='string' || !value.startsWith(namespace+':'))return {};
 const [card,season,episode]=value.slice(namespace.length+1).split(':');
 return metadata(season==='' && episode===''?{card}:{card,season,episode});
}
function remoteCard(value){
 const meta=metadata(value);
 return meta.card?[namespace,meta.card,meta.season===undefined?'':meta.season,meta.episode===undefined?'':meta.episode].join(':'):namespace;
}
function releaseFromExtra(extra){
 if(typeof extra!=='string')return '';
 try{return torrentHash(JSON.parse(extra)?.torrentHash);}catch(error){return '';}
}
function road(value){
 if(typeof value==='number')return {percent:Math.min(100,number(value)),time:0,duration:0,updated:0};
 const meta=metadata(value),hash=meta.card && torrentHash(value.torrentHash);
 if(hash)meta.torrentHash=hash;
 return {percent:Math.min(100,number(value?.percent)),time:number(value?.time),duration:number(value?.duration),updated:stamp(value?.updated),...meta};
}
const fingerprint=value=>[value.percent,value.time,value.duration,value.updated,value.card || '',value.season,value.episode,value.torrentHash].join('|');
export default function sharedTimeline(L,enabled,history){
 const $=window.jQuery,remote=new Map(),pending=new Map(),requests=new Set();
 let context=null,generation=0,cursor=0,loaded=false,pulling=false,pushing=false,timer=null,retryAt=0,failures=0,receiving=0,applying=false;
 const health={state:'idle',lastSuccess:0,pending:0,received:0};
 function available(writing=false){
  if(!enabled() || document.hidden || document.body.matches('.pt-tv-busy,.pt-wheel-active'))return false;
  const controller=L.Controller && L.Controller.enabled && L.Controller.enabled();
  return writing || !/player/.test(controller && controller.name || '');
 }
 function resolve(){
  const permit=L.Account && L.Account.Permit;if(!permit || !permit.sync || !L.Storage || !L.Timeline)return null;
  const account=L.Storage.get('account',{}) || {},profile=permit.account && permit.account.profile;
  const email=String(permit.account?.email || account.email || L.Storage.get('account_email','') || '').trim().toLowerCase();
  if(!email || !profile || profile.id===undefined || profile.id===null)return null;
  const plugins=L.Plugins && L.Plugins.get?L.Plugins.get() || []:[];
  const scripts=Array.from(document.querySelectorAll('script[src]')).map(el=>({url:el.src}));
  let endpoint=null;
  for(const item of plugins.concat(scripts)){
   if(item && (item.status===0 || item.status==='0' || item.status===false))continue;
   const value=typeof item==='string'?item:item && item.url;if(!value)continue;
   try{
    const url=new URL(value,window.location.href),match=url.pathname.match(/^(.*)\/(?:timecode|sync)(?:\.js|\/js\/([^/]+))$/i);
    if(!match || !/^https?:$/.test(url.protocol))continue;
    endpoint={base:url.origin+match[1],token:match[2]?decodeURIComponent(match[2]):url.searchParams.get('token') || ''};break;
   }catch(error){}
  }
  if(!endpoint || !$ || typeof $.ajax!=='function')return null;
  const id=String(profile.id),file=L.Timeline.filename?L.Timeline.filename():'file_view';
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id))return null;
  return {...endpoint,email,id,file,key:[endpoint.base,endpoint.token,email,id,file].join('|')};
 }
 function current(ctx){const next=resolve();return !!next && next.key===ctx.key;}
 // Only locally authored edits need a durable outbox. Native imports can
 // replace file_view while iOS has suspended the page, before the next POST.
 const outbox=new Map();
 function journalKey(ctx){
  const scope=JSON.stringify([ctx.base,ctx.email,ctx.id,ctx.file]);
  let hash=2166136261;
  for(let i=0;i<scope.length;i++)hash=Math.imul(hash^scope.charCodeAt(i),16777619);
  return namespace+'_pending_'+(hash>>>0);
 }
 function persist(ctx){
  try{L.Storage.set(journalKey(ctx),Array.from(outbox),true);}catch(e){health.storageError=true;}
 }
 function acknowledged(ctx){
  let changed=false;
  for(const [hash,value] of outbox){
   if(remote.get(hash)?.value.updated>=value.updated){outbox.delete(hash);changed=true;}
  }
  if(changed)persist(ctx);
 }
 function reset(ctx){
  choiceRequest=null;choiceCheck=0;voiceRequest=null;voiceCheck=0;
  outbox.clear();
  generation++;for(const xhr of requests)if(xhr && xhr.abort)xhr.abort();requests.clear();
  clearTimeout(timer);timer=null;context=ctx;cursor=0;loaded=false;pulling=false;pushing=false;retryAt=0;failures=0;remote.clear();pending.clear();
  health.state=ctx?'idle':'unavailable';health.pending=0;health.received=0;health.lastSuccess=0;
  // Capture genuine local writes before an asynchronous native CUB dump can
  // replace storage. Importing the dump must not erase a newer offline write.
  if(ctx){
   const saved=L.Storage.get(journalKey(ctx),[]);
   if(Array.isArray(saved))for(const pair of saved.slice(-500)){
    if(!Array.isArray(pair) || !validHash(pair[0]) || !road(pair[1]).updated)continue;
    outbox.set(pair[0],road(pair[1]));queue(pair[0],pair[1]);
   }
  }
  if(ctx)for(const [hash,value] of Object.entries(L.Storage.get(ctx.file,{}) || {}).slice(-10000)){
   if(validHash(hash) && road(value).updated>(pending.get(hash)?.updated || 0))queue(hash,value);
  }
 }
 function ensure(){const ctx=resolve();if(!ctx){if(context)reset(null);return null;}if(!context || context.key!==ctx.key)reset(ctx);return context;}
 function url(ctx,method){
  const storage=method.startsWith('storage/');
  const result=new URL(ctx.base+(storage?'/':'/timecode/')+method.replace(/\?voices$/,''));
  if(storage){
   result.searchParams.set('path',method.endsWith('?voices')?'lampa-view-voices':'lampa-view-alerts');
   result.searchParams.set('pathfile','profile-'+ctx.id+'-'+journalKey({...ctx,file:''}));
  }
  // CUB's explicit account and profile identify the same area on every device.
  // Never use the device-random lampac_unic_id or infer a main profile from .main.
  result.searchParams.set('account_email',ctx.email);result.searchParams.set('profile_id',ctx.id);
  if(ctx.token)result.searchParams.set('token',ctx.token);
  const connection=window.lwsEvent && window.lwsEvent.connectionId;if(connection)result.searchParams.set('connectionId',connection);
  return result.toString();
 }
 function request(ctx,method,body,done,fail){
  const version=generation;let xhr,finished=false;
  const finish=(callback,value)=>{finished=true;if(xhr)requests.delete(xhr);if(version===generation && current(ctx))callback(value);};
  try{
   xhr=$.ajax({url:url(ctx,method),type:body?'POST':'GET',data:body?JSON.stringify(body):undefined,contentType:body?'application/json':undefined,dataType:'json',timeout:10000,cache:false,
    success:value=>finish(done,value),error:()=>finish(fail)});
   if(!finished)requests.add(xhr);
  }catch(error){finish(fail);}
 }
 // Optional Lampac Storage. Keep preferences out of the playback timeline.
 let choiceRequest=null,choiceCheck=0;
 function syncChoices(force=false){
  if(!history || !available())return;
  const ctx=ensure();
  if(!ctx)return;
  if(choiceRequest){if(force)choiceRequest.again=true;return;}
  if(!force && Date.now()-choiceCheck<30000)return;
  const ticket=choiceRequest={};
  choiceCheck=Date.now();
  function finish(){
   if(ticket!==choiceRequest)return;
   choiceRequest=null;
   if(ticket.again)syncChoices(true);
  }
  request(ctx,'storage/get',null,result=>{
   if(!result?.success && result?.msg!=='outFile')return finish();
   let data;
   try{data=result.success?JSON.parse(result.data):{version:1,choices:[]};}catch(e){return finish();}
   if(data?.version!==1 || !Array.isArray(data.choices))return finish();
   const choices=history.mergeChoices(data.choices);
   if(choices)request(ctx,'storage/set',{version:1,choices},finish,finish);
   else finish();
  },finish);
 }
 let voiceRequest=null,voiceCheck=0;
 function syncVoices(force=false){
  if(!history?.voices || !available())return;
  const ctx=ensure();
  if(!ctx)return;
  if(voiceRequest){if(force)voiceRequest.again=true;return;}
  if(!force && Date.now()-voiceCheck<30000)return;
  voiceCheck=Date.now();
  const ticket=voiceRequest={};
  function finish(){
   if(ticket!==voiceRequest)return;
   voiceRequest=null;
   if(ticket.again)syncVoices(true);
  }
  request(ctx,'storage/get?voices',null,result=>{
   if(!result?.success && result?.msg!=='outFile')return finish();
   let data;
   try{data=result.success?JSON.parse(result.data):{version:1,voices:[]};}catch(e){return finish();}
   if(data?.version!==1 || !Array.isArray(data.voices))return finish();
   const voices=history.voices.merge(data.voices);
   if(voices)request(ctx,'storage/set?voices',{version:1,voices},finish,finish);
   else finish();
  },finish);
 }
 const reconnectVoices=()=>syncVoices(true);
 if(history?.voices){
  history.voices.sync=reconnectVoices;
  window.addEventListener('online',reconnectVoices);
 }
 if(history)history.syncChoices=()=>syncChoices(true);
 function failed(){failures++;retryAt=Date.now()+Math.min(120000,3000*Math.pow(2,Math.min(failures,5)));health.state='offline';later(retryAt-Date.now());}
 function queue(hash,value){
  hash=String(hash);if(!validHash(hash) || !value || pending.size>=10000 && !pending.has(hash))return;
  pending.set(hash,road(value));health.pending=pending.size;later(300);
 }
 function later(delay=0){if(timer!==null)return;timer=setTimeout(()=>{timer=null;pump();},Math.max(0,delay));}
 function store(ctx,records){
  if(!current(ctx))return;
  applying=true;
  try{L.Storage.set(ctx.file,records,true);if(L.Timeline.read)L.Timeline.read();}finally{applying=false;}
 }
 function merge(ctx,rows){
  const records={...(L.Storage.get(ctx.file,{}) || {})};let changed=false;
  for(const [hash,value] of pending){
   if(value.updated>road(records[hash]).updated){records[hash]={...records[hash],...value,profile:number(ctx.id)};changed=true;}
  }
  for(const row of rows){
   if(!row || !validHash(row.hash))continue;
   // TimeCode 4 distinguishes editing a record from when it was watched.
   // Preserve legacy servers, whose rows have no changed_at value.
   const hash=String(row.hash),value=road({percent:row.deleted?0:row.percent,time:row.deleted?0:row.position,duration:row.duration,updated:number(row.changed_at) || row.watched_at,...remoteMetadata(row.card),torrentHash:releaseFromExtra(row.extra)});
   const old=remote.get(hash),server=number(row.updated_at);
   if(old && (old.value.updated>value.updated || old.value.updated===value.updated && old.server>server))continue;
   remote.set(hash,{value,server});
   if(remote.size>10000)remote.delete(remote.keys().next().value);
  }
  for(const [hash,entry] of remote){
   const local=road(records[hash]);
   if(records[hash] && local.updated>entry.value.updated){queue(hash,local);continue;}
   const merged={...records[hash],...entry.value,profile:number(ctx.id)};
   if(!records[hash] || fingerprint(local)!==fingerprint(merged)){
    records[hash]=merged;changed=true;health.received++;
   }
   const waiting=pending.get(hash);if(waiting && waiting.updated<=entry.value.updated)pending.delete(hash);
  }
  for(const hash of Object.keys(records).slice(-10000)){
   if(!validHash(hash))continue;
   const value=road(records[hash]),known=remote.get(hash);
   if(!known && (value.percent || value.time || value.updated) || known && value.updated>known.value.updated)queue(hash,value);
  }
  health.pending=pending.size;if(changed)store(ctx,records);
  acknowledged(ctx);
 }
 function refresh(writing=false){
  const ctx=ensure();if(!ctx || !available(writing) || pulling || Date.now()<retryAt)return;
  syncVoices();
  pulling=true;health.state='pulling';
  const method=loaded?'changelog?since='+cursor+'&limit=1000':'dump';
  request(ctx,method,null,value=>{
   pulling=false;
   if(!value || !Array.isArray(value.rows)){failed();return;}
   // Lampac's JSON serializer omits zero-valued fields. Its first empty dump
   // is {rows:[]}, not {rows:[],version:0}; bootstrap must still upload locals.
   const version=value.version===undefined && !value.rows.length?cursor:Number(value.version);
   if(!Number.isFinite(version)){failed();return;}
   merge(ctx,value.rows);cursor=Math.max(cursor,number(version));loaded=true;failures=0;retryAt=0;health.lastSuccess=Date.now();health.state='ready';
   if(value.truncated)setTimeout(refresh,0);else {later();syncChoices();}
  },()=>{pulling=false;failed();});
 }
 function pump(){
  const ctx=ensure();if(!ctx || !available(true) || pulling || pushing || Date.now()<retryAt)return;
  if(!loaded)return refresh(true);
  const batch=Array.from(pending.entries()).slice(0,100);if(!batch.length){health.state='ready';return;}
  pushing=true;health.state='syncing';
  // TimeCode keys progress by card and file hash. Keep the release in extra
  // so changing releases does not create multiple rows for one episode.
  request(ctx,'set',{rows:batch.map(([hash,value])=>({hash,card:remoteCard(value),position:value.time,duration:value.duration,percent:value.percent,watched_at:value.updated,profile:number(ctx.id),deleted:!value.percent && !value.time,...(value.torrentHash?{extra:JSON.stringify({torrentHash:value.torrentHash})}:{})}))},value=>{
   pushing=false;
   if(!value || !value.success){failed();return;}
   for(const [hash,sent] of batch){
    const waiting=pending.get(hash);if(!value.skipped && waiting && fingerprint(waiting)===fingerprint(sent))pending.delete(hash);
    const known=remote.get(hash);if(!value.skipped && (!known || known.value.updated<=sent.updated))remote.set(hash,{value:sent,server:0});
   }
   acknowledged(ctx);
   // A POST cursor can include unseen concurrent writes: only GET advances ours.
   failures=0;retryAt=0;health.lastSuccess=Date.now();health.pending=pending.size;health.state='ready';later(1000);
   if(value.skipped)setTimeout(refresh,0);
  },()=>{pushing=false;failed();});
 }
 function capture(event){
  if(applying || !enabled() || !event || !event.data || !validHash(event.data.hash))return;
  const ctx=ensure();if(!ctx)return;
  const hash=String(event.data.hash),value=road(event.data.road),known=remote.get(hash);
  if(receiving && known && known.value.updated>=value.updated)return;
  if(!receiving && !value.updated){
   value.updated=Date.now();
   const records={...(L.Storage.get(ctx.file,{}) || {})};records[hash]={...value,profile:number(ctx.id)};store(ctx,records);
  }
  if(!known || fingerprint(known.value)!==fingerprint(value)){
   queue(hash,value);
   if(!receiving && value.updated){
    outbox.delete(hash);outbox.set(hash,value);
    if(outbox.size>500)outbox.delete(outbox.keys().next().value);
    persist(ctx);
   }
  }
 }
 if(L.Timeline && L.Timeline.listener)L.Timeline.listener.follow('update',capture);
 // Native CUB dumps and Lampac's legacy per-card import bypass update(). Restore
 // the freshest shared/local record after those imports, without echoing them.
 if(L.Timeline && L.Timeline.listener)L.Timeline.listener.follow('read',()=>{
  if(applying)return;
  const ctx=ensure();if(!ctx || !enabled())return;
  merge(ctx,[]);
 });
 if(L.Timeline && L.Timeline.update){
  const update=L.Timeline.update;
  L.Timeline.update=function(params){
   const ctx=ensure(),hash=params && String(params.hash);let known=params && ctx && remote.get(hash);
   const waiting=pending.get(hash);if(waiting && (!known || waiting.updated>known.value.updated))known={value:waiting};
   if(params && params.received && known && known.value.updated>stamp(params.updated))params={...params,...known.value};
   if(params && params.received)receiving++;
   try{return update.apply(this,[params,...Array.prototype.slice.call(arguments,1)]);}finally{if(params && params.received)receiving--;}
  };
 }
 function resumeUploads(){if(pending.size && available(true))later();}
 const resumeEvents=['visibilitychange','minimal:tv-idle','minimal:wheel-idle'];
 for(const name of resumeEvents)document.addEventListener(name,resumeUploads);
 document.addEventListener('lwsEvent',event=>{if(event.detail && (event.detail.name==='timecode' || event.detail.name==='system' && event.detail.data==='reconnected'))refresh();});
 return {refresh,status:()=>({...health,pending:pending.size}),stop(){
  for(const name of resumeEvents)document.removeEventListener(name,resumeUploads);
  if(history?.voices){
   window.removeEventListener('online',reconnectVoices);
   delete history.voices.sync;
  }
  if(history)delete history.syncChoices;
  reset(null);
 }};
}
