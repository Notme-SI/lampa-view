'use strict';

const C = require('./identity.cjs');
const diagnostic = require('./playback-diagnostic.cjs');
const playbackStatus = require('./playback-status.cjs');
const {progressChannel} = require('./mpv-progress.cjs');

function encodeMediaURL(url) {
  // Provider URLs can already contain escaped proxy paths or signed parameters.
  return encodeURI(url).replace(/%25([0-9a-f]{2})/gi, '%$1');
}

function chapterOption(item) {
  // mpv replaces embedded chapters when given this option. Limit it to HLS
  // playlists, whose demuxer does not expose chapters from their media segments.
  if (!/^[^?#]+\.m3u8(?:[?#]|$)/i.test(item.url) || item.chapters?.length) return '';
  const {skip, duration_ms: duration} = item.segments || {};
  if (!Array.isArray(skip) || skip.length !== 2) return '';
  const [opening, credits] = skip;
  if (!opening || !credits) return '';
  const {start: introStart, end: introEnd} = opening;
  const {start: creditsStart, end: creditsEnd} = credits;
  if (![introStart, introEnd, creditsStart, creditsEnd].every(Number.isFinite)) return '';
  if (introStart < 0 || introStart > 180 || introEnd - introStart < 15 || introEnd - introStart > 300 ||
      creditsStart <= introEnd || creditsStart < creditsEnd * .7 || creditsEnd > 18000 ||
      creditsEnd - creditsStart < 10 || creditsEnd - creditsStart > 300 ||
      (Number.isFinite(duration) && Math.abs(creditsEnd * 1000 - duration) > 2000)) return '';
  const boundaries = [
    ...(introStart > 0 ? [[0, 'Episode']] : []),
    [introStart, 'Opening'], [introEnd, 'Episode'], [creditsStart, 'Credits'], [creditsEnd, 'Episode']
  ];
  const chapters = boundaries.map(([seconds, title], index) => {
    const start = Math.round(seconds * 1000);
    const end = boundaries[index + 1] ? Math.round(boundaries[index + 1][0] * 1000) : start + 1;
    return `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${start}\nEND=${end}\ntitle=${title}\n`;
  });
  // Fixed labels and validated numbers keep provider text out of FFmetadata.
  // mpv's hex stream keeps it in memory for the lifetime of the playlist.
  return '--chapters-file=hex://' + Array.from(';FFMETADATA1\n' + chapters.join(''), char => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

function manifestProbe(root, url) {
  if (typeof root.fetch !== 'function' || typeof root.AbortController !== 'function') return null;
  const controller = new root.AbortController();
  const result = new Promise(resolve => {
    const timer = root.setTimeout(() => { resolve(false); controller.abort(); }, 2300);
    const finish = hls => { root.clearTimeout?.(timer); resolve(hls); };
    controller.signal.addEventListener('abort', () => finish(false), {once:true});
    Promise.resolve().then(() => root.fetch(url, {
      headers: {Range:'bytes=0-63'}, credentials:'omit', signal:controller.signal
    })).then(async response => {
      const reader = response.body?.getReader?.();
      if (!reader) return false;
      try {
        if (!response.ok || !/^(?:application\/(?:vnd\.apple\.mpegurl|x-mpegurl)|audio\/mpegurl)\b/i.test(response.headers.get('content-type') || '')) return false;
        const {value} = await reader.read();
        if (!value) return false;
        return /^(?:\xef\xbb\xbf)?#EXTM3U\r?\n/.test(String.fromCharCode(...value.subarray(0, 12)));
      } finally {
        reader.cancel().catch(() => {});
      }
    }).then(finish, () => finish(false));
  });
  return {result, abort: () => controller.abort()};
}

// The native Desktop preload already supports child_process.spawn. Pass a small
// opaque script option through it; no app patch, server or altered video URL.
function option(context, encode, trim = true) {
  const data = {
    ...context
  };
  if (Array.isArray(data.entries)) data.entries = data.entries.slice();
  let value = encode(JSON.stringify(data));
  while (trim && value.length > 11000 && data.entries && data.entries.length > 1) {
    data.entries.pop();
    value = encode(JSON.stringify(data));
  }
  if (value.length > 11000) return '';
  return '--script-opts-append=mpv_plus_lampa_context=' + Array.from(value, c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}
function install(L, root, cardFor, enabled, text = value => value, context = C.context) {
  const status = playbackStatus(root, text);
  diagnostic.protectNotices(L, status, enabled);
  const report = (error, path) => {
    root.document?.querySelector?.('.noty--visible')?.classList.remove('noty--visible');
    status.show(diagnostic.describe(error, path, L, text), 'error');
  };
  L.Player.listener.follow?.('create', () => { if (enabled()) status.show('Открываем видео…'); });
  for (const event of ['external', 'destroy']) L.Player.listener.follow?.(event, status.clear);
  for (const event of ['playing', 'canplay', 'ended']) L.PlayerVideo?.listener?.follow?.(event, status.clear);
  diagnostic.onVideoError(L.PlayerVideo?.listener, enabled, event => {
    if (!enabled()) return;
    if (typeof event !== 'string' && !event?.error && !event?.message && event?.code == null &&
        root.document?.querySelector?.('.noty--visible,.lv-playback-status[data-state=error]')) return;
    report(event);
  });
  root.document?.addEventListener('keydown', event => { if (event.key === 'Escape' || event.key === 'Backspace') status.clear(); });
  if (!L.Platform || typeof L.Platform.desktop !== 'function' || !L.Platform.desktop() || typeof root.require !== 'function') return;
  let pending = null, bypass = false;
  const active = new Map();
  const notice = value => status.show(value);
  const capabilities=new Map();
  function hasPlus(path){
    if(capabilities.has(path))return capabilities.get(path);
    let plus=/(?:^|[\\/])mpv\+\.exe$/i.test(path);
    try{
      const fs=root.require('fs'),folder=path.replace(/[^\\/]+$/,'');
      plus=plus || ['portable_config/extensions/lampa_context.lua','../portable_config/extensions/lampa_context.lua'].some(file=>fs?.existsSync?.(folder+file));
    }catch(error){}
    capabilities.set(path,!!plus);if(capabilities.size>16)capabilities.delete(capabilities.keys().next().value);
    return !!plus;
  }
  const originalPlaylist = L.Player.playlist;
  L.Player.playlist = function (items) {
    if (pending && Array.isArray(items) && items.length) pending.items = items;
    return originalPlaylist.apply(this, arguments);
  };
  function target(video) {
    if (!enabled() || !L.Platform.desktop() || L.Platform.is('android') || typeof root.require !== 'function') return '';
    if (video.iptv || video.iptv_player || ['lampa', 'inner'].includes(video.launch_player)) return '';
    if (L.Storage.field(video.torrent_hash ? 'player_torrent' : 'player') !== 'other') return '';
    const path = L.Storage.field('player_nw_path');
    if (typeof path !== 'string' || !/(?:^|[\\/])mpv(?:\+)?\.exe$/i.test(path)) return null;
    const plus=hasPlus(path);
    return {path, plus};
  }
  function create(event) {
    const video = event.data;
    const player = target(video);
    if (bypass || !player || !event.abort) return;
    const {path, plus} = player;
    const url = (video.quality && L.Player.getUrlQuality?.(video.quality, false)) || video.url;
    if (!plus && !C.mediaURL(url)) return;
    const key = typeof url === 'string' ? path.toLowerCase() + '\n' + url : null;
    if (key && (pending?.key === key || active.has(key))) {
      event.abort();
      if (pending?.key === key) notice('Открываем видео…');
      return;
    }
    if (pending) { pending.cancelled = true; pending.cancel?.(); pending.probe?.abort(); pending = null; }
    const card = cardFor(video);

    let spawn;
    try {
      spawn = root.require('child_process').spawn;
      if (typeof spawn !== 'function') return;
    } catch (error) {
      return;
    }
    // Let other synchronous create listeners finish correcting season/episode.
    // A playlist supplied immediately after Player.play is included too.
    const chapter = plus && !video.torrent_hash && card && C.identity(card, video).kind === 'tv' && C.mediaURL(url)
      ? chapterOption({...video, url}) : '';
    pending = {
      video,
      path,
      key,
      spawn,
      card,
      probe: chapter ? manifestProbe(root, url) : null,
      items: Array.isArray(video.playlist) ? video.playlist : []
    };
    event.abort();
    notice('Открываем видео…');
    const launch = pending;
    const launchResolved = (resolved, verifiedHls) => {
      if (launch.cancelled) return;
      pending = null;
      let spawning = false, started = false,
        retried = false;
      function fallback() {
        if (retried) return;
        retried = true;
        status.clear();
        bypass = true;
        try {
          L.Player.play(video);
        } finally {
          bypass = false;
        }
      }
      try {
        const prepare = item => {
          const result = {
            ...item
          };
          if (result.quality && L.Player.getUrlQuality) result.url = L.Player.getUrlQuality(result.quality, false) || result.url;
          if (typeof result.url === 'string' && L.Torserver && L.Torserver.toPlayUrl) result.url = L.Torserver.toPlayUrl(result.url);
          return result;
        };
        const selected = prepare(video);
        if (!C.mediaURL(selected.url)) {
          fallback();
          return;
        }
        const selectedIdentity = card && C.identity(card, selected);
        const raw = (resolved || launch.items).filter(Boolean);
        const matches = item => item.url === video.url || item.url === selected.url ||
          selectedIdentity?.episode != null && C.identity(card, item).episode === selectedIdentity.episode &&
          C.identity(card, item).season === selectedIdentity.season;
        const series = !video.torrent_hash && selectedIdentity?.kind === 'tv';
        const rawAt = series ? raw.findIndex(matches) : -1;
        const playlist = raw.slice(Math.max(0, rawAt - 39), Math.max(0, rawAt - 39) + 80).map(prepare);
        let queue = [selected], start = 0;
        if (series) {
          const at = playlist.findIndex(matches);
          const side = before => at >= 0 ? playlist.slice(before ? 0 : at + 1, before ? at : undefined) : playlist.filter(item => {
            const identity = C.identity(card, item);
            return identity.season === selectedIdentity.season && (before ? identity.episode < selectedIdentity.episode : identity.episode > selectedIdentity.episode);
          });
          const urls = new Set([selected.url]);
          const coordinates=new Set([selectedIdentity.season+':'+selectedIdentity.episode]);
          const playable = items => items.filter(item => {
            if (!C.mediaURL(item.url) || urls.has(item.url)) return false;
            const identity=C.identity(card,item),coordinate=identity.season+':'+identity.episode;
            if(identity.episode!=null && coordinates.has(coordinate))return false;
            urls.add(item.url);if(identity.episode!=null)coordinates.add(coordinate);return true;
          });
          const before = playable(side(true)), after = playable(side(false));
          queue = [...before, selected, ...after];start = before.length;
          let length = queue.reduce((sum,item)=>sum + encodeMediaURL(item.url).length + 3,0);
          // Bound the command line around the selection, retaining both directions.
          while (queue.length > 1 && (queue.length > 40 || length > 26000)) {
            const remove = start >= queue.length - start - 1 ? 0 : queue.length - 1;
            length -= encodeMediaURL(queue[remove].url).length + 3;
            queue.splice(remove,1);if(remove === 0)start--;
          }
        }
        const encode = value => root.unescape(root.encodeURIComponent(value));
        // Keep the complete available queue. Long signed URLs used to occur
        // both in the hex context and on the command line, silently dropping
        // episodes. Desktop merges this private environment with its own.
        const encodeContext=card?context(launch.card,selected,video.torrent_hash?playlist:queue,Infinity):null;
        let payload=encodeContext?JSON.stringify(encodeContext):'';
        if(payload && encode(payload).length>30000){
          // Aliases are optional; do not drop episode URLs or coordinates to
          // keep repeated title aliases in the environment payload.
          encodeContext.entries.forEach((entry,index)=>{
            delete entry.identity.aliases;
            if(index){delete entry.identity.original_title;entry.identity.title=entry.identity.title?.slice(0,120);}
          });
          payload=JSON.stringify(encodeContext);
        }
        if(payload && encode(payload).length>30000){
          // Prefer the selected file's known boundaries to optional markers
          // on adjacent entries when the native environment is already full.
          for(const entry of encodeContext.entries.slice(1).reverse()){
            if(!entry.segments)continue;
            delete entry.segments;
            payload=JSON.stringify(encodeContext);
            if(encode(payload).length<=30000)break;
          }
        }
        const urls=queue.map(item=>encodeMediaURL(item.url));
        let metadata=encodeContext?option(encodeContext,encode,false):'',spawnOptions;
        const commandLength=path.length+urls.reduce((size,url)=>size+url.length+3,0)+600;
        const sendChapter = verifiedHls && selected.url === url && commandLength + chapter.length + 12 <= 28000;
        if(payload && (!metadata || commandLength+metadata.length+(sendChapter ? chapter.length+12 : 0)>26000)){
          if(encode(payload).length>30000)throw Error('External playlist context exceeds the player transport limit');
          metadata='';spawnOptions={env:{...(root.process?.env || {}),MPV_PLUS_LAMPA_CONTEXT:payload}};
        }
        if(commandLength>28000)throw Error('External playlist exceeds the native command-line limit');
        const progress = progressChannel(L, root, video.torrent_hash ? [selected, ...playlist] : queue, enabled);
        const args = [...(metadata ? [metadata] : []), '--force-window=immediate', ...progress.args, ...(start ? ['--playlist-start=' + start] : [])];
        if (plus) args.push('--script-opts-append=mpv_plus_lampa_progress_token=' + progress.token);
        if (!plus && L.Storage.field('player_external_fullscreen') !== false) args.push('--fullscreen');
        const timeline = selected.timeline;
        const fresh = timeline?.hash && L.Timeline?.view?.(timeline.hash, timeline);
        const seconds = Number((fresh || timeline)?.time);
        const resume = Number.isFinite(seconds) && seconds > 0 ? '--start=' + seconds : '';
        const fileOptions = [sendChapter ? chapter : '', resume].filter(Boolean);
        if (sendChapter || urls.length > 1 && resume) {
          urls.splice(start, 1, '--{', ...fileOptions, urls[start], '--}');
        } else if (resume) {
          args.push(resume);
        }
        args.push(...urls);
        spawning = true;
        const child = spawn(path, args, spawnOptions);
        started = true;
        if (child && typeof child.on === 'function') {
          if (key) active.set(key, child);
          const release = () => { if (key && active.get(key) === child) active.delete(key); };
          child.on('spawn', () => status.clear());
          child.on('error', error => { release(); if (!retried) { retried = true; report(error, path); } });
          child.on('exit', (code, signal) => {
            release();
            if (!retried && (signal || (typeof code === 'number' && code !== 0))) {
              retried = true;
              report(signal || (text('Код выхода') + ': ' + code), path);
            }
            else if (!retried) status.clear();
          });
          child.on('close', release);
        }
        progress.attach(child);
        L.Player.listener.send('external', video);
      } catch (error) {
        if (!started) report(error, spawning ? path : undefined);
      }
    };
    const launchPending = resolved => {
      if (launch.probe) launch.probe.result.then(verifiedHls => launchResolved(resolved, verifiedHls));
      else launchResolved(resolved, false);
    };
    // The host supplies its playlist in the same call stack. A microtask keeps
    // it available without waiting behind rendering/timers after preloading.
    // Spawn reports a missing executable itself; another synchronous Desktop
    // fs IPC round trip here would hold the renderer before every launch.
    const preparePlaylist = () => {
      if (launch.cancelled) return;
      if (typeof video.minimalExternalPlaylist !== 'function') return launchPending();
      let done = false, ready = false, requested = false, resolver, timeout;
      const finish = () => {
        if (!ready) { requested = true; return; }
        if (done) return;
        done = true;
        if (timeout != null) root.clearTimeout?.(timeout);
        let items;
        try { items = resolver?.list(); } catch (error) {}
        try { resolver?.cancel?.(); } catch (error) {}
        launchPending(items);
      };
      // Reuse the source adapter's bounded resolver. Internal playlist cells
      // may contain functions and are not directly playable outside Lampa.
      try { resolver = video.minimalExternalPlaylist(finish); } catch (error) {}
      launch.cancel = () => { done = true; if (timeout != null) root.clearTimeout?.(timeout);try { resolver?.cancel?.(); } catch (error) {} };
      ready = true;
      if (!resolver || requested) finish();
      else timeout = root.setTimeout(finish, 2500);
    };
    if (typeof root.queueMicrotask === 'function') root.queueMicrotask(preparePlaylist);
    else if (root.Promise) root.Promise.resolve().then(preparePlaylist);
    else root.setTimeout(preparePlaylist, 0);
  }
  const notify = L.Player.listener.send;
  L.Player.listener.send = function (name, event) {
    if (name !== 'create' || !event || typeof event.abort !== 'function') return notify.apply(this, arguments);
    const abort = event.abort;
    let cancelled = false,
      result;
    event.abort = function () {
      cancelled = true;
      return abort.apply(this, arguments);
    };
    try {
      result = notify.apply(this, arguments);
    } finally {
      event.abort = abort;
    }
    // Respect another extension cancelling the launch; do not run around it.
    if (!cancelled) create(event);
    return result;
  };
}
module.exports = {
  install,
  option
};
