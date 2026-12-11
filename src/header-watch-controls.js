import {text as t} from './i18n.js';
import headerCatalogue from './header-catalogue.js';
import {openFilterCommands} from './catalogue-filter-sheet.js';

const online='.nova-plus-root .nova-plus__bar > .nova-chip.selector';
const torrents='.explorer__files-head .filter--search.selector,.explorer__files-head .filter--sort.selector,.explorer__files-head .filter--filter.selector';
const onlineLabels={source:'Источник',voice:'Озвучка',movievoice:'Озвучка',season:'Сезон','anime-season':'Сезон',search:'Поиск'};

export default function headerWatchControls(L){
 const mount=headerCatalogue(L,true);
 let observed,observer,search,current,scheduled=false,enabled=false;
 function controls(root){
  return [...root.querySelectorAll(online+','+torrents)].filter(el=>!el.hidden && !el.classList.contains('hide') && !el.closest('.explorer__files-head.hide'));
 }
 function commands(owner,active){
  const rows=new Map();
  for(const node of controls(owner)){
   const run=()=>{
    if(current!==owner || !node.isConnected)return;
    active.activity.toggle?.();
    window.jQuery(node).trigger('hover:enter');
   };
   const key=node.dataset.novaFocus,value=node.querySelector('.nova-chip__label')?.textContent.trim();
   if(key==='view' || key==='direction'){
    const icon=node.querySelector('.nova-chip__glyph')?.cloneNode(true);
    if(icon)rows.set(key,{title:node.title || node.getAttribute('aria-label'),icon,run});
   }else if(onlineLabels[key]){
    const title=onlineLabels[key];
    if(!rows.has(title))rows.set(title,{title:t(title),value:key==='search'?'':value,run});
   }else if(!key && (active.component==='torrents' || node.matches('.filter--search'))){
    const title=node.matches('.filter--search')?'Поиск':node.matches('.filter--sort')?'Сортировка':'Фильтры';
    const selected=node.lastElementChild;
    if(!rows.has(title))rows.set(title,{title:t(title),value:selected?.classList.contains('hide')?'':selected?.textContent.trim(),run});
   }
  }
  return [...rows.values()];
 }
 function update(){
  const active=L.Activity.active?.(),rendered=active?.activity?.render?.(true);
  const root=rendered?.nodeType?rendered:rendered?.[0];
  if(observed!==root){
   observed?.classList.remove('pt-header-watch-controls');
   observer?.disconnect();observed=root;
   if(root){
    observer=new MutationObserver(()=>{
     if(scheduled)return;
     scheduled=true;requestAnimationFrame(()=>{scheduled=false;update();});
    });
    observer.observe(root,{childList:true,subtree:true});
   }
  }
  const available=!!(enabled && search?.isConnected && root && commands(root,active).length);
  root?.classList.toggle('pt-header-watch-controls',available);
  current=available?root:null;
  mount(search,available?{title:t('Фильтры'),open(button,restore){
   if(current)openFilterCommands(L,button,restore,commands(current,active));
  }}:null);
 }
 return (anchor,active)=>{search=anchor;enabled=active;update();};
}
