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

const unscriptedGenres = new Set([10763, 10764, 10767]);

export function russianShowPresentation(card, season, book, available, language) {
 const today = new Date().toISOString().slice(0, 10);
 const actual = [...new Set(available)].filter(number => {
  const date = book[number]?.air_date;
  return number > 0 && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= today);
 });
 const id = Number(card?.tmdb_id || (card?.source === 'tmdb' ? card.id : 0));
 let decorated = book;
 if (id === 299981 && Number(season) === 3 && !card?.anime && card?.media_type !== 'movie') {
  for (const number of actual) {
   const row = book[number];
   const extra = stavkaSeasonThree[number - 1];
   if (!row || row.lampa_grouped || !extra || row.air_date !== extra[0]) continue;
   const still = row.still_path || 'https://cdn.friday.ru/Show/SourceBigPreview/' + extra[1] + '.jpeg';
   const overview = String(row.overview || '').trim() || (String(language).split('-')[0] === 'ru' ? extra[2] : '');
   if (still !== row.still_path || overview !== row.overview) {
    if (decorated === book) decorated = {...book};
    decorated[number] = {...row, still_path:still, overview};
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
