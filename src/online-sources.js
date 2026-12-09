import {text as t} from './i18n.js';
export const sourceKey=row=>String(typeof row==='string'?row:row && (row.balanser || row.source || row.name || row.title) || '').trim().split(/\s+/)[0].toLowerCase().replace(/_snack$/,'');
const russian=new Set('filmix pizdatoehd kinobase phantom aladin rudub kinogo leproduction veoveo collaps hdvb rutubemovie vkmovie kinoteatrkg lordfilm vibix kinotochka kodik ailiberty aniliberty animelib animedia animevost dreamerscast animebesst anidub zetflix alloha hdrezka'.split(' '));
export function sourceLanguage(row){
 const key=sourceKey(row),label=String(row?.name || row?.title || row || ''),raw=String(row?.voice_lang || row?.lang || '').toLowerCase(),explicit=({eng:'en',rus:'ru',ukr:'uk',english:'en'})[raw] || raw.split(/[-_]/)[0];
 if(/\beng\b|англий|english/i.test(label))return 'en';
 if(/^(ru|en|uk|ka|uz|it|fr)$/.test(explicit))return explicit;
 if(/^(videasy|movpi|vidsrc(?:[._-]?(?:to|me|cc|xyz|vip))?|vidlink|vidfast)$/.test(key))return 'en';
 if(/укра|ukrain/i.test(label) || /^(uafilm|eneyida|uakino|uaserials|uaflix|kinoukr|franko|starlight|oneplusone|anitube|unimay|mikai|bamboo|animeon)$/.test(key))return 'uk';
 if(/грузин|georg/i.test(label) || /^(geosaitebi|kinoflix)$/.test(key))return 'ka';
 if(/узбек|uzbek/i.test(label))return 'uz';if(/итальян|italian/i.test(label))return 'it';if(/француз|french/i.test(label))return 'fr';
 return russian.has(key)?'ru':'other';
}
export function filterSources(value,off){
 const keep=row=>!off.includes(sourceKey(row));
 if(Array.isArray(value))return value.filter(keep);
 if(value && Array.isArray(value.online))return {...value,online:value.online.filter(keep),...(Array.isArray(value.pending)?{pending:value.pending.filter(keep)}:{})};
 return value;
}
export function readySource(value,preferred,disabled){
 if(!Array.isArray(value?.online))return '';
 const key=row=>String(row?.balanser || row?.source || row?.name?.split(' ')[0] || '').trim().toLowerCase();
 const rows=value.online.filter(row=>row?.url && !disabled(row));
 const current=rows.find(row=>key(row)===preferred);
 if(current?.show===true)return preferred;
 const pending=Array.isArray(value.pending)?value.pending.some(row=>sourceKey(row)===preferred):!value.ready;
 if(preferred && !current && pending)return '';
 return key(rows.find(row=>row.show===true));
}

