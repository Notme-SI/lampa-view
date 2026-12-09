// Use a browser scroll container for catalogues. Lampa still owns the grid,
// selected item, page requests and the native controller.
import scrollMotion from './scroll-motion.js';
import catalogueWindow from './catalogue-window.js';
export default function catalogueScroll(L,enabled,preparePoster){
 const create=L.Component?.create,visible=L.Layer?.visible,grids=new WeakMap();
 if(typeof create!=='function')return;
 if(typeof visible==='function')L.Layer.visible=function(where){
  const target=where || L.Activity?.active()?.activity?.render(true);
  const node=target?.nodeType?target:target?.[0];
  const grid=grids.get(node);
  if(grid?.active())return grid.schedule();
  return visible.apply(this,arguments);
 };
 L.Component.create=function(object){
  const item=create.apply(this,arguments);
  if(!item?.use || !item.scroll || !['main','category','category_full','minimal_filtered','actor','company'].includes(object?.component))return item;
  let navigation;
  item.use({
   onCreate(){
    const rows=!item.body && ['main','category'].includes(object?.component);
    if(!rows && !item.body?.classList.contains('mapping--grid'))return;
    const fill=!rows && (object.component==='category_full' || object.minimal_browse_kind);
    navigation=mount(L,item,enabled,visible,preparePoster,rows,fill,(node,owner)=>grids.set(node,owner));
    if(navigation){grids.set(item.scroll.render(true),navigation);grids.set(item.render(true),navigation);}
   },
   onAppend(card){navigation?.append(card);},
   onBuild(){navigation?.schedule();},
   onController(controller){
    if(!navigation)return;
    for(const direction of ['left','right','up','down']){
     const original=controller[direction];if(typeof original!=='function')continue;
     controller[direction]=function(){
      return navigation.direction(direction,()=>original.apply(this,arguments));
     };
    }
   },
   onStart(){navigation?.start();},
   onPause(){navigation?.pause();},
   onDestroy(){navigation?.destroy();}
  });
  return item;
 };
}

