import {text as t} from './i18n.js';

export function playerActions(L,items=[]){
 const launch=L.Lang?.translate?.('player_lauch');
 const copy=['copy_link','copy_link_buffer'].map(key=>L.Lang?.translate?.(key));
 return items.filter(row=>{
  if(row.noenter || row.separator)return false;
  const title=String(row.title || '').trim();
  return row.mpvplus_action || row.player || row.copylink || row.link===true || copy.includes(title) || launch && (title===launch || title.startsWith(launch+' - '));
 });
}

const nativeProgressKeys=['time_reset','time_viewed','torrent_parser_label_title','torrent_parser_label_cancel_title'];
function nativeProgress(L,row){
 const title=String(row.title || '').trim();
 return row.timeclear || row.timefull || row.mark || row.unmark ||
  nativeProgressKeys.some(key=>L.Lang?.translate?.(key)===title) ||
  /^(?:пометить|отметить просмотр|снять отметку|сбросить тайм|очистить все (?:метки|тайм)|mark as watched|unmark|reset (?:progress|time)|clear all)/i.test(title);
}

export function providerActions(L,items=[]){
 const players=playerActions(L,items);
 return items.filter(row=>!row.noenter && !row.separator && !row.hide && !players.includes(row) && !nativeProgress(L,row));
}

let pendingProviderMenu;
export function captureProviderMenu(L,origin,accept){
 pendingProviderMenu?.();
 const activity=()=>{const owner=L.Activity?.active?.()?.activity;return owner?.component || owner;};
 const owner=activity(),show=L.Select.show;
 const loading=L.Loading;
 const start=loading?.start,stop=loading?.stop;
 let timer,launching=true,silentLoad=false;
 function releaseLoading(){
  if(loading?.start===startLoading)loading.start=start;
  if(loading?.stop===stopLoading)loading.stop=stop;
 }
 // Some native episode actions resolve the link before building their menu.
 // Their loader temporarily steals the Select controller from our open menu.
 function startLoading(...args){
  if(launching){silentLoad=true;return;}
  releaseLoading();
  return start.apply(this,args);
 }
 function stopLoading(...args){
  if(silentLoad){
   silentLoad=false;releaseLoading();
   clearTimeout(timer);
   // The native resolver builds its menu in the same response callback.
   // A failed resolution returns without opening anything.
   timer=setTimeout(release,0);
   return;
  }
  return stop.apply(this,args);
 }
 function release(){
  clearTimeout(timer);
  releaseLoading();
  if(L.Select.show===capture)L.Select.show=show;
  if(pendingProviderMenu===release)pendingProviderMenu=null;
 }
 function capture(options,...args){
  const nativeTitle=L.Lang?.translate?.('title_action');
  const rows=options?.items;
  const progress=Array.isArray(rows) && rows.some(row=>nativeProgress(L,row));
  const players=Array.isArray(rows) && playerActions(L,rows).length;
  const native=Array.isArray(rows) && (options.title===nativeTitle || progress && players);
  if(!native || options.ptWatchAction)return show.call(this,options,...args);
  release();
  if(activity()===owner)accept(options);
 }
 L.Select.show=capture;
 pendingProviderMenu=release;
 timer=setTimeout(release,65000);
 if(start && stop){loading.start=startLoading;loading.stop=stopLoading;}
 try{origin.trigger('hover:long');}catch(error){release();}
 finally{launching=false;if(!silentLoad)releaseLoading();}
 return release;
}

export function showWatchMenu(L,options,show=L.Select.show){
 const draw=options.onDraw;
 return show.call(L.Select,{...options,ptWatchAction:true,onDraw(node,item,...args){
  draw?.call(this,node,item,...args);
  node.addClass('pt-watch-action-option').toggleClass('pt-watch-action-submenu',!!item?.submenu);
 }});
}

export function confirmWatchReset(L,entry,back,execute,show){
 L.Select.hide();
 showWatchMenu(L,{
  title:entry.title+'?',
  items:[{title:t('Да, сбросить'),subtitle:entry.warning},{title:t('Отмена'),cancel:true}],
  onBack:back,
  onSelect:choice=>choice.cancel?back():execute(entry)
 },show);
}
