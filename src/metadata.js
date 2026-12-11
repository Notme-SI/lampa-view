import {animeRecords} from './anime-index.js';
import {integer} from './identity.cjs';
import {watchKind} from './watch-kind.cjs';
export function localizedTitle(card,language='ru'){
 const existing=card.name || card.title || card.original_name || card.original_title || '';
 if(String(language).slice(0,2)!=='ru' || /[а-яё]/i.test(existing))return existing;
 const translations=card.translations && card.translations.translations || [];
 const translated=translations.find(t=>t.iso_639_1==='ru' && t.data && (t.data.name || t.data.title));
 if(translated)return translated.data.name || translated.data.title;
 const aliases=card.alternative_titles && (card.alternative_titles.results || card.alternative_titles.titles) || [];
 const valid=aliases.filter(t=>t.iso_3166_1==='RU' && typeof t.title==='string' && /[а-яё]/i.test(t.title) && !/season|сезон|part|часть/i.test(t.type || ''));
 const selected=valid.find(t=>!t.type) || valid[0];return selected?selected.title:existing;
}
export function isAnime(card){
 if(watchKind(card)==='tv' && Number(card.tmdb_id || (['tmdb','cub','trakt'].includes(card.source)?card.id:0))===888)return false;
 if(card.minimal_anime || card.source==='minimal_shiki' || card.shikimori_id || card.mal_id)return true;
 if(animeRecords(card).some(record=>['tv','ona'].includes(record.kind) && record.tv || record.kind==='movie' && (record.movies || []).length))return true;
 const animation=[...(card.genre_ids || []),...(card.genres || [])].some(g=>Number(g.id || g)===16);
 const keywords=card.keywords && (card.keywords.results || card.keywords.keywords) || [];
 return animation && (['ja','zh'].includes(card.original_language) || (card.origin_country || []).includes('JP') || keywords.some(k=>k.id===210024 || k.name==='anime'));
}

export function playbackContentType(card, video){
 const ids=card.external_ids || {};
 if(isAnime(card) || [ids.mal_id,ids.shikimori_id,video.mal_id,video.shikimori_id].some(value=>integer(value)))return 'anime';
 if(card.media_type==='movie')return 'movie';
 if(card.media_type==='tv')return 'series';
 const date=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
 const episode=video.episode;
 const season=video.season ?? video.season_number ?? episode?.season_number;
 const number=episode?.episode_number ?? video.episode_number ?? episode;
 const hasEpisode=integer(season,0,999)!==undefined && integer(number,1,9999)!==undefined;
 const series=!!(date(card.first_air_date) || integer(card.number_of_seasons) || integer(card.number_of_episodes) || hasEpisode);
 const movie=date(card.release_date);
 if(series!==movie)return series?'series':'movie';
}
