import {text as lampaViewText} from './i18n.js';
import {artworkSize} from './artwork.js';
import flag from './storage-flag.js';
import {bannerFields,paintBannerFields,paintWatchCorners} from './watch-banner.js';
import cardInfo,{mergeCountryCodes} from './card-info.js';
import {watchSummary} from './watch-actions.js';
import {latestEpisode} from './watch-history.js';
import {watchKind} from './watch-kind.cjs';
import {WATCHED_PERCENT} from './watch-threshold.js';
import {watchClock} from './series-status.js';

function torrentProgress(card,display){
 const {online,watchHistory}=window.LampaView || {};
 const entry=watchHistory?.entry(card);
 const series=watchKind(card)==='tv',read=online?.reader?.(card);
 const progress=series?latestEpisode(card,online,entry):read?.(0,0);
 const summary=watchSummary(window.Lampa,card,online,entry);
 const fraction=row=>row?.time>0 && row.duration>0?Math.min(1,row.time/row.duration):(row?.playbackPercent ?? row?.percent ?? 0)/100;
 const caption=display.firstElementChild,parts=[];
 const pill=label=>{
  const node=document.createElement('span');node.className='pt-collection-pill';node.textContent=label;parts.push(node);return node;
 };
 let amount=0;
 const season=series && Number(progress?.season);
 const full=Number((card.seasons || []).find(row=>Number(row.season_number)===season)?.episode_count);
 if(read && season>0 && Number.isInteger(full) && full>0 && full<=500){
  let total=0,seen=0;
  for(let episode=1;episode<=full;episode++){
   const row=read(season,episode);
   if(row.percent>=WATCHED_PERCENT){seen++;total++;}
   else total+=fraction(row);
  }
  pill(lampaViewText('Сезон {0}',[season])+' · '+seen+'/'+full);
  amount=total/full;
 }else if(!series){
  const elapsed=Number(progress?.time),duration=Number(progress?.duration);
  const measured=elapsed>0 && duration>0;
  const percent=measured?fraction(progress)*100:Number(progress?.playbackPercent ?? (progress?.manual?0:progress?.percent))||0;
  const viewed=summary.complete==='movie';
  amount=percent>0?percent/100:viewed?1:0;
  if(viewed || percent>0){
   const badge=pill(percent>0?new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(percent)+'%':'');
   badge.classList.add('pt-watch-percent');
   if(viewed){
    const eye=document.createElementNS('http://www.w3.org/2000/svg','svg');
    eye.setAttribute('viewBox','0 0 24 24');eye.setAttribute('fill','none');eye.setAttribute('stroke','currentColor');
    eye.setAttribute('stroke-width','2');eye.setAttribute('role','img');eye.setAttribute('aria-label',lampaViewText('Просмотрено'));
    const outline=document.createElementNS(eye.namespaceURI,'path'),pupil=document.createElementNS(eye.namespaceURI,'circle');
    outline.setAttribute('d','M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z');
    pupil.setAttribute('cx','12');pupil.setAttribute('cy','12');pupil.setAttribute('r','2.6');
    eye.append(outline,pupil);badge.prepend(eye);
   }
  }
  if(elapsed>0)pill(measured?watchClock(Math.min(elapsed,duration))+' / '+watchClock(duration):watchClock(elapsed));
 }
 display.hidden=!parts.length;
 caption.replaceChildren(...parts);
 display.lastElementChild.firstElementChild.style.width=Math.max(0,Math.min(1,amount))*100+'%';
}

