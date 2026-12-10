import {text as lampaViewText} from './i18n.js';
import {artworkSize} from './artwork.js';
import flag from './storage-flag.js';
import {bannerFields,paintBannerFields,paintWatchCorners} from './watch-banner.js';
import {watchKind} from './watch-kind.cjs';
import cardInfo,{mergeCountryCodes} from './card-info.js';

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
 function refresh(progressOnly=false){
  const active=L.Activity && L.Activity.active();
  if(!active || active.component!=='torrents' || !active.activity)return;
  const rendered=active.activity.render(),body=rendered && (rendered.nodeType?rendered:rendered[0]);
  const root=body && (body.matches('.explorer')?body:body.querySelector('.explorer'));
  const card=active.movie,left=root && root.querySelector('.explorer__left');
  if(!card || !left)return;
  const files=root.querySelector(':scope > .explorer__files');
  const head=root.querySelector('.explorer__files-head');
  const enabled=flag(L,'lampa_view_enabled'),mobile=document.body.classList.contains('pt-mobile');
  const toolbar=!!(enabled && mobile && head && files && !document.body.classList.contains('pt-tv'));
  root.classList.toggle('pt-torrent-banner-toolbar',toolbar);
  if(toolbar && head.parentNode!==root)root.prepend(head);
  if(!toolbar && head?.parentNode===root)files?.prepend(head);
  if(!enabled){root.classList.remove('minimal-torrent-view','minimal-torrent-view--classic');if(sized.has(root)){root.classList.remove('layer--wheight');root.style.removeProperty('height');sized.delete(root);}left.querySelectorAll('.minimal-torrent-banner').forEach(node=>node.remove());installed.delete(root);return;}
  root.classList.add('minimal-torrent-view');
  root.classList.remove('minimal-torrent-view--classic');
  // Use Lampa's viewport calculation, including its header and mobile navigation.
  if(!root.classList.contains('layer--wheight')){root.classList.add('layer--wheight');sized.add(root);}
  if(!progressOnly && L.Layer && L.Layer.update)L.Layer.update(root);
  const paths=mobile?[card.poster_path,card.backdrop_path]:[card.backdrop_path,card.poster_path];
  const serial=watchKind(card)==='tv',online=window.LampaView?.online;
  const last=serial?online?.lastWatched?.(card):online?.reader?.(card)(0,0);
  const requestedSeason=active.season ?? active.season_number;
  const season=serial?Number(requestedSeason ?? last?.season ?? 1):null;
  const percent=last && (!serial || last.season===season)?Math.max(0,Math.min(100,Number(last.percent)||0)):0;
  const key=[card.source,card.id,mobile,season,...paths,artworkSize(L,mobile?'poster':'backdrop')].join(':');
  const previous=installed.get(root);
  if(previous?.key===key){paintProgress(previous.progress,percent);return;}
  left.querySelectorAll('.minimal-torrent-banner').forEach(node=>node.remove());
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
  const meta=document.createElement('div');meta.className='minimal-torrent-banner__meta';
  const paintMeta=()=>paintBannerFields(meta,bannerFields(card,{
   countries:bannerCountries(card,L.Storage.get('language','ru'),L)
  }));
  paintMeta();
  const text=document.createElement('div');text.className='pt-torrent-banner-copy';
  const title=document.createElement('div');title.className='minimal-torrent-banner__title';title.textContent=card.title || card.name || card.original_title || card.original_name || '';text.appendChild(title);
  text.appendChild(meta);
  paintWatchCorners(text,card,Number.isFinite(season)?season:null);
  banner.appendChild(text);
  const progress=document.createElement('div');progress.className='pt-torrent-banner-progress';
  progress.appendChild(document.createElement('div'));
  paintProgress(progress,percent);banner.appendChild(progress);
  installed.set(root,{key,progress});
  left.prepend(banner);
  if(loadLogo)loadLogo(card,path=>{
   if(!banner.isConnected || left.querySelector('.minimal-torrent-banner')!==banner)return;
   paintMeta();
   if(!path)return;
   const logo=document.createElement('img');logo.alt=title.textContent;logo.className='minimal-torrent-banner__logo';
   logo.onload=()=>{if(banner.isConnected){title.textContent='';title.appendChild(logo);}};
   logo.src=L.Api.img(path,'w500');
  });
 }
 function paintProgress(progress,percent){
  progress.hidden=!percent;
  progress.firstElementChild.style.width=percent+'%';
  progress.setAttribute('aria-label',lampaViewText('Видео')+': '+percent+'%');
 }
 L.Listener.follow('activity',event=>{if(event.type==='start'){refresh();setTimeout(refresh,0);}});
 document.addEventListener('minimal:artwork-quality',()=>refresh());
 L.Listener.follow('resize_end',()=>refresh());
 for(const event of ['read','update'])L.Timeline?.listener?.follow(event,()=>setTimeout(()=>refresh(true),0));
 return refresh;
}
