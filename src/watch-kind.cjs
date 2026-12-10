'use strict';

function watchKind(card = {}) {
 for(const value of [card.media_type,card.type]){
  const type=String(value || '').toLowerCase();
  if(type==='movie' || type==='tv')return type;
 }
 if(card.first_air_date || card.last_air_date || card.number_of_seasons || card.number_of_episodes || card.seasons?.length)return 'tv';
 if(card.release_date)return 'movie';
 return card.name || card.original_name?'tv':'movie';
}

module.exports = {watchKind};
