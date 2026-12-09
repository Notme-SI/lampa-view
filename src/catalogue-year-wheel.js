import {text as t} from './i18n.js';

export function yearWheel(L,label,initial,min,max,onChange){
 const root=document.createElement('div'),title=document.createElement('span'),value=document.createElement('output');
 root.className='minimal-year-wheel';
 title.textContent=label;
 value.className='minimal-year-wheel-value';
 const $=window.jQuery;
 let year=initial,drag;
 const change=next=>onChange(Math.max(min,Math.min(max,next)));
 function stepButton(amount){
  const button=document.createElement('button');
  button.type='button';
  button.className='minimal-year-wheel-step selector';
  button.textContent=amount>0?'⌃':'⌄';
  button.title=label+' · '+t(amount>0?'Следующий год':'Предыдущий год');
  button.setAttribute('aria-label',button.title);
  $(button).on('hover:enter',()=>change(year+amount)).on('click',event=>{event.stopImmediatePropagation();change(year+amount);});
  return button;
 }
 const next=stepButton(1),previous=stepButton(-1);
 const dial=document.createElement('div');
 dial.className='minimal-year-wheel-dial';
 dial.tabIndex=0;
 dial.setAttribute('role','spinbutton');
 dial.setAttribute('aria-label',label);
 dial.setAttribute('aria-valuemin',min);
 dial.setAttribute('aria-valuemax',max);
 dial.append(value);
 dial.addEventListener('keydown',event=>{
  const choices={ArrowUp:year+1,ArrowDown:year-1,PageUp:year+10,PageDown:year-10,Home:min,End:max};
  if(!Object.prototype.hasOwnProperty.call(choices,event.key))return;
  event.preventDefault();
  event.stopPropagation();
  change(choices[event.key]);
 });
 dial.addEventListener('wheel',event=>{
  if(!event.deltaY)return;
  event.preventDefault();
  change(year+Math.sign(event.deltaY));
 },{passive:false});
 dial.addEventListener('pointerdown',event=>{
  drag={id:event.pointerId,y:event.clientY,year};
  dial.setPointerCapture?.(event.pointerId);
 });
 dial.addEventListener('pointermove',event=>{
  if(drag?.id===event.pointerId)change(drag.year+Math.trunc((drag.y-event.clientY)/22));
 });
 const release=()=>{drag=null;};
 dial.addEventListener('pointerup',release);
 dial.addEventListener('pointercancel',release);
 for(const child of [title,next,dial,previous])root.appendChild(child);
 function paint(nextYear){
  year=nextYear;
  value.textContent=String(year);
  dial.setAttribute('aria-valuenow',year);
  next.setAttribute('aria-disabled',String(year>=max));
  previous.setAttribute('aria-disabled',String(year<=min));
 }
 paint(initial);
 return {root,focus:next,paint};
}
