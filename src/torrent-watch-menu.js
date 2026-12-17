import {WATCHED_PERCENT} from './watch-threshold.js';
import {text as t} from './i18n.js';
import {confirmWatchReset,playerActions,showWatchMenu} from './watch-menu.js';

export default function torrentWatchMenu(L,root){
 if(!L.Select || !L.Listener)return;
 const pending=new WeakMap(),rendered=new WeakMap(),show=L.Select.show;
 L.Listener.follow('torrent_file',event=>{
  if(event.type==='render'){
   let rows=rendered.get(event.items);
   if(!rows){rows=[];rendered.set(event.items,rows);}
   if(!rows.some(row=>row.element===event.element))rows.push(event);
  }
  if(event.type==='onlong' && Array.isArray(event.menu))pending.set(event.menu,event);
 });
 L.Listener.follow('torrent',event=>{
  if(event.type==='onlong' && Array.isArray(event.menu))pending.set(event.menu,event);
 });
 L.Select.show=function(options){
  const event=options && pending.get(options.items),state=root.LampaView?.online;
  if(!event || !state)return show.apply(this,arguments);
  pending.delete(options.items);
  if(!event.params?.movie && !event.items){
   const marked=event.element.viewed===true || !!event.item?.find?.('.torrent-item__viewed').length ||
    (L.Storage.get('torrents_view',[]) || []).includes(event.element.hash);
   const entries=options.items.flatMap(row=>{
    if(row.tomy)return [{...row,title:t('В Мои торренты'),subtitle:''}];
    if(marked && row.unmark)return [{...row,title:t('Снять пометку'),subtitle:''}];
    if(!marked && row.mark)return [{...row,title:t('Пометить раздачу'),subtitle:''}];
    return [];
   });
   return entries.length?showWatchMenu(L,{...options,items:entries},show):show.apply(this,arguments);
  }
  const movie=event.params?.movie,element=event.element || {};
  if(!movie)return show.apply(this,arguments);
  const coords=row=>({season:Number(row.season)||0,episode:Number(row.episode)||0,hash:row.timeline?.hash || row.hash});
  const {season,episode,hash}=coords(element),serial=episode>0;
  const read=state.reader(movie),record=read(season,episode,hash);
  const manual=state.manualWatch(movie,season,episode);
  const rows=(rendered.get(event.items) || []).filter(row=>Number(row.element.season)===season && Number(row.element.episode)>0);
  const files=rows.map(row=>coords(row.element));
  const nativeReset=options.items.find(row=>row.timeclear && !row.noenter);
  const players=playerActions(L,options.items),synced=!!L.Storage.field?.('torrserver_tracktimecode');
  const restore=()=>{L.Select.hide();options.onBack?.();};
  function refresh(){
   const current=state.reader(movie);
   for(const row of rendered.get(event.items) || []){
    const c=coords(row.element),view=current(c.season,c.episode,c.hash);
    if(row.element.timeline)Object.assign(row.element.timeline,{percent:view.percent || 0,time:view.time || 0,duration:view.duration || 0});
   }
   L.Timeline.read?.();
  }
  function execute(entry){
   L.Select.hide();
   switch(entry.action){
    case 'mark':state.setManualWatch(movie,season,[episode],true);break;
    case 'unmark':if(state.manualWatch(movie,season,episode))state.setWatched(movie,season,episode,false,hash);break;
    case 'clear':
     if(nativeReset)options.onSelect(nativeReset);
     state.clearProgress(movie,season,episode,hash,true);break;
    case 'previous':state.setWatchedRows(movie,files.filter(row=>row.episode<=episode));break;
    case 'season':state.setWatchedRows(movie,files);break;
    case 'all':state.setAllWatched(movie,refresh);break;
    case 'seasonclear':
     for(const row of rows){
      const c=coords(row.element);
      if(typeof row.element.viewed==='function')row.element.viewed(0);
      state.clearProgress(movie,c.season,c.episode,c.hash,true);
     }
     break;
    case 'titleclear':state.clearTitleProgress(movie,(rendered.get(event.items) || []).map(row=>coords(row.element).hash));break;
   }
   refresh();
   if(entry.action!=='clear' || !nativeReset)restore();
  }
  function openPlayers(){
   L.Select.hide();
   showWatchMenu(L,{...options,title:t('Плеер и ссылка'),items:players,onBack:main,onSelect:entry=>{
    L.Select.hide();options.onSelect(entry);
   }},show);
  }
  const serverText=t('Будет также сброшена позиция в TorServer.');
  const groupTitle=t('Сезон и сериал'),bulk=[];
  if(serial){
   if(episode>1 && episode<=500 && Array.from({length:episode},(_,i)=>i+1).every(n=>files.some(row=>row.episode===n)))
    bulk.push({title:t('Отметить серии 1–{0}',[episode]),action:'previous'});
   if(files.length)bulk.push({title:t('Отметить серии этой раздачи'),action:'season'});
   bulk.push({title:t('Отметить все вышедшие серии'),action:'all'});
   if(files.some(row=>{const value=read(row.season,row.episode,row.hash);return value.percent || value.time;}))
    bulk.push({title:t('Сбросить прогресс сезона {0}',[season]),action:'seasonclear',reset:true,
     warning:[t('Позиции файлов этого сезона в открытой раздаче будут сброшены.'),synced && rows.some(row=>typeof row.element.viewed==='function')?serverText:''].filter(Boolean).join(' ')});
   if(state.hasExactProgress(movie) || state.lastWatched(movie))
    bulk.push({title:t('Сбросить прогресс сериала'),action:'titleclear',reset:true,
     warning:t('Позиции всех сезонов в Lampa будут сброшены.')});
  }
  function bulkMenu(){
   L.Select.hide();
   showWatchMenu(L,{title:groupTitle,items:bulk,onBack:main,onSelect:entry=>{
    if(entry.reset)confirmWatchReset(L,entry,bulkMenu,execute,show);else execute(entry);
   }},show);
  }
  function main(){
   L.Select.hide();
   const menu=[];
   if(manual || record.percent<WATCHED_PERCENT)
    menu.push({title:t(manual?'Снять отметку «Просмотрено»':'Отметить просмотренным'),subtitle:manual && (record.time || record.playbackPercent)?t('Позиция просмотра сохранится'):'',action:manual?'unmark':'mark'});
   if(manual ? record.time || record.playbackPercent : record.time || record.percent || element.timeline?.time || element.timeline?.percent)
    menu.push({title:t('Сбросить прогресс'),action:'clear',warning:synced && nativeReset?serverText:''});
   if(bulk.length)menu.push({title:groupTitle,action:'bulk',submenu:true});
   if(players.length)menu.push({title:t('Плеер и ссылка'),action:'native',submenu:true});
   if(!menu.length)return restore();
   showWatchMenu(L,{title:serial?t('Сезон {0} • Серия {1}',[season,episode]):movie.title || movie.name || t('Просмотр'),
    items:menu,onBack:restore,onSelect:entry=>{
     if(entry.action==='bulk')bulkMenu();
     else if(entry.action==='native')openPlayers();
     else if(entry.action==='clear')confirmWatchReset(L,entry,main,execute,show);
     else execute(entry);
    }},show);
  }
  return main();
 };
}
