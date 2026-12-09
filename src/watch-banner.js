import {text as t} from './i18n.js';
import {isAnime} from './metadata.js';

export function bannerRating(card){
 const cub=Number(card.cub_hundred_rating),score=Number(card.vote_average);
 const source=cub>0?'CUB':card.minimal_rating_source ||
  (card.source==='minimal_shiki'?'Shikimori':card.minimal_trakt || card.source==='trakt'?'Trakt':
   ['tmdb','cub','minimal_search','minimal_continue'].includes(card.source)?'TMDB':'');
 const value=cub>0?cub:score;
 if(!source || !(value>0 && value<=10))return null;
 return {value:value.toFixed(1),source};
}

function seriesCard(card){return card.media_type!=='movie' && !!(card.name || card.first_air_date || card.media_type==='tv');}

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

export function paintBannerFields(target,fields){
 const fragment=document.createDocumentFragment(),visible=new Set();
 for(const field of fields){
  const element=field?.nodeType===1?field:null;
  const text=String((element?element.textContent:field?.text ?? field) || '').trim();
  if(!text || /^[·|,\s]+$/.test(text) || visible.has(text))continue;
  if(visible.size)fragment.append(' · ');
  visible.add(text);
  if(element)fragment.appendChild(element);
  else if(field?.kind){
   const badge=document.createElement('span');
   badge.className='pt-watch-value pt-watch-value--'+field.kind;
   badge.textContent=text;fragment.appendChild(badge);
  }else fragment.append(text);
 }
 target.replaceChildren(fragment);
}

export function paintWatchCorners(container,card){
 container.querySelector(':scope > .pt-watch-corners')?.remove();
 const rating=bannerRating(card),duration=bannerDuration(card);
 if(!rating && !duration)return;
 const corners=document.createElement('div');corners.className='pt-watch-corners';
 if(duration){
  const time=document.createElement('span');time.className='pt-watch-value pt-watch-value--duration';time.textContent=duration;corners.appendChild(time);
 }
 if(rating){
  const score=document.createElement('span');score.className='card__vote';score.dataset.ratingSource=rating.source;
  score.setAttribute('aria-label',rating.value+' '+rating.source);score.textContent=rating.value;corners.appendChild(score);
 }
 container.appendChild(corners);
}

export function bannerFields(card,{season,detail,quality,countries,viewing=false}={}){
 const rating=!viewing && bannerRating(card);
 return [bannerType(card),season,detail,quality,rating?rating.value+' '+rating.source:'',
  bannerYear(card),countries,viewing?null:{kind:'duration',text:bannerDuration(card)}];
}
