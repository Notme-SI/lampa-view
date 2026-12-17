import {text as t} from './i18n.js';
import {yearWheel} from './catalogue-year-wheel.js';
import {ARROW} from './back.js';

function button(label,className,activate){
 const node=document.createElement('button');node.type='button';node.className=className+' selector';node.textContent=label;
 window.jQuery(node).on('hover:enter',activate).on('click',event=>{event.preventDefault();event.stopImmediatePropagation();activate();});
 return node;
}

function frame(finish){
 const panel=document.createElement('section'),head=document.createElement('header'),title=document.createElement('h2'),form=document.createElement('div');
 panel.className='minimal-catalogue-filter-sheet';
 panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',t('Фильтры'));
 title.textContent=t('Фильтры');
 const close=button('','minimal-catalogue-filter-close',()=>finish(true));
 close.innerHTML=ARROW;
 // Lampa replaces Element.append with a single-argument helper.
 close.setAttribute('aria-label',t('Назад'));head.appendChild(close);head.appendChild(title);
 form.className='minimal-catalogue-filter-fields';panel.appendChild(head);panel.appendChild(form);
 return {panel,head,close,form};
}

function filterRow(title,activate){
 const label=document.createElement('span'),value=document.createElement('span'),chevron=document.createElement('span');
 label.textContent=title;value.className='minimal-catalogue-filter-value';
 chevron.className='minimal-catalogue-filter-chevron';chevron.setAttribute('aria-hidden','true');
 const row=button('','minimal-catalogue-filter-field',activate);
 row.appendChild(label);row.appendChild(value);row.appendChild(chevron);
 return {row,value};
}

