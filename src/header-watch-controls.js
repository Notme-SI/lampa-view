import {text as t} from './i18n.js';
import headerCatalogue from './header-catalogue.js';

const online='.nova-plus-root .nova-plus__bar > .nova-chip.selector';
const torrents='.explorer__files-head .filter--search,.explorer__files-head .filter--sort,.explorer__files-head .filter--filter';

export default function headerWatchControls(L){
 const mount=headerCatalogue(L,true);
 let observed,observer,search,current,scheduled=false,enabled=false;
 function controls(root){
  return [...root.querySelectorAll(online+','+torrents)].filter(el=>!el.hidden && !el.classList.contains('hide') && !el.closest('.explorer__files-head.hide'));
 }
 function label(node){
  if(node.dataset.novaFocus==='source'){
   const selected=node.querySelector('.nova-chip__label')?.textContent?.trim();
   if(selected)return [node.getAttribute('aria-label'),selected].filter(Boolean).join(' · ');
  }
  const text=(node.getAttribute('aria-label') || node.getAttribute('title') || node.textContent).trim();
  if(text)return text;
  if(node.classList.contains('filter--search'))return t('Поиск');
  if(node.classList.contains('filter--sort'))return t('Сортировка');
  return t('Фильтры');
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
  const available=!!(enabled && search?.isConnected && root && controls(root).length);
  root?.classList.toggle('pt-header-watch-controls',available);
  current=available?root:null;
  mount(search,available?{title:t(active.component==='torrents'?'Управление торрентами':'Управление просмотром'),open(button,restore){
   const owner=current;
   const copy=controls(owner).map(node=>{
    const text=label(node),safe=document.createElement('span');safe.textContent=text;
    return {title:safe.innerHTML,node};
   });
   if(!copy.length || L.Select.opened?.())return;
   const close=()=>{button.setAttribute('aria-expanded','false');L.Select.hide();};
   button.setAttribute('aria-expanded','true');
   L.Select.show({title:button.title,items:copy,onDraw(row,entry){
    const glyph=entry.node.querySelector('.nova-chip__glyph,svg');
    if(glyph)row.find('.selectbox-item__title').prepend(window.jQuery(glyph.cloneNode(true)).addClass('pt-watch-control-glyph'));
   },onBack(){close();restore();},onSelect(entry){
    close();
    if(current!==owner || !entry.node.isConnected)return;
    active.activity.toggle?.();
    window.jQuery(entry.node).trigger('hover:enter');
   }});
  }}:null);
 }
 return (anchor,active)=>{search=anchor;enabled=active;update();};
}
