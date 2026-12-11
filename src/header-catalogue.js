import {text as t} from './i18n.js';

const filterIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>';
const animeIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="6" width="16" height="13" rx="2"/><path d="m8 3 4 3 4-3m-7 9h6"/></svg>';

export default function headerCatalogue(L,context=false){
 const button=document.createElement('button'),count=document.createElement('span');
 button.type='button';
 button.className='pt-head-catalogue selector'+(context?' pt-head-watch-controls':'');
 count.className='pt-head-catalogue-count';
 count.setAttribute('aria-hidden','true');
 let current;
 function restore(){
  L.Controller.toggle('head');
  const target=button.isConnected?button:context?document.querySelector('.head .open--search'):null;
  if(target){
   L.Controller.collectionFocus(target,target.closest('.head__body'));
   if(!document.body.matches(context?'.pt-tv,.pt-arrow-navigation':'.pt-tv'))target.focus({preventScroll:true});
  }
 }
 function open(){current?.open(button,restore);}
 window.jQuery(button).on('hover:enter',open);
 button.addEventListener('click',event=>{event.stopImmediatePropagation();open();});
 return (search,action)=>{
  current=action;
  if(!search || !action){button.remove();return;}
  const title=action.title || t(action.anime?'Каталог аниме':'Фильтры');
  const mode=context?'watch':action.anime?'anime':'filters';
  if(!button.firstElementChild || button.dataset.mode!==mode){
   button.dataset.mode=mode;
   button.setAttribute('aria-expanded','false');
   button.innerHTML=action.anime?animeIcon:filterIcon;
   button.appendChild(count);
  }
  count.textContent=action.count || '';
  count.hidden=!action.count;
  button.setAttribute('aria-label',action.count?title+' ('+action.count+')':title);
  button.setAttribute('aria-haspopup',action.anime?'listbox':'dialog');
  button.title=title;
  const anchor=search.parentElement.querySelector('.pt-head-mic') || search;
  if(anchor.nextElementSibling!==button)anchor.after(button);
 };
}
