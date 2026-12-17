'use strict';

// Never serialize player events, spawn arguments, response bodies or environment.
function clean(value) {
  return String(value)
    .replace(/\b(?:https?|rtsp|ftp|magnet):[^\s<>"']+/gi, '[URL]')
    .replace(/\b(authorization|proxy-authorization|set-cookie|cookie)\s*:[^\r\n]*/gi, '$1: ***')
    .replace(/\b(Bearer|Basic)\s+[^\s,;]+/gi, '$1 ***')
    .replace(/((?:\b[\w-]*token|api[-_]?key|password|passwd|secret|signature|\bkey|auth|session(?:id)?|cookie)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s&,;]+)/gi, '$1***')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '***');
}

function describe(event, path, L, text) {
  const cause = event?.error ?? event;
  const message = typeof cause === 'string' ? cause : cause?.message || event?.message;
  const code = cause?.code ?? event?.code;
  const fallback = text('Не удалось открыть видео');
  if (path && code === 'ENOENT') {
    const label = L.Lang?.translate?.('player_not_found');
    return clean((label && label !== 'player_not_found' ? label : 'Плеер не найден') + ': ' + path);
  }
  if (path && (code === 'EPERM' || code === 'EACCES')) return clean(text('Нет доступа к плееру') + ': ' + path + ' (' + code + ')');
  const detail = typeof message === 'string' && message.trim() || fallback;
  const parts = [detail];
  if (path && !detail.includes(path)) parts.push(path);
  if ((typeof code === 'number' || typeof code === 'string') && !detail.split(/\s+/).includes(String(code))) parts.push('[' + code + ']');
  return clean(parts.join(' '));
}

function html(value) {
  return clean(value).replace(/<br\s*\/?>/gi, '\n')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Lampa inserts fatal video messages into its own noise overlay as HTML.
// Preserve the unescaped diagnostic for our text-only alert without mutating
// the caller's payload or changing the native fallback / retry flags.
function onVideoError(listener, enabled, callback) {
  if (!listener?.follow) return;
  const raw = new WeakMap();
  const send = listener.send;
  if (typeof send === 'function') listener.send = function(name, event, ...args) {
    if (name === 'error' && event?.fatal && typeof event.error === 'string' && enabled()) {
      const safe = html(event.error);
      if (safe !== event.error) {
        const copy = {...event, error:safe};
        raw.set(copy, event);
        return send.call(this, name, copy, ...args);
      }
    }
    return send.apply(this, arguments);
  };
  listener.follow('error', event => callback(raw.get(event) || event));
}

function protectNotices(L, status, enabled) {
  const original = L.Noty?.show;
  if (typeof original !== 'function') return;
  L.Noty.show = function(message, ...args) {
    if (enabled()) {
      status.clear();
      // Native Lampa uses jQuery.html() even for provider error strings.
      if (typeof message === 'string') message = html(message);
    }
    return original.call(this, message, ...args);
  };
}
module.exports = {describe, clean, protectNotices, onVideoError};
