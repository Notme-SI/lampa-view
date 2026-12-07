// Friday's episode pages: https://stavka.friday.ru/videos/s3/e1 through /e8.
// The first episode's villa arrival and bets are documented by Kursiv on 16 Oct.
const stavkaSeasonThree = [
 ['2026-10-16','j7u6mx9zs0','Пары заселяются на виллу, а после знакомства делают первые ставки на испытания партнёров.'],
 ['2026-10-23','9s4b1zgo7f','Владимир и Александра Селивановы присоединяются к игре. Мужчинам понадобятся логика и выносливость, а женщинам — самообладание.'],
 ['2026-10-30','pyx0t74bzq','К участникам присоединяются Виктория Дайнеко и Беркели Овезов. Испытания проверят дальновидность одних и ловкость других.'],
 ['2026-11-06','xbylmv3dv6','На виллу приезжают Рузиль и Азиза Минекаевы. Участники пробуют действовать быстро в тесном пространстве и удерживать равновесие.'],
 ['2026-11-13','51ytz66tym','В игру вступают Кирилл и Ольга Кошарины. Женщины проходят испытание на выдержку, а мужчинам предстоит собирать слова, работая с нагрузкой.'],
 ['2026-11-20','y2iyit79ex','Ольга Кузьмина и Евгений Апанасевич вступают в игру. Участники соревнуются в силе и скорости и проходят подводное испытание.'],
 ['2026-11-27','g8fuwk7q97','Антон и Анастасия Авдуевские пополняют состав. Одним участникам пригодится хорошая память, другим предстоит испытание на высоте.'],
 ['2026-12-04','0uvy8ht65w','В шоу приходят Антон и Татьяна Жижины. Выпуск проверяет готовность участников пробовать непривычную еду и сохранять равновесие.'],
];

const apple = image => 'https://is1-ssl.mzstatic.com/image/thumb/'+image+'/1200x675.jpg';
// PREMIER for episode 1, Apple TV for 2–6 and 8–9, IVI VideoObject for 7 and 10.
const jungleSeasonThree = [
 ['2026-10-04','https://uma-static.rtbcdn.ru/cwebp/pic/video/86/be/86be8a6310f4bad09364a65f3ce987f8.jpg?size=692&quality=85'],
 ['2026-10-11',apple('PjioiIA_AR3I3AI2r2kQJg')],
 ['2026-10-18',apple('p42MWcd4nwuS-He3cA_ZcQ')],
 ['2026-10-25',apple('XqR66gyXX2-uMQjleIQ9IQ')],
 ['2026-11-01',apple('_NwbZ4Er28_v52s0SisQjA')],
 ['2026-11-08',apple('hz_PgOmqVYHZDeEeaYTybQ')],
 ['2026-11-15','https://thumbs.dfs.ivi.ru/storage0/contents/a/a/b5e99924874ffd9314cad12559e6b2.jpg'], // IVI 684299
 ['2026-11-22',apple('LdGiA27-8GP3UMGkhH2Zqg')],
 ['2026-11-29',apple('4p_hOeQvBgoB-p3P03LEsw')],
 ['2026-12-06','https://thumbs.dfs.ivi.ru/storage0/contents/3/8/1c0fc6cdd04646875001af6841a306.jpg'], // IVI 684302
];
const seasons = {
 273552:{3:jungleSeasonThree},
 299981:{3:stavkaSeasonThree.map(([date,image,overview])=>[date,'https://cdn.friday.ru/Show/SourceBigPreview/'+image+'.jpeg',overview])},
};
// TheTVDB counts earlier editions of «Звёзды в Африке» in the same show.
const alternateSeasons = {273552:{8:3}};
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const unscriptedGenres = new Set([10763, 10764, 10767]);

function showId(card) {
 if (!card || card.anime || card.media_type === 'movie') return 0;
 if (card.tmdb_id) return Number(card.tmdb_id);
 const id = Number(card.id);
 // Keep the existing banner identity on CUB cards for this title.
 return card.source === 'tmdb' || (card.source === 'cub' && id === 273552) ? id : 0;
}

export function officialEpisodePreview(card, season, episode) {
 return seasons[showId(card)]?.[Number(season)]?.[Number(episode) - 1]?.[1] || '';
}

export function russianShowPresentation(card, season, book, available, language) {
 const today = new Date().toISOString().slice(0, 10);
 const actual = [...new Set(available)].filter(number => {
  const date = book[number]?.air_date;
  return number > 0 && (!isoDate.test(date) || date <= today);
 });
 const id = showId(card);
 const alternate = alternateSeasons[id]?.[Number(season)];
 const records = seasons[id]?.[alternate || Number(season)];
 const jungle = records === jungleSeasonThree;
 let decorated = book;
 if (records) {
  const dateCounts = new Map();
  for (const row of Object.values(book)) {
   if (!row?.lampa_grouped && isoDate.test(row?.air_date)) dateCounts.set(row.air_date,(dateCounts.get(row.air_date) || 0)+1);
  }
  for (const number of actual) {
   const row = book[number];
   if (!row || row.lampa_grouped || Number(row.season_number || season) !== Number(season)) continue;
   const date = row.air_date;
   const dated = isoDate.test(date);
   let extra = alternate ? null : records[number - 1];
   if (alternate || (dated && extra?.[0] !== date)) {
    const matches = dated && dateCounts.get(date) === 1 ? records.filter(record => record[0] === date) : [];
    extra = matches.length === 1 ? matches[0] : null;
   }
   if (!extra && !jungle) continue;
   const still = (jungle && extra?.[1]) || row.still_path || extra?.[1];
   const overview = String(row.overview || '').trim() || (extra?.[2] && String(language).split('-')[0] === 'ru' ? extra[2] : '');
   if (jungle || still !== row.still_path || overview !== row.overview) {
    if (decorated === book) decorated = {...book};
    decorated[number] = {...row, still_path:still, overview};
    if (jungle) decorated[number].lampa_official_art_checked = true;
   }
  }
 }

 const russian = (card?.origin_country || []).includes('RU') ||
  (card?.production_countries || []).some(country => country.iso_3166_1 === 'RU');
 const genres = (card?.genre_ids || []).concat((card?.genres || []).map(genre => genre.id));
 const unscripted = !card?.anime && genres.some(id => unscriptedGenres.has(Number(id)));
 const described = russian && unscripted ? actual.filter(number => String(decorated[number]?.overview || '').trim()).length : 0;
 // Apply only to the comparative grid. Episode metadata stays intact for other views.
 return {book:decorated, gridOverviews:!russian || !unscripted || actual.length < 3 || described * 2 >= actual.length};
}
