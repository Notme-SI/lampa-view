import {text as t} from './i18n.js';

const states=new Set(['look','viewed','scheduled','continued','thrown']);
const lists=['book','like','wath'];
const wishlist=new WeakMap();
const hiddenKey='minimal_bookmark_hidden_v1';
const personalPlaylists=new Set(['my_playlists','personal_playlists','cub_playlists']);

export function cubCapabilities(L,now=Date.now()){
 const account=L.Account,permit=account?.Permit,user=permit?.user;
 if(!permit?.access || !user || [0,false].includes(account.hasPremium?.()))return {statuses:false,playlists:false};
 const raw=user.premium,date=typeof raw==='number' || /^\d+$/.test(raw || '')?Number(raw):Date.parse(raw || '');
 const expires=date>0 && date<1e11?date*1000:date;
 const active=raw===true || expires>now;
 return {statuses:active,playlists:active};
}

function key(card){
 if(!card?.id)return '';
 const source=card.source || 'tmdb';
 const space=['tmdb','cub','trakt','minimal_continue','minimal_search'].includes(source)?'tmdb':source;
 const series=card.media_type!=='movie' && !!(card.media_type==='tv' || card.name || card.original_name || card.first_air_date);
 return [space,series?'tv':'movie',card.id].join(':');
}

export function bindBookmark(L,root,card){
 const api=wishlist.get(L),button=root.querySelector('.button--book');
 if(!api || !button || button.dataset.ptBookmark)return;
 button.dataset.ptBookmark='1';
 const $=window.jQuery;
 let lastType,lastEvent=0;
 const press=event=>{
  if(!api.enabled())return;
  event.preventDefault();event.stopImmediatePropagation();
  const now=Date.now();
  if(lastType!==event.type && now-lastEvent<300)return;
  lastType=event.type;lastEvent=now;
  api.toggle(card);draw();
 };
 const draw=()=>{
  const marked=api.checked(card);
  button.setAttribute('aria-pressed',String(marked));
  button.title=t(marked?'Убрать из закладок':'Добавить в закладки');
  button.setAttribute('aria-label',button.title);
  button.querySelectorAll('path').forEach(path=>path.setAttribute('fill',marked?'currentColor':'transparent'));
 };
 const listener=event=>{if(event.target==='favorite')draw();};
 if($)$(button).off('hover:enter').on('hover:enter.lampaViewBookmark',press);
 else button.addEventListener('hover:enter',press,true);
 button.addEventListener('click',press,true);
 L.Listener?.follow?.('state:changed',listener);
 draw();
 return ()=>{
  L.Listener?.remove?.('state:changed',listener);
  button.removeEventListener('click',press,true);
  if($)$(button).off('.lampaViewBookmark');else button.removeEventListener('hover:enter',press,true);
 };
}

export default function favoriteMenu(L,enabled=()=>true){
 const favorite=L.Favorite,check=favorite?.check,get=favorite?.get,all=favorite?.all,nativeToggle=favorite?.toggle;
 const pending=new Map();
 const scope=()=>{
  const permit=L.Account?.Permit,id=permit?.sync && permit.account?.profile?.id;
  return id?'cub:'+String(id):'local';
 };
 function muted(){
  const current=L.Storage?.get?.(hiddenKey,{}) || {},list=Array.isArray(current[scope()])?current[scope()]:[];
  return {current,list};
 }
 function changed(card){L.Listener?.send?.('state:changed',{target:'favorite',reason:'bookmark',card});}
 function checked(card){
  const id=key(card);
  if(!id || muted().list.includes(id))return false;
  const saved=check?.call(favorite,card) || {};
  return lists.some(type=>saved[type]) || pending.has(scope()+'|'+id);
 }
 function toggle(card){
  const id=key(card);if(!id || !check)return;
  const {current,list}=muted(),where=scope();
  if(checked(card)){
   // Legacy cloud categories are left intact. The user's explicit removal is
   // remembered in this combined view, independently of watch history.
   L.Storage?.set?.(hiddenKey,{...current,[where]:[...new Set([...list,id])]});
  }else{
   if(list.includes(id))L.Storage?.set?.(hiddenKey,{...current,[where]:list.filter(value=>value!==id)});
   const before=check.call(favorite,card) || {};
   if(!lists.some(type=>before[type])){
    const index=where+'|'+id;
    if(!pending.has(index)){
     pending.set(index,card);
     const settled=()=>{if(pending.delete(index) && scope()===where)changed(card);};
     setTimeout(settled,2000);
     try{favorite.add?.('book',card)?.catch?.(settled);}catch{settled();}
    }
   }
  }
  changed(card);
 }
 function merged(groups){
  const hidden=new Set(muted().list),seen=new Set();
  return [...groups.flat(),...[...pending].filter(([id])=>id.startsWith(scope()+'|')).map(([,card])=>card)].filter(card=>{
   const id=key(card);if(!id || hidden.has(id) || seen.has(id))return false;
   seen.add(id);return true;
  });
 }
 if(check && get){
  wishlist.set(L,{enabled,checked,toggle});
  favorite.check=function(card){
   const result=check.apply(this,arguments);
   return enabled() && result?{...result,book:checked(card),like:false,wath:false}:result;
  };
  favorite.get=function(params){
   return enabled() && params?.type==='book'?merged(lists.map(type=>get.call(this,{...params,type}) || [])):get.apply(this,arguments);
  };
  if(all)favorite.all=function(){
   const result=all.apply(this,arguments);if(!enabled())return result;
   const view={...result,book:merged(lists.map(type=>result[type] || [])),like:[],wath:[]};
   if(!cubCapabilities(L).statuses)for(const status of states)view[status]=[];
   return view;
  };
  if(nativeToggle)favorite.toggle=function(type,card){
   if(enabled() && type==='book'){toggle(card);return checked(card);}
   return nativeToggle.apply(this,arguments);
  };
 }
 if(L.Select?.show){
  const show=L.Select.show;
  L.Select.show=function(options,...args){
   const items=options?.items;
   if(!enabled() || !Array.isArray(items))return show.call(this,options,...args);
   const caps=cubCapabilities(L),itemType=item=>item?.where || item?.type || item?.component || item?.action;
   const bookmarks=[...lists,'history'].every(type=>items.some(item=>itemType(item)===type));
   const decorated=items.filter((item,index)=>{
    const type=itemType(item);
    if(personalPlaylists.has(type) && (!caps.playlists || item.noenter || item.ghost))return false;
    if(!bookmarks)return true;
    if(['like','wath','history'].includes(type))return false;
    if(states.has(type) && (!caps.statuses || item.noenter || item.ghost))return false;
    if(item.separator && states.has(itemType(items[index+1]))){
     const group=[];
     for(let i=index+1;i<items.length && states.has(itemType(items[i]));i++)group.push(items[i]);
     return caps.statuses && group.some(row=>!row.noenter && !row.ghost);
    }
    return true;
   });
   return show.call(this,decorated.length===items.length?options:{...options,items:decorated},...args);
  };
 }
 const update=()=>document.body?.classList.toggle('pt-cub-playlists-unavailable',enabled() && !cubCapabilities(L).playlists);
 update();L.Account?.listener?.follow?.('profile_select',update);L.Account?.listener?.follow?.('user',update);
 L.Storage?.listener?.follow?.('change',event=>{if(event.name==='account_user' || event.name==='account')update();});
}
