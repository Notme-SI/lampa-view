import {text as t} from './i18n.js';

export function playerActions(L,items=[]){
 const launch=L.Lang?.translate?.('player_lauch');
 const copy=['copy_link','copy_link_buffer'].map(key=>L.Lang?.translate?.(key));
 return items.filter(row=>{
  if(row.noenter || row.separator)return false;
  const title=String(row.title || '').trim();
  return row.player || row.link===true || copy.includes(title) || launch && (title===launch || title.startsWith(launch+' - '));
 });
}

export function showWatchMenu(L,options,show=L.Select.show){
 const draw=options.onDraw;
 return show.call(L.Select,{...options,onDraw(node,item,...args){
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