function mount(L,item,enabled,visible,preparePoster,rows,fill,trackVisibility){
 const scroll=item.scroll,node=scroll.render(true),body=scroll.body(true),content=body?.parentElement;
 if(!node?.classList.contains('scroll') || node.classList.contains('scroll--horizontal') ||
    !body?.matches('.scroll__body') || body.parentElement?.parentElement!==node)return;
 const methods=['position','vieport','update','immediate','shift','reset','restorePosition','animated'];
 const original=Object.fromEntries(methods.map(key=>[key,scroll[key]]));
 let frame=0,manualFocus=false,requested=false,pausedAt=null,paused=false,idleTimer;
 let originalEnd,notifyEnd,returnFocus=false,returnFrame=0,revealFrame=0,revealTarget;
 let layerUpdatePending=false,fillPages=0,fillToken=0,fillingPage=0;
 const prefillLimit=4;
 const motion=scrollMotion(()=>node.scrollTop,value=>{node.scrollTop=value;},document.body.classList.contains('pt-tv')?190:160);
 const active=()=>enabled() && node.classList.contains('pt-browser-catalogue');
 const native=(key,args)=>original[key]?.apply(scroll,args);
 const unwrap=target=>target?.nodeType?target:target?.[0];
 const children=()=>rows?body:item.body;
 const margin=Math.min(850,window.innerHeight || 540);
 const visibleQueue=new Set();
 let visibilityFrame=0;
 function revealVisible(){
  visibilityFrame=0;
  if(!active() || paused)return;
  const limit=document.body.classList.contains('pt-tv')?4:12;
  let count=0;
  for(const card of visibleQueue){
   visibleQueue.delete(card);
   if(card.isConnected && body.contains(card))show(card);
   if(++count>=limit)break;
  }
  if(visibleQueue.size)visibilityFrame=requestAnimationFrame(revealVisible);
 }
 const observer=typeof IntersectionObserver==='function' && typeof visible==='function'?new IntersectionObserver(entries=>{
  if(!active() || paused)return;
  for(const {target,isIntersecting,boundingClientRect} of entries){
   if(!isIntersecting){visibleQueue.delete(target);continue;}
   if(!body.contains(target))continue;
   target.bond=boundingClientRect;
   visibleQueue.add(target);
  }
  if(visibleQueue.size && !visibilityFrame)visibilityFrame=requestAnimationFrame(revealVisible);
 },{root:node,rootMargin:margin+'px 0px'}):null;
 const windowed=rows?null:catalogueWindow(item,node,item.body,{
  attach(card){preparePoster?.(card,card.card_data,item.body);if(!paused && card.matches('.layer--visible') && (!card.called_visible || card.style.visibility==='hidden'))observer?.observe(card);},
  detach(card){observer?.unobserve(card);card.querySelector('.card__img')?._minimalCatalogueSuspend?.();}
 });

 function show(card){
  // IO already resolved visibility for these leaf cards. Layer.visible would
  // synchronously measure again after each previous card's visible handlers
  // modified the DOM, forcing one layout per poster.
  const posters=card.matches('.items-line') && card.querySelector('.card') && !card.querySelector('.full-person,.full-review,.full-review-add');
  if(observer && typeof L.Utils?.trigger==='function' && (posters || card.matches('.card') && !card.querySelector('.layer--visible'))){
   card.visible=true;
   if(!card.called_visible){card.called_visible=true;L.Utils.trigger(card,'visible');}
   if(card.style.visibility==='hidden' || card.visibility==='hidden'){
    card.visibility='visible';card.style.visibility='visible';L.Utils.trigger(card,'visible:change');
   }
   observer.unobserve(card);
   return;
  }
  if(!card.called_visible || card.style.visibility==='hidden')visible?.call(L.Layer,card);
  if(card.called_visible && card.style.visibility!=='hidden')observer?.unobserve(card);
 }
 function observeCards(){
  if(!observer)return;
  const targets=rows?body.querySelectorAll('.items-line.layer--visible,.card.layer--visible'):children().children;
  for(const card of targets)if(card.matches('.layer--visible') && (!card.called_visible || card.style.visibility==='hidden'))observer.observe(card);
 }
 function append(card){
  if(!active())return;
  const element=unwrap(card.render?.(true));
  if(rows && card.use)card.use({onController(controller){
   if(!controller.update && element?.matches('.minimal-posters-sized')){
    controller.update=updateLayer;
   }
   for(const direction of ['up','down']){
    const original=controller[direction];if(typeof original!=='function')continue;
    controller[direction]=function(){return navigationDirection(direction,()=>original.apply(this,arguments));};
   }
  }});
  if(rows && observer && card.scroll && card.use && element?.matches('.items-line')){
   const watch=poster=>{
    const node=unwrap(poster.render?.(true));
    if(node?.matches('.card.layer--visible') && (!node.called_visible || node.style.visibility==='hidden'))observer.observe(node);
   };
   const refresh=()=>{if(!paused)(card.items || []).forEach(watch);};
   trackVisibility(card.scroll.render(true),{active:()=>active() && !!element.querySelector('.card') && !element.querySelector('.full-person,.full-review,.full-review-add'),schedule:refresh});
   card.use({onAppend:watch,onDestroy(){for(const poster of card.items || []){const node=unwrap(poster.render?.(true));if(node){observer.unobserve(node);visibleQueue.delete(node);}}}});
   refresh();
  }
  if(!element?.matches('.card:not(.card--wide):not(.card--collection)')){
   if(!paused && element?.matches('.layer--visible'))observer?.observe(element);
   return;
  }
  // Reserve every caption slot before the native fragment reaches the grid.
  for(const name of ['card__age','pt-card-watch'])if(!element.querySelector('.'+name)){
   const slot=document.createElement('div');slot.className=name;element.appendChild(slot);
  }
  preparePoster?.(element,card.data,children());
  if(!paused && element.matches('.layer--visible'))observer?.observe(element);
 }

 function fillViewport(){
  if(!fill || fillPages>=prefillLimit || paused || item.next_wait || !item.items?.length ||
     item.object.page>=item.total_pages || item.loaded?.length || node.scrollTop>1)return;
  const last=unwrap(item.items.at(-1)?.render(true));
  if(!last?.isConnected || !last.offsetHeight || last.getBoundingClientRect().top>=node.getBoundingClientRect().bottom)return;
  const token=fillToken,object=item.object;
  const key=card=>card?.id!=null?(card.media_type || (card.name?'tv':'movie'))+':'+card.id:null;
  const seen=new Set(item.items.map(row=>key(row.data)).filter(Boolean));
  fillPages++;item.next_wait=true;object.page++;
  fillingPage=object.page;
  function reject(){
   if(token!==fillToken || item.destroyed)return;
   fillingPage=0;item.next_wait=false;object.page--;fillPages=prefillLimit;
  }
  item.emit('next',data=>{
   if(token!==fillToken || item.destroyed)return;
   fillingPage=0;item.next_wait=false;
   const page=Array.isArray(data?.results)?data.results:[];
   const accepted=page.filter(card=>{
    const identity=key(card);
    if(!identity)return true;
    if(seen.has(identity))return false;
    seen.add(identity);return true;
   });
   const batch=Math.max(1,item.limit_view || 20);
   for(let index=0;index<accepted.length;index+=batch)item.loaded.push(accepted.slice(index,index+batch));
   if(!page.length && !(Number(data?.total_pages)>object.page))fillPages=prefillLimit;
   schedule();
  },reject);
 }

 function schedule(requestPage=false){
  requested ||= requestPage;
  if(!frame && !paused)frame=requestAnimationFrame(flush);
 }
 function flush(){
  frame=0;
  const requestPage=requested;requested=false;
  if(!active() || paused || !node.isConnected)return;
  const height=node.clientHeight;
  if(!height)return;
  const queued=item.loaded?.length || 0;
  const remaining=queued || requestPage ? node.scrollHeight-height-node.scrollTop : 0;
  // Let the TV finish its scroll step before appending a fetched row when
  // there is still a full screen ahead. At the edge, keep loading immediately.
  const waitForScroll=rows && document.body.classList.contains('pt-tv') &&
   (motion.active() || node.classList.contains('pt-catalogue-moving')) && remaining>height;
  if(queued && !waitForScroll){
   if(rows)item.emit('pushLoaded');else scroll.onScroll?.(node.scrollTop);
  }
  windowed?.update();
  if(!observer)nearby(node.clientHeight).forEach(show);
  if(requestPage && scroll.onEnd && !(rows && queued) && remaining<=Math.max(850,height*1.6))scroll.onEnd();
  node.dispatchEvent(new Event('minimal:viewport-scroll'));
  // Lampac/Lampa can deliver the next page as several native batches.
  if(item.loaded?.length && item.loaded.length<queued)schedule();
  else fillViewport();
 }

 // Grid children follow row order, so seek the first nearby row without
 // measuring the cards above it after a drag, resize or deep history restore.
 function nearby(ahead){
  const cards=children().children,viewport=node.getBoundingClientRect();
  const top=viewport.top-ahead,bottom=viewport.bottom+ahead;
  let low=0,high=cards.length;
  while(low<high){
   const middle=(low+high)>>>1;
   if(cards[middle].getBoundingClientRect().top<top)low=middle+1;
   else high=middle;
  }
  // The row immediately above may still overlap the viewport.
  if(low>0){
   const row=cards[--low].getBoundingClientRect().top;
   while(low>0 && cards[low-1].getBoundingClientRect().top>=row-1)low--;
  }
  const result=[];
  for(let index=low;index<cards.length;index++){
   const card=cards[index],rect=card.getBoundingClientRect();
   if(rect.top>=bottom)break;
   if(rect.height && rect.bottom>top && card.matches('.layer--visible'))result.push(card);
  }
  return result;
 }
 function scrollEvent(event){
  if(!active() || event.target!==node)return;
  event.stopImmediatePropagation();
  if(paused)return;
  if(!node.classList.contains('pt-catalogue-moving'))node.classList.add('pt-catalogue-moving');
  clearTimeout(idleTimer);idleTimer=setTimeout(settle,120);
  if(!rows || !document.body.classList.contains('pt-tv') || !observer)schedule(true);
 }
 function settle(){
  if(node.classList.contains('pt-catalogue-moving')){
   node.classList.remove('pt-catalogue-moving');
   if(rows)schedule(true);
   setTimeout(()=>document.dispatchEvent(new Event('minimal:catalogue-idle')),0);
  }
 }
 function settleLayer(){
  if(!layerUpdatePending)return;
  layerUpdatePending=false;
  if(active() && !paused && node.isConnected)L.Layer?.update?.();
 }
 function updateLayer(){
  // Moving between controls in the same TV catalogue leaves the shell size
  // unchanged. Let its native refresh run once after the focus gesture.
  if(active() && document.body.matches('.pt-tv.pt-tv-busy')){
   layerUpdatePending=true;
   return;
  }
  layerUpdatePending=false;
  return L.Layer?.update?.();
 }
 function touch(event){
  if(active() && event.target.closest?.('.scroll')===node)event.stopPropagation();
 }
 function touchViewport(event){
  if(active() && event.target===node)event.stopImmediatePropagation();
 }
 function scrollTo(offset,smooth=false){
  const target=Math.max(0,Math.min(node.scrollHeight-node.clientHeight,offset));
  if(smooth)motion.to(target);
  else{motion.stop();node.scrollTop=target;}
 }
 function reveal(target,smooth=true){
  const el=unwrap(target);
  if(el && windowed?.contains(el))windowed.ensure(el);
  if(!el || !body.contains(el))return;
  // The viewport begins behind the fixed header. First-row focus must restore
  // the original content padding, including filters and project identity.
  const first=unwrap(item.items?.[0]?.render(true)),card=el.closest('.card');
  if(!rows && (el.matches('.minimal-catalogue-controls,.minimal-project-header') || card && first && card.offsetTop===first.offsetTop))return scrollTo(0,smooth);
  const box=node.getBoundingClientRect(),rect=el.getBoundingClientRect(),gap=8;
  const top=rect.top-box.top-gap,bottom=rect.bottom-box.bottom+gap;
  if(top<0)scrollTo(node.scrollTop+top,smooth);
  else if(bottom>0)scrollTo(node.scrollTop+bottom,smooth);
  else motion.stop();
 }
 function requestReveal(target){
  revealTarget=target;
  if(revealFrame)return;
  // Native row focus changes several styles before emitting onToggle. Read
  // the final target once after that work, rather than between focus writes.
  revealFrame=requestAnimationFrame(()=>{
   revealFrame=0;const target=revealTarget;revealTarget=null;
   if(active() && !paused && node.isConnected)reveal(target);
  });
 }
 function cancelReveal(){
  if(revealFrame)cancelAnimationFrame(revealFrame);
  revealFrame=0;revealTarget=null;
 }
 function rebase(){
  if(motion.active())return;
  if(rows){
   const current=unwrap(item.items[item.active]?.render(true)),bounds=node.getBoundingClientRect();
   if(!current)return;
   const rect=current.getBoundingClientRect();
   if(rect.bottom>bounds.top && rect.top<bounds.bottom)return;
   const next=item.items.find(line=>{const r=unwrap(line.render(true)).getBoundingClientRect();return r.bottom>bounds.top && r.top<bounds.bottom;});
   if(next)next.toggle();
   return;
  }
  const last=unwrap(item.last);
  if(!last)return;
  const viewport=node.getBoundingClientRect(),selected=last.getBoundingClientRect();
  if(selected.bottom>viewport.top && selected.top<viewport.bottom)return;
  let nearest,distance=Infinity;
  for(const card of nearby(0)){
   if(!card.matches('.card.selector'))continue;
   const box=card.getBoundingClientRect();
   if(!box.height || box.bottom<=viewport.top || box.top>=viewport.bottom)continue;
   const dx=Math.abs(box.left-selected.left);
   if(dx<distance){nearest=card;distance=dx;if(dx<1)break;}
  }
  if(nearest){
   // Pointer scrolling can leave the native ±36 collection on a detached
   // page. Rebuild it from the mounted window before asking it to focus.
   const index=item.items.findIndex(card=>unwrap(card.render(true))===nearest);
   if(index>=0){item.active=index;item.last=nearest;}
   last.classList.remove('focus');
   L.Controller.collectionSet(node);
   L.Controller.collectionFocus(nearest,node);
   scroll.onScroll?.(node.scrollTop);
  }
 }
 function navigationDirection(direction,move){
  if(!active())return move();
  manualFocus=true;
  try{
   rebase();
   const lastActive=item.active,result=move();
   if(direction==='down')schedule(true);
   // Recenter the native navigation collection before reaching its edge.
   if(item.active>=item.limit_collection && item.active!==lastActive)scroll.onScroll?.(node.scrollTop);
   return result;
  }finally{manualFocus=false;}
 }
 function setEnabled(){
  const enabledNow=enabled();
  if(enabledNow===node.classList.contains('pt-browser-catalogue'))return;
  if(enabledNow){
   const offset=Math.abs(native('position',[]) || 0);
   node.classList.add('pt-browser-catalogue');
   if(rows)node.classList.add('pt-browser-rows');
   scrollTo(offset);
   originalEnd=scroll.onAnimateEnd;
   notifyEnd=function(){if(active())schedule();else originalEnd?.apply(this,arguments);};
   scroll.onAnimateEnd=notifyEnd;
   if(!paused)observeCards();
  }else{
   layerUpdatePending=false;
   motion.stop();
   windowed?.restore();
   observer?.disconnect();
   clearTimeout(idleTimer);settle();
   const offset=node.scrollTop;node.classList.remove('pt-browser-catalogue','pt-browser-rows');
   node.scrollTop=0;native('reset',[]);if(offset)native('shift',[offset]);
   if(scroll.onAnimateEnd===notifyEnd)scroll.onAnimateEnd=originalEnd;
  }
 }
 // Native mouse/touch listeners and page restoration are instance-local.
 node.addEventListener('scroll',scrollEvent,true);
 const stopMotion=()=>{cancelReveal();motion.stop();};
 const stopHidden=()=>{if(document.hidden)stopMotion();};
 for(const event of ['wheel','pointerdown','touchstart'])node.addEventListener(event,stopMotion,{capture:true,passive:true});
 window.addEventListener('blur',stopMotion);
 document.addEventListener('visibilitychange',stopHidden);
 const resized=()=>{windowed?.invalidate();if(active() && !paused)schedule();};
 window.addEventListener('resize',resized);
 document.addEventListener('minimal:interface-size',resized);
 document.addEventListener('minimal:tv-idle',settleLayer);
 const touchEvents=L.Platform?.screen?.('tv')?['touchstart','touchmove','touchend']:[];
 for(const event of touchEvents){
  content.addEventListener(event,touch,{passive:true});
  node.addEventListener(event,touchViewport,{capture:true,passive:true});
 }
 scroll.position=function(){return active()?(-node.scrollTop || 0):native('position',arguments);};
 scroll.vieport=function(){return active()?{position:-node.scrollTop,body:node.scrollHeight,content:node.clientHeight}:native('vieport',arguments);};
 scroll.update=function(target){if(!active())return native('update',arguments);if(manualFocus)requestReveal(target);};
 scroll.immediate=function(target){if(!active())return native('immediate',arguments);if(manualFocus)requestReveal(target);};
 scroll.shift=function(delta){if(!active())return native('shift',arguments);scrollTo(node.scrollTop+delta);};
 scroll.reset=function(){if(!active())return native('reset',arguments);scrollTo(0);};
 function resume(){
  windowed?.update();
  if(active() && !paused && pausedAt!==null && node.clientHeight){scrollTo(pausedAt);pausedAt=null;}
  if(active())schedule();
 }
 scroll.restorePosition=function(){if(active())resume();else return native('restorePosition',arguments);};
 scroll.animated=function(){return active()?false:native('animated',arguments);};
 scroll.minimalBrowserScroll={reveal,revealStart(){cancelReveal();scrollTo(0,true);},updateLayer,savePosition(value){pausedAt=value;},requestMore(){schedule(true);}};
 const changed=event=>{if(event.name==='lampa_view_enabled')setEnabled();};
 L.Storage?.listener?.follow('change',changed);
 setEnabled();
 (item.items || []).forEach(append);
 return {active,schedule,direction:navigationDirection,append,start(){
  if(paused && active())observeCards();
  paused=false;resume();
  if(returnFocus){
   returnFocus=false;
   returnFrame=requestAnimationFrame(()=>{
    returnFrame=0;const last=unwrap(item.last);
    if(active() && !paused && last?.isConnected && L.Controller.own(item)){
     L.Controller.collectionSet(node);L.Controller.collectionFocus(last,node);
    }
   });
  }
 },pause(){
  layerUpdatePending=false;
  cancelReveal();
  motion.stop();
  returnFocus=Boolean(unwrap(item.last)?.classList.contains('focus'));
  pausedAt=active()?node.scrollTop:pausedAt;paused=true;requested=false;observer?.disconnect();
  if(fillingPage){
   fillToken++;fillPages--;
   if(item.object.page===fillingPage)item.object.page--;
   fillingPage=0;item.next_wait=false;
  }
  if(frame){cancelAnimationFrame(frame);frame=0;}
  if(visibilityFrame){cancelAnimationFrame(visibilityFrame);visibilityFrame=0;}
  visibleQueue.clear();
  clearTimeout(idleTimer);settle();
  if(active())pausedAt=node.scrollTop;
 },destroy(){
  fillToken++;
  cancelReveal();
  motion.stop();
  if(returnFrame)cancelAnimationFrame(returnFrame);
  for(const event of ['wheel','pointerdown','touchstart'])node.removeEventListener(event,stopMotion,true);
  window.removeEventListener('blur',stopMotion);
  document.removeEventListener('visibilitychange',stopHidden);
  window.removeEventListener('resize',resized);
  document.removeEventListener('minimal:interface-size',resized);
  document.removeEventListener('minimal:tv-idle',settleLayer);
  observer?.disconnect();
  if(frame)cancelAnimationFrame(frame);
  if(visibilityFrame)cancelAnimationFrame(visibilityFrame);
  visibleQueue.clear();
  clearTimeout(idleTimer);settle();
  L.Storage?.listener?.remove?.('change',changed);
  node.removeEventListener('scroll',scrollEvent,true);
  for(const event of touchEvents){content.removeEventListener(event,touch);node.removeEventListener(event,touchViewport,true);}
  if(scroll.onAnimateEnd===notifyEnd)scroll.onAnimateEnd=originalEnd;
  for(const key of methods)scroll[key]=original[key];
  delete scroll.minimalBrowserScroll;
  windowed?.destroy();
 }};
}

