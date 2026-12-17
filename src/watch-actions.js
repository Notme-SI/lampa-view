import {text as lampaViewText,locale} from './i18n.js';
import {completedSeason,detailEpisodeCaption,episodeCaption,watchClock,watchedCheckIcon} from './series-status.js';
import {WATCHED_PERCENT} from './watch-threshold.js';
import watchHistory,{latestEpisode} from './watch-history.js';
import {broadcastEpisode} from './anime-index.js';
import {bindBookmark} from './favorite-menu.js';
import {movieBannerReadout} from './watch-banner.js';

export function watchSummary(L,card,online,entry){
 const series=card.media_type!=='movie' && !!(card.name || card.original_name || card.first_air_date || card.media_type==='tv');
 const marks=L.Account?.Permit?.sync?L.Favorite?.cloud?.(card):L.Favorite?.check?.(card);
 const progress=series?latestEpisode(card,online,entry):online?.reader?.(card)(0,0);
 const episode=series && progress && broadcastEpisode(card,Number(progress.season),Number(progress.episode));
 const number=episode && Number(episode.episode)>0?episodeCaption(episode.season,episode.episode):'';
 const coordinates=episode && Number(episode.episode)>0?detailEpisodeCaption(episode.season,episode.episode):'';
 const duration=Number(progress?.duration) || 0,position=Number(progress?.time) || 0;
 const time=position>0?(duration>0?watchClock(Math.min(position,duration))+' / '+watchClock(duration):watchClock(position)):'';
 if(!series && (marks?.viewed || progress?.percent>=WATCHED_PERCENT))return {label:lampaViewText('Фильм просмотрен'),number,
  time:progress?.manual?movieBannerReadout(card,progress).clock:time,complete:'movie',manual:!!progress?.manual};
 if(series && completedSeason(L,card,online,progress))return {label:lampaViewText('Сезон {0} просмотрен',[episode.season]),number,coordinates,time,percent:progress.percent,complete:'season'};
 if(progress?.percent>=WATCHED_PERCENT && number)return {label:lampaViewText('Просмотрено · {0}',[number]),number,coordinates,time,percent:progress.percent,complete:'episode'};
 if(progress && (number || time) && (progress.percent>0 || time)){
  const shown=online?.displayProgress?.(card,progress) || progress;
  return {label:[number,time].filter(Boolean).join(' · '),number,coordinates,time,resume:true,duration:progress.duration,percent:shown.percent};
 }
 return {label:entry || watchHistory(L).contains(card)?number || lampaViewText('Есть в истории'):'',number,coordinates,time};
}

export function showWatchState(L,card){
 const history=watchHistory(L),sync=window.LampaView?.sync,online=window.LampaView?.online;
 const widgets={};
 const refreshLabel=lampaViewText('Обновить историю');
 const labels={
  entry:lampaViewText('История просмотра'),
  position:lampaViewText('Время остановки'),
  updated:lampaViewText('Обновление истории')
 };
 function update(){
  const status=history.status();
  const summary=watchSummary(L,card,online,history.entry(card));
  const updated=status.lastSuccess?new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(status.lastSuccess):'';
  const values={
   entry:summary.resume?summary.number || lampaViewText('Есть в истории'):summary.label || lampaViewText('Нет данных о просмотре'),
   position:summary.resume && summary.time && summary.duration>0?
    lampaViewText('{0} из {1}',[summary.time.split(' / ')[0],watchClock(summary.duration)]):summary.time || lampaViewText('Не сохранено'),
   updated:status.busy?lampaViewText('Обновляем историю…'):status.failed?
    [lampaViewText('Не удалось обновить историю'),updated].filter(Boolean).join(' · '):
    status.cloud?['CUB',updated].filter(Boolean).join(' · '):lampaViewText('На этом устройстве')
  };
  for(const key of Object.keys(labels))widgets[key]?.text(values[key]);
 }
 const unsubscribe=history.subscribe(update);
 const timeline=L.Timeline?.listener;
 const close=()=>{
  unsubscribe();
  timeline?.remove?.('update',update);timeline?.remove?.('read',update);
  L.Select.listener?.remove?.('hide',close);
  L.Account?.listener?.remove?.('profile_select',update);
 };
 timeline?.follow?.('update',update);timeline?.follow?.('read',update);
 L.Account?.listener?.follow?.('profile_select',update);
 L.Select.listener?.follow?.('hide',close);
 const items=Object.keys(labels).map(key=>({
  title:labels[key],subtitle:' ',noenter:true,
  onDraw:item=>{widgets[key]=item.find('.selectbox-item__subtitle');}
 }));
 if(history.status().cloud)items.push({title:refreshLabel,selected:true,onSelect:()=>{if(sync)sync.refresh(true,card);else history.refresh(true);update();}});
 L.Select.show({title:lampaViewText('Состояние просмотра'),items,nohide:true,nomark:true,onBack:()=>{close();L.Controller.toggle('full_start');}});
 update();
}

