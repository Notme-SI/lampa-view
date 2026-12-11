import {locale,text as t} from './i18n.js';
import {isAnime} from './metadata.js';
import {watchKind} from './watch-kind.cjs';
import {watchClock} from './series-status.js';

export function bannerRating(card){
 const cub=Number(card.cub_hundred_rating),score=Number(card.vote_average);
 const source=cub>0?'CUB':card.minimal_rating_source ||
  (card.source==='minimal_shiki'?'Shikimori':card.minimal_trakt || card.source==='trakt'?'Trakt':
   ['tmdb','cub','minimal_search','minimal_continue'].includes(card.source)?'TMDB':'');
 const value=cub>0?cub:score;
 if(!source || !(value>0 && value<=10))return null;
 return {value:value.toFixed(1),source};
}

function seriesCard(card){return watchKind(card)==='tv';}

export function bannerType(card){
 const serial=seriesCard(card);
 if(serial && /^(?:mini[ -]?series|limited series|мини[ -]?сериал)$/i.test(String(card.type || '').trim()))return t('Мини-сериал');
 if(isAnime(card))return t('Аниме');
 const animated=[...(card.genre_ids || []),...(card.genres || [])].some(genre=>Number(genre?.id || genre)===16);
 return t(animated?(serial?'Мультсериал':'Мультфильм'):(serial?'Сериал':'Фильм'));
}

export function bannerYear(card){
 const year=String(card.release_date || card.first_air_date || '').slice(0,4);
 return /^\d{4}$/.test(year) && Number(year)>0?year:'';
}

export function bannerDuration(card){
 const minutes=Math.floor(Number(card.runtime));
 if(seriesCard(card) || !Number.isFinite(minutes) || minutes<=0)return '';
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}

export function movieBannerReadout(card,{time,duration,percent,viewed}){
 const elapsed=Math.max(0,Number(time)||0);
 const total=Math.max(0,Number(duration)||Number(card.runtime)*60||0);
 const recorded=Math.max(0,Number(percent)||0);
 const amount=Math.min(100,recorded>=100 || viewed && !elapsed && !recorded?100:
  elapsed && total?elapsed*100/total:recorded);
 const position=amount===100 && total?total:total?Math.min(elapsed,total):elapsed;
 const clock=position>0?watchClock(position)+(total?' / '+watchClock(total):''):'';
 const formatter=new Intl.NumberFormat(locale(),{maximumFractionDigits:2});
 const label=amount>0?(amount<.01?'<'+formatter.format(.01):formatter.format(amount<100?Math.min(99.99,amount):amount))+'%':'';
 return {amount,clock,label};
}

export function moviePercentBadge(label){
 const badge=document.createElement('span');
 badge.className='pt-watch-percent pt-collection-pill';
 badge.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></svg>';
 badge.appendChild(document.createTextNode(label));
 return badge;
}

export function paintBannerFields(target,fields,pills=false){
 const fragment=document.createDocumentFragment(),visible=new Set();
 for(const field of fields){
  const element=field?.nodeType===1?field:null;
  const text=String((element?element.textContent:field?.text ?? field) || '').trim();
  if(!text || /^[·|,\s]+$/.test(text) || visible.has(text))continue;
  if(visible.size && !pills)fragment.append(' · ');
  visible.add(text);
  if(element)fragment.appendChild(element);
  else if(field?.kind || pills){
   const badge=document.createElement('span');
   badge.className=pills?'pt-collection-pill':'pt-watch-value pt-watch-value--'+field.kind;
   badge.textContent=text;fragment.appendChild(badge);
  }else fragment.append(text);
 }
 target.replaceChildren(fragment);
}

export function paintWatchCorners(container,card,season,time){
 container.querySelector(':scope > .pt-watch-corners')?.remove();
 const rating=bannerRating(card),duration=time || bannerDuration(card);
 if(!rating && !duration && season==null)return;
 const corners=document.createElement('div');corners.className='pt-watch-corners';
 if(duration || season!=null){
  const badge=document.createElement('span');
  badge.className='card__vote '+(duration?'pt-watch-duration':'pt-watch-season nova-hero__season-label');
  badge.textContent=duration || (typeof season==='string'?season:t('Сезон {0}',[season]));corners.appendChild(badge);
 }
 if(rating){
  const score=document.createElement('span');score.className='card__vote';score.dataset.ratingSource=rating.source;
  score.setAttribute('aria-label',rating.value+' '+rating.source);score.textContent=rating.value;corners.appendChild(score);
 }
 container.appendChild(corners);
}

export function bannerFields(card,{season,detail,quality,countries}={}){
 return [season,detail,quality,countries,bannerYear(card)];
}
