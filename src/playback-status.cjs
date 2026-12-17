'use strict';

// A separate timer and live region share the host notification material.
module.exports = function playbackStatus(root, text = value => value) {
  const document = root.document;
  let node, timer;
  function clear() {
    if (timer != null) root.clearTimeout?.(timer);
    timer = null;
    node?.remove(); node = null;
  }
  function show(message, state = 'loading') {
    clear();
    if (!document?.body) return;
    node = document.createElement('div');
    node.className = 'lv-playback-status'; node.dataset.state = state;
    node.setAttribute('role', state === 'error' ? 'alert' : 'status');
    node.textContent = state === 'error' ? message : text(message); document.body.appendChild(node);
    timer = root.setTimeout(clear, state === 'error' ? Math.min(30000, Math.max(5000, message.length * 70)) : 12000);
  }
  return {show, clear};
};
