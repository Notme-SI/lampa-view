import {motionPreference,reducedMotion} from './scroll-motion.js';

// One timer for a visible hero. No polling or background image rotation.
export default function carousel(element,next,enabled,delay=10000){
 let timer,disposed=false,hover=false,touch=false,visible=true;
 const motion=motionPreference();
 const hasFocus=()=>element.matches(':focus-within,.focus') || !!element.querySelector('.focus');
 let focused=hasFocus();
 const canRotate=()=>!disposed && !document.hidden && visible && !hover && !touch &&
  !hasFocus() && !reducedMotion(motion) && element.isConnected && enabled();
 function stop(){if(timer!==undefined){clearTimeout(timer);timer=undefined;}}
 function refresh(){
  stop();
  if(!canRotate())return;
  timer=setTimeout(()=>{timer=undefined;if(canRotate()){next();refresh();}},delay);
 }
 function syncFocus(){
  const active=hasFocus();if(active===focused)return;
  focused=active;refresh();
 }
 const focusIn=()=>{focused=true;stop();};
 const focusOut=event=>{if(!element.contains(event.relatedTarget))Promise.resolve().then(syncFocus);};
 const nativeFocus=typeof MutationObserver==='function'?new MutationObserver(records=>{
  if(records.some(({type,target,oldValue})=>type==='childList' ||
   target.classList.contains('focus')!==/(^|\s)focus(\s|$)/.test(oldValue || '')))syncFocus();
 }):null;
 nativeFocus?.observe(element,{attributes:true,attributeFilter:['class'],attributeOldValue:true,childList:true,subtree:true});
 element.addEventListener('focusin',focusIn);element.addEventListener('focusout',focusOut);
 if(motion?.addEventListener)motion.addEventListener('change',refresh);else motion?.addListener?.(refresh);
 const enter=event=>{if(event.pointerType==='mouse'){hover=true;stop();}};
 const leave=()=>{hover=false;refresh();};
 const down=()=>{touch=true;stop();};
 const up=()=>{touch=false;refresh();};
 element.addEventListener('pointerenter',enter);element.addEventListener('pointerleave',leave);
 element.addEventListener('touchstart',down,{passive:true});element.addEventListener('touchend',up,{passive:true});element.addEventListener('touchcancel',up,{passive:true});
 document.addEventListener('visibilitychange',refresh);
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);refresh();}):null;
 if(observer)observer.observe(element);
 function dispose(){
  disposed=true;stop();if(observer)observer.disconnect();document.removeEventListener('visibilitychange',refresh);
  nativeFocus?.disconnect();element.removeEventListener('focusin',focusIn);element.removeEventListener('focusout',focusOut);
  if(motion?.addEventListener)motion.removeEventListener('change',refresh);else motion?.removeListener?.(refresh);
  element.removeEventListener('pointerenter',enter);element.removeEventListener('pointerleave',leave);
  element.removeEventListener('touchstart',down);element.removeEventListener('touchend',up);element.removeEventListener('touchcancel',up);
 }
 refresh();return {refresh,dispose};
}
