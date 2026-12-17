import {text as translate} from './i18n.js';

function action(label, className, listener, event){
 const button=document.createElement('button');
 button.type='button';
 button.className=className+' selector';
 button.textContent=translate(label);
 button.addEventListener('hover:enter',()=>listener.send(event));
 button.addEventListener('click',click=>{
  // Native selectors also translate clicks into a delayed hover:enter.
  click.stopImmediatePropagation();
  listener.send(event);
 });
 return button;
}

// Keep native keyboard, history of saved addresses and owner callbacks.
export default function inputs(L){
 if(!L.Input || !L.Input.edit)return;
 const edit=L.Input.edit;let keyboard;
 L.Input.edit=function(params,done){
  if(keyboard && document.querySelector('.settings-input'))return keyboard;
  const name=params.name || '';
  const title=params.title || params.elem?.find?.('.settings-param__name')?.text?.()?.trim() || '';
  const nativeTitle=id=>L.Lang?.translate?.(id);
  const extension=!!title && (title===nativeTitle('extensions_set_name') || title===nativeTitle('extensions_set_url'));
  const url=title===nativeTitle('extensions_set_url') || /(?:^|_)url(?:_|$)|^tmdb_proxy_|^alc_auto_server$/.test(name);
  const password=Boolean(params.password || /(?:^|_)(?:password|secret)(?:_|$)/i.test(name));
  // Saved links are a shared native list. Passwords must not enter it.
  const nosave=params.nosave || password;
  let confirm=false;
  keyboard=edit.call(this,{...params,title:undefined,password,nosave},value=>{
   if(confirm)done?.(value);
   else if(params.onCancel)params.onCancel();
   // Extensions restore their owner on an empty result. Other native owners
   // receive the original value to close their UI without applying a draft.
   else if(!name)done?.(extension?'':params.value);
  });
  const panel=document.querySelector('.settings-input'),content=panel?.querySelector('.settings-input__content');
  const keyboardBody=content?.querySelector('.simple-keyboard');
  if(!keyboardBody || !keyboard?.listener?.send)return keyboard;
  panel.classList.add('pt-unified-input');
  if(name==='torrserver_url' || title===nativeTitle('settings_server_link_one') || title===nativeTitle('extensions_set_url'))panel.classList.add('pt-watch-input');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
  const label=title || nativeTitle('search_input') || translate('Введите текст');
  panel.setAttribute('aria-label',label);
  if(title){
   const heading=document.createElement('div');heading.className='settings-input__title';
   heading.textContent=title;content.prepend(heading);
  }
  const listener=keyboard.listener,send=listener.send;
  listener.send=function(type,...args){
   if(type==='enter')confirm=true;
   return send.call(this,type,...args);
  };
  const field=content.querySelector('.simple-keyboard-input');
  if(field){
   // Some phones use a system field even when the caller asks for the Lampa keyboard.
   const preview=content.querySelector('.settings-input__input');
   if(preview)preview.style.display='none';
   field.setAttribute('aria-label',label);
   if(password && field.tagName==='INPUT')field.type='password';
   if(url)field.setAttribute('inputmode','url');
   if(params.layout==='nums')field.setAttribute('inputmode','numeric');
   if(url || password || /(?:key|client_id)$/.test(name)){
    field.setAttribute('autocapitalize','none');field.setAttribute('autocorrect','off');field.spellcheck=false;
   }
   const commitKey=event=>{
    if(event.isComposing || (event.key!=='Escape' && (event.key!=='Enter' || field.tagName==='TEXTAREA')))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.type==='keyup')listener.send(event.key==='Enter'?'enter':'back');
   };
   field.addEventListener('keydown',commitKey,true);
   field.addEventListener('keyup',commitKey,true);
  }
  const nativeButtons=content.querySelector('.simple-keyboard-buttons');
  const footer=document.createElement('div');
  const buttons=document.createElement('div');
  buttons.className='simple-keyboard-buttons pt-unified-input-actions';
  buttons.appendChild(action('Готово','simple-keyboard-buttons__enter',listener,'enter'));
  buttons.appendChild(action('Отменить','simple-keyboard-buttons__cancel',listener,'back'));
  nativeButtons?.remove();
  footer.appendChild(buttons);
  const links=content.querySelector('.settings-input__links');
  if(!nosave && links)footer.appendChild(action('Избранное','settings-input__links',listener,'down'));
  links?.remove();
  content.appendChild(footer);
  // The on-screen keyboard rewrites its own DOM when the layout changes.
  // Keep the dialog buttons outside it and rejoin the native focus collection.
  const actions=Array.from(footer.querySelectorAll('button'));
  const includeActions=()=>L.Controller.collectionAppend?.(actions);
  const refresh=field?'toggle':'_layout', update=keyboard[refresh];
  if(typeof update==='function')keyboard[refresh]=function(){
   const result=update.apply(this,arguments);
   includeActions();
   return result;
  };
  includeActions();
  return keyboard;
 };
}
