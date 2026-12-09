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

export function bannerType(card){
 const serial=card.media_type!=='movie' && !!(card.name || card.first_air_date || card.media_type==='tv');
 if(isAnime(card))return t('Аниме');
 const animated=[...(card.genre_ids || []),...(card.genres || [])].some(genre=>Number(genre?.id || genre)===16);
 return t(animated?(serial?'Мультсериал':'Мультфильм'):(serial?'Сериал':'Фильм'));
}
