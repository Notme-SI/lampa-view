const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const native = require('./fixtures/native-lampa.cjs');
const until = require('./fixtures/until.cjs');

const appSource = fs.readFileSync(require.resolve('./fixtures/lampa-runtime/app.js'), 'utf8')
  .replace('window.location.assign(external_url);', 'window.testExternalUrl = external_url;');
const release = 'a'.repeat(40);
const apothecary = {
  id: 220542, source: 'tmdb', media_type: 'tv', name: 'Монолог фармацевта',
  original_name: 'Kusuriya no Hitorigoto', original_title: 'Kusuriya no Hitorigoto',
  number_of_seasons: 1, seasons: [{season_number: 1, episode_count: 60}]
};
const control = {
  id: 91, source: 'tmdb', media_type: 'tv', name: 'Control', original_name: 'Control',
  original_title: 'Control', seasons: [{season_number: 1, episode_count: 3}]
};

function episodes(L, card, season, numbers, torrent = false) {
  const playlist = numbers.map(episode => {
    const url = torrent
      ? 'https://example.invalid/stream/episode.mkv?link=' + release + '&index=' + (episode - 54) + '&play'
      : 'https://example.invalid/episode-' + episode + '.mp4';
    const hash = L.Utils.hash([season, episode, card.original_title].join(''));
    return {card, season, episode, url, timeline: L.Timeline.view(hash), ...(torrent ? {torrent_hash: release} : {})};
  });
  return playlist.map(video => ({...video, playlist}));
}

async function onlineScreen(L, w, card, videos) {
  const $ = w.jQuery;
  const root = $('<div class="explorer"><div class="explorer__files"><div class="explorer__files-head"></div><div class="explorer__files-body"><div class="scroll"><div class="scroll__body"></div></div></div></div></div>').appendTo(w.document.body);
  const filter = new L.Filter({search: false, sort: true, filter: true});
  root.find('.explorer__files-head').append(filter.render());
  filter.set('sort', [{title:'Test', source:'test', selected:true}]);
  filter.set('filter', [{stype:'season', title:'Сезон', items:[{title:'Сезон 1', selected:true}]}]);
  for (const video of videos) {
    const row = $('<div class="online-prestige online-prestige--full selector"><div class="online-prestige__title"></div><div class="online-prestige__episode-number"></div><div class="time-line"><div></div></div></div>');
    row.find('.online-prestige__title').text('Серия ' + video.episode);
    row.find('.online-prestige__episode-number').text(video.episode);
    row.find('.time-line').attr('data-hash', video.timeline.hash);
    row.data('nova-native-actions', {element: video});
    row.on('hover:enter', () => L.Player.play(video));
    root.find('.scroll__body').append(row);
  }
  const activity = {component:'online_test', movie:card, activity:{render:() => root, component:{render:() => root}}};
  L.Activity.active = () => activity;
  L.Listener.send('activity', {type:'start'});
  await until(() => root.find('.nova-card').length === videos.length, 'online episode list');
  return root;
}

for (const standalone of [false, true]) {
  test('iPhone ' + (standalone ? 'Home Screen' : 'Safari') + ' records only the manually selected episode and honors position-capable routes', async () => {
    const n = await native({
      built: true, appSource, url: 'https://lampac.test/',
      prepare(w, L) {
        Object.defineProperty(w.navigator, 'standalone', {value: standalone});
        Object.defineProperty(w.navigator, 'userAgent', {value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)'});
        const platform = L.Platform.is;
        L.Platform.is = name => name === 'apple' || platform(name);
      }
    });
    const {L, w} = n;
    try {
      const online = episodes(L, apothecary, 1, [55, 56, 57]);
      const record = video => L.Storage.get(L.Timeline.filename(), {})[video.timeline.hash];
      const root = await onlineScreen(L, w, apothecary, online);
      L.Storage.set('player', 'senplayer');
      const cards = root.find('.nova-card');
      cards.eq(0).trigger('hover:focus');
      L.Player.play(online[2]); // Automatic launch with no manual selection.
      assert.equal(record(online[2]), undefined);
      assert.equal(record(online[0]), undefined, 'Opening a list and focusing a row do not write progress');
      L.Timeline.update({hash:online[1].timeline.hash, percent:44, time:617, duration:1400});
      w.testExternalUrl = '';
      cards.eq(1).trigger('hover:enter');
      await until(() => !!w.testExternalUrl, 'native SenPlayer URL');
      const launch = new URL(w.testExternalUrl);
      assert.equal(launch.protocol, 'senplayer:');
      assert.deepEqual([...launch.searchParams], [['url', online[1].url]]);
      assert.deepEqual(
        [record(online[1]).card, record(online[1]).season, record(online[1]).episode, record(online[1]).percent, record(online[1]).time],
        ['tv_220542', 3, 8, 100, 617]
      );
      assert.equal(record(online[0]), undefined);
      assert.equal(record(online[2]), undefined);

      const torrents = episodes(L, apothecary, 3, [55, 56, 57], true);
      L.Storage.set('player_torrent', 'vlc');
      const rows = torrents.map(video => {
        const row = w.jQuery('<div/>').appendTo(w.document.body).on('hover:enter', () => L.Player.play(video));
        L.Listener.send('torrent_file', {type:'render', item:row, element:video, items:torrents, params:{movie:apothecary}});
        return row;
      });
      rows[0].trigger('hover:focus');
      rows[1].trigger('hover:enter'); // Native torrent timer uses jQuery rather than the controller event.
      assert.equal(record(torrents[1]), undefined, 'Torrent autostart is not a manual file selection');
      for (const [index, episode] of [[0, 7], [2, 9]]) {
        L.Utils.trigger(rows[index][0], 'hover:enter');
        const saved = record(torrents[index]);
        assert.deepEqual([saved.card, saved.season, saved.episode, saved.torrentHash, saved.percent, saved.time], ['tv_220542', 3, episode, release, 100, 0]);
      }
      assert.equal(record(torrents[1]), undefined);

      const [movie] = episodes(L, control, 1, [2]);
      L.Storage.set('player', 'infuse');
      w.LampaView.sync.selectEpisode(control, movie);
      L.Player.play(movie);
      assert.match(w.testExternalUrl, /^infuse:/);
      assert.equal(record(movie), undefined, 'A position-capable launch does not fabricate an end');
      L.Storage.set('player', 'inner');
      w.LampaView.sync.selectEpisode(control, movie);
      L.Player.playdata = () => movie;
      L.Player.listener.send('create', {data:movie});
      L.Player.listener.send('start', movie);
      L.PlayerVideo.listener.send('timeupdate', {current:345, duration:1000});
      assert.equal(record(movie).percent, 35);
      assert.equal(record(movie).time, 345);
      assert.equal(record(movie).episode, 2);

      const [callback] = episodes(L, control, 1, [3]);
      callback.timeline.duration = 1000;
      const request = () => {
        const url = new URL('external://x-callback-url/play');
        url.searchParams.set('url', callback.url);
        L.Player.listener.send('external_url', {data:callback, url:url.href, setUrl(){}});
        return L.Storage.get('minimal_external_sessions_v1', []).at(-1).id;
      };
      assert.equal(w.LampaView.externalProgress.report(request(), {position:997, duration:1000, status:'stopped'}), true);
      assert.equal(record(callback).percent, 99);
      assert.equal(record(callback).time, 997);
      assert.equal(w.LampaView.externalProgress.report(request(), {position:0, duration:1000, status:'finished'}), true);
      assert.equal(record(callback).percent, 100);
      assert.deepEqual(n.errors, []);
    } finally {
      n.close();
    }
  });
}
