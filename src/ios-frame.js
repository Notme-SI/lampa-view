// The Home Screen canvas and its controls must share one coordinate system.
// A translucent status bar can leave VisualViewport shorter than the CSS
// canvas. That smaller rectangle is useful for a keyboard, not for page height.
export default function iosFrame(enabled){
 let probe,saved;
 const properties=['--pt-mobile-viewport','--pt-mobile-frame-width','--pt-mobile-dock-top','--pt-mobile-overlay-top'];
 function clear(){
  const body=document.body;
  body.classList.remove('pt-ios-frame','pt-ios-dock-positioned');
  if(saved){for(const [name,value,priority] of saved){if(value)body.style.setProperty(name,value,priority);else body.style.removeProperty(name);}saved=null;}
  if(probe){probe.remove();probe=null;}
 }
 function update(dockHeight){
  const body=document.body;
  const ios=document.documentElement.classList;
  if(!enabled() || !body.classList.contains('pt-mobile') || !ios.contains('pt-ios'))return clear();
  const standalone=ios.contains('pt-ios-standalone');
  if(standalone && !probe){probe=document.createElement('div');probe.className='pt-ios-frame-probe';probe.setAttribute('aria-hidden','true');body.appendChild(probe);}
  const canvas=Math.max(probe?.getBoundingClientRect().height || 0,window.innerHeight || 0);
  const viewport=window.visualViewport,scale=viewport?.scale || 1;
  const focused=document.activeElement?.matches('input,textarea,[contenteditable="true"]');
  const keyboard=focused && viewport && scale===1 && viewport.height<canvas*.75;
  if(!(canvas>0) || !standalone && !keyboard)return clear();
  if(!saved)saved=properties.map(name=>[name,body.style.getPropertyValue(name),body.style.getPropertyPriority(name)]);
  const height=keyboard?Math.min(canvas,viewport.offsetTop+viewport.height):canvas;
  body.style.setProperty('--pt-mobile-frame-width',window.innerWidth+'px');
  body.style.setProperty('--pt-mobile-viewport',height.toFixed(3)+'px');
  if(keyboard)body.style.setProperty('--pt-mobile-overlay-top','max(var(--pt-safe-top), '+Math.max(0,viewport.offsetTop).toFixed(3)+'px)');
  else body.style.removeProperty('--pt-mobile-overlay-top');
  body.classList.toggle('pt-ios-frame',standalone);
  const positioned=standalone && dockHeight>0 && Math.abs(scale-1)<.01;
  body.classList.toggle('pt-ios-dock-positioned',positioned);
  if(positioned)body.style.setProperty('--pt-mobile-dock-top',Math.max(0,height-dockHeight).toFixed(3)+'px');
  else body.style.removeProperty('--pt-mobile-dock-top');
 }
 return {update};
}