export function bannerCountries(card,language='ru',L){
 const enriched=L?cardInfo(L).read(card):card;
 const countries=mergeCountryCodes(enriched.production_countries,enriched.origin_country);
 let regions;try{if(typeof Intl.DisplayNames==='function')regions=new Intl.DisplayNames([language],{type:'region'});}catch(error){}
 return [...new Set(countries.map(country=>{
  const name=country && typeof country==='object'?country.name || '':'',code=String(typeof country==='string'?country:country && country.iso_3166_1 || '').toUpperCase();
  if(!/^[A-Z]{2}$/.test(code))return name || country;
  // The full card uses this same native country dictionary (US -> «США»).
  if(L && L.TMDB && typeof L.TMDB.parseCountries==='function'){
   try{const values=L.TMDB.parseCountries({production_countries:[{iso_3166_1:code,name:name || code}]});if(values && values[0])return values[0];}catch(error){}
  }
  if(L && L.Lang && L.Lang.translate){const key='country_'+code.toLowerCase(),value=L.Lang.translate(key);if(value && value!==key)return value;}
  const short=String(language).slice(0,2)==='ru'?({JP:lampaViewText("Япония"),US:lampaViewText("США"),GB:lampaViewText("Великобритания"),RU:lampaViewText("Россия"),KR:lampaViewText("Южная Корея"),CN:lampaViewText("Китай"),FR:lampaViewText("Франция"),CA:lampaViewText("Канада"),DE:lampaViewText("Германия")})[code]:'';
  return short || (regions && regions.of(code)) || name || code;
 }).filter(Boolean))].join(', ');
}

