const openers = {
 search: '.head :is(.open--search,.pt-head-mic)',
 settings: '.head .open--settings, .navigation-bar [data-action=settings]',
 menu: '.head__menu-icon, .navigation-bar [data-action=menu]',
};
const menuSettings = '.wrap__left [data-action=settings]';
const clickableOpeners = [...Object.values(openers), menuSettings].join(',');
const panels = '.search--open,.settings--open,.menu--open,.selectbox--open,.modal--open';

export default function preservePanelPosition(L, enabled) {
 const controller = L.Controller;
 const nativeToggle = controller?.toggle;
 if (!nativeToggle || !controller.enabled) return;

 let panel, clicked, revision=0;
 const wrappedMenus = new WeakSet();
 // Current small-screen Menu uses Modal without menu--open/modal--open.
 // Never restore the previous opener while that native window still owns UI.
 const overlayOpen=()=>document.body.matches(panels) || L.Menu?.opened?.() || L.Modal?.opened?.();

 document.addEventListener('click', event => {
  clicked = event.target.closest?.(clickableOpeners);
  const dock=enabled() && document.body.classList.contains('pt-mobile') && event.target.closest?.('.navigation-bar__item');
  if(dock && ['menu','settings','main'].includes(dock.dataset.action)){
   // A dock destination replaces the previous panel, rather than opening a
   // child from the previously focused menu row. Cancel its pending return.
   revision++;
   if(panel?.name!==dock.dataset.action)panel=null;
  }
 }, true);

 function returnToOpener(state, generation) {
  if (generation !== revision) return;
  if (!enabled() || L.Activity.active()?.activity !== state.activity) return;
  if (panel || overlayOpen()) return;
  const scroll = state.activity?.component?.scroll;
  // A wheel/remote action after closing the panel takes precedence over this RAF.
  if(Number.isFinite(state.returnPosition) && Math.abs((scroll?.position?.() ?? state.returnPosition)-state.returnPosition)>1)return;
  if (state.parent && state.opener?.isConnected) {
   panel = state.parent;
   controller.toggle('menu');
  }
  if (state.opener?.isConnected && state.opener.getClientRects().length) {
   if (!state.parent && controller.enabled().name !== 'head') controller.toggle('head');
   const collection = document.querySelector(state.parent ? '.wrap__left' : '.head');
   if (!collection?.contains(state.opener)) controller.collectionAppend?.(state.opener);
   controller.collectionFocus?.(state.opener, collection || document.body);
   if (state.opener === state.domFocus) state.opener.focus({preventScroll:true});
  }

  if (scroll?.shift && scroll.position && Number.isFinite(state.position)) {
   const delta = scroll.position() - state.position;
   if (delta) scroll.shift(delta);
   if (scroll.minimalBrowserScroll) {const node=scroll.render(true);node.scrollTop=Math.max(0,-state.position);scroll.minimalBrowserScroll.savePosition?.(node.scrollTop);}
  }
 }

 controller.toggle = function (name) {
  if (!enabled()) {
   panel = null;
   return nativeToggle.apply(this, arguments);
  }

  // A new controller owns focus even when its overlay has not added a body
  // class yet. Invalidate a previous panel's deferred return before opening it.
  if (!panel && name !== 'head' && name !== 'content') revision++;

  const fromMenu = panel?.name === 'menu' && name === 'settings';
  if (openers[name] && (!panel || fromMenu)) {
   revision++;
   const activity = L.Activity.active()?.activity;
   const domFocus = document.activeElement;
   const candidates = [clicked, domFocus, document.querySelector('.focus')];
   const menuItem = fromMenu && (clicked ? clicked.matches(menuSettings) && clicked : candidates.find(node => node?.matches(menuSettings)));
   const selector = openers[name];
   const opener = menuItem || candidates.find(node => node?.matches(selector)) ||
    Array.from(document.querySelectorAll(selector)).find(node => node.getClientRects().length) || document.querySelector(selector);
   const position = activity?.component?.scroll?.position?.();
   panel = {name, activity, opener, domFocus, position, parent:menuItem ? panel : null};
   clicked = null;
  }

  const result = nativeToggle.apply(this, arguments);
  const current = controller.enabled();
  if (name === 'menu' && current.name === 'menu' && current.controller && !wrappedMenus.has(current.controller)) {
   const menu = current.controller;
   const nativeBack = menu.back;
   wrappedMenus.add(menu);
   menu.back = function () {
    if (enabled() && panel?.name === 'menu') return controller.toggle('head');
    if (typeof nativeBack === 'function') return nativeBack.apply(this, arguments);
   };
  }

  if (panel && !overlayOpen() && (name === 'head' || name === 'content')) {
   const state = panel;
   state.returnPosition=state.activity?.component?.scroll?.position?.();
   const generation = revision;
   panel = null;
   // Let native actions that actually navigate finish before restoring focus.
   requestAnimationFrame(() => returnToOpener(state, generation));
  }
  return result;
 };

 L.Listener?.follow('activity', event => {
  if (event.type === 'start' && panel?.activity !== L.Activity.active()?.activity) panel = null;
 });
}
