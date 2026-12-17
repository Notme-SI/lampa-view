import {text as t} from './i18n.js';
import headerCatalogue from './header-catalogue.js';
import {openFilterCommands} from './catalogue-filter-sheet.js';

const online='.nova-plus-root .nova-plus__bar > .nova-chip.selector';
const torrents='.explorer__files-head .filter--search.selector,.explorer__files-head .filter--sort.selector,.explorer__files-head .filter--filter.selector';
const labels={source:'Источник',voice:'Дубляж',season:'Сезон',search:'Поиск',sort:'Сортировка',filter:'Фильтры'};
const toolbar='.nova-plus__bar,.explorer__files-head';
const watchControls=online+','+torrents;
const controlClass=/(?:^|\s)(?:selector|hide)(?=\s|$)/g;
const glyphs={
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 source:'<path d="M4 11h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Zm0 0-1.2-4.8 15.4-3.8 1.2 4.8L4 11Zm2.8-5.8L10 9.5m2-5.5 3.2 4.2"/>',
 voice:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
 season:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
 sort:'<path d="M8 3v18m-4-4 4 4 4-4M16 21V3m-4 4 4-4 4 4"/>',
 filter:'<path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-8 0v6"/>'
};

function toolbarMutation(record){
 const node=record.target.nodeType===1?record.target:record.target.parentElement;
 if(!node)return false;
 if(record.type==='attributes'){
  if(!node.matches('.nova-chip,.filter--search,.filter--sort,.filter--filter,.explorer__files-head'))return false;
  if(record.attributeName==='hidden')return true;
  return String((node.getAttribute('class') || '').match(controlClass))!==String(record.oldValue?.match(controlClass) || null);
 }
 if(node.closest(toolbar))return true;
 if(node.closest('.nova__list,.nova-plus__strip,.torrent-item'))return false;
 return [...record.addedNodes,...record.removedNodes].some(child=>child.nodeType===1 &&
  (child.matches(toolbar) || child.childElementCount && child.querySelector(toolbar)));
}

function commandKey(node,component){
 const key=node.dataset.novaFocus;
 if(key)return key==='movievoice'?'voice':key==='anime-season'?'season':key;
 if(node.matches('.filter--search'))return 'search';
 if(component==='torrents')return node.matches('.filter--sort')?'sort':'filter';
 return '';
}

export default function headerWatchControls(L){
 const mount=headerCatalogue(L,true);
 let observed,observer,search,current,ownerActivity,scheduled=false,enabled=false;
 function controls(root,component){
  return [...root.querySelectorAll(watchControls)].filter(node=>{
   if(node.hidden || node.classList.contains('hide') || node.closest('.explorer__files-head.hide'))return false;
   const key=commandKey(node,component);
   return key==='view' || key==='direction' || !!glyphs[key] || key.startsWith('extra:');
  });
 }
 function commands(owner,active){
  const rows=new Map();
  for(const node of controls(owner,active.component)){
   const run=()=>{
    if(current!==owner || L.Activity.active()?.activity?.component!==active.activity.component || !node.isConnected)return false;
    active.activity.toggle?.();
    window.jQuery(node).trigger('hover:enter');
    return true;
   };
   const key=commandKey(node,active.component),value=node.querySelector('.nova-chip__label')?.textContent.trim();
   if(key==='view' || key==='direction'){
    const icon=node.querySelector('.nova-chip__glyph');
    const state=node.dataset.currentView || node.dataset.currentDirection;
    if(icon)rows.set(key,{key,title:node.title || node.getAttribute('aria-label'),icon:()=>icon.cloneNode(true),state,run,direct:true});
   }else if(!rows.has(key)){
    const title=labels[key] || node.dataset.novaLabel || node.title || value;
    const selected=node.dataset.novaFocus?value:node.querySelector(':scope > div:not(.hide)')?.textContent.trim();
    if(title)rows.set(key,{key,title:t(title),value:selected===title?'':selected,glyph:node.querySelector('.pt-toolbar-icon')?.innerHTML || glyphs[key] || glyphs.filter,run});
   }
  }
  return [...rows.values()];
 }
 function update(){
  const active=L.Activity.active?.(),rendered=active?.activity?.render?.(true);
  const root=rendered?.nodeType?rendered:rendered?.[0];
  ownerActivity=active;
  if(observed!==root){
   observed?.classList.remove('pt-header-watch-controls');
   observer?.disconnect();observed=root;
   if(root){
    observer=new MutationObserver(records=>{
     if(scheduled || !records.some(toolbarMutation))return;
     scheduled=true;requestAnimationFrame(()=>{scheduled=false;update();});
    });
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['class','hidden']});
   }
  }
  const available=!!(enabled && search?.isConnected && root && controls(root,active.component).length);
  root?.classList.toggle('pt-header-watch-controls',available);
  current=available?root:null;
  mount(search,available?menu:null);
 }
 const menu={get title(){return t('Фильтры');},open(button,restore){
  const root=current,component=ownerActivity?.activity?.component;
  if(root)openFilterCommands(L,button,restore,()=>observed===root && L.Activity.active()?.activity?.component===component?commands(root,ownerActivity):null);
 }};
 return (anchor,active)=>{search=anchor;enabled=active;update();};
}