export function openFilterCommands(L,trigger,restore,readCommands,focusKey){
 if(!trigger.isConnected || L.Modal.opened() || L.Select.opened())return;
 const commands=readCommands();
 if(!commands)return;
 if(!commands.length){restore();return;}
 const {panel,close,form}=frame(finish);
 panel.classList.add('pt-watch-filter-sheet');
 window.jQuery(panel).on('hover:focus','button',function(){
  const active=document.activeElement;
  if(document.body.matches('.pt-tv,.pt-arrow-navigation') && active!==this && panel.contains(active))active.blur();
 });
 const icons=document.createElement('div');icons.className='pt-watch-filter-icons';
 const controls=new Map();
 function resume(key){
  requestAnimationFrame(()=>{
   if(L.Modal.opened() || L.Select.opened() || [...document.querySelectorAll('.search-box,.settings-input')].some(node=>node.getClientRects().length))return;
   if(!trigger.isConnected){if(readCommands())restore();return;}
   openFilterCommands(L,trigger,restore,readCommands,key);
  });
 }
 function withSelectReturn(key,action){
  const native=L.Select.show;
  let opened=false;
  function show(config,...args){
   opened=true;
   const wrap=(handler,back)=>function(...event){
    const opensChild=withSelectReturn(key,()=>typeof handler==='function'?handler.apply(this,event):back && L.Select.hide());
    if(!opensChild && !L.Select.opened() && !L.Modal.opened())resume(key);
   };
   return native.call(this,{...config,onBack:wrap(config.onBack,true),onSelect:wrap(config.onSelect,false)},...args);
  }
  L.Select.show=show;
  try{action();}finally{if(L.Select.show===show)L.Select.show=native;}
  return opened;
 }
 for(const command of commands){
  const activate=()=>{
   if(!panel.isConnected)return;
   const latest=readCommands()?.find(entry=>entry.key===command.key);
   finish(false);
   if(!latest){resume(command.key);return;}
   if(latest.direct){latest.run();resume(command.key);}
   else if(!withSelectReturn(command.key,()=>latest.run()) && !L.Modal.opened() && !L.Select.opened())resume(command.key);
  };
  let control;
  if(command.icon){
   control=button(t(command.key==='view'?'Вид':'Положение'),'pt-watch-filter-icon',activate);
   control.title=command.title;control.setAttribute('aria-label',[control.textContent,command.title].filter(Boolean).join(' · '));control.dataset.state=command.state || '';
   control.insertBefore(command.icon(),control.firstChild);icons.appendChild(control);
  }else{
   const {row,value}=filterRow(command.title,activate);
   if(command.glyph)row.firstElementChild.insertAdjacentHTML('afterbegin','<svg class="pt-watch-filter-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+command.glyph+'</svg>');
   value.textContent=command.value || '';
   row.setAttribute('aria-label',[command.title,command.value].filter(Boolean).join(' · '));
   row.setAttribute('aria-haspopup','listbox');
   form.appendChild(row);control=row;
  }
  control.dataset.ptWatchCommand=command.key;
  controls.set(command.key,control);
 }
 if(icons.childElementCount)form.insertBefore(icons,controls.get('search') || form.firstChild);
 close.dataset.ptWatchCommand='close';
 function finish(returnFocus){
  if(!panel.isConnected)return;
  L.Modal.close();
  if(returnFocus)restore();
 }
 const config={title:'',html:window.jQuery(panel),scroll:{nopadding:true},select:controls.get(focusKey) || form.querySelector('.minimal-catalogue-filter-field') || icons.firstElementChild || close,onBack:()=>finish(true)};
 const onClose=event=>{
  if(event.active!==config)return;
  trigger.setAttribute('aria-expanded','false');
  L.Modal.listener.remove('close',onClose);
 };
 L.Modal.listener.follow('close',onClose);
 L.Modal.open(config);
 const modal=panel.closest('.modal');
 modal?.classList.add('minimal-catalogue-filter-modal');
 modal?.addEventListener('click',event=>{if(event.target===modal)finish(true);});
 trigger.setAttribute('aria-expanded','true');
 if(!document.body.matches('.pt-tv,.pt-arrow-navigation'))config.select.focus({preventScroll:true});
}

export default function filterSheet(L,state,fields,normalize){
 const $=window.jQuery;
 let dismiss=()=>{};

 function open(trigger,apply,returnToGrid){
  if(L.Modal.opened())return;
  let draft={...state},listOpen=false,yearEditor;
  const defaultValues=new Map(fields(normalize({})).map(field=>[field.key,field.value]));
  const {panel,close,form}=frame(finish),rows=new Map();
  for(const field of fields(draft)){
   const {row,value}=filterRow(field.title,()=>choose(field.key));
   row.setAttribute('aria-haspopup','listbox');
   rows.set(field.key,{row,value});form.appendChild(row);
  }
  const actions=document.createElement('footer');
  actions.className='minimal-catalogue-filter-actions';
  actions.appendChild(button(t('Сбросить'),'minimal-catalogue-filter-reset',()=>{
   draft=normalize({});paint();
  }));
  actions.appendChild(button(t('Показать'),'minimal-catalogue-filter-apply',()=>{
   if(!panel.isConnected)return;
   finish(false);apply(draft);
  }));
  panel.appendChild(actions);

  function paint(){
   for(const field of fields(draft)){
    const {row,value}=rows.get(field.key);
    value.textContent=field.year?yearLabel(field.value):field.values.find(entry=>entry.value===field.value)?.title || field.values[0].title;
    row.setAttribute('aria-label',field.title+': '+value.textContent);
    row.classList.toggle('pt-catalogue-filter-selected',field.value!==defaultValues.get(field.key));
   }
  }
  function yearLabel(period){
   if(!period)return t('Все годы');
   const [from,to]=period.split('-');
   return from===to?from:from+'–'+to;
  }
  function focus(node){
   if(!panel.isConnected)return;
   L.Modal.toggle(node);
   if(!document.body.matches('.pt-tv,.pt-arrow-navigation'))node.focus({preventScroll:true});
  }
  function choose(key){
   if(listOpen || !panel.isConnected)return;
   const field=fields(draft).find(row=>row.key===key),node=rows.get(key).row;
   if(field.year)return chooseYears(field,node);
   listOpen=true;
   L.Select.show({title:field.title,items:field.values.map(entry=>({...entry,selected:entry.value===field.value})),
    onDraw(node){node.addClass('pt-catalogue-option');},
    onBack(){listOpen=false;focus(node);},
    onSelect({value}){
     listOpen=false;
     if(!panel.isConnected)return;
     draft=normalize({...draft,[key]:value});paint();focus(node);
    }});
  }
  function chooseYears(field,node){
   const year=new Date().getFullYear(),[start,end]=(draft.period || year+'-'+year).split('-').map(Number);
   const selected=draft.period?(start===end?'single':'range'):'all';
   listOpen=true;
   L.Select.show({title:field.title,items:[
    {title:t('Все годы'),value:'all',selected:selected==='all'},
    {title:t('Один год'),value:'single',selected:selected==='single'},
    {title:t('Диапазон'),value:'range',selected:selected==='range'}
   ],onDraw(node){node.addClass('pt-catalogue-option');},onSelect({value}){
    listOpen=false;
    if(!panel.isConnected)return;
    if(value==='all'){setPeriod('');return focus(node);}
    showYears(value,start,end,node);
   },onBack(){listOpen=false;focus(node);}});
  }
  function setPeriod(period){draft=normalize({...draft,period});paint();}
  function showYears(mode,start,end,returnNode){
   const limit=new Date().getFullYear(),range=mode==='range';
   let from=start,to=end;
   yearEditor=document.createElement('div');
   yearEditor.className='minimal-year-editor';
   const wheels=document.createElement('div');
   wheels.className='minimal-year-wheels';
   let endWheel;
   const startWheel=yearWheel(L,t(range?'От':'Год'),from,1870,limit,value=>{
    from=value;
    to=Math.max(from,to);
    startWheel.paint(from);
    endWheel?.paint(to);
   });
   wheels.append(startWheel.root);
   if(range){
    endWheel=yearWheel(L,t('До'),to,1870,limit,value=>{
     to=value;
     from=Math.min(from,to);
     startWheel.paint(from);
     endWheel.paint(to);
    });
    wheels.append(endWheel.root);
   }
   const footer=document.createElement('footer');
   footer.className='minimal-catalogue-filter-actions';
   const closeEditor=()=>{
    yearEditor.remove();yearEditor=null;form.hidden=false;actions.hidden=false;focus(returnNode);
   };
   yearEditor.cancel=closeEditor;
   footer.appendChild(button(t('Отмена'),'minimal-catalogue-filter-reset',closeEditor));
   footer.appendChild(button(t('Готово'),'minimal-catalogue-filter-apply',()=>{
    setPeriod(from+'-'+(range?to:from));closeEditor();
   }));
   yearEditor.appendChild(wheels);
   yearEditor.appendChild(footer);
   panel.append(yearEditor);
   form.hidden=true;actions.hidden=true;
   focus(startWheel.focus);
  }
  function restore(){
   if(trigger.isConnected){returnToGrid();trigger.focus({preventScroll:true});}
  }
  function finish(restoreFocus){
   if(!panel.isConnected)return;
   if(listOpen && L.Select.opened())L.Select.hide();
   L.Modal.close();
   if(restoreFocus)restore();
  }
  const config={title:'',html:$(panel),scroll:{nopadding:true},select:close,onBack:()=>yearEditor?yearEditor.cancel():finish(true)};
  const onClose=event=>{
   if(event.active!==config)return;
   trigger.setAttribute('aria-expanded','false');
   L.Modal.listener.remove('close',onClose);
   dismiss=()=>{};
  };
  panel.addEventListener('keydown',event=>{
   if(event.key!=='Tab')return;
   const nodes=[...panel.querySelectorAll('button,[role=spinbutton]')].filter(node=>!node.closest('[hidden]')),first=nodes[0],last=nodes[nodes.length-1];
   if((event.shiftKey && event.target===first) || (!event.shiftKey && event.target===last)){
    event.preventDefault();(event.shiftKey?last:first).focus({preventScroll:true});
   }
  });
  L.Modal.listener.follow('close',onClose);
  paint();L.Modal.open(config);
  const root=panel.closest('.modal');
  root?.classList.add('minimal-catalogue-filter-modal');
  root?.addEventListener('click',event=>{if(event.target===root)finish(true);});
  trigger.setAttribute('aria-expanded','true');
  close.focus({preventScroll:true});
  dismiss=()=>finish(false);
 }
 return {open,dismiss(){dismiss();}};
}