export const watchPlayOutline='<polygon points="7.5,4.5 20.5,12 7.5,19.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>';

// Reuse the installed online provider's own handler and card metadata.
export function onlineButton(root){
 return Array.from(root.querySelectorAll('.buttons--container>.full-start__button')).find(button=>{
  if(button.classList.contains('hide') || button.hidden || button.matches('.shots-view-button,[data-action="shots"]'))return false;
  const label=button.querySelector('span');
  return button.matches('.view--online,.button--online,.button--lampac') || /^lampac$/i.test(label?.textContent?.trim() || '') || /^(онлайн|online)$/i.test((label && label.textContent || button.getAttribute('title') || '').trim());
 }) || null;
}
export function watchActions(L,root,card,link,episodeSummary){
 const buttons=root.querySelector('.full-start-new__buttons'),play=buttons?.querySelector('.button--play');
 const info=root.querySelector('.full-start-new__right');if(!play || !info)return;
 const playIcon=play.querySelector('svg');
 if(playIcon){
  playIcon.setAttribute('viewBox','0 0 24 24');playIcon.setAttribute('aria-hidden','true');
  playIcon.innerHTML=watchPlayOutline;
 }
 const unbindBookmark=bindBookmark(L,root,card);
 const $=window.jQuery;
 const history=watchHistory(L),status=document.createElement('div'),chip=document.createElement('button');
 const episode=document.createElement('span'),state=document.createElement('span');
 status.className='full-start-new__rate-line minimal-detail-watch-status';
 chip.type='button';chip.className='full-start__rate minimal-detail-watch-chip';
 chip.setAttribute('aria-haspopup','dialog');episode.className='minimal-detail-watch-episode';state.className='minimal-detail-watch-state';
 const copy=episodeSummary?document.createElement('span'):chip;
 const icon=document.createElement('span');
 icon.setAttribute('aria-hidden','true');icon.innerHTML=watchedCheckIcon;
 if(episodeSummary){
  const title=document.createElement('strong');
  icon.className='minimal-episode-summary__icon';
  title.className='minimal-detail-watch-heading';title.textContent=lampaViewText('Последний просмотр');
  copy.className='minimal-episode-summary__copy';copy.appendChild(title);
  chip.appendChild(icon);chip.appendChild(copy);
 }else{
  icon.className='pt-card-watch__icon';icon.hidden=true;chip.appendChild(icon);
 }
 copy.appendChild(episode);copy.appendChild(state);status.appendChild(chip);
 const ratings=info.querySelector('.full-start-new__rate-line');
 if(ratings)ratings.before(status);else info.append(status);
 const remember=()=>{const header=link?.items?.[0];if(header)header.last=chip;};
 const openStatus=()=>{if(!status.hidden && !L.Select.opened?.()){remember();showWatchState(L,card);}};
 $(chip).on('hover:enter',openStatus).on('hover:focus',remember);
 chip.addEventListener('click',openStatus);
 let rendered;
 function updateStatus(){
  const online=window.LampaView?.online,summary=watchSummary(L,card,online,history.entry(card));
  const viewed=window.LampaView?.hasViewingHistory?.(card);
  const resume=episodeSummary && viewed && online?.resume?.(card);
  const replay=summary.manual || episodeSummary && viewed && summary.complete==='season' && (!resume || resume.complete);
  const title=lampaViewText(replay?'Смотреть заново':viewed?'Продолжить':'Смотреть'),label=play.querySelector('span');
  play.title=title;play.setAttribute('aria-label',title);
  if(label && label.textContent!==title)label.textContent=title;
  const percent=summary.resume && summary.percent>0?Math.round(summary.percent):0;
  const value=episodeSummary?summary.coordinates || summary.label:summary.resume?(summary.number || lampaViewText('Просмотр')):summary.label;
  const displayPercent=episodeSummary && summary.percent>0?Math.round(summary.percent):percent;
  const detail=episodeSummary?[summary.time,displayPercent?displayPercent+'%':''].filter(Boolean).join(' · '):
   [percent?percent+'%':'',summary.time].filter(Boolean).join(' · ');
  const movieComplete=summary.complete==='movie';
  const signature=JSON.stringify([value,detail,movieComplete]);
  if(signature===rendered)return;
  rendered=signature;
  const selectable=chip.classList.contains('selector');
  status.hidden=!value;
  if(!episodeSummary)icon.hidden=!movieComplete;
  episode.textContent=value;
  state.hidden=!detail;state.textContent=detail;
  chip.style.setProperty('--pt-watch-percent',percent+'%');
  chip.setAttribute('aria-label',[lampaViewText('История просмотра'),value,detail].filter(Boolean).join(' · '));
  chip.classList.toggle('selector',!!value);
  const controller=L.Controller.enabled?.();
  const header=link?.items?.[0];
  if(selectable!==!!value && header && controller?.name==='full_start' && controller.controller?.link===header){
   const renderedHeader=header.render(true),focus=renderedHeader.querySelector('.focus.selector');
   L.Controller.collectionSet(renderedHeader);
   L.Controller.collectionFocus(focus || false,renderedHeader);
  }
 }
 function open(){
  const target=onlineButton(root);
  if(target){target.dispatchEvent(new Event('hover:enter',{bubbles:true}));return;}
  // A standalone Lampa can use the bundled source coordinator when no online provider is installed.
  if(window.alc_auto_api && window.alc_auto_api.menu){window.alc_auto_api.menu(card);return;}
  L.Noty.show(lampaViewText("Онлайн-источник не подключён"));
 }
 const click=event=>{event.preventDefault();event.stopImmediatePropagation();open();};
 const enter=event=>{event.preventDefault();event.stopImmediatePropagation();open();};
 function update(){
  buttons.querySelectorAll('.button--alc-auto,.button--priority').forEach(button=>button.remove());
  play.classList.remove('minimal-source-hidden','hide');play.classList.add('selector');play.removeAttribute('aria-hidden');
  updateStatus();
  $(play).off('hover:enter').on('hover:enter.lampaViewWatch',open);
 }
 update();play.addEventListener('click',click,true);play.addEventListener('hover:enter',enter,true);
 // Native grouping can hide Watch when it sees no entries in its own submenu.
 link?.items?.[0]?.use?.({onGroupButtons:update});
 // Only action changes can affect this button; cast, images and badges cannot.
 const observer=window.MutationObserver?new MutationObserver(update):null;
 if(observer)observer.observe(buttons,{childList:true,subtree:true});
 const stateChanged=event=>{if(event.target==='favorite' || event.target==='timeline')updateStatus();};
 if(link?.use){
  const unsubscribe=history.subscribe(updateStatus);
  L.Listener?.follow?.('state:changed',stateChanged);
  L.Timeline?.listener?.follow?.('update',updateStatus);
  L.Timeline?.listener?.follow?.('read',updateStatus);
  L.Account?.listener?.follow?.('profile_select',updateStatus);
  link.use({
   onToggle:updateStatus,
   onDestroy(){
    unbindBookmark?.();
    unsubscribe();
    L.Listener?.remove?.('state:changed',stateChanged);
    L.Timeline?.listener?.remove?.('update',updateStatus);
    L.Timeline?.listener?.remove?.('read',updateStatus);
    L.Account?.listener?.remove?.('profile_select',updateStatus);
    observer?.disconnect();
    play.removeEventListener('click',click,true);
    play.removeEventListener('hover:enter',enter,true);
    $(play).off('.lampaViewWatch');
    $(chip).off();
    chip.removeEventListener('click',openStatus);
   }
  });
 }
}
