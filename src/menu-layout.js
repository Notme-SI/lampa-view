import {text as t} from './i18n.js';
import iosFrame from './ios-frame.js';
// Keep the catalogue list intact: native extensions and the menu editor own it.
export default function menuLayout(L,enabled,icon){
 const $=window.jQuery;
 const excludedActions=/^(feed|dorama|catalog|myperson|relise|releases?|(?:my)?sports?|(?:my)?shots?)$/i;
 const excludedLabels=['Лента','Дорамы','Каталог','Персоны','Релизы','Спорт','Shots'];
 const removed=new Map(),navigationIcons=new Map();
 const frame=iosFrame(enabled);
 let observedBar,viewportFrame;
 function measureNavigation(){
  const extra=((parseFloat(getComputedStyle(document.body).fontSize)||16)*5).toFixed(3)+'px';
  if(document.body.style.getPropertyValue('--pt-panel-extra-width')!==extra)document.body.style.setProperty('--pt-panel-extra-width',extra);
  const mobile=enabled() && document.body.classList.contains('pt-mobile');
  const bar=observedBar?.isConnected && !observedBar.matches('[hidden],.hide')?observedBar:null;
  const height=bar?.getBoundingClientRect().height || 0;
  const shortcut=bar?.querySelector('[data-action=settings]:not([hidden],.hide,[disabled],[aria-disabled=true])');
  const docked=mobile && height>0 && shortcut?.getClientRects().length>0;
  document.querySelectorAll('.head__actions .open--settings').forEach(button=>{
   if(docked && !button.classList.contains('pt-head-settings-docked')){
    button.classList.add('pt-head-settings-docked');
    if(button.classList.contains('selector')){button.dataset.ptRestoreSelector='';button.classList.remove('selector');}
    if(document.activeElement===button)button.blur();
   }else if(!docked && button.classList.contains('pt-head-settings-docked')){
    button.classList.remove('pt-head-settings-docked');
    if(button.hasAttribute('data-pt-restore-selector')){delete button.dataset.ptRestoreSelector;button.classList.add('selector');}
   }
  });
  if(mobile)document.body.style.setProperty('--pt-mobile-nav-height',Math.ceil(height)+'px');
  else document.body.style.removeProperty('--pt-mobile-nav-height');
  frame.update(height || 0);
 }
 function viewportChanged(){if(!viewportFrame)viewportFrame=requestAnimationFrame(()=>{viewportFrame=0;measureNavigation();});}
 const resize=window.ResizeObserver?new ResizeObserver(viewportChanged):null;
 const dockChanges=new MutationObserver(viewportChanged);
 function observeNavigation(bar){
  if(bar!==observedBar){
   resize?.disconnect();dockChanges.disconnect();observedBar=bar;
   if(bar){
    resize?.observe(bar);
    dockChanges.observe(bar,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','style','disabled','aria-disabled','data-action']});
   }
  }
  measureNavigation();
 }
 function updateIcons(){
  for(const [node,original] of navigationIcons){
   if(enabled() && node.isConnected)continue;
   if(node.isConnected)node.innerHTML=original;
   navigationIcons.delete(node);
  }
  if(!enabled() || !icon)return;
  for(const [action,glyph] of [['main','home'],['settings','settings']]){
   const selector='.menu [data-action='+action+'] .menu__ico,.navigation-bar [data-action='+action+'] .navigation-bar__icon';
   for(const node of document.querySelectorAll(selector)){
    if(navigationIcons.has(node))continue;
    navigationIcons.set(node,node.innerHTML);
    node.innerHTML=icon(glyph);
   }
  }
 }
 const mobileBars=new WeakSet();
 const menuOpened=()=>L.Menu?.opened?.() || document.body.classList.contains('menu--open');
 const destinationOpened=action=>action==='menu'?menuOpened():action==='settings' && document.body.classList.contains('settings--open');
 function mobileNavigate(action,wasOpen=destinationOpened(action)){
  const menuOpen=menuOpened();
  // Return the live menu before native toContent destroys its Modal. Dock
  // destinations replace overlays; they must not become nested windows.
  if(menuOpen && L.Menu?.close)L.Menu.close();
  L.Controller.toggle('content',true);
  document.body.classList.remove('pt-menu-hover');
  if(wasOpen)return;
  if(action==='menu'){
   if(L.Menu?.open)L.Menu.open();else if(L.Menu?.toggle)L.Menu.toggle();else L.Controller.toggle('menu');
  }else if(action==='settings')L.Controller.toggle('settings');
  else if(action==='main')L.Activity.push({component:'main',source:L.Storage.get('source','cub'),page:1,title:t('Главная')});
 }
 function bindMobileBar(bar){
  if(mobileBars.has(bar))return;mobileBars.add(bar);
  const active=()=>enabled() && document.body.classList.contains('pt-mobile');
  // Outside mousedown dismisses a native overlay before click. Keep that
  // dismissal inside the explicit dock transition, including repeated taps.
  bar.addEventListener('mousedown',event=>{if(active())event.stopPropagation();},true);
  bar.addEventListener('click',event=>{
   if(!active())return;
   const item=event.target.closest('.navigation-bar__item');
   if(!item || !bar.contains(item) || !['menu','settings','main'].includes(item.dataset.action))return;
   event.preventDefault();event.stopImmediatePropagation();
   mobileNavigate(item.dataset.action);
  },true);
 }
 let mobileControl=null,generatedBar=null;
 function mobileBar(){
  const mobile=enabled() && document.body.classList.contains('pt-mobile');
  if(!mobile){
   if(mobileControl){const {node,html,next}=mobileControl;$(node).off('.lampaViewMenu').attr('data-action','search').data('action','search').html(html);if(next?.isConnected)next.before(node);mobileControl=null;}
   if(generatedBar){generatedBar.remove();generatedBar=null;}
   observeNavigation(null);
   return;
  }
  let bar=document.querySelector('.navigation-bar');
  if(!bar && L.Template){
   const view=L.Template.get('navigation_bar',{});bar=view[0];generatedBar=bar;view.appendTo(document.body);
   view.find('.navigation-bar__item').on('click.lampaViewBar',function(){
    const action=this.dataset.action;
    if(action==='back')L.Controller.back();
    else if(action==='main')L.Activity.push({component:'main',source:L.Storage.get('source','cub'),page:1,title:t('Главная')});
    else if(action==='settings')L.Controller.toggle('settings');
   });
  }
  if(!bar)return;
  observeNavigation(bar);bindMobileBar(bar);
  const search=bar.querySelector('[data-action=search]');
  if(search){
   mobileControl={node:search,html:search.innerHTML,next:search.nextElementSibling};
   $(search).attr('data-action','menu').data('action','menu').attr({'role':'button','tabindex':'0','aria-label':t('Меню')});
   search.querySelector('.navigation-bar__icon').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h20M2 12h20M2 19h20"/></svg>';
   search.querySelector('.navigation-bar__label').textContent=t('Меню');
   bar.querySelector('[data-action=back]')?.after(search);
   $(search).on('keydown.lampaViewMenu',event=>{if(event.key==='Enter' || event.key===' '){event.preventDefault();event.stopImmediatePropagation();mobileNavigate('menu');}});
  }
 }
 function exclude(){
  const menu=document.querySelector('.menu');if(!menu)return;
  for(const [node,anchor] of removed){
   if(!enabled() && anchor.isConnected)anchor.replaceWith(node);
   if(!anchor.isConnected)removed.delete(node);
  }
  if(!enabled())return;
  const labels=excludedLabels.flatMap(label=>[label.toLowerCase(),t(label).toLowerCase()]);
  for(const node of menu.querySelectorAll('.menu__item')){
   const label=node.querySelector('.menu__text')?.textContent.trim().toLowerCase();
   if(!excludedActions.test(node.dataset.action || '') && !labels.includes(label))continue;
   // The editor counts even CSS-hidden rows. A comment preserves the spot
   // when the theme is disabled without becoming a neighbour for Move Up/Down.
   const anchor=document.createComment('Lampa View menu');
   node.replaceWith(anchor);removed.set(node,anchor);
  }
 }
 function groups(){
  updateIcons();
  const menu=document.querySelector('.menu'),profile=document.querySelector('[data-action="minimal_profile"]');if(!menu || !profile)return;
  if(!menu._lampaViewPointer){menu._lampaViewPointer=true;menu.addEventListener('click',event=>{
   if(!enabled())return;const item=event.target.closest('.menu__item');if(!item || !menu.contains(item))return;
   event.preventDefault();event.stopImmediatePropagation();
   // Current native Menu closes its Modal in the DOM capture phase. A
   // jQuery-only trigger skips that cleanup on touch/Safari.
   if(L.Utils?.trigger)L.Utils.trigger(item,'hover:enter');else $(item).trigger('hover:enter');
  },true);}
  let account=menu.querySelector('.pt-menu-account');
  if(!account){account=document.createElement('div');account.className='menu__case nosort pt-menu-account';account.innerHTML='<ul class="pt-menu-account__list"></ul>';menu.prepend(account);}
  const list=account.firstElementChild;if(profile.parentNode!==list)list.prepend(profile);
  let notice=list.querySelector('[data-action="pt_notice"]');
  if(!notice){
   notice=document.createElement('li');notice.className='menu__item selector';notice.dataset.action='pt_notice';
   notice.innerHTML='<div class="menu__ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 0 0-12 0c0 5-1.1 6.4-2.1 7.5-.4.4-.1 1 .4 1h15.4c.5 0 .8-.6.4-1C19.1 15.4 18 14 18 9ZM10.4 20.5a1.8 1.8 0 0 0 3.2 0"/></svg></div><div class="menu__text"></div><span class="pt-menu-notices"></span>';
   $(notice).on('hover:enter',()=>{if(L.Notice && L.Notice.open)L.Notice.open();}).on('click',e=>{e.preventDefault();e.stopImmediatePropagation();$(notice).trigger('hover:enter');});list.appendChild(notice);
  }
  const label=notice.querySelector('.menu__text');if(label.textContent!==t('Уведомления'))label.textContent=t('Уведомления');
  // The native counter changes after startup and after reading a notification.
  const counter=notice.querySelector('.pt-menu-notices'),count=L.Notice && L.Notice.count?Number(L.Notice.count()) || 0:0;
  if(counter.textContent!==(count?String(count):''))counter.textContent=count?String(count):'';
  menu.querySelectorAll('.menu__item').forEach(node=>{const text=node.querySelector('.menu__text');if(text)node.setAttribute('aria-label',text.textContent);});
  const editor=menu.querySelector('[data-action="edit"] .menu__text');if(editor && editor.textContent!==t('Редактор меню'))editor.textContent=t('Редактор меню');
  const catalogue=menu.querySelector('.menu__list');
  const seasonal=Array.from(document.querySelectorAll('.head .pt-holiday-icons>.head__action'));
  menu.querySelectorAll('.pt-menu-seasonal').forEach(item=>{if(!seasonal.includes(item._nativeHoliday))item.remove();});
  for(const button of seasonal){
   if(!catalogue || Array.from(menu.querySelectorAll('.pt-menu-seasonal')).some(item=>item._nativeHoliday===button))continue;
   const glyph=button.querySelector('.pt-holiday-svg');if(!glyph)continue;
   const item=document.createElement('li');item.className='menu__item selector pt-menu-seasonal';item._nativeHoliday=button;
   const ico=document.createElement('div');ico.className='menu__ico';ico.appendChild(glyph.cloneNode(true));item.appendChild(ico);
   const text=document.createElement('div');text.className='menu__text';text.textContent=button.getAttribute('aria-label') || '';item.appendChild(text);
   $(item).on('hover:enter',()=>$(button).trigger('hover:enter'));catalogue.appendChild(item);
  }
 }
 let panel,closingPreview;
 function fadeClosingMenu(){
  if(!enabled() || !document.body.classList.contains('pt-mobile') ||
     !window.matchMedia?.('(prefers-reduced-motion:no-preference)').matches)return;
  const live=document.querySelector('.modal:has(.menu-modal)>.modal__content');
  if(!live?.animate || !live.offsetHeight)return;
  const rect=live.getBoundingClientRect(),style=getComputedStyle(live),preview=live.cloneNode(true);
  preview.setAttribute('aria-hidden','true');preview.inert=true;preview.removeAttribute('id');
  preview.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
  Object.assign(preview.style,{position:'fixed',inset:'auto',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',
   maxWidth:'none',maxHeight:'none',margin:'0',padding:style.padding,background:style.background,border:style.border,
   borderRadius:style.borderRadius,boxShadow:style.boxShadow,backdropFilter:style.backdropFilter,
   webkitBackdropFilter:style.webkitBackdropFilter,pointerEvents:'none',zIndex:'131',overflow:'hidden'});
  closingPreview?.remove();
  closingPreview=preview;document.body.appendChild(preview);
  const clean=()=>{preview.remove();if(closingPreview===preview)closingPreview=null;};
  preview.animate([{opacity:1},{opacity:0}],{duration:200,easing:'ease-out'}).finished.then(clean,clean);
 }
 if(L.Modal?.close){
  const close=L.Modal.close;
  L.Modal.close=function(){fadeClosingMenu();return close.apply(this,arguments);};
 }
 function bind(){
  const next=document.querySelector('.wrap__left');if(next===panel || !next)return;panel=next;
  panel.addEventListener('pointerenter',()=>{if(enabled())document.body.classList.add('pt-menu-hover');});
  panel.addEventListener('pointerleave',()=>document.body.classList.remove('pt-menu-hover'));
  // The native outside-click check assumes the dock starts at x=0.
  panel.addEventListener('mousedown',event=>{if(enabled())event.stopPropagation();});
 }
 function update(){
  const value=L.Storage.get('menu_always',false),pinned=enabled() && [true,'true',1,'1','yes'].includes(value);
  const changed=document.body.classList.contains('pt-menu-pinned')!==pinned;
  document.body.classList.toggle('pt-menu-pinned',pinned);
  if(!pinned)document.body.classList.remove('pt-menu-hover');
  if(pinned){
   const panel=document.querySelector('.wrap__left');if(panel)panel.classList.remove('wrap__left--hidden');
   if(changed && L.Controller.enabled().name==='menu')L.Controller.toggle('content');
  }
  if(changed && L.Layer && L.Layer.update)L.Layer.update();
  mobileBar();bind();groups();
 }
 update();
 window.addEventListener('resize',viewportChanged);
 window.addEventListener('pageshow',viewportChanged);
 window.visualViewport?.addEventListener('resize',viewportChanged);
 window.visualViewport?.addEventListener('scroll',viewportChanged);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)viewportChanged();});
 document.addEventListener('focusin',viewportChanged);
 document.addEventListener('focusout',viewportChanged);
 document.addEventListener('minimal:interface-size',measureNavigation);
 if(L.Storage.listener)L.Storage.listener.follow('change',e=>{if(e.name==='menu_always' || e.name==='lampa_view_enabled')update();});
 if(L.Notice && L.Notice.listener)L.Notice.listener.follow('viewed',groups);
 if(L.Notice && L.Notice.drawCount){const draw=L.Notice.drawCount;L.Notice.drawCount=function(){const result=draw.apply(this,arguments);groups();return result;};}
 document.addEventListener('minimal:holidays',groups);
 return {update,groups,exclude};
}
