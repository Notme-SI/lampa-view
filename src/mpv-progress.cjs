'use strict';

const {profileScope} = require('./timeline-meta.cjs');
const {WATCHED_PERCENT} = require('./watch-threshold.js');

function normalizeURL(value) {
  try { return decodeURI(decodeURI(value)); } catch (error) { return value; }
}

function torrentKey(value) {
  try {
    const url = new URL(value), match = url.pathname.match(/^(.*\/stream)(?:\/[^/]*)?$/);
    const hash = url.searchParams.get('link'), index = url.searchParams.get('index');
    if (!/^https?:$/.test(url.protocol) || !match || !/^[a-f0-9]{40}$/i.test(hash || '') || !/^[1-9]\d*$/.test(index || '') || url.searchParams.getAll('link').length!==1 || url.searchParams.getAll('index').length!==1) return '';
    return [url.origin,match[1],hash.toLowerCase(),Number(index)].join('|');
  } catch (error) { return ''; }
}

// Desktop already forwards the launched child's stdout/stderr. MPV expands the
// measured position and current path in its status message, including file
// switches. Only entries from this exact launch may update their own timeline.
function progressChannel(L, root, entries, enabled) {
  const token = 'lampa-progress-' + Math.random().toString(36).slice(2);
  const marker = '[' + token + '] ';
  const scope = profileScope(L);
  const videos = new Map();
  for (const item of entries) if (item && item.url && item.timeline && !videos.has(normalizeURL(item.url))) videos.set(normalizeURL(item.url), item);
  const torrents = new Map();
  for (const item of videos.values()) {
    const key = torrentKey(item.url); if (!key) continue;
    const previous = torrents.get(key);
    if (torrents.has(key) && (!previous || previous.timeline.hash !== item.timeline.hash)) torrents.set(key,null);
    else torrents.set(key,item);
  }
  const buffers = {stdout:'', stderr:''};
  const decoders = typeof root.TextDecoder === 'function' ? {
    stdout:new root.TextDecoder(), stderr:new root.TextDecoder()
  } : {};
  const completed = new Set(), postCredits = new Set();
  let latest = null, savedAt = 0, savedPosition = '', ended = false, exitTimer;

  function save(report = latest) {
    if (!report || !enabled() || scope !== profileScope(L)) return;
    const {video, time, duration} = report;
    const timeline = video.timeline;
    if (!timeline || timeline.stop_recording || typeof timeline.handler !== 'function') return;
    const cap = postCredits.has(video) && !completed.has(video) ? WATCHED_PERCENT-1 : 100;
    const percent = Math.min(cap, Math.round(time / duration * 100));
    const signature = [timeline.hash, time, duration, percent].join('|');
    if (signature === savedPosition) return;
    Object.assign(timeline, {percent, time, duration});
    timeline.handler(percent, time, duration);
    if (typeof video.viewed === 'function') video.viewed(time);
    savedAt = Date.now();
    savedPosition = signature;
  }

  function line(value) {
    const start = value.indexOf(marker);
    if (start < 0) return;
    const match = value.slice(start + marker.length).match(/^(?:(completed|post-credits)\|)?(\d+(?:\.\d+)?)\|(\d+(?:\.\d+)?)\|(.+)$/);
    if (!match) return;
    const time = Number(match[2]), duration = Number(match[3]);
    const video = videos.get(normalizeURL(match[4])) || torrents.get(torrentKey(match[4]));
    if (!video || !Number.isFinite(time) || time <= 0 || !Number.isFinite(duration) || duration <= 0 || time > duration + 2) return;
    if (completed.has(video)) return;
    if (match[1] === 'completed') {
      if (Math.abs(time - duration) > .5) return;
      completed.add(video);
      if (latest?.video === video) { latest = null; savedAt = 0; }
      save({video,time:duration,duration});
      return;
    }
    if (match[1] === 'post-credits') {
      if (time >= duration) return;
      postCredits.add(video);
      if (latest?.video && latest.video !== video) { save({video,time,duration}); return; }
      latest = {video,time,duration};
      save();
      return;
    }
    if (latest && latest.video !== video) { save(); savedAt = 0; }
    latest = {video, time:Math.min(time, duration), duration};
    if (!savedAt || Date.now() - savedAt >= 5000) save();
  }

  function receive(stream, chunk) {
    if (ended) return;
    let text;
    if (typeof chunk === 'string') text = chunk;
    else if (decoders[stream]) text = decoders[stream].decode(chunk,{stream:true});
    else text = Array.from(chunk || [], byte => String.fromCharCode(byte)).join('');
    const rows = (buffers[stream] + text).split(/[\r\n]/);
    buffers[stream] = rows.pop().slice(-20000);
    rows.forEach(line);
  }

  function finish() {
    if (ended) return;
    clearTimeout(exitTimer);
    for (const stream of Object.keys(buffers)) line(buffers[stream]+(decoders[stream]?.decode() || ''));
    save();
    ended = true;
    videos.clear();torrents.clear();
  }

  return {
    token,
    args:['--terminal=yes', '--msg-color=no', '--term-osd=no', '--term-status-msg=' + marker + '${=time-pos}|${=duration}|${path}'],
    attach(child) {
      if (!child) return;
      for (const stream of ['stdout', 'stderr']) {
        if (child[stream] && typeof child[stream].on === 'function') child[stream].on('data', chunk => receive(stream, chunk));
      }
      if (typeof child.on === 'function') {
        child.on('exit', () => { if (!ended) exitTimer = setTimeout(finish, 250); });
        child.on('close', finish);
      }
    },
    finish
  };
}

module.exports = {progressChannel};
