// CUB's native Settings → Backup uses the page's jQuery transport. Keep its
// confirmation, authorization, notices, restore and other CUB calls intact.
const installed=new WeakSet();
const portable=['plugins','language','tmdb_lang','source','setting_member','menu_sort','menu_hide','minimal_collections',
 'minimal_kinoapi_enabled','minimal_trakt_client_id','minimal_trakt_enabled','torrents_filter_data',
 'lampa_view_personal_scale','minimal_artwork_quality_choice'];
// The three manual input fields are portable as exact top-level strings only.
const manualCredentials=new Set(['lampa_view_kinoapi_key','torrserver_login','torrserver_password']);
const nonPortable=/^(?:account(?:_|$)(?!use$)|favorite(?:_|$)|file_view(?:_|$)|search_history$|history(?:_|$)|online_(?:view|watched|last|quality)|torrents_view$|minimal_bookmark_hidden_|minimal_playback_links_|minimal_frame_catalogue_|minimal_series_release_|minimal_collection_rows_|user_clarifys$|device_name$|cloud_token$|developer_)/i;
const transient=/(?:^|_)(?:cache|snapshot|session)(?:_|$)/i;
const secret=/(?:^|_)(?:token|tokens|password|passwd|pwd|pin|secret|credential|credentials|authorization|cookies?|api_key|apikey|kinoapi_key)(?:_|$)/i;
const settingsTypes=new Set(['input','select','toggle','trigger','add']);
const normalize=key=>key.replace(/([a-z\d])([A-Z])/g,'$1_$2').replace(/[-.]/g,'_').toLowerCase();
const excluded=key=>{
 const name=normalize(key);
 return manualCredentials.has(name) || nonPortable.test(name) || transient.test(name) || secret.test(name);
};

function portableUrl(value,server=false){
 try{
  const knownServer=server && /^[a-z\d.-]+:\d+(?:[/?#]|$)/i.test(value);
  const url=new URL(knownServer?'http://'+value:value,document.baseURI);
  const keys=[...url.searchParams.keys(),...new URLSearchParams(url.hash.slice(1)).keys()];
  return /^https?:$/.test(url.protocol) && !url.username && !url.password &&
   !keys.some(key=>secret.test(normalize(key)) || /^(?:key|auth|sig|signature|sessionid)$/i.test(key));
 }catch{return false;}
}

function cleanSettings(value){
 if(Array.isArray(value))return value.map(cleanSettings).filter(value=>value!==undefined);
 if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!excluded(key) && key!=='__proto__')
  .map(([key,part])=>[key,cleanSettings(part)]).filter(([,part])=>part!==undefined));
 if(typeof value==='string' && /^https?:\/\//i.test(value) && !portableUrl(value))return;
 return value;
}

function portableValue(key,value){
 if(key==='plugins'){
  try{
   const list=JSON.parse(value);if(!Array.isArray(list))return;
   return JSON.stringify(list.filter(item=>typeof item==='string'?portableUrl(item):typeof item?.url==='string' && portableUrl(item.url))
    .map(item=>typeof item==='string'?item:{url:item.url,status:item.status===1 || item.status===true || item.status==='1'?1:0}));
  }catch{return;}
 }
 if(key==='setting_member'){
  try{const urls=JSON.parse(value);if(Array.isArray(urls))return JSON.stringify(urls.filter(url=>typeof url==='string' && portableUrl(url,true)));}catch{}
  return;
 }
 if(/^https?:\/\//i.test(value) && !portableUrl(value))return;
 if(/^[\[{]/.test(value)){
  let parsed;
  try{parsed=JSON.parse(value);}catch{return value;}
  try{return JSON.stringify(cleanSettings(parsed));}catch{return;}
 }
 return value;
}

export function backupSettings(L){
 const keys=new Set([...portable,...Object.keys(L.Params?.defaults || {})]);
 for(const group of Object.values(L.SettingsApi?.allParams?.() || {})){
  for(const row of group || []){
   const setting=row?.param;
   if(settingsTypes.has(setting?.type))keys.add(setting.name);
  }
 }
 const data=Object.create(null);
 const names=L.Storage.keys?.() || Object.keys(window.localStorage);
 for(const key of names){
  if(typeof key!=='string')continue;
  const manual=manualCredentials.has(key);
  if(!manual && (excluded(key) ||
     !(keys.has(key) || /^minimal_catalogue_filters_(?:movie|tv|tvshow|cartoon|anime|dorama)$/.test(key))))continue;
  const value=L.Storage.value?.(key) ?? window.localStorage.getItem(key);
  if(typeof value==='string'){
   const filtered=manual?value:portableValue(key,value);
   if(filtered!==undefined)data[key]=filtered;
  }
 }
 return data;
}

function exportRequest(L,options){
 if(String(options?.type || options?.method || '').toUpperCase()!=='POST' || typeof options.url!=='string' ||
    typeof options.data?.get!=='function' || options.data.get('file')?.name!=='backup.json')return false;
 try{
  const target=new URL(options.url,document.baseURI),base=new URL(L.Account?.Api?.url?.(),document.baseURI);
  return target.origin===base.origin && target.pathname===base.pathname.replace(/\/?$/,'/')+'users/backup/export';
 }catch{return false;}
}

export default function cubBackup(L){
 const $=window.jQuery;
 if(!$?.ajax || installed.has($) || !L.Storage)return;
 installed.add($);
 const ajax=$.ajax;
 $.ajax=function(options){
  if(!exportRequest(L,options))return ajax.apply(this,arguments);
  const file=new Blob([JSON.stringify(backupSettings(L))],{type:'text/plain'});
  const data=new FormData();data.append('file',file,'backup.json');
  return ajax.call(this,{...options,data});
 };
}
