import {text as t} from './i18n.js';

export default function filterSheet(L,state,fields,normalize,yearRange){
 const $=window.jQuery;
 let dismiss=()=>{};

 function open(trigger,apply,returnToGrid){
  if(L.Modal.opened())return;
  let draft={...state},listOpen=false,editor,editorNode;
  const panel=document.createElement('section');
  panel.className='minimal-catalogue-filter-sheet';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  panel.setAttribute('aria-label',t('Фильтры'));
  const head=document.createElement('header'),title=document.createElement('h2');
  title.textContent=t('Фильтры');head.appendChild(title);
  const close=button('×','minimal-catalogue-filter-close',()=>finish(true));
  close.setAttribute('aria-label',t('Закрыть'));head.appendChild(close);
  panel.appendChild(head);

  const form=document.createElement('div'),rows=new Map();
  form.className='minimal-catalogue-filter-fields';
  for(const field of fields(draft)){
   const label=document.createElement('span'),value=document.createElement('span');
   label.textContent=field.title;value.className='minimal-catalogue-filter-value';
   const row=button('','minimal-catalogue-filter-field',()=>choose(field.key));
   row.appendChild(label);row.appendChild(value);
   row.setAttribute('aria-haspopup','listbox');
   rows.set(field.key,{row,value});form.appendChild(row);
  }
  panel.appendChild(form);
  const actions=document.createElement('footer');
  actions.className='minimal-catalogue-filter-actions';
  actions.appendChild(button(t('Сбросить'),'minimal-catalogue-filter-reset',()=>{
   draft=normalize({collection:state.collection});paint();
  }));
  actions.appendChild(button(t('Показать'),'minimal-catalogue-filter-apply',()=>{
   if(!panel.isConnected)return;
   finish(false);apply(draft);
  }));
  panel.appendChild(actions);

  function button(label,className,activate){
   const node=document.createElement('button');node.type='button';node.className=className+' selector';node.textContent=label;
   $(node).on('hover:enter',activate).on('click',event=>{event.preventDefault();event.stopImmediatePropagation();activate();});
   return node;
  }
  function paint(){
   for(const field of fields(draft)){
    const {row,value}=rows.get(field.key);
    value.textContent=field.values.find(entry=>entry.value===field.value)?.title || field.values[0].title;
    row.setAttribute('aria-label',field.title+': '+value.textContent);
   }
  }
  function focus(node){
   if(!panel.isConnected)return;
   L.Modal.toggle(node);node.focus({preventScroll:true});
  }
  function choose(key){
   if(listOpen || !panel.isConnected)return;
   const field=fields(draft).find(row=>row.key===key),node=rows.get(key).row;
   listOpen=true;
   L.Select.show({title:field.title,items:field.values.map(entry=>({...entry,selected:entry.value===field.value})),
    onBack(){listOpen=false;focus(node);},
    onSelect({value}){
     listOpen=false;
     if(!panel.isConnected)return;
     if(value==='custom'){
      editor=L.Input.edit({title:t('Годы: от–до'),value:draft.period,nosave:true,free:true,onCancel:()=>focus(node)},value=>{
       if(!panel.isConnected)return;
       const period=yearRange(value);
       if(period){draft=normalize({...draft,period});paint();}
       else L.Noty.show(t('Укажите годы от 1870 до {0}: например, 1990–2005',[new Date().getFullYear()]));
       focus(node);
      });
      editorNode=document.querySelector('.settings-input');
      return;
     }
     draft=normalize({...draft,[key]:value});paint();focus(node);
    }});
  }
  function restore(){
   if(trigger.isConnected){returnToGrid();trigger.focus({preventScroll:true});}
  }
  function finish(restoreFocus){
   if(!panel.isConnected)return;
   if(listOpen && L.Select.opened())L.Select.hide();
   L.Modal.close();
   if(editorNode?.isConnected)editor?.listener?.send?.('back');
   if(restoreFocus)restore();
  }
  const config={title:'',html:$(panel),scroll:{nopadding:true},select:close,onBack:()=>finish(true)};
  const onClose=event=>{
   if(event.active!==config)return;
   trigger.setAttribute('aria-expanded','false');
   L.Modal.listener.remove('close',onClose);
   dismiss=()=>{};
  };
  panel.addEventListener('keydown',event=>{
   if(event.key!=='Tab')return;
   const nodes=panel.querySelectorAll('button'),first=nodes[0],last=nodes[nodes.length-1];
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
