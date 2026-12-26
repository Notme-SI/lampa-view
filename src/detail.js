import {lookupStudio,studioName} from './studio-fallback.js';
import studioContrast from './studio-contrast.js';
import cardInfo from './card-info.js';
import readableText from './readable-text.js';
import {locale,pluralSource,text as lampaViewText} from './i18n.js';
import {namedPartCount,publishedEpisodeCount,publishedSeasonCount} from './episode-metadata.js';
import {localizedTitle,isAnime} from './metadata.js';
import {chooseLogo,pickStudio,localizedAnimeTitle} from './logos.js';
import comments,{nativeCommentsVisibility,prepareNativeComment} from './comments.js';
import aniNetComments from './aninet-comments.js';
import {artworkSize,logoSize,detailBackdrop,officialBanner} from './artwork.js';
import {onlineButton,watchActions,showWatchState} from './watch-actions.js';
import {manualWatchOption,historyResetOption,dismissAlertOptions,releaseAlertOption} from './card-watch-menu.js';
import {releaseTypeLabel} from './online-quality.js';
import {detailEpisodeCaption} from './series-status.js';
import {prepareScreenshotRow,styleScreenshots,nextDetailEpisode,detailSeriesStatus,orderDetailSections,styleSuggestions,removeDetailRows} from './detail-gallery.js';
import installSuggestions,{relevantSuggestions} from './detail-suggestions.js';
const preparedSuggestions=new WeakSet();
function prepareSuggestions(data){
 if(!data.movie || preparedSuggestions.has(data))return;
 preparedSuggestions.add(data);
 for(const key of ['recomend','simular']){
  const list=data[key];if(Array.isArray(list?.results))list.results=relevantSuggestions(data.movie,list.results,key==='simular');
 }
}
export function releaseDate(card){
 const raw=String(card.release_date || card.first_air_date || ''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
 if(!match)return /^\d{4}$/.test(raw) && Number(raw)>0?raw:'';
 const [year,month,day]=match.slice(1).map(Number),date=new Date(year,month-1,day);
 if(year<100 || date.getFullYear()!==year || date.getMonth()!==month-1 || date.getDate()!==day)return '';
 return day+' '+[lampaViewText("января"),lampaViewText("февраля"),lampaViewText("марта"),lampaViewText("апреля"),lampaViewText("мая"),lampaViewText("июня"),lampaViewText("июля"),lampaViewText("августа"),lampaViewText("сентября"),lampaViewText("октября"),lampaViewText("ноября"),lampaViewText("декабря")][month-1]+' '+year;
}
function readableOverview(L,card,right,link){
 let text=right.querySelector('.full-start-new__description,.minimal-detail-overview');
 if(!card.overview || !String(card.overview).trim()){text?.remove();return;}
 if(!text){text=document.createElement('p');text.className='minimal-detail-overview';text.textContent=card.overview;right.appendChild(text);}
 if(text.parentElement.classList.contains('minimal-overview-action'))return;
 const control=document.createElement('div');control.className='minimal-overview-action';text.before(control);control.appendChild(text);
 text.classList.remove('minimal-overview-action','selector','focus');
 readableText(L,text,control,link,{value:card.overview,title:lampaViewText('Описание'),label:lampaViewText('Прочитать описание полностью')});
}
function moveTechnicalDetails(L,card,right){
 const line=right.querySelector('.full-start-new__details'),genres=(card.genres || []).slice(0,5).map(g=>g.name).join(' | ').trim().toLowerCase(),prefix=L.Lang && L.Lang.translate?L.Lang.translate('player_quality')+':':lampaViewText("Качество:");
 let duration='',quality='';
 if(line){
  const episodePrefixes=['full_next_episode','title_seasons','title_episodes'].map(key=>L.Lang.translate(key)+':');
  const retained=Array.from(line.children).filter(part=>{
   if(part.matches('.full-start-new__split,.minimal-detail-next-episode'))return false;
   const text=(part.textContent || part.innerText || '').trim();
   if(!text || episodePrefixes.some(prefix=>text.startsWith(prefix)))return false;
   if(/^\d{1,3}:\d{2}$/.test(text)){duration=text;return false;}
   if(genres && text.toLowerCase()===genres)return false;
   if(text.toLowerCase().startsWith(prefix.toLowerCase())){quality=text.slice(prefix.length).trim();return false;}
   return true;
  });
  while(line.firstChild)line.removeChild(line.firstChild);
  retained.forEach((part,index)=>{if(index){const split=document.createElement('span');split.className='full-start-new__split';split.textContent='·';line.appendChild(split);}line.appendChild(part);});
  line.classList.toggle('pt-hidden',!retained.length);
 }
 const minutes=Number(card.runtime) || Number((card.episode_run_time || [])[0]) || Number((card.last_episode_to_air || {}).runtime);
 if(!duration && isFinite(minutes) && minutes>0){const total=Math.floor(minutes),hours=Math.floor(total/60);duration=(hours<10?'0':'')+hours+':'+(total%60<10?'0':'')+(total%60);}
 const supplied=card.release_quality || card.quality;
 if(!quality && (typeof supplied==='string' || typeof supplied==='number'))quality=String(supplied).trim();
 const releaseType=releaseTypeLabel(card.release_quality) || releaseTypeLabel(quality);
 return {duration,quality:releaseType || quality.toUpperCase()};
}
const isSeries=card=>card.media_type!=='movie' && !!(card.media_type==='tv' || card.name || card.original_name || card.first_air_date || card.number_of_seasons);
const positiveCount=value=>Number.isSafeInteger(Number(value)) && Number(value)>0?Number(value):0;
function episodeCounts(card){
 const seasons=positiveCount(card.minimal_detail_seasons) || Math.max(positiveCount(publishedSeasonCount(card)),namedPartCount(card));
 const episodes=positiveCount(card.minimal_detail_episodes) || positiveCount(publishedEpisodeCount(card));
 if(!seasons && !episodes)return;
 const counts=document.createElement('div');counts.className='minimal-episode-counts';
 const draw=seasonCount=>{
  counts.textContent='';
  for(const [forms,count] of [[['%s сезон','%s сезона','%s сезонов'],seasonCount],[['%s серия','%s серии','%s серий'],episodes]]){
   if(!count)continue;
   if(counts.childElementCount)counts.appendChild(document.createTextNode(' · '));
   const cell=document.createElement('span');cell.textContent=pluralSource(forms,count);counts.appendChild(cell);
  }
 };
 draw(seasons);
 const first=Array.isArray(card.seasons)?card.seasons.find(row=>Number(row?.season_number)===1):null;
 const available=positiveCount(first?.episode_count) || positiveCount(card.number_of_episodes);
 const animeBase=window.LampaView?.animeBase;
 if(isAnime(card) && !card.minimal_detail_ready && Number(card.number_of_seasons)===1 && available>1 && available<=3000 && animeBase?.groups){
  animeBase.groups(card,Array.from({length:available},(_,i)=>i+1),groups=>{
   if(groups?.length>seasons)draw(groups.length);
  });
 }
 return counts;
}
function appendNextEpisode(L,card,book,anchor,calendarIcon){
 const timetable=['tmdb','cub'].includes(card.source)?L.TimeTable?.get?.(card):null;
 const next=nextDetailEpisode(card,book,new Date(),timetable);
 if(!next)return;
 const badge=document.createElement('div'),icon=document.createElement('span'),copy=document.createElement('div');
 const title=document.createElement('strong'),meta=document.createElement('span');
 badge.className='minimal-episode-schedule';icon.className='minimal-episode-summary__icon';
 icon.setAttribute('aria-hidden','true');icon.innerHTML=calendarIcon || '';
 copy.className='minimal-episode-summary__copy';meta.className='minimal-episode-schedule__meta';
 title.textContent=lampaViewText('Следующая серия');
 const appendPart=part=>{
  if(!part)return;
  if(meta.childNodes.length)meta.appendChild(document.createTextNode(' · '));
  meta.appendChild(typeof part==='string'?document.createTextNode(part):part);
 };
 if(next.episode>0)appendPart(detailEpisodeCaption(next.season,next.episode));
 if(next.iso){
  const date=document.createElement('time');
  date.className='minimal-detail-next-episode';date.dateTime=next.iso;date.textContent=next.dateLabel;
  appendPart(date);
 }else appendPart(lampaViewText('Дата выхода неизвестна'));
 copy.appendChild(title);copy.appendChild(meta);
 if(next.relativeLabel){
  const remaining=document.createElement('span');remaining.className='minimal-episode-schedule__due';
  remaining.textContent=next.relativeLabel;appendPart(remaining);
 }
 badge.appendChild(icon);badge.appendChild(copy);
 anchor.appendChild(badge);
}
export function detailCountries(L,card){
 const production=Array.isArray(card.production_countries)?card.production_countries:[];
 const origin=Array.isArray(card.origin_country)?card.origin_country:[];
 const language=locale(L.Storage?.get?.('language','ru'));
 const display=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames([language],{type:'region',fallback:'none'}):null;
 const codeOf=country=>String(typeof country==='string'?country:country?.iso_3166_1 || country?.iso_3166 || country?.code || '').trim().toUpperCase();
 const names=[],seen=new Set();
 for(const country of [...production,...origin]){
  const raw=codeOf(country),code=raw==='UK'?'GB':raw,valid=/^[A-Z]{2}$/.test(code),key='country_'+code.toLowerCase();
  if(valid && seen.has(code))continue;
  const translated=valid?L.Lang?.translate?.(key,language):'';
  const nativeName=translated!==key?translated:'';
  const name=(valid && ((language==='ru' && nativeName) || display?.of(code) || nativeName)) || country?.name;
  if(!name)continue;
  if(valid)seen.add(code);
  if(!names.includes(name))names.push(name);
 }
 return names;
}
function displayDetailQuality(right,quality){
 if(!quality)return;
 const ratings=right.querySelector('.full-start-new__rate-line:not(.minimal-detail-watch-status)');
 if(!ratings)return;
 let badge=ratings.querySelector('.minimal-detail-quality');
 if(!badge){badge=document.createElement('div');badge.className='minimal-detail-quality';ratings.appendChild(badge);}
 badge.textContent=quality;
 badge.setAttribute('aria-label',lampaViewText('Качество доступного релиза')+': '+quality);
}
function describeReactionCounts(L,reactions,link){
 const describe=()=>reactions.querySelectorAll('.reaction').forEach(badge=>{
  const icon=badge.querySelector('img.reaction__icon');
  const type=[...badge.classList].find(name=>/^reaction--(?:fire|nice|think|bore|shit)$/.test(name))?.slice('reaction--'.length);
  if(icon && type)icon.alt=L.Lang.translate('reactions_'+type);
  badge.classList.remove('selector','focus','hover');
  badge.removeAttribute('tabindex');
 });
 describe();
 const observer=new MutationObserver(describe);
 observer.observe(reactions,{childList:true,subtree:true});
 link?.use?.({onDestroy:()=>observer.disconnect()});
}
function arrangeDetailHeader(L,right,left,card,book,calendarIcon,duration,series,link){
 const head=right.querySelector('.full-start-new__head'),counts=right.querySelector('.full-start-new__details');
 const ratings=right.querySelector('.full-start-new__rate-line:not(.minimal-detail-watch-status)'),overview=right.querySelector('.minimal-overview-action');
 const status=series && detailSeriesStatus(card),statusNode=status && ratings?.querySelector('.full-start__status');
 const headText=head && document.createTextNode('');
 if(head){
  head.textContent='';head.appendChild(headText);
  if(counts)head.appendChild(counts);
 }
 const refreshLabels=()=>{
  if(head){
   const date=String(card.release_date || card.first_air_date || '').slice(0,4);
   const countries=detailCountries(L,card);
   headText.data=[countries.slice(0,5).join(', '),/^\d{4}$/.test(date) && Number(date)>0?date:'',
    card.media_type==='movie' || !card.name && card.release_date?duration:''].filter(Boolean).join(' · ');
   head.classList.toggle('hide',!headText.data && !counts?.childElementCount && !head.querySelector('.minimal-detail-studio:not([hidden])'));
  }
  if(statusNode)statusNode.textContent=lampaViewText(status);
 };
 refreshLabels();
 const listener=L.Storage?.listener;
 if((head || statusNode) && link?.use && listener?.follow && listener?.remove){
  const onLanguage=event=>{if(event.name==='language')refreshLabels();};
  listener.follow('change',onLanguage);
  link.use({onDestroy:()=>listener.remove('change',onLanguage)});
 }
 if(ratings){
  if(!Number(card.vote_average))ratings.querySelector('.rate--tmdb')?.classList.add('hide');
  if(head)head.after(ratings);
 }
 const summary=document.createElement('div'),schedule=document.createElement('div');
 summary.className='minimal-detail-summary';schedule.className='minimal-detail-schedule';
 const reactions=right.querySelector('.full-start-new__reactions');
 (ratings || head || overview || reactions)?.after(summary);
 if(overview)summary.appendChild(overview);
 if(reactions){summary.appendChild(reactions);describeReactionCounts(L,reactions,link);}
 if(!summary.childElementCount)summary.remove();
 const watch=right.querySelector('.minimal-detail-watch-status');
 if(series){
  schedule.classList.add('minimal-detail-episode-summary');
  const header=document.createElement('div'),heading=document.createElement('h3');
  header.className='minimal-episode-summary__head';
  heading.textContent=lampaViewText('Серии');header.appendChild(heading);schedule.appendChild(header);
 }
 if(watch)schedule.appendChild(watch);
 if(series)appendNextEpisode(L,card,book,schedule,calendarIcon);
 if(schedule.childElementCount)(left || right).appendChild(schedule);
 return series?episodeCounts(card):null;
}
export function prepareDetail(data){
 delete data.metadata;
 const persons=data.persons || {};
 const unique=list=>{const seen=new Map();list.forEach(person=>{if(!person || !(person.name || person.original_name))return;const key=String(person.id || person.name || person.original_name),old=seen.get(key);if(old){for(const field of ['popularity','episode_count','total_episode_count'])old[field]=Math.max(Number(old[field]) || 0,Number(person[field]) || 0);if(!old.profile_path && person.profile_path)old.profile_path=person.profile_path;}else seen.set(key,{...person});});return Array.from(seen.values());};
 // Native credits already carry their intended billing. Keep that order,
 // including native directors before any aggregate-credit supplements.
 const known=unique(persons.cast || []);
 const hasPortrait=person=>!!String(person.profile_path || person.img || '').trim() && !/(?:^|\/)(?:actor|img_broken)\.svg(?:$|\?)/i.test(person.profile_path || person.img);
 const cast=known.filter(hasPortrait);
 const directors=unique((persons.crew || []).filter(p=>p.job==='Director').map(person=>({...person,profile_path:person.profile_path || (known.find(actor=>String(actor.id || actor.name)===String(person.id || person.name)) || {}).profile_path}))).filter(hasPortrait).slice(0,3),ids=new Set(directors.map(p=>String(p.id || p.name)));
 data.persons={...persons,crew:(persons.crew || []).filter(p=>p.job!=='Director'),cast:[...directors.map(p=>{const actor=cast.find(a=>String(a.id || a.name)===String(p.id || p.name));return {...p,...actor,job:'Director',minimal_director:true,character:[lampaViewText("Режиссёр"),actor && actor.character].filter(Boolean).join(' · ')};}),...cast.filter(p=>!ids.has(String(p.id || p.name))).slice(0,20)]};
 const disabled=window.lampa_settings && window.lampa_settings.disable_features || {};
 if(!disabled.discuss)data.discuss={...(data.discuss || {}),result:((data.discuss || {}).result || []).map(prepareNativeComment)};
 if(!data.reactions || !Array.isArray(data.reactions.result))data.reactions={result:[]};
}
function mountCast(columns,node){
 if(!columns || !node)return;
 // Native rows can receive viewport widths. Keep that sizing inside a
 // separate grid cell so the facts column always has its own space.
 let cell=Array.from(columns.children).find(child=>child.classList.contains('minimal-detail-cast'));
 if(!cell){cell=document.createElement('div');cell.className='minimal-detail-cast';columns.insertBefore(cell,columns.firstChild);}
 if(node.parentNode!==cell)cell.appendChild(node);
}
function fitDetailPanels(start,columns,link){
 const page=start.parentElement;
 if(!page)return;
 page.classList.add('minimal-detail-page');
 const wide=window.matchMedia?.('(min-width: 901px)');
 const opening=window.matchMedia?.('(min-width: 901px) and (min-height: 900px)');
 const rendered=link?.scroll?.render(true),viewport=rendered?.nodeType?rendered:rendered?.[0];
 const visual=window.visualViewport;
 let frame=0;
 const resize=window.ResizeObserver?new ResizeObserver(()=>{
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;fit();});
 }):null;
 function fit(){
  if(!start.isConnected)return;
  const gallery=page.querySelector(':scope>.minimal-detail-screenshots') || columns.querySelector(':scope>.minimal-detail-screenshots');
  if(gallery && gallery.parentElement!==columns)columns.appendChild(gallery);
  const widePanels=(wide?.matches ?? window.innerWidth>=901) && !document.body.classList.contains('pt-mobile');
  columns.classList.toggle('minimal-detail-side-panels',widePanels);
  page.classList.toggle('minimal-detail-with-gallery',!!gallery && !gallery.hidden);
  if((opening?.matches ?? (window.innerWidth>=901 && window.innerHeight>=900)) && viewport?.clientHeight && document.body.classList.contains('pt-desktop')){
   // Use actual visual displacement. The host's position is a cached target;
   // it can differ during native scrolling, restoration and CSS transitions.
   const clip=viewport.getBoundingClientRect(),header=start.getBoundingClientRect();
   const scale=clip.height/(viewport.offsetHeight || clip.height) || 1;
   const bottom=Math.min(clip.top+(viewport.clientTop+viewport.clientHeight)*scale,visual?visual.offsetTop+visual.height:innerHeight);
   const transform=getComputedStyle(page).transform;
   const matrix=transform.match(/^matrix(?:3d)?\((.*)\)$/)?.[1].split(',') || [];
   const shift=Number(matrix[matrix.length===16?13:5]) || 0;
   const openingTop=header.top+(viewport.scrollTop-shift)*scale;
   const budget=Math.max(0,Math.floor((bottom-openingTop)/scale))+'px';
   if(start.style.getPropertyValue('--pt-detail-opening-budget')!==budget)
    start.style.setProperty('--pt-detail-opening-budget',budget);
  }else start.style.removeProperty('--pt-detail-opening-budget');
  if(viewport?.clientHeight){
   const height=viewport.clientHeight+'px';
   if(start.style.getPropertyValue('--pt-detail-first-viewport')!==height)start.style.setProperty('--pt-detail-first-viewport',height);
  }
 }
 const header=start.querySelector('.full-start-new__body');
 if(header)resize?.observe(header);
 resize?.observe(columns);
 if(viewport)resize?.observe(viewport);
 // The gallery can become visible in the same frame as the comments. Fit
 // structural changes before paint, and defer size-only notifications to
 // avoid writing to a live ResizeObserver delivery cycle.
 const rows=window.MutationObserver?new MutationObserver(records=>{
  if(records.some(({target})=>target===page || target===columns ||
   target.nodeType===1 && target.matches('.minimal-detail-screenshots,.minimal-detail-watch-status')))fit();
 }):null;
 rows?.observe(page,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 window.addEventListener('resize',fit);
 visual?.addEventListener('resize',fit);
 document.addEventListener('minimal:detail-layout',fit);
 document.addEventListener('minimal:interface-size',fit);
 link?.use?.({onDestroy(){
  resize?.disconnect();rows?.disconnect();cancelAnimationFrame(frame);
  window.removeEventListener('resize',fit);
  visual?.removeEventListener('resize',fit);
  document.removeEventListener('minimal:detail-layout',fit);
  document.removeEventListener('minimal:interface-size',fit);
 }});
 return fit;
}
function removeDescription(link){
 if(!link || !link.rows || !link.items)return;
 const index=link.rows.findIndex(row=>(Array.isArray(row)?row[0]:row)==='description');if(index<0)return;
 const active=link.items[link.active];link.rows.splice(index,1);
 if(index<link.items.length){const item=link.items.splice(index,1)[0];if(item && item.destroy)item.destroy();}
 link.active=Math.max(0,link.items.indexOf(active));
}
function restoreDetailRows(L,link,data){
 if(!link || !Array.isArray(link.rows) || !Array.isArray(link.items))return;
 // Keyword-based restrictions can omit these informational rows even though
 // the full response already contains them. Use the native components so their
 // controllers, discussion actions and destroy handlers stay intact.
 const missing=[],cast=data.persons && data.persons.cast || [];
 const actorsTitle=L.Lang.translate('title_actors');
 const hasCast=link.rows.some(row=>Array.isArray(row) && row[0]==='persons' && (row[1].title===actorsTitle || (row[1].results || []).some(person=>cast.some(actor=>actor.id===person.id))));
 if(cast.length && !hasCast)missing.push(['persons',{results:cast,title:actorsTitle}]);
 const disabled=window.lampa_settings && window.lampa_settings.disable_features || {};
 if(!disabled.discuss && data.discuss && !link.rows.some(row=>Array.isArray(row) && row[0]==='discuss')){
  const results=data.discuss.result || [];
  missing.push(['discuss',{...data.discuss,movie:data.movie,title:L.Lang.translate('title_comments'),results}]);
 }
 for(const [key,label] of [['collection','title_collection'],['recomend','title_recomendations'],['simular','title_similar']]){
  const supplied=data[key],title=L.Lang.translate(label);
  if(!supplied || !Array.isArray(supplied.results) || !supplied.results.length)continue;
  const exists=link.rows.some(row=>Array.isArray(row) && row[0]==='cards' && (row[1]===supplied || row[1].title===title));
  if(!exists)missing.push(['cards',{...supplied,title}]);
 }
 // Insert after the built prefix. The existing cast/comment placement below
 // moves both rows and controller items together once they are constructed.
 if(missing.length)link.rows.splice(link.items.length,0,...missing);
}
export default function detail(L,event,loadLogo,calendarIcon,readQuality){
 if(event && event.type==='options' && event.link && event.options){
  const render=event.link.render(true),root=render && (render.nodeType?render:render[0]);
  const card=event.link.card || L.Activity.active()?.card;
  if(card){
   event.options.push({title:lampaViewText('Состояние просмотра'),onSelect:()=>showWatchState(L,card)});
   const mark=manualWatchOption(L,card);if(mark)event.options.push(mark);
   event.options.push(...dismissAlertOptions(L,card,()=>L.Controller.toggle('full_start')));
   const alerts=releaseAlertOption(L,card,()=>L.Controller.toggle('full_start'));if(alerts)event.options.push(alerts);
   const reset=historyResetOption(L,card,()=>L.Controller.toggle('full_start'));if(reset)event.options.push(reset);
  }
  if(root)Array.from(root.querySelectorAll('.buttons--container>.full-start__button:not(.hide)')).filter(button=>!button.classList.contains('view--torrent') && button!==onlineButton(root)).forEach(button=>{
   const label=button.querySelector('span'),subtitle=button.querySelector('.full-start__button-subtitle'),icon=button.querySelector('svg');
   const title=(label && (label.innerText || label.textContent) || button.getAttribute('title') || '').trim();
   if(/^lampac$/i.test(title))return;
   event.options.push({title,subtitle:button.getAttribute('data-subtitle') || subtitle && (subtitle.innerText || subtitle.textContent),template:icon?'selectbox_icon':'selectbox_item',icon:icon && icon.outerHTML,onSelect:()=>{if(L.Select.close)L.Select.close();L.Controller.toggle('full_start');button.dispatchEvent(new Event('hover:enter',{bubbles:true}));}});
  });
  return;
 }
 if(event && event.type==='start' && event.data){
  prepareSuggestions(event.data);
  installSuggestions(L,event.link);
  const card=event.data.movie,size=artworkSize(L,'detail-backdrop');
  const needed=document.body.classList.contains('pt-tv')?3840:Math.ceil((window.innerWidth || 1920)*Math.min(2,window.devicePixelRatio || 1));
  const selected=officialBanner(card,size==='original') || detailBackdrop((event.data.images || card.images || {}).backdrops || [],card.backdrop_path,needed,L.Storage?.get?.('language','ru') || 'ru');
  // Native Full requests the background immediately after this event. Choose
  // the final scene and resolution now, before it can show another backdrop.
  const background=selected && (/^https?:\/\//i.test(selected)?selected:L.TMDB.image('/t/p/'+size+selected,{preserveSize:true}));
  if(background)event.data.movie={...card,backdrop_path:background};
  prepareDetail(event.data);prepareScreenshotRow(event);return;
 }
 if(event && event.type==='build' && event.name==='cards' && event.item)styleSuggestions(L,event);
 if(event && event.type==='build' && event.name==='episodes' && event.item){styleScreenshots(L,event);return;}
 if(event && event.type==='build' && event.name==='discuss' && event.item){
  const render=event.item.render(true),node=render && (render.nodeType?render:render[0]);
  comments(L,node,event.item);
  nativeCommentsVisibility(L,event.link,event.item,node);
 }
 if(event && event.type==='build' && event.name==='persons' && event.item && event.data && (event.data.title===L.Lang.translate('title_actors') || (event.data.results || []).some(p=>Object.prototype.hasOwnProperty.call(p,'character')))){
  const render=event.item.render(true),node=render && (render.nodeType?render:render[0]);
  if(node){node.classList.add('minimal-cast-native');const heading=node.querySelector('.items-line__title');if(heading)heading.textContent=lampaViewText("Режиссёры и актёры");const container=event.body && event.body[0] && event.body[0].querySelector('.minimal-detail-columns');mountCast(container,node);}
  return;
 }

 if(!event || event.type!=='complite' || !event.data || !event.data.movie)return;
 const card=event.data.movie,body=event.body && (event.body.nodeType?event.body:event.body[0]);if(!body)return;
 cardInfo(L).remember(card,true);
 const title=body.querySelector('.full-start-new__title'),right=body.querySelector('.full-start-new__right');
 if(!title || !right || right.dataset.minimalDetail)return;
 right.dataset.minimalDetail='1';
 // Keep native description/genres as a fallback until the replacement header
 // exists; other Lampa templates must never lose their only description row.
 readableOverview(L,card,right,event.link);
 removeDescription(event.link);
 removeDetailRows(event.link,row=>Array.isArray(row) && row[0]==='episodes' && !row[1]?.minimal_gallery);
 prepareSuggestions(event.data);
 const empty=new Set(['recomend','simular'].map(key=>event.data[key]).filter(list=>Array.isArray(list?.results) && !list.results.length));
 removeDetailRows(event.link,row=>Array.isArray(row) && row[0]==='cards' && empty.has(row[1]));
 restoreDetailRows(L,event.link,event.data);
 installSuggestions(L,event.link);
 const technical=moveTechnicalDetails(L,card,right);
 const series=isSeries(card);
 const start=right.closest('.full-start-new'),left=start && start.querySelector('.full-start-new__left'),buttons=right.querySelector('.full-start-new__buttons');
 const reaction=body.querySelector('.button--reaction');if(reaction){reaction.title=lampaViewText("Оставить реакцию");reaction.setAttribute('aria-label',lampaViewText("Оставить реакцию"));}
 if(left){
  left.classList.add('minimal-detail-identity');left.appendChild(title);if(buttons)left.appendChild(buttons);
  title.classList.add('minimal-identity-title');
  readableText(L,title,title,event.link,{value:localizedTitle(card,L.Storage.get('language','ru')),title:lampaViewText('Название'),label:lampaViewText('Прочитать название полностью')});
  const syncPoster=()=>{
   const image=left.querySelector('.full-start-new__img');
   if(image && card.poster_path && document.body.classList.contains('pt-detail-poster') && !image.dataset.minimalPoster){
    image.dataset.minimalPoster='1';image.src=L.TMDB.image('/t/p/'+artworkSize(L,'poster')+card.poster_path);
   }
  };
  syncPoster();document.addEventListener('minimal:detail-layout',syncPoster);
  if(event.link && event.link.use)event.link.use({onDestroy:()=>document.removeEventListener('minimal:detail-layout',syncPoster)});
  const heading=document.createElement('h2');heading.className='minimal-detail-heading';heading.textContent=localizedTitle(card,L.Storage.get('language','ru'));title.textContent=heading.textContent;right.prepend(heading);
  readableText(L,heading,heading,event.link,{value:heading.textContent,title:lampaViewText('Название'),label:lampaViewText('Прочитать название полностью')});
  if(buttons){
   const update=()=>{const subscribed=Array.from(buttons.querySelectorAll('.button--subscribe')).some(bell=>!bell.classList.contains('hide') && !bell.classList.contains('pt-hidden') && !bell.hidden && bell.style.display!=='none');buttons.classList.remove('minimal-actions--auto');buttons.classList.toggle('minimal-actions--no-bell',!subscribed);};
   update();
   if(window.MutationObserver){const observer=new MutationObserver(records=>{if(records.some(record=>record.type==='childList' || record.target.classList.contains('button--subscribe')))update();});observer.observe(buttons,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style']});if(event.link && event.link.use)event.link.use({onDestroy:()=>observer.disconnect()});}
  }
  watchActions(L,body,card,event.link,series);
 }
 const counts=arrangeDetailHeader(L,right,left,card,event.data.episodes,calendarIcon,technical.duration,series,event.link);
 let fitPanels;
 if(start){
  start.classList.add('minimal-detail-header');
  const columns=document.createElement('section');columns.className='minimal-detail-columns';start.appendChild(columns);
  const cast=body.querySelector('.minimal-cast-native');mountCast(columns,cast);
  const facts=document.createElement('aside');facts.className='minimal-detail-facts';const heading=document.createElement('h3');heading.textContent=lampaViewText("О произведении");facts.setAttribute('aria-label',heading.textContent);facts.appendChild(heading);
  const rows=[[lampaViewText("Оригинальное название"),card.original_title || card.original_name],[lampaViewText("Тип"),isAnime(card)?(series?lampaViewText("Аниме-сериал"):lampaViewText("Аниме-фильм")):(series?lampaViewText("Сериал"):lampaViewText("Фильм"))],[lampaViewText('Сезоны и серии'),counts],[lampaViewText("Дата релиза"),releaseDate(card)],[series?lampaViewText("Длительность серии"):lampaViewText("Длительность"),technical.duration],[lampaViewText("Тип релиза"),technical.quality],[lampaViewText("Жанры"),(card.genres || []).map(g=>g.name).join(', ')]];
  rows.forEach(([name,value],index)=>{if(!value && index!==5)return;const row=document.createElement('div'),key=document.createElement('span'),text=document.createElement('span');key.textContent=name;if(value===counts){text.appendChild(counts);row.className='minimal-detail-fact-counts';}else text.textContent=value;if(index===5){row.className='minimal-detail-fact-release';row.hidden=!value;}row.appendChild(key);row.appendChild(text);facts.appendChild(row);if(index===0){row.className='minimal-original-title';text.className='minimal-title-action';readableText(L,text,text,event.link,{value,title:name,label:lampaViewText('Прочитать название полностью')});}});columns.appendChild(facts);
  fitPanels=fitDetailPanels(start,columns,event.link);
  // TV initially builds only three full-card rows. Load through the cast row,
  // then move both native rows and controller items into the displayed order.
  const link=event.link;
  if(link && link.rows && link.items){
   const castData=event.data.persons && event.data.persons.cast || [];
   const castIds=new Set(castData.map(p=>p.id));
   const index=link.rows.findIndex(row=>Array.isArray(row) && row[0]==='persons' && (row[1].results || []).some(p=>castIds.has(p.id) && Object.prototype.hasOwnProperty.call(p,'character')));
   if(index>=0){
    const previous=link.view;link.view=Math.max(previous || 3,index+1);
    link.emit('scroll',0);
    if(document.body.classList.contains('pt-tv'))link.view=previous;
    const node=body.querySelector('.minimal-cast-native');mountCast(columns,node);
    const castItem=node && link.items.find(item=>{const r=item.render(true);return (r.nodeType?r:r[0])===node;});
    if(castItem){const active=link.items[link.active];link.rows.splice(1,0,link.rows.splice(index,1)[0]);link.items.splice(1,0,link.items.splice(link.items.indexOf(castItem),1)[0]);link.active=Math.max(0,link.items.indexOf(active));}
   }
  }
 }
 const setQuality=quality=>{
  const release=releaseTypeLabel(quality);
  if(release && !technical.quality){
   const fact=start?.querySelector('.minimal-detail-fact-release');
   if(fact){fact.lastElementChild.textContent=release;fact.hidden=false;}
  }
  displayDetailQuality(right,quality);
 };
 const quality=readQuality?.(card,event.object?.card,event.object?.source,series,setQuality,()=>right.isConnected);
 if(quality)setQuality(quality);
 orderDetailSections(event.link);
 const deferred=event.data.minimal_background;
 const current=()=>right.isConnected && !event.link?.destroyed && body.contains(right);
 deferred?.summary?.then(updated=>{
  if(!current())return;
  const counts=episodeCounts(updated);
  if(counts)body.querySelector('.minimal-episode-counts')?.replaceWith(counts);
 });
 if(deferred?.frames)deferred.frames.then(rows=>{
  if(!current() || !rows.length)return;
  prepareScreenshotRow({link:event.link,data:{...event.data,minimal_gallery_frames:rows}});
  orderDetailSections(event.link);
 },()=>{});
 aniNetComments(L,event.link,card);
 // Vertical pointer scrolling does not advance Lampa's remote active-row index.
 // Build these few page rows now; their horizontal cards and images stay lazy.
 if(event.link && event.link.rows && event.link.items){
  const link=event.link;
  if(!document.body.classList.contains('pt-tv')){link.view=Math.max(link.view || 3,link.rows.length);link.emit('scroll',0);}
  else{
   // Remote navigation retains native lazy rows. A TV mouse/touch user can
   // still reach the whole page without advancing the remote active index.
   const expand=()=>{link.view=Math.max(link.view || 3,link.rows.length);link.emit('scroll',0);cleanup();};
   const pointer=event=>{if(body.contains(event.detail))expand();};
   const cleanup=()=>{document.removeEventListener('minimal:tv-pointer-scroll',pointer);body.removeEventListener('touchstart',expand,true);};
   document.addEventListener('minimal:tv-pointer-scroll',pointer);
   body.addEventListener('touchstart',expand,{capture:true,passive:true});
   if(link.use)link.use({onDestroy:cleanup});
  }
 }

 fitPanels?.();
 const movie={...card,media_type:card.media_type || (card.name?'tv':'movie')};
 const metaHead=right.querySelector('.full-start-new__head');
 function showStudio(studio){
  if(!studio || !metaHead)return;
  function linkStudio(icon){
   if(!/^\d+$/.test(String(studio.id)) || Number(studio.id)<=0 || icon.dataset.studioId)return;
   icon.dataset.studioId=String(studio.id);icon.classList.add('selector');icon.setAttribute('role','button');icon.tabIndex=0;icon.setAttribute('aria-label',lampaViewText("Проекты {0}", [studio.name]));icon.title=lampaViewText("Проекты {0}", [studio.name]);
   const open=()=>{if(!icon.isConnected)return;L.Activity.push(studio.kind==='network'?{component:'category_full',source:'tmdb',url:'discover/tv',networks:studio.id,sort_by:'popularity.desc',title:studio.name,page:1,minimal_studio:{...studio}}:{component:'company',source:'tmdb',url:movie.media_type,id:studio.id,title:studio.name,minimal_studio:{...studio}});};
   window.jQuery(icon).on('hover:enter',open).on('hover:focus',()=>{if(event.link && event.link.items && event.link.items[0])event.link.items[0].last=icon;});
   icon.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();open();});
   icon.addEventListener('keydown',event=>{if(event.key==='Enter' || event.key===' '){event.preventDefault();event.stopImmediatePropagation();open();}});
  }
  const existing=metaHead.querySelector('.minimal-detail-studio');if(existing){linkStudio(existing);return;}
  const icon=document.createElement('img');icon.className='minimal-detail-studio';icon.alt=studio.name || '';icon.title=studio.name || '';icon.decoding='async';icon.hidden=true;
  linkStudio(icon);
  icon.onload=()=>{if(icon.isConnected){icon.hidden=false;studioContrast(icon,L,studio);metaHead.classList.remove('hide');if(icon.dataset.studioId && L.Controller && L.Controller.enabled().name==='full_start')L.Controller.collectionAppend(window.jQuery(icon));}};
  icon.onerror=()=>icon.remove();metaHead.prepend(icon);if(studio.fallback){
   const label=studioName(studio);
   icon.referrerPolicy='no-referrer';icon.src=label;
   lookupStudio(studio).then(url=>{
    if(!url || !icon.isConnected)return;
    icon.onerror=()=>{icon.onerror=null;icon.src=label;};icon.src=url;
   });
  }else icon.src=L.TMDB.image('/t/p/w300'+studio.path,{preserveSize:true});
 }
 // Give the studio an explicit path from the action column. Spatial
 // navigation otherwise prefers a nearer bookmark/reaction button.
 const headerItem=event.link && event.link.items && event.link.items[0];
 const castRail=start?.querySelector('.minimal-cast-native');
 const castRow=castRail && event.link?.items?.find(item=>item.render(true)===castRail);
 const wiredHeaderControllers=new WeakSet();
 const wireHeaderController=controller=>{
  if(wiredHeaderControllers.has(controller))return;wiredHeaderControllers.add(controller);
  const rightMove=controller.right,leftMove=controller.left;
  controller.right=function(){const focused=start && start.querySelector('.focus'),studio=metaHead && metaHead.querySelector('.minimal-detail-studio.selector:not([hidden])');if(studio && focused && focused.classList.contains('button--play')){headerItem.last=studio;L.Controller.collectionFocus(window.jQuery(studio),window.jQuery(start));}else if(rightMove)rightMove.apply(this,arguments);};
  controller.left=function(){const focused=start && start.querySelector('.focus'),watch=start && start.querySelector('.button--play');if(focused && focused.classList.contains('minimal-detail-studio') && watch){headerItem.last=watch;L.Controller.collectionFocus(window.jQuery(watch),window.jQuery(start));}else if(leftMove)leftMove.apply(this,arguments);};
  if(castRow && controller.down){
   const downMove=controller.down;
   controller.down=function(){
    if(!document.body.classList.contains('pt-tv'))return downMove.apply(this,arguments);
    const previous=castRow.last;
    downMove.apply(this,arguments);
    // The cast is visually inside the header. Transfer control to the row
    // when the header's spatial navigation enters one of its people.
    if(L.Controller.enabled()?.controller!==controller || !castRail.querySelector('.full-person.focus'))return;
    castRow.last=previous || castRow.items[0]?.render(true);
    event.link.active=event.link.items.indexOf(castRow);
    castRow.toggle();
   };
  }
 };
 if(headerItem && headerItem.use){headerItem.use({onController:wireHeaderController});const enabled=L.Controller.enabled && L.Controller.enabled();if(enabled && enabled.controller && enabled.controller.link===headerItem)wireHeaderController(enabled.controller);}
 const directStudio=pickStudio(card,movie.media_type);showStudio(directStudio);
 function showLogo(path,studio,language){
  showStudio(studio);
  if(!path || !title.parentNode)return;
  const image=document.createElement('img');image.className='minimal-detail-logo';image.alt=card.title || card.name || '';image.decoding='async';image.fetchPriority='high';
  image.onload=()=>{if(title.isConnected){const translated=language!==String(L.Storage.get('language','ru') || 'ru').slice(0,2);title.classList.toggle('pt-hidden',!!(left || !translated) && document.body.classList.contains('lampa_view'));title.classList.toggle('minimal-detail-translation',translated && !left);image.classList.toggle('minimal-detail-logo--translated',translated && !left);image.classList.add('loaded');}};
  image.onerror=()=>{image.remove();title.classList.remove('minimal-detail-translation');title.classList.toggle('pt-hidden',!!left && ruAnime);};
  if(window.LampaView && card.id)window.LampaView.detailLogo={id:Number(card.id),kind:movie.media_type || (card.name?'tv':'movie'),language:String(L.Storage.get('language','ru') || 'ru').slice(0,2),path};
  image.addEventListener('load',()=>{
   const selected=window.LampaView?.detailLogo;
   if(selected && selected.id===Number(card.id) && selected.path===path && image.isConnected)selected.url=image.currentSrc || image.src;
  });
  title.before(image);image.src=L.TMDB.image('/t/p/'+(/\.svg$/i.test(path)?'original':logoSize())+path,{preserveSize:true});
 }
 const supplied=chooseLogo((event.data.images || card.images || {}).logos,L.Storage.get('language','ru'));
 const ruAnime=localizedAnimeTitle(card,String(L.Storage.get('language','ru')).slice(0,2));
 if(left && ruAnime)title.classList.add('pt-hidden');
 if(supplied && (!ruAnime || /^ru(?:[-_]|$)/i.test(supplied.iso_639_1 || ''))){showLogo(supplied.file_path,null,supplied.iso_639_1);if(metaHead && !directStudio)loadLogo(movie,(path,studio)=>showStudio(studio));}else loadLogo(movie,(path,studio,lang)=>showLogo(path || supplied?.file_path,studio,path?lang:supplied?.iso_639_1));
 let background=body.querySelector('.full-start__background');
 // The native mobile template omits the backdrop entirely, even when enabled.
 if(!background && start && card.backdrop_path){
  background=document.createElement('img');background.className='full-start__background';background.alt='';background.decoding='async';
  background.onload=()=>background.classList.add('loaded');start.prepend(background);
 }
 if(background && start){
  start.classList.add('minimal-detail-backdrop');
  const saveBanner=()=>{
   if(background.isConnected && background.naturalWidth && card.id && window.LampaView){
    window.LampaView.detailBanner={id:Number(card.id),kind:movie.media_type || (card.name?'tv':'movie'),url:background.currentSrc || background.src};
   }
  };
  background.addEventListener('load',saveBanner);
  saveBanner();
  let shade=body.querySelector('.minimal-detail-shade');
  if(!shade){shade=document.createElement('div');shade.className='minimal-detail-shade';shade.setAttribute('aria-hidden','true');background.after(shade);}
  // Keep the restored full-screen artwork even when the gallery uses part of
  // the opening view outside the header.
  const rendered=event.link?.scroll?.render(true);
  const viewport=rendered?.nodeType?rendered:rendered?.[0];
  const fit=()=>{
   if(!start.isConnected)return;
   if(document.body.classList.contains('pt-tv') && viewport?.clientHeight){
    const content=viewport.querySelector('.scroll__content');
    const padding=content?parseFloat(getComputedStyle(content).paddingTop)||0:0;
    const stage=Math.max(0,viewport.clientHeight-padding)+'px';
    if(start.style.getPropertyValue('--pt-detail-stage-height')!==stage)start.style.setProperty('--pt-detail-stage-height',stage);
   }
   const rect=background.getBoundingClientRect(),scale=rect.height/(background.offsetHeight || rect.height) || 1;
   const minimum=getComputedStyle(start).getPropertyValue('--pt-detail-art-floor').trim();
   const measured=(start.getBoundingClientRect().bottom-rect.top)/scale;
   const height=minimum && document.body.classList.contains('pt-desktop')?minimum:minimum?'max('+measured+'px, '+minimum+')':measured+'px';
   if(measured>0){if(background.style.getPropertyValue('--pt-detail-backdrop-height')!==height)background.style.setProperty('--pt-detail-backdrop-height',height);if(shade.style.height!==height)shade.style.height=height;}
  };
  fit();
  let fitFrame=0;const scheduleFit=()=>{if(!fitFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=0;fit();});};
  const resize=window.ResizeObserver?new ResizeObserver(scheduleFit):null;
  if(resize){resize.observe(start);if(viewport)resize.observe(viewport);}
  if(event.link && event.link.use)event.link.use({onDestroy:()=>{if(resize)resize.disconnect();if(fitFrame)cancelAnimationFrame(fitFrame);}});
 }
 if(background && card.backdrop_path){
  if(/^https?:\/\//i.test(card.backdrop_path)){
   if(!background.getAttribute('src'))background.src=card.backdrop_path;
   background._minimalArtwork=()=>{
    const url=officialBanner(card,artworkSize(L,'detail-backdrop')==='original');
    if(!url)return false;
    if(background.src!==url)background.src=url;
    return true;
   };
   return;
  }
  const variants=(event.data.images || card.images || {}).backdrops || [],needed=document.body.classList.contains('pt-tv')?3840:Math.ceil((window.innerWidth || 1920)*Math.min(2,window.devicePixelRatio || 1));
  const backdrop=detailBackdrop(variants,card.backdrop_path,needed,L.Storage.get('language','ru'));
  const size=artworkSize(L,'detail-backdrop');
  const url=L.TMDB.image('/t/p/'+size+backdrop,{preserveSize:true});
  const variant='/t/p/'+size+backdrop;
  if(background.src!==url && !background.src.includes(variant)){
   const preload=new Image();
   preload.onload=()=>{if(background.isConnected && artworkSize(L,'detail-backdrop')===size){background.src=preload.src;background.classList.add('loaded');}};
   preload.src=url;
  }
 }
}
