import {text as translate} from './i18n.js';

// Native input owns the on-screen keyboard and saved TorrServer links.
export default function inputs(L){
 if(!L.Input || !L.Input.edit)return;
 const edit=L.Input.edit;let keyboard;
 L.Input.edit=function(params,done){
  if(keyboard && document.querySelector('.settings-input'))return keyboard;
  const title=typeof params?.title==='string'?params.title:'';
  const link=/^torrserver_url(?:_two)?$/.test(params?.name || '');
  const kino=/^KinoAPI\b/i.test(title) && params?.nosave===true;
  if(!link && !kino){keyboard=edit.apply(this,arguments);return keyboard;}
  let confirm=false;
  keyboard=edit.call(this,{...params,title:undefined,align:'center',free:true,nosave:!link},value=>{if(confirm)done?.(value);});
  const panel=document.querySelector('.settings-input'),content=panel?.querySelector('.settings-input__content');
  if(!content || !keyboard?.listener?.send)return keyboard;
  panel.classList.add('pt-unified-input');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
  const heading=document.createElement('div'); heading.className='settings-input__title';
  heading.textContent=link?params.elem?.find?.('.settings-param__name')?.text?.()?.trim() || 'TorrServer':title;
  panel.setAttribute('aria-label',heading.textContent);content.prepend(heading);
  const listener=keyboard.listener,send=listener.send;
  listener.send=function(type,...args){
   if(type==='enter')confirm=true;
   return send.call(this,type,...args);
  };
  const commitKey=event=>{
   if(event.isComposing || !['Enter','Escape'].includes(event.key))return;
   event.preventDefault();event.stopImmediatePropagation();
   if(event.type==='keyup')listener.send(event.key==='Enter'?'enter':'back');
  };
  const field=content.querySelector('.simple-keyboard-input');
  field?.addEventListener('keydown',commitKey,true);field?.addEventListener('keyup',commitKey,true);
  const nativeButtons=content.querySelector('.simple-keyboard-buttons');
  const buttons=nativeButtons || document.createElement('div');buttons.classList.add('pt-unified-input-actions');
  function action(label,event){
   const button=document.createElement('button');button.type='button';button.textContent=translate(label);
   button.addEventListener('click',()=>listener.send(event));buttons.append(button);
  }
  if(nativeButtons){
   const cancel=nativeButtons.querySelector('.simple-keyboard-buttons__cancel');if(cancel)cancel.textContent=translate('Отменить');
  }else{action('Отменить','back');action('Готово','enter');content.append(buttons);}
  const links=content.querySelector('.settings-input__links');
  if(link && links){
   const button=document.createElement('button');button.type='button';button.className=links.className;
   button.textContent=translate('Избранное');button.addEventListener('click',()=>listener.send('down'));links.replaceWith(button);
  }
  return keyboard;
 };
}
