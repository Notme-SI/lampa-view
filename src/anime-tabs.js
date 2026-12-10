import {text as t} from './i18n.js';
import {animeMode} from './catalogue.js';

export function chooseAnimeCatalogue(L,activity,restore,trigger){
 const mode=animeMode(L,activity),root=L.Select.render()?.[0];
 const options={title:t('Каталог аниме'),items:[
  {title:t('Основной каталог'),value:'standard',selected:mode==='standard'},
  {title:'Shikimori',value:'shikimori',selected:mode==='shikimori'}
 ],onDraw(node){node.addClass('pt-catalogue-option');},onSelect({value}){
  if(value===mode)return restore();
  L.Storage.set('minimal_anime_catalogue',value);
  L.Activity.replace({minimal_anime_catalogue:value,page:1});
  restore();
 },onBack:restore};
 const closed=event=>{
  if(event.active!==options)return;
  root?.classList.remove('pt-anime-catalogue-select');
  trigger?.setAttribute('aria-expanded','false');
  L.Select.listener.remove('hide',closed);
 };
 root?.classList.add('pt-anime-catalogue-select');
 trigger?.setAttribute('aria-expanded','true');
 L.Select.listener.follow('hide',closed);
 L.Select.show(options);
}

// The catalogue still owns its loading and empty states.
export default function animeStatus(L,item,object){
 const mode=animeMode(L,object),wrapper=document.createElement('div'),message=document.createElement('div'),retry=document.createElement('button');
 wrapper.className='minimal-anime-status';
 wrapper.setAttribute('role','status');
 message.textContent=t('Загрузка подборок…');
 retry.type='button';
 retry.className='minimal-anime-retry selector';
 retry.textContent=t('Повторить загрузку');
 retry.hidden=true;
 wrapper.appendChild(message);
 wrapper.appendChild(retry);
 function reload(){
  L.Api.sources.minimal_shiki?.retry?.();
  L.Activity.replace({page:1});
 }
 window.jQuery(retry).on('hover:enter',reload).on('click',event=>{event.stopImmediatePropagation();reload();});
 function focusRetry(){
  L.Controller.add('minimal_anime_retry',{link:wrapper,toggle(){
   L.Controller.collectionSet(wrapper);
   L.Controller.collectionFocus(retry,wrapper);
  },up(){L.Controller.toggle('head');},back(){L.Activity.backward();}});
  L.Controller.toggle('minimal_anime_retry');
 }
 item.use({
  onCreate(){item.scroll.prepend(wrapper);},
  onBuild(){
   const state=object.minimal_catalogue_status?.state || 'empty';
   wrapper.hidden=state==='ready';
   retry.hidden=state!=='error';
   message.textContent=state==='error'?t('Не удалось загрузить {0}. Попробуйте ещё раз.',[mode==='shikimori'?'Shikimori':t('подборки')]):
    state==='hidden'?t('Все подборки скрыты в настройках.'):t('В этом каталоге пока нет подборок.');
  },
  onController(controller){const toggle=controller.toggle;controller.toggle=function(){
   if(!retry.hidden && !item.items?.length)return focusRetry();
   return toggle?.apply(this,arguments);
  };},
  onDestroy(){window.jQuery(retry).off();wrapper.remove();}
 });
}