export default function onlineSources(L){
 const OFF='alc_auto_src_off',KNOWN='minimal_online_sources_v1';let revision=0,loading=false,waiters=[],until=0,lastVisible;
 const discoveries=new WeakMap();
 const off=()=>{const value=L.Storage.get(OFF,[]);return Array.isArray(value)?value.map(sourceKey):[];};
 const disabled=row=>off().includes(sourceKey(row));
 const known=()=>{const value=L.Storage.get(KNOWN,[]);return Array.isArray(value)?value:[];};
 function merge(list,visible){
  if(!Array.isArray(list))return;
  const saved=known(),entries=new Map(saved.map(row=>[sourceKey(row),row]));
  for(const row of list){
   if(!row || row.service===true || (visible?!row.source:!row.url))continue;
   const id=sourceKey(row);
   if(!/^[a-z0-9][a-z0-9_.-]{0,39}$/.test(id) || /^(alc_?auto|auto|ossubs|kpid|animeid|subsx|alcmedia|alcstats)$/.test(id))continue;
   const previous=entries.get(id);
   const name=String((visible?row.title:row.name) || previous?.name || id);
   const lang=row.voice_lang || row.lang || previous?.lang || '';
   // Discovery can return a bare name after the actual menu has shown a locale.
   const entry={balanser:id,name,lang};
   if(!visible && previous && sourceLanguage(previous)==='en' && sourceLanguage(entry)!=='en')entry.name=previous.name;
   entries.set(id,entry);
  }
  const next=[...entries.values()].slice(0,200);
  if(JSON.stringify(next)!==JSON.stringify(saved))L.Storage.set(KNOWN,next);
 }
 function remember(value){merge(Array.isArray(value)?value:value?.online,false);}
 function discover(owner,value,partial=false){
  if(!owner || typeof owner!=='object')return;
  const rows=Array.isArray(value)?value:value?.online;
  if(!Array.isArray(rows))return;
  // The host keeps its own filtered discovery snapshot. Retain only rows
  // omitted by our settings so that enabling one can restore it in this title.
  const blocked=off(),hidden=new Map(partial?(discoveries.get(owner) || []).map(row=>[sourceKey(row),row]):[]);
  for(const row of rows){
   const source=String(row?.balanser || row?.source || row?.name || '').trim().split(/\s+/)[0].toLowerCase();
   const key=sourceKey(row);
   if(!source || !row.url || !blocked.includes(key))continue;
   hidden.set(key,{source,title:row.name || source,ghost:row.show===false});
  }
  discoveries.set(owner,Array.from(hidden.values()));
 }
 function rememberVisible(list){
  if(!list || list===lastVisible)return;
  lastVisible=list;merge(list,true);
 }
 // Preserve the native transport, authentication, abort handles and callbacks.
 // Only discovery responses are filtered. Individual playback requests are untouched.
 if(L.Reguest && !L.Reguest.lampaViewSources){const Native=L.Reguest;
  function Request(...args){const request=new Native(...args);for(const method of ['silent','native']){const send=request[method];if(typeof send!=='function')continue;request[method]=function(url,ok,...rest){
    let target;try{target=new URL(String(url),typeof location==='undefined'?undefined:location.href);}catch(error){}
    const path=target?.pathname || '';
    const discovery=/\/(?:lite\/events|lifeevents)\/?$/.test(path),incremental=/\/lifeevents\/?$/.test(path);
    if(!discovery || typeof ok!=='function')return send.call(this,url,ok,...rest);
    const opened=L.Activity?.active?.();
    return send.call(this,url,function(value,...extra){
     const activity=L.Activity?.active?.(),owner=activity?.activity?.component;
     remember(value);
     if(!request.lampaViewInventory)discover(owner,value);
     const response=request.lampaViewInventory?value:filterSources(value,off());
     // The native life callback chooses and starts playback synchronously
     // from its own source table. Keep its discovery loop running unchanged.
     if(!incremental || !owner?.nova_host_hooked || typeof owner.lifeSource!=='function' ||
        opened?.component==='lampac' && opened!==activity || !L.Storage.get('nova_plus_enabled',true) ||
        owner.lampaViewSource || activity.lampac_custom_select || activity.lampac_auto_select)return ok.call(this,response,...extra);
     const movie=(activity.movie || activity.card),id=movie?.id;
     const routed=target.searchParams.get('id');
     if(routed && String(id)!==routed)return ok.call(this,response,...extra);
     const preferred=sourceKey((L.Storage.get('online_last_balanser',{}) || {})[id]);
     const pick=readySource(response,preferred,disabled);
     if(!pick)return ok.call(this,response,...extra);
     activity.lampac_auto_select=pick;
     try{return ok.call(this,response,...extra);}
     finally{if(activity.lampac_auto_select===pick)delete activity.lampac_auto_select;}
    },...rest);
   };}return request;}
  Object.setPrototypeOf(Request,Native);Request.prototype=Native.prototype;Request.lampaViewSources=true;L.Reguest=Request;
 }
 function server(){const api=typeof window!=='undefined' && window.alc_auto_debug;let base=String(L.Storage.get('alc_auto_server','') || api && api.base && api.base() || '');
  if(!base && typeof location!=='undefined' && /^https?:$/.test(location.protocol))base=location.origin;
  try{const url=new URL(/^https?:\/\//i.test(base)?base:'http://'+base);return /^https?:$/.test(url.protocol)?url.origin:'';}catch(error){return '';}
 }
 function refresh(done){if(loading){waiters.push(done);return;}if(until>Date.now())return done();const base=server();if(!base || !L.Reguest)return done();loading=true;waiters=[done];let left=3;
  const finish=()=>{if(--left)return;loading=false;until=Date.now()+300000;const list=waiters.splice(0);list.forEach(fn=>fn());};
  for(const query of ['serial=0','serial=1','serial=1&anime=1']){const request=new L.Reguest();request.lampaViewInventory=true;request.timeout(4500);request.silent(base+'/lite/events?rjson=true&'+query,value=>{remember(value);finish();},finish);}
 }
 const labels={ru:'Русский',en:'Английский',uk:'Украинский',ka:'Грузинский',uz:'Узбекский',it:'Итальянский',fr:'Французский',other:'Другие / язык не указан'};
 const back=()=>L.Controller.toggle('settings');
 function group(language){const disabled=off(),items=known().filter(row=>sourceLanguage(row)===language).map(row=>({title:row.name,src:sourceKey(row),checkbox:true,checked:!disabled.includes(sourceKey(row))}));L.Select.show({title:t(labels[language]),items:items.length?items:[{title:t('Нет доступных источников'),subtitle:t('Сервер не вернул источники на этом языке.'),noenter:true}],onCheck:item=>{if(!item.src)return;const next=off().filter(id=>id!==item.src);if(!item.checked)next.push(item.src);L.Storage.set(OFF,next);revision++;},onBack:menu});}
 function menu(){const rows=known();L.Select.show({title:t('Источники онлайна'),items:Object.keys(labels).filter(lang=>lang==='en' || rows.some(row=>sourceLanguage(row)===lang)).map(lang=>({title:t(labels[lang]),subtitle:String(rows.filter(row=>sourceLanguage(row)===lang).length),lang})).concat([{title:t('Обновить список'),refresh:true}]),onSelect:item=>{if(item.refresh){until=0;refresh(menu);}else group(item.lang);},onBack:back});}
 if(L.SettingsApi)L.SettingsApi.addParam({component:'lampa_view',param:{name:'minimal_online_sources',type:'button'},field:{name:t('Источники онлайна'),description:t('Включение по языкам.')},onChange:()=>refresh(menu)});
 return {off,disabled,key:sourceKey,remember,discover,rememberVisible,menu,discovered:owner=>discoveries.get(owner) || [],revision:()=>revision};
}