// Keep the native filters, release rows and playback handlers intact.
export default function torrentBanner(L,loadLogo){
 const installed=new WeakMap();
 const sized=new WeakSet();
 const offsets=new WeakMap();
 let observed,observer,observedRoot;
 function place(banner,files,left,stacked){
  const body=files?.querySelector(':scope > .explorer__files-body');
  const rail=body?.querySelector(':scope > .scroll');
  const scrollContent=rail?.querySelector(':scope > .scroll__content') || rail;
  const head=files?.querySelector('.explorer__files-head');
  // Empty/error views can be siblings of the native Scroll, even when it exists.
  const directState=body && Array.from(body.children).some(node=>node!==rail && node!==banner && node!==head);
  const inline=stacked && scrollContent && !directState;
  const owner=stacked?(inline?scrollContent:body):left;
  if(!owner)return;
  if(rail && stacked && !offsets.has(rail))offsets.set(rail,rail.mheight);
  if(rail && stacked)rail.mheight=null;
  else if(rail && offsets.has(rail)){rail.mheight=offsets.get(rail);offsets.delete(rail);L.Layer?.update?.(rail);}
  body?.classList.toggle('pt-torrent-direct-state',!!(stacked && directState));
  if(banner.parentNode!==owner || owner.firstElementChild!==banner)owner.prepend(banner);
  if(head && stacked && banner.nextElementSibling!==head)banner.after(head);
  if(head && !stacked && head.parentNode!==files)files.prepend(head);
 }
 function watch(files,root){
  if(observed===files && observedRoot===root)return;
  observer?.disconnect();
  observed=files;observedRoot=root;
  if(!files)return;
  observer=new MutationObserver(()=>{
   const current=installed.get(root);
   if(current)place(current.banner,files,null,true);
  });
  observer.observe(files,{childList:true,subtree:true});
 }
 function refresh(){
  const active=L.Activity && L.Activity.active();
  if(!active || active.component!=='torrents' || !active.activity){watch(null);return;}
  const rendered=active.activity.render(),body=rendered && (rendered.nodeType?rendered:rendered[0]);
  const root=body && (body.matches('.explorer')?body:body.querySelector('.explorer'));
  const card=active.movie,left=root && root.querySelector('.explorer__left');
  if(!card || !left)return;
  const files=root.querySelector(':scope > .explorer__files');
  const fileBody=files?.querySelector(':scope > .explorer__files-body');
  const enabled=flag(L,'lampa_view_enabled'),mobile=document.body.classList.contains('pt-mobile');
  const stacked=!!(enabled && mobile && fileBody && !document.body.classList.contains('pt-tv'));
  root.classList.toggle('pt-torrent-inline-banner',stacked);
  if(!enabled){watch(null);root.classList.remove('minimal-torrent-view','minimal-torrent-view--classic');if(sized.has(root)){root.classList.remove('layer--wheight');root.style.removeProperty('height');sized.delete(root);}const current=installed.get(root);if(current){place(current.banner,files,left,false);current.banner.remove();}installed.delete(root);return;}
  root.classList.add('minimal-torrent-view');
  root.classList.remove('minimal-torrent-view--classic');
  // Use Lampa's viewport calculation, including its header and mobile navigation.
  if(!root.classList.contains('layer--wheight')){root.classList.add('layer--wheight');sized.add(root);}
  if(L.Layer && L.Layer.update)L.Layer.update(root);
  watch(stacked?files:null,root);
  const paths=[card.backdrop_path,card.poster_path];
  const key=[card.source,card.id,...paths,artworkSize(L,'backdrop'),artworkSize(L,'poster')].join(':');
  const previous=installed.get(root);
  if(previous?.key===key){place(previous.banner,files,left,stacked);previous.paintProgress();return;}
  previous?.banner.remove();
  const banner=document.createElement('div');banner.className='minimal-torrent-banner';
  const image=document.createElement('img');image.className='minimal-torrent-banner__image';image.alt='';
  function showImage(path){
   image.src=/^(https?:|data:image\/)/i.test(path)?path:L.Api.img(path,artworkSize(L,path===card.poster_path?'poster':'backdrop'));
  }
  const path=paths[0] || paths[1];
  if(path){
   image.onerror=()=>{
    image.onerror=()=>image.remove();
    if(paths[0] && paths[1] && paths[1]!==path)showImage(paths[1]);else image.remove();
   };
   showImage(path);banner.appendChild(image);
  }
  const shade=document.createElement('div');shade.className='minimal-torrent-banner__shade';banner.appendChild(shade);
  const top=document.createElement('div');top.className='pt-watch-banner-top';
  const meta=document.createElement('div');meta.className='card__vote minimal-torrent-banner__meta pt-collection-pill';
  top.appendChild(meta);banner.appendChild(top);
  const paintMeta=()=>paintBannerFields(meta,bannerFields(card,{
   countries:bannerCountries(card,L.Storage.get('language','ru'),L)
  }));
  paintMeta();
  const text=document.createElement('div');text.className='pt-torrent-banner-copy';
  const title=document.createElement('div');title.className='minimal-torrent-banner__title';title.textContent=card.title || card.name || card.original_title || card.original_name || '';text.appendChild(title);
  paintWatchCorners(text,card);
  text.querySelectorAll('.pt-watch-corners > .card__vote').forEach(badge=>badge.classList.add('pt-collection-pill'));
  banner.appendChild(text);
  const progress=document.createElement('div');progress.className='pt-torrent-watch-history';progress.hidden=true;
  const caption=document.createElement('div');caption.className='pt-torrent-watch-history__caption';
  const track=document.createElement('div'),fill=document.createElement('i');
  track.className='pt-torrent-watch-history__track';track.setAttribute('aria-hidden','true');track.appendChild(fill);
  progress.appendChild(caption);progress.appendChild(track);banner.appendChild(progress);
  const paintProgress=()=>torrentProgress(card,progress);
  paintProgress();
  installed.set(root,{key,banner,paintProgress});
  place(banner,files,left,stacked);
  if(loadLogo)loadLogo(card,path=>{
   if(installed.get(root)?.banner!==banner)return;
   paintMeta();
   if(!path)return;
   const logo=document.createElement('img');logo.alt=title.textContent;logo.className='minimal-torrent-banner__logo';
   logo.onload=()=>{if(installed.get(root)?.banner===banner){title.textContent='';title.appendChild(logo);}};
   logo.src=L.Api.img(path,'w500');
  });
 }
 L.Listener.follow('activity',event=>{if(event.type==='start'){refresh();setTimeout(refresh,0);}});
 document.addEventListener('minimal:artwork-quality',()=>refresh());
 L.Listener.follow('resize_end',()=>refresh());
 L.Timeline?.listener?.follow?.('read',refresh);
 L.Timeline?.listener?.follow?.('update',refresh);
 window.LampaView?.watchHistory?.subscribe(refresh);
 return refresh;
}
