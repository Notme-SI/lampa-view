import externalProgress from './external-progress.js';
import studioContrast from './studio-contrast.js';
import {text as lampaViewText} from './i18n.js';
import detail,{detailCountries} from './detail.js';
import {NATIVE_COMMENTS_SETTING} from './comments.js';
import studioCatalogue from './studio-catalogue.js';
import installI18n from './i18n.js';
import {version} from '../package.json';
import inputs from './inputs.js';
import cubBackup from './cub-backup.js';
import searchHistory from './search-history.js';
import tmdbGet,{installTmdb,installFullGuard,installListGuard} from './tmdb.js';
import {animeMode,isAnimeHome,SHIKI_WATCH} from './catalogue.js';
import {animeTarget} from './anime-index.js';
import {bannerSeriesCompletion,releaseStatus,releaseCaption,requestShikiRelease,shikiReleaseStatus} from './series-status.js';
import {ANIME_HISTORY} from './continue-watching.js';
import heroAssets from './hero-assets.js';
import heroTransition from './hero-transition.js';
import BASE_CSS from './theme.css';
import ONLINE_CSS from './online-layout.css';
import WATCH_SURFACES_CSS from './watch-surfaces.css';
import TV_CSS from './tv-layout.css';
import NAV_CSS from './navigation.css';
const CSS=BASE_CSS+'\n'+ONLINE_CSS+'\n'+TV_CSS+'\n'+WATCH_SURFACES_CSS;
import appearance,{darkAccentSetting,cardMotionSetting,glassToneSetting} from './appearance.js';
import {darkBackgroundSetting,darkSurfaceSetting} from './dark-background.js';
import BOOT from './boot.css';
import C from './identity.cjs';
import quality from './quality.js';
import installWheel from './wheel.js';
import catalogueScroll from './catalogue-scroll.js';
import logoLoader,{matchCatalogue,pickLogo,localizedAnimeTitle} from './logos.js';
import fillRows from './rows.js';
import {canFocusOrdered,focusOrdered} from './ordered-focus.js';
import unifiedSettings from './settings.js';
import shikimori from './shikimori.js';
import collections from './collections.js';
import catalogueBrowser from './catalogue-browser.js';
import headerCatalogue from './header-catalogue.js';
import headerWatchControls from './header-watch-controls.js';
import {chooseAnimeCatalogue} from './anime-tabs.js';
import {installCardWatchMenu} from './card-watch-menu.js';
import {captureProviderMenu,confirmWatchReset,playerActions,providerActions,showWatchMenu} from './watch-menu.js';
import welcomeTheme from './welcome-theme.js';
import projectBrowser from './project-browser.js';
import branding from './branding.js';
import startup from './startup.js';
import shikimoriPosters from './shikimori-posters.js';
import torrentEpisodes from './torrent-episodes.js';
import installArtwork,{artworkSize,officialBanner} from './artwork.js';
import {officialEpisodePreview,russianShowPresentation} from './russian-show-episodes.js';
import progressSync from './progress-sync.js';
import historyCards from './history-cards.js';
import watchHistory from './watch-history.js';
import favoriteMenu from './favorite-menu.js';
import installBack from './back.js';
import mpvLaunch from './mpv-launch.cjs';
import {playbackContentType} from './metadata.js';
import carousel from './carousel.js';
import tvPerformance from './tv-performance.js';
import {cacheSettings} from './cache-control.js';
import onlineState from './online-state.js';
import episodeMetadata from './episode-metadata.js';
import animeContinuations,{kodikRoute,continuationFiles} from './anime-continuations.js';
import animeProviderParts from './anime-provider-parts.js';
import providerSeasons from './provider-seasons.js';
import animeCatalogue from './anime-catalogue.js';
import kinoapi from './kinoapi.js';
import kinoCatalogue from './kino-catalogue.js';
import onlineSources from './online-sources.js';
import aniNet,{ANINET_SETTING,ANINET_HIDE_NATIVE} from './aninet.js';
import onlineNavigation from './online-navigation.js';
import onlineSourceCache from './online-source-cache.js';
import torrentBanner,{bannerCountries} from './torrent-banner.js';
import cardInfo from './card-info.js';
import {bannerRating,bannerType,bannerYear,bannerDuration,movieBannerReadout,moviePercentBadge,paintBannerFields,paintWatchCorners} from './watch-banner.js';
import {watchKind} from './watch-kind.cjs';
import {watchPlayOutline} from './watch-actions.js';
import torrentSearch from './torrent-search.js';
import installTrakt from './trakt.js';
import holidayLayout from './holidays.js';
import interfaceSize from './interface-size.js';
import personalScale from './personal-scale.js';
import menuLayout from './menu-layout.js';
import notices from './notices.js';
import installCubImages from './cub-images.js';
import preservePanelPosition from './panel-return.js';
import mobileModalLayer from './mobile-modal-layer.js';
import glassScene from './glass-scene.js';
import {artworkTintSetting} from './appearance-settings.js';
import pageScrollbar from './page-scrollbar.js';
import headerVoice from './header-voice.js';
import {openReadableModal} from './readable-text.js';

const ROOT = window;
if (!ROOT.LampaView) {
  branding();
  if(!document.getElementById('lampa-minimal-boot')){
    const boot=document.createElement('style');boot.id='lampa-minimal-boot';boot.textContent=BOOT;
    (document.head || document.documentElement).appendChild(boot);
  }
  const P = ROOT.LampaView = {version, identity: C.identity, ready: false, bridge: false};
  P.matchCatalogue=matchCatalogue;
  let L, $, lastCard, initialized = false, playlist = [], activeVideo,loadLogo,artwork,back,holidays,pinnedMenu,appearanceTheme,interfaceLayout,voiceControl,menuOrdered=false;
  let detailQuality;
  const metadata = new Map();
  const inferredPlaybackTypes = new WeakSet();
  const heroes = new WeakSet();
  let animeHeroFeed;
  const carousels = new Set();
  function refreshCarousels(){carousels.forEach(value=>value.refresh());}
  const icons = {
    magnet: '<path d="m12 15 4 4"/><path d="M2.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.029-6.029a1 1 0 1 1 3 3l-6.029 6.029a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.365-6.367A1 1 0 0 0 8.716 4.282z"/><path d="m5 8 4 4"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.5m-3 0h6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    library: '<path d="M5 3v18m5-18v18m5-17 5 16"/>',
    settings: '<path d="m9 3-.5 2.3-1.3.8L5 5.4 2.6 9.6 4.4 11v2l-1.8 1.4L5 18.6l2.2-.7 1.3.8L9 21h6l.5-2.3 1.3-.8 2.2.7 2.4-4.2-1.8-1.4v-2l1.8-1.4L19 5.4l-2.2.7-1.3-.8L15 3Z"/><circle cx="12" cy="12" r="3"/>',
    play: '<path d="m9 5 11 7-11 7Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-11v2"/>'
  };
  function icon(name) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>'; }
  const calendarIcon=icon('calendar');
  P.torrentIcon = icon('magnet');
  function on(name, callback) { L.Listener.follow(name, callback); }
  function pointer(element) {
    // Register before insertion: stop Lampa's later click adapter from invoking it twice.
    element.on('click',e=>{e.preventDefault();e.stopImmediatePropagation();$(e.currentTarget).trigger('hover:enter');});
    element.on('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();$(e.currentTarget).trigger('hover:enter');}});
    return element;
  }
  function yes(key, fallback = true) { const value = L.Storage.value ? L.Storage.value(key,'') : L.Storage.get(key, fallback); return value === '' || value == null ? fallback : ![false,'false',0,'0','no'].includes(value); }
  function layout() {
    const previous=P.layout,selected=L.Storage.get('lampa_view_layout','auto') || 'auto';
    const agent=ROOT.navigator && ROOT.navigator.userAgent || '';
    const coarse=ROOT.matchMedia?.('(any-pointer:coarse)').matches;
    const touch=ROOT.navigator.maxTouchPoints>0 || 'ontouchstart' in ROOT || coarse;
    const touchMac=/Macintosh/.test(agent) && (ROOT.navigator.maxTouchPoints>1 || coarse);
    const portable=/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(agent) ||
      touchMac;
    const screen=L.Platform && L.Platform.screen;
    const mobile=screen ? screen.call(L.Platform,'mobile') : ROOT.innerWidth<=600;
    // Lampa's screen('tv') also describes desktop browsers. Use its physical
    // TV detector when available, including an explicit false result.
    const detectedTv=L.Platform && typeof L.Platform.tv==='function' ? !!L.Platform.tv() : screen ? screen.call(L.Platform,'tv') : false;
    const tv=detectedTv && !(portable && touch &&
      !/googletv|google tv|mibox|mitv|smart ?tv|android tv|tizen|webos/i.test(agent));
    const tablet=/iPad|Tablet|Android(?!.*Mobile)/i.test(agent) ||
      touchMac;
    document.body.classList.toggle('pt-tablet',selected==='tablet' || selected==='auto' && !tv && tablet);
    P.layout=selected==='tablet' ? 'mobile' : selected==='auto' ? (tv ? 'tv' : portable || mobile || ROOT.innerWidth<=650 ? 'mobile' : 'desktop') : selected;
    ['mobile','tv','desktop'].forEach(mode=>document.body.classList.toggle('pt-'+mode,P.layout===mode));
    document.body.classList.toggle('pt-detail-poster',P.layout!=='mobile' && L.Storage.get('lampa_view_detail_art','logo')==='poster');
    document.body.classList.toggle('pt-touch-captions',P.layout==='mobile' && touch);
    if(previous!==P.layout && appearanceTheme)appearanceTheme.update();
    if(previous!==P.layout && pinnedMenu)pinnedMenu.update();
    if(previous!==P.layout && interfaceLayout)interfaceLayout.update();
    if(previous!==P.layout && P.layout==='mobile')document.querySelectorAll('.pt-hero').forEach(hero=>{
      // A desktop frame height must not constrain the mobile image/panel flow.
      hero.style.height='';const body=hero.querySelector('.pt-hero__body');
      if(body){body.style.fontSize='';body.style.bottom='';}
    });
    document.body.classList.toggle('pt-safari',/Safari\//.test(agent) && !/(?:Chrome|Chromium|Edg|OPR|Android)\//.test(agent));
  }
  let catalogueControl,watchControls;
  function updateCatalogueControl(search=document.querySelector('.head__actions .open--search')){
    const activity=L.Activity.active?.();
    const action=isAnimeHome(activity)?{anime:true,open(button,restore){chooseAnimeCatalogue(L,activity,restore,button);}}:activity?.activity?.component?.minimalCatalogueFilter;
    voiceControl ||= headerVoice(L,icon('mic'),()=>yes('lampa_view_enabled'));
    voiceControl(search);
    catalogueControl ||= headerCatalogue(L);
    catalogueControl(search,yes('lampa_view_enabled') && action);
    watchControls ||= headerWatchControls(L);
    watchControls(search,yes('lampa_view_enabled'));
  }
  function setTheme() {
    layout();
    document.body.classList.add('lampa_view');
    document.body.classList.toggle('card--no-cover',!yes('card_interfice_cover'));
    document.dispatchEvent(new Event('minimal:detail-layout'));
    if(pinnedMenu)pinnedMenu.update();
    if(back)back.update();

    document.body.classList.remove('pt-reduce-motion');
    if (!document.getElementById('lampa_view-lampa-style')) $('<style id="lampa_view-lampa-style">').text(CSS).appendTo('head');
    if(!appearanceTheme)appearanceTheme=appearance(L);
    if(!document.getElementById('lampa-view-navigation'))$('<style id="lampa-view-navigation">').text(NAV_CSS).appendTo('head');
    const enabled = yes('lampa_view_enabled');
    const headActions=document.querySelector('.head__actions');
    const searchAction=headActions && headActions.querySelector('.open--search');
    let homeAction=headActions && headActions.querySelector('.open--home');
    if(enabled && searchAction){
      if(!homeAction){
        homeAction=document.createElement('button');
        homeAction.type='button';
        homeAction.className='head__action selector open--home';
        homeAction.innerHTML=icon('home');
        pointer($(homeAction).on('hover:enter',()=>navigate('home')));
      }
      homeAction.setAttribute('aria-label',lampaViewText('Главная'));
      homeAction.title=lampaViewText('Главная');
      if(homeAction.nextElementSibling!==searchAction)searchAction.before(homeAction);
    }else if(homeAction)homeAction.remove();
    if(headActions && !headActions.querySelector('.open--profile') && L.Account && L.Account.Profile){
      const profile=document.createElement('div');profile.className='head__action selector open--profile';profile.innerHTML=icon('profile');profile.setAttribute('aria-label',lampaViewText('Профиль'));
      pointer($(profile).on('hover:enter',()=>L.Account.Profile.select(()=>L.Controller.toggle('head'))));headActions.appendChild(profile);
    }
    document.querySelectorAll('.head__action.open--search').forEach(node=>{
      node.setAttribute('data-pt-placeholder',lampaViewText('Поиск'));
      if(!node.querySelector('[data-pt-search]')){
        node.innerHTML=icon('search');
        node.firstElementChild.setAttribute('data-pt-search','');
      }
    });
    updateCatalogueControl(searchAction);
    document.querySelectorAll('.head__actions .open--settings').forEach(node=>{
      node.setAttribute('aria-label',lampaViewText('Настройки'));node.setAttribute('role','button');
      if(!node.querySelector('[data-pt-settings]')){node.innerHTML=icon('settings');node.firstElementChild.setAttribute('data-pt-settings','');}
      if(!node._minimalSettingsPointer){pointer($(node));node._minimalSettingsPointer=true;}
      const actions=node.parentElement,anchor=actions.querySelector('.pt-head-watch-controls') || actions.querySelector('.pt-head-catalogue') || actions.querySelector('.pt-head-mic') || actions.querySelector('.open--search');
      if(anchor && anchor.nextElementSibling!==node)anchor.after(node);
      const profile=actions.querySelector('.open--profile');
      if(profile && node.nextElementSibling!==profile)node.after(profile);
    });
    $('.minimal-detail-logo.loaded').each(function(){
      $(this).siblings('.full-start-new__title').toggleClass('pt-hidden',enabled);
    });
    $('.pt-topnav,.pt-mobile-nav,.pt-nav-label,.pt-hero').toggleClass('pt-hidden',!enabled);
    $('.pt-hero').toggleClass('pt-hidden',!enabled || !yes('lampa_view_hero'));
    refreshCarousels();
    const logo = document.querySelector('.head__logo-icon');
    if (logo && !logo.classList.contains('head__logo-halloween')) {
      if (!logo.dataset.lampa_viewOriginal) {
        const original=logo.cloneNode(true);
        original.querySelectorAll('.head__logo-cap,.garland').forEach(node=>node.remove());
        logo.dataset.lampa_viewOriginal = original.innerHTML;
      }
      const ornaments=Array.from(logo.children).filter(node=>node.classList.contains('head__logo-cap') || node.classList.contains('garland'));
      if (enabled) logo.innerHTML = '<span class="pt-brand">LAMPA</span>';
      else logo.innerHTML = logo.dataset.lampa_viewOriginal;
      ornaments.forEach(node=>{if(!logo.contains(node))logo.appendChild(node);});
    }
    if(holidays)holidays.update();
  }
  function navigate(section) {
    if(section==='dorama')section='tv';
    if (section === 'search') return $('.head .open--search').trigger('hover:enter');
    if (section === 'settings') return $('.head .open--settings').trigger('hover:enter');
    if (section === 'home') {
      if(L.Activity.active()?.component==='main')return;
      return L.Activity.push({url:'', title:lampaViewText("Главная"), component:'main', source:L.Storage.get('source','cub') || 'cub', page:1});
    }
    if (section === 'library') {
      const native = $('.menu__item[data-action="favorite"]');
      if (native.length) native.trigger('hover:enter');
      else L.Activity.push({url:'', title:lampaViewText("Медиатека"), component:'bookmarks', page:1});
      return;
    }
    if (section === 'calendar') {
      const native = $('.menu__item[data-action="timetable"]');
      if (native.length) native.first().trigger('hover:enter');
      else L.Noty.show(lampaViewText("Расписание доступно в медиатеке Lampa"));
      return;
    }
    const titles = {movie:lampaViewText("Фильмы"),tv:lampaViewText("Сериалы"),cartoon:lampaViewText("Мультфильмы"),anime:lampaViewText("Аниме"),dorama:lampaViewText("Дорамы"),tvshow:lampaViewText("ТВ-шоу")};
    L.Activity.push({url:section, title:titles[section], component:'category', source:(L.Storage.get('source','tmdb') || 'tmdb'), page:1});
  }
  function shell() {
    if (!$('.pt-topnav').length) {
      const nav = $(lampaViewText("<div class=\"pt-topnav\" role=\"navigation\" aria-label=\"Каталог\">"));
      [['home',lampaViewText("Главная")],['movie',lampaViewText("Фильмы")],['tv',lampaViewText("Сериалы")],['cartoon',lampaViewText("Мультфильмы")],['tvshow',lampaViewText("ТВ-шоу")],['anime',lampaViewText("Аниме")]].forEach(([key,label]) => {
        pointer($('<div class="pt-topnav__item selector" role="button" tabindex="0">').attr('data-section',key).text(label)
          .on('hover:enter', () => navigate(key))).appendTo(nav);
      });
      $('.head__title').before(nav);
    }
    if (!$('.pt-mobile-nav').length) {
      const nav = $(lampaViewText("<nav class=\"pt-mobile-nav\" aria-label=\"Навигация\">"));
      [['home',lampaViewText("Главная"),'home'],['search',lampaViewText("Поиск"),'search'],['calendar',lampaViewText("Расписание"),'calendar'],['library',lampaViewText("Медиатека"),'library'],['settings',lampaViewText("Настройки"),'settings']].forEach(([key,label,glyph]) => {
        $('<div class="pt-mobile-nav__item" role="button" tabindex="0">').attr('data-section',key).html(icon(glyph) + '<span></span>').find('span').text(label).end()
          .on('click', () => navigate(key)).on('keydown', e => {if(e.key === 'Enter') navigate(key);}).appendTo(nav);
      });
      nav.appendTo('body');
    }
    // Keep Lampa's original menu, settings, account and bookmark handlers.
    // Only the native menu's presentation changes to an anchored popover.
    $('.head__menu-icon').addClass('selector').attr({role:'button',tabindex:'0','aria-label':lampaViewText("Меню")})
      .off('hover:enter.minimal').on('hover:enter.minimal',()=>{
        const closing=document.body.classList.contains('menu--open');
        if(closing){document.body.classList.remove('pt-menu-hover');L.Controller.toggle('head');return;}
        if(L.Menu && L.Menu.toggle)L.Menu.toggle();else L.Controller.toggle(closing?'content':'menu');
      });
    const menu=$('.head__menu-icon');
    menu.each(function(){if(this._lampaViewMenuPointer)return;this._lampaViewMenuPointer=true;
      // Native mobile mousedown opens a second Select menu. Route all devices
      // through the same native sidebar controller, once per activation.
      this.addEventListener('mousedown',event=>{if(yes('lampa_view_enabled'))event.stopImmediatePropagation();},true);
      $(this).on('click.lampaViewMenu',event=>{if(!yes('lampa_view_enabled'))return;event.preventDefault();event.stopImmediatePropagation();$(this).trigger('hover:enter');});
    });
    if(!menu.find('[data-pt-menu]').length)menu.html(icon('menu')).find('svg').attr('data-pt-menu','');
    setTheme();
    updateRoute();
  }
  function trimSections(){
    const enabled=yes('lampa_view_enabled');
    if(pinnedMenu)pinnedMenu.exclude();
    if(!enabled)return;
    // Lampa saves even its untouched initial order. Migrate that default once;
    // thereafter both automatic Editor.observe and user edits own the order.
    const nativeActions=['main','feed','movie','cartoon','tv','myperson','catalog','filter','relise','anime','favorite','history','subscribes','timetable','mytorrents'];
    const sequence=Array.from(document.querySelectorAll('.menu .menu__list:first-child .menu__item')).map(node=>nativeActions.indexOf(node.dataset.action)).filter(index=>index>=0);
    const nativeDefault=sequence.every((value,index)=>!index || value>sequence[index-1]);
    const savedOrder=L.Storage.get('menu_sort',[]),customOrder=menuOrdered || Array.isArray(savedOrder) && savedOrder.length>0 && !nativeDefault || !!document.querySelector('.menu-edit-list');
    const home=document.querySelector('.menu__item[data-action="main"] .menu__text');
    const source=L.Storage.get('source','cub') || 'cub',sourceName={cub:'CUB',tmdb:'TMDB',trakt:'Trakt'}[source] || String(source);
    const homeLabel=lampaViewText("Главная")+' - '+sourceName;
    if(home && home.textContent!==homeLabel){
      const previous=home.textContent.trim();
      home.textContent=homeLabel;
      for(const key of ['menu_sort','menu_hide']){
        const saved=L.Storage.get(key,[]);
        if(Array.isArray(saved) && saved.includes(previous))L.Storage.set(key,saved.map(label=>label===previous?homeLabel:label));
      }
    }
    const homeItem=home && home.closest('.menu__item'),movies=document.querySelector('.menu__item[data-action="movie"]');
    if(!customOrder && homeItem && movies && movies.previousElementSibling!==homeItem)movies.before(homeItem);
    const torrents=document.querySelector('.menu__item[data-action="mytorrents"] .menu__ico');
    if(torrents && !torrents.querySelector('[data-minimal-magnet]')){torrents.innerHTML=icon('magnet');torrents.querySelector('svg').setAttribute('data-minimal-magnet','');}
    const settings=document.querySelector('.menu__item[data-action="settings"]');
    let profile=document.querySelector('.menu__item[data-action="minimal_profile"]');
    if(settings && !profile){
      profile=document.createElement('li');profile.className='menu__item selector';profile.dataset.action='minimal_profile';
      profile.innerHTML='<div class="menu__ico">'+icon('profile')+'</div><div class="menu__text"></div>';
      profile.querySelector('.menu__text').textContent=lampaViewText("Профиль");
      pointer($(profile).on('hover:enter.minimalProfile',()=>{
        if(L.Account && L.Account.Profile && L.Account.Profile.select)L.Account.Profile.select(()=>L.Controller.toggle('menu'));
        else $('.head .open--profile').trigger('hover:enter');
      }));
    }
    if(settings && profile && !profile.isConnected)settings.before(profile);
    const series=document.querySelector('.menu__item[data-action="tv"]');
    let cartoons=document.querySelector('.menu__item[data-action="cartoon"]');
    if(!cartoons && series){
      cartoons=document.createElement('li');cartoons.className='menu__item selector';cartoons.dataset.action='cartoon';cartoons.innerHTML=lampaViewText("<div class=\"menu__ico\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><path d=\"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z\"/></svg></div><div class=\"menu__text\">Мультфильмы</div>");
    }
    if(cartoons && !cartoons.dataset.minimalCartoons){cartoons.dataset.minimalCartoons='1';pointer($(cartoons).off('hover:enter').on('hover:enter.minimalCartoons',event=>{event.stopImmediatePropagation();navigate('cartoon');}));}
    let anime=document.querySelector('.menu__item[data-action="anime"]');
    if(!anime && (cartoons || series)){
      anime=document.createElement('li');anime.className='menu__item selector';anime.dataset.action='anime';
      anime.innerHTML='<div class="menu__ico"><svg><use xlink:href="#sprite-anime"></use></svg></div><div class="menu__text"></div>';
      pointer($(anime).on('hover:enter.minimalAnime',()=>navigate('anime')));
      (cartoons || series).after(anime);
    }
    for(const [node,label] of [[anime,'Аниме'],[profile,'Профиль'],[cartoons,'Мультфильмы']]){
      const text=node && node.querySelector('.menu__text'),translated=lampaViewText(label);
      if(text && text.textContent!==translated)text.textContent=translated;
    }
    let shows=document.querySelector('.menu__item[data-action="tvshow"]');
    if(!shows && series){
      shows=document.createElement('li');shows.className='menu__item selector';shows.dataset.action='tvshow';
      shows.innerHTML=lampaViewText("<div class=\"menu__ico\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"15\" rx=\"2\"/><path d=\"m8 2 4 3 4-3m-6 8 5 3-5 3Z\"/></svg></div><div class=\"menu__text\">ТВ-шоу</div>");
    }
    if(shows && !shows.dataset.minimalShows){shows.dataset.minimalShows='1';pointer($(shows).off('hover:enter').on('hover:enter.minimalShows',event=>{event.stopImmediatePropagation();navigate('tvshow');}));}
    // Move only out-of-order nodes: the native menu observer must settle.
    let previous=series;
    for(const node of [shows,cartoons,anime])if(previous && node){if(!node.isConnected || !customOrder && previous.nextElementSibling!==node)previous.after(node);previous=node;}
    document.querySelectorAll('.menu__item,.settings-folder').forEach(node=>{
      const label=(node.querySelector('.menu__text,.settings-folder__name') || node).textContent.trim();
      node.classList.toggle('pt-removed-section',node.matches('.settings-folder') && /^(shots|спорт|расписание)$/i.test(label));
    });
    if(L.SettingsApi.allComponents && L.SettingsApi.removeComponent){
      const components=L.SettingsApi.allComponents();
      Object.keys(components).forEach(key=>{
        if(/shot|sport|timetable/i.test(key))L.SettingsApi.removeComponent(key);
      });
    }
    if(pinnedMenu)pinnedMenu.groups();
    if(!menuOrdered){menuOrdered=true;if(!customOrder){const list=document.querySelector('.menu .menu__list');if(list)L.Storage.set('menu_sort',Array.from(list.querySelectorAll('.menu__text'),node=>node.textContent.trim()));}}
  }
  function updateRoute() {
    const active = L.Activity.active() || {};
    if(active.component==='minimal_sections' && L.Activity.replace){const root=String(active.url || '').split('/')[0],kind=root==='films'?'movie':root==='kids'?'cartoon':'tv';setTimeout(()=>L.Activity.replace({component:'category',url:kind,title:lampaViewText(kind==='movie'?'Фильмы':kind==='cartoon'?'Мультфильмы':'Сериалы'),source:'tmdb',minimal_discovery:{}}),0);return;}
    if(active.component==='category_full' && active.source && active.source!=='tmdb' && /^discover\/(movie|tv)\?/.test(active.url || '') && L.Activity.replace){
      setTimeout(()=>L.Activity.replace({source:'tmdb'}),0);
    }
    const section = active.component === 'main' ? 'home' : active.url || active.component;
    const anime=isAnimeHome(active);
    updateCatalogueControl();
    document.body.classList.toggle('pt-home',active.component==='main');
    document.body.classList.toggle('pt-anime-home',anime);
    document.body.classList.toggle('pt-hero-page',active.component==='main' || anime);
    document.body.classList.toggle('pt-full',active.component==='full');
    document.body.classList.toggle('pt-favorites',/^(favorite|bookmarks)$/.test(active.component || ''));
    document.body.classList.toggle('pt-mobile-poster-pages',/^(favorite|bookmarks|watch_history|category_full)$/.test(active.component || ''));
    $('.pt-topnav__item,.pt-mobile-nav__item').each(function() {this.classList.toggle('active', this.getAttribute('data-section') === section);});
  }
  function openCard(card) {
    L.Activity.push({url:'',component:'full',id:card.id,method:card.media_type || (card.name ? 'tv':'movie'),card,source:card.source || 'tmdb'});
  }
  function hero(event) {
    if (!yes('lampa_view_hero') || !yes('lampa_view_enabled') || !event || !['append','visible','create'].includes(event.type)) return;
    const active=L.Activity.active() || {},object=event.params?.object || active,anime=isAnimeHome(object);
    if (object.component!=='main' && !anime) return;
    const activity=object.activity || active.activity;
    if(!activity || heroes.has(activity) || activity.render().find('.pt-hero').length)return;
    const suitable=card=>card?.backdrop_path && (card.title || card.name) && card.overview;
    let cards;
    if(anime){
      if(activity!==active.activity || !activity.component?.items?.length)return;
      const rows=activity.component.items;
      if(animeMode(L,object)==='shikimori'){
        const watch=rows.find(row=>row.data?.url===SHIKI_WATCH)?.data.results;
        if(!watch?.length)return;
        const key=L.Storage.get('language','ru')+'|'+watch.map(card=>card.id).join(',');
        if(animeHeroFeed?.key===key && (animeHeroFeed.waiting || Date.now()<animeHeroFeed.expires)){
          cards=animeHeroFeed.cards;
          if(!cards.length && animeHeroFeed.waiting)animeHeroFeed.waiting.set(activity,event);
        }else{
          const pending=animeHeroFeed={key,cards:[],waiting:new WeakMap([[activity,event]])};
          shikiHeroCards(watch).then(result=>{
            if(animeHeroFeed!==pending)return;
            pending.cards=result.filter(suitable).slice(0,8);
            const current=pending.waiting.get(L.Activity.active()?.activity);pending.waiting=null;
            pending.expires=Date.now()+(pending.cards.length?300000:30000);
            if(current && pending.cards.length)hero(current);
          });
          return;
        }
      }else{
        const seen=new Set();
        cards=rows.filter(row=>row.data?.url!==ANIME_HISTORY).flatMap(row=>(row.data?.results || []).filter(suitable).map(card=>({...card,source:card.source || row.data.source || object.source || 'tmdb',minimal_anime:true}))).filter(card=>{
          const key=cardKey(card);if(seen.has(key))return false;seen.add(key);return true;
        }).slice(0,8);
      }
    }else cards=(event.data?.results || []).filter(suitable).slice(0,8).map(card=>{
      const source=card.source || event.data.source || object.source || 'tmdb';
      // Native CUB full requests use the row id directly. Share that exact
      // identity with branding, even when title search is ambiguous.
      return source==='cub'?{...card,source,tmdb_id:card.tmdb_id || card.id}:{...card,source};
    });
    if(!cards.length)return;
    // This set guards pending insertion only. Native resize may reuse an
    // activity after removing its content, so a lifetime marker is stale.
    heroes.add(activity);
    setTimeout(()=>{
      heroes.delete(activity);
      const root=activity.render();
      if(!root || root.find('.pt-hero').length || anime && L.Activity.active()?.activity!==activity)return;
      const line=root.find('.items-line').first();
      if(!line.length){heroes.delete(activity);return;}
      const nativeLine=anime?activity.component.items.find(item=>item.render(true)===line[0]):event.line;
      let index=0,item,focus=0;
      const element=$(lampaViewText("<section class=\"pt-hero\" aria-label=\"Подборка фильмов и сериалов\">"));
      if(anime)element.attr('aria-label',lampaViewText('Аниме'));
      const artworkFrame=$('<div class="pt-hero__artwork" aria-hidden="true">').appendTo(element);
      const image=$('<img class="pt-hero__image" alt="" decoding="async">').appendTo(artworkFrame);
      const artworkTransition=heroTransition(image[0]);
      const body=$('<div class="pt-hero__body">').appendTo(element);
      const brandingSlot=$('<div class="pt-hero__branding">').appendTo(body);
      const logo=$('<img class="pt-hero__logo pt-hidden" decoding="async">').appendTo(brandingSlot);
      const title=$('<h1 class="pt-hero__title">').appendTo(brandingSlot);
      const meta=$('<div class="pt-hero__meta">').appendTo(body);
      const studio=$('<img class="pt-hero__studio pt-hidden" decoding="async">').appendTo(meta);
      const metaText=$('<span class="pt-hero__meta-text">').appendTo(meta);
      const overview=$('<p class="pt-hero__overview">').appendTo(body);
      const buttons=$('<div class="pt-hero__actions">').appendTo(body);
      const details=$('<div class="pt-hero__action selector" role="button" tabindex="0">').html(lampaViewText("{0}<span>Подробнее</span>", [icon('info')])).appendTo(buttons);
      const dots=$(lampaViewText("<div class=\"pt-hero__dots\" role=\"group\" aria-label=\"Переключить обложку\">")).appendTo(element);
      let logoToken=0,upgradeTimer,rotation,selectedStudio,animeTimer,animeRevision=0,animeVisible=false;
      function studioLink(){
        const enabled=selectedStudio && Number(selectedStudio.id)>0 && !document.body.classList.contains('pt-tv');
        studio.toggleClass('selector',Boolean(enabled));
        if(enabled)studio.attr({role:'button',tabindex:'0','aria-label':lampaViewText('Проекты {0}',[selectedStudio.name])});
        else studio.removeAttr('role tabindex aria-label');
      }
      function openStudio(){
        if(!selectedStudio || document.body.classList.contains('pt-tv'))return;
        const value=selectedStudio;
        L.Activity.push(value.kind==='network'?{component:'category_full',source:'tmdb',url:'discover/tv',networks:value.id,sort_by:'popularity.desc',title:value.name,page:1,minimal_studio:{...value}}:{component:'company',source:'tmdb',url:item.media_type,id:value.id,title:value.name,minimal_studio:{...value}});
      }
      studio.on('click',event=>{event.preventDefault();event.stopImmediatePropagation();openStudio();}).on('keydown',event=>{if(event.key==='Enter' || event.key===' '){event.preventDefault();event.stopImmediatePropagation();openStudio();}});
      element.on('minimal:hero-layout',studioLink);
      document.addEventListener('minimal:interface-size',studioLink);
      const assets=heroAssets(L,cards,loadLogo,element[0]);
      if(activity.component && activity.component.use)activity.component.use({onDestroy:()=>{clearTimeout(upgradeTimer);clearTimeout(animeTimer);animeRevision++;artworkTransition.dispose();assets.dispose();document.removeEventListener('minimal:interface-size',studioLink);}});
      const requestHeroLayout=()=>element[0].dispatchEvent(new Event('minimal:hero-layout',{bubbles:true}));
      function show(next){
        if(!anime)return paint(next);
        const selected=(next+cards.length)%cards.length,revision=++animeRevision;
        clearTimeout(animeTimer);
        animeTimer=null;
        assets.select(selected);
        const size=artworkSize(L,'backdrop');
        let cover,logoUrl,language,studioValue,committed=false;
        function reveal(){
          if(committed || revision!==animeRevision || cover===undefined)return;
          committed=true;
          clearTimeout(animeTimer);
          if(!cover && animeVisible)return;
          animeVisible=true;
          paint(selected,{cover,logoUrl,language,studioValue});
        }
        function ready(){
          if(committed || revision!==animeRevision || cover===undefined)return;
          if(logoUrl!==undefined && studioValue!==undefined)return reveal();
          if(!animeTimer)animeTimer=setTimeout(reveal,700);
        }
        assets.logo(selected,(url,lang)=>{logoUrl=url;language=lang;ready();});
        assets.studio(selected,value=>{studioValue=value;ready();});
        const loaded=url=>{cover=url || '';ready();};
        const cached=assets.ready(selected,size);
        if(cached)loaded(cached);
        else assets.cover(selected,size,url=>{
          if(revision!==animeRevision)return;
          if(!url && size==='original')assets.cover(selected,'w1280',loaded);
          else loaded(url);
        });
      }
      function paint(next,prepared){
        index=(next+cards.length)%cards.length;
        assets.cancelUpgrade(artworkSize(L,'backdrop')!=='original');
        assets.select(index);
        const selected=index,card=cards[index],kind=watchKind(card);
        item={...card,media_type:kind,source:card.source || 'tmdb'};
        title.text(card.title || card.name);
        const token=++logoToken;
        selectedStudio=null;studio.off('load error').addClass('pt-hidden').removeClass('selector').removeAttr('src alt title role tabindex aria-label data-pt-studio-variant');
        logo.off('load error').addClass('pt-hidden').removeClass('pt-hero__logo--translated').removeAttr('src');title.removeClass('pt-hidden pt-hero__title--translation');
        let brandingStarted=false;
        function branding(){
         if(brandingStarted || token!==logoToken)return;
         brandingStarted=true;
         const renderLogo=(url,language)=>{
          if(token!==logoToken || !url)return;
          const loaded=()=>{if(token===logoToken){const translated=language!==String(L.Storage.get('language','ru') || 'ru').slice(0,2);logo.removeClass('pt-hidden').toggleClass('pt-hero__logo--translated',translated);title.toggleClass('pt-hidden',!translated).toggleClass('pt-hero__title--translation',translated);requestHeroLayout();}};
          logo.attr('alt',card.title || card.name).on('load',()=>{
            loaded();
          }).on('error',()=>{if(token===logoToken){logo.addClass('pt-hidden');title.removeClass('pt-hidden pt-hero__title--translation');requestHeroLayout();}})
            .attr('src',url);
          if(prepared)loaded();
        };
         const renderStudio=value=>{
          if(token!==logoToken || !value)return;
          selectedStudio=value;studioLink();
          studio.off('load error').attr({alt:value.name,title:value.name,referrerpolicy:'no-referrer'}).on('load',()=>{if(token===logoToken){studio.removeClass('pt-hidden');studioContrast(studio[0],L,value);}})
            .on('error',()=>{if(token===logoToken)studio.addClass('pt-hidden');}).attr('src',value.url);
          if(prepared)studio.removeClass('pt-hidden');
        };
         if(prepared){renderLogo(prepared.logoUrl,prepared.language);renderStudio(prepared.studioValue);}
         else{assets.logo(selected,renderLogo);assets.studio(selected,renderStudio);}
        }
        let runtime=Number(card.runtime)||0,currentRelease=card.minimal_shiki_banner_status || (anime && kind==='tv' && card.source==='tmdb'?releaseStatus(card):null);
        const showMeta=()=>{
          const status=currentRelease;
          const season=Number(status?.season || card.last_episode_to_air?.season_number || card.season_number);
          const release=status?releaseCaption(status,0):'';
          const countries=detailCountries(L,cardInfo(L).read(item)).slice(0,5).join(', ');
          const next=[...(anime?[bannerType(item),season>0?lampaViewText('Сезон {0}',[season]):'',release]:[bannerType(item)]),
           countries,bannerYear(item),anime?bannerDuration({...item,runtime}):''].filter(Boolean).join(' · ');
          if(metaText.text()!==next)metaText.text(next);
        };
        showMeta();
        assets.metadata(selected,value=>{
          if(token!==logoToken || !element[0].isConnected)return;
          runtime=value.runtime || runtime;showMeta();
        });
        if(anime && card.source==='minimal_shiki' && kind==='tv' && !currentRelease?.season){
          requestShikiRelease(L,card,(_json,status)=>{
            if(token===logoToken && element[0].isConnected && status){currentRelease=status;showMeta();}
          });
        }
        const tv=document.body.classList.contains('pt-tv');
        if(!tv || prepared)branding();
        overview.text(card.overview);
        clearTimeout(upgradeTimer);
        const size=artworkSize(L,'backdrop');
        const useOriginal=size==='original',ready=!prepared && assets.ready(index,size);let originalShown=!!ready;
        if(prepared){artworkTransition.show(prepared.cover);element.removeClass('pt-hero--pending');}
        else if(ready){artworkTransition.show(ready);branding();}
        else{
          const preview=useOriginal?(tv?'w1280':'w780'):size;
          assets.cover(index,preview,url=>{
            if(token===logoToken && url && !originalShown)artworkTransition.show(url);
            if(tv){branding();if(useOriginal && url)assets.upgrade(selected,'original',original=>{if(token===logoToken && original){originalShown=true;artworkTransition.show(original);}});}
          });
          if(useOriginal && !tv)upgradeTimer=setTimeout(()=>assets.cover(index,'original',url=>{if(token===logoToken && url){originalShown=true;artworkTransition.show(url);}}),300);
        }
        assets.warm(index);
        dots.children().each(function(i){$(this).toggleClass('active',i===index).attr('aria-pressed',String(i===index));});
        requestHeroLayout();
        if(rotation)rotation.refresh();
      }
      const qualityChanged=()=>show(index);
      document.addEventListener('minimal:artwork-quality',qualityChanged);
      if(activity.component && activity.component.use)activity.component.use({onDestroy:()=>document.removeEventListener('minimal:artwork-quality',qualityChanged)});
      cards.forEach((card,i)=>$('<div class="pt-hero__dot selector" role="button" tabindex="0">').attr({'aria-label':lampaViewText("Обложка {0}: {1}", [i+1,card.title || card.name || '']),title:document.body.classList.contains('pt-tv')?null:card.title || card.name}).on('hover:enter',()=>show(i)).appendTo(dots));
      details.on('hover:enter',()=>openCard(item));
      const controls=element.find('.selector');
      pointer(controls);
      controls.on('hover:focus',event=>{focus=controls.index(event.currentTarget);});
      // A swipe changes only the cover; vertical page scrolling remains native.
      let touch,suppressTapUntil=0;
      artworkFrame.removeAttr('aria-hidden');
      artworkFrame.add(brandingSlot).on('click',e=>{if(Date.now()<suppressTapUntil)return;e.preventDefault();e.stopImmediatePropagation();openCard(item);});
      element.on('touchstart',e=>{const t=e.originalEvent.touches[0];touch={x:t.clientX,y:t.clientY};});
      element.on('touchend',e=>{if(!touch)return;const t=e.originalEvent.changedTouches[0],dx=t.clientX-touch.x,dy=t.clientY-touch.y;if(Math.abs(dx)>12 || Math.abs(dy)>12)suppressTapUntil=Date.now()+500;if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.4)show(index+(dx<0?1:-1));touch=null;});
      if(anime)element.addClass('pt-hero--pending');
      line.before(element);show(0);
      // Native fonts and lazy row contents can settle after the initial Line
      // event. Observe their geometry directly; a slide change is not a clock.
      let geometryFrame=0,geometryDisposed=false,keepHeroPosition=false;
      const settleGeometry=()=>{
        if(geometryFrame || geometryDisposed)return;
        geometryFrame=(window.requestAnimationFrame || (fn=>setTimeout(fn,16)))(()=>{geometryFrame=0;if(!element[0].isConnected)return;
          if(nativeLine?.minimalPosterRefresh)nativeLine.minimalPosterRefresh();else requestHeroLayout();
          const active=L.Activity.active() || {},controller=L.Controller.enabled && L.Controller.enabled(),scroll=activity.component && activity.component.scroll;
          const restore=keepHeroPosition;keepHeroPosition=false;if(restore && active.activity===activity && controller && controller.name==='lampa_view_hero' && scroll && scroll.immediate)scroll.immediate(element[0]);
        });
      };
      const resized=()=>{keepHeroPosition=true;settleGeometry();};
      const geometryObserver=window.ResizeObserver?new ResizeObserver(settleGeometry):null;
      if(geometryObserver){geometryObserver.observe(line[0]);geometryObserver.observe(body[0]);}
      element[0].addEventListener('load',settleGeometry,true);window.addEventListener('resize',resized);if(L.Listener)L.Listener.follow('resize_end',resized);
      if(document.fonts && document.fonts.ready)document.fonts.ready.then(settleGeometry);
      settleGeometry();
      if(activity.component && activity.component.use)activity.component.use({onStart:settleGeometry,onDestroy:()=>{geometryDisposed=true;(window.cancelAnimationFrame || clearTimeout)(geometryFrame);if(geometryObserver)geometryObserver.disconnect();element[0].removeEventListener('load',settleGeometry,true);window.removeEventListener('resize',resized);if(L.Listener)L.Listener.remove('resize_end',resized);}});
      if(cards.length>1){
        rotation=carousel(element[0],()=>show(index+1),()=>{
          const active=L.Activity.active() || {},controller=L.Controller.enabled && L.Controller.enabled();
          return active.activity===activity && yes('lampa_view_enabled') && yes('lampa_view_hero')
            && !document.body.matches('.settings--open,.selectbox--open,.menu--open')
            && !/player|select|settings|modal|search|menu/.test(controller && controller.name || '');
        });
        carousels.add(rotation);
        if(activity.component && activity.component.use)activity.component.use({onStart:refreshCarousels,onPause:refreshCarousels,onDestroy:()=>{rotation.dispose();carousels.delete(rotation);}});
      }
      const up=()=>{
        L.Controller.toggle('head');
        const source=anime && document.querySelector('.head .pt-head-catalogue[data-mode="anime"]');
        if(source)L.Controller.collectionFocus(source,source.closest('.head__body'));
      };
      if(L.Controller && nativeLine && nativeLine.use && nativeLine.toggle){
        let firstFocus=true;
        const enterHero=()=>{
          if(!yes('lampa_view_enabled') || !yes('lampa_view_hero'))return up();
          // Returning after a native activity rebuild also consumes the initial entry.
          firstFocus=false;
          const focusControl=()=>{
            const target=controls[focus];
            if(canFocusOrdered(L,target,element[0]))focusOrdered(L,target);
            else L.Controller.collectionFocus(controls.eq(focus),element);
          };
          L.Controller.add('lampa_view_hero',{
            update:activity.component?.scroll?.minimalBrowserScroll?.updateLayer,
            toggle:()=>{
              const component=activity.component;
              if(component && component.scroll && component.scroll.update)component.scroll.update(element[0]);
              L.Controller.collectionSet(element);focusControl();
            },
            left:()=>{if(controls.eq(focus).is('.pt-hero__dot')){const next=(dots.children().index(controls.eq(focus))+cards.length-1)%cards.length;show(next);focus=controls.index(dots.children().eq(next));focusControl();}},
            right:()=>{const next=controls.eq(focus).is('.pt-hero__dot')?(dots.children().index(controls.eq(focus))+1)%cards.length:index;if(controls.eq(focus).is('.pt-hero__dot'))show(next);focus=controls.index(dots.children().eq(next));focusControl();},
            up:()=>{if(controls.eq(focus).is('.pt-hero__dot')){focus=controls.index(details);focusControl();}else up();},
            down:()=>nativeLine.toggle(),
            back:up
          });L.Controller.toggle('lampa_view_hero');
        };
        element[0]._minimalHeroEnter=()=>{focus=controls.index(details);enterHero();};
        nativeLine.use({onlyUp:()=>element.hasClass('pt-hero--pending')?up():enterHero(),onToggle:()=>{if(firstFocus && !anime){firstFocus=false;focus=0;setTimeout(()=>{if((L.Activity.active() || {}).activity===activity && !document.body.matches('.settings--open,.selectbox--open,.menu--open'))enterHero();},0);}}});
        if(!anime && activity.component && activity.component.use){
          activity.component.use({onStart:()=>{if(P.layout!=='mobile')setTimeout(()=>{if((L.Activity.active() || {}).activity===activity)enterHero();},0);}});
          const enabled=L.Controller.enabled && L.Controller.enabled();
          if(enabled && (enabled.name==='content' || enabled.controller && enabled.controller.link===nativeLine) && P.layout!=='mobile'){firstFocus=false;focus=0;enterHero();}
        }
      }
    },0);
  }
  function cardKey(card) {return (card.source || 'tmdb') + ':' + (card.media_type || (card.name ? 'tv':'movie')) + ':' + card.id;}
  async function shikiHeroCards(watch){
    const seen=new Set(),candidates=[];
    for(const card of watch){
      const target=animeTarget(card);
      if(!target)continue;
      const path=target.type+'/'+target.id;
      if(seen.has(path))continue;
      seen.add(path);candidates.push({card,target,path});
    }
    const slides=[];
    for(let i=0;i<Math.min(candidates.length,12) && slides.length<8;i+=3){
      const batch=candidates.slice(i,i+3);
      const results=await Promise.all(batch.map(({card,target,path})=>new Promise(resolve=>{
        const timer=setTimeout(()=>resolve(null),1500);
        const finish=media=>{
          clearTimeout(timer);
          resolve(media?.id===target.id && media.backdrop_path && media.overview?
            {...card,tmdb_id:target.id,backdrop_path:media.backdrop_path,overview:media.overview,
              ...(target.type==='tv'?{minimal_shiki_banner_status:shikiReleaseStatus(card,media)}:{})}:null);
        };
        try{tmdbGet(L,path,{},finish,()=>finish(null));}catch(error){finish(null);}
      })));
      slides.push(...results.filter(Boolean));
    }
    return slides;
  }
  function full(event) {
    if (!event || event.type !== 'complite') return;
    const card = event.data && event.data.movie || event.object && event.object.card;
    if (!card) return;
    const kind = card.media_type || (card.name || card.original_name ? 'tv':'movie');
    lastCard = {...card, media_type:kind};
    if (!card.media_type) inferredPlaybackTypes.add(lastCard);
    const key = cardKey(lastCard);
    if(card.source==='cub' && C.integer(card.tmdb_id)){
      metadata.set(key,lastCard);
      if(metadata.size>32)metadata.delete(metadata.keys().next().value);
    }
    if (!metadata.has(key) && (card.source || 'tmdb') === 'tmdb' && C.integer(card.id)) {
      metadata.set(key,lastCard);
      const request = new L.Reguest(); request.timeout(4500);
      const path = kind + '/' + card.id + '?language=' + (L.Storage.get('language','ru') || 'ru') + '&append_to_response=external_ids,alternative_titles&api_key=' + L.TMDB.key();
      request.silent(L.TMDB.api(path), data => {
        if (data && data.id === card.id) metadata.set(key,{...card,...data,media_type:kind,source:'tmdb'});
      }, () => {});
      if (metadata.size > 32) metadata.delete(metadata.keys().next().value);
    }
  }
  function currentCard(video) {
    const active = L.Activity.active() || {};
    let card = video.card || active.movie || active.card;
    if (!card && /^(full|torrents|lampac|online|alc_auto_view)/.test(active.component || '')) card = lastCard;
    if (!card) return null;
    return metadata.get(cardKey(card)) || card;
  }
  function playURL(video) {
    const copy = {...video};
    // Use the same preferred quality and TorrServer adapter as the native player.
    if (copy.quality && L.Player.getUrlQuality) copy.url = L.Player.getUrlQuality(copy.quality,false) || copy.url;
    if (L.Torserver && L.Torserver.toPlayUrl) copy.url = L.Torserver.toPlayUrl(copy.url);
    return copy;
  }
  function sendContext(video) {
    if (!ROOT.electronAPI || !ROOT.electronAPI.lampa_view) return;
    const card = currentCard(video);
    if (!card) return;
    try {
      const data = C.context(card,playURL(video),playlist.map(playURL));
      P.lastIdentity = data.entries[0] && data.entries[0].identity;
      ROOT.electronAPI.lampa_view.setContext(data);
    } catch(error) {console.warn('Lampa View: metadata transport failed');}
  }
  function bridge() {
    const cub=L.Api?.sources?.cub,nativeFull=cub?.full;
    if(typeof nativeFull==='function')cub.full=function(params,done,...rest){
      const id=C.integer(params?.id);
      if(!id || !['movie','tv'].includes(params.method) || typeof done!=='function')return nativeFull.apply(this,arguments);
      // Only the native CUB full-card adapter returns the TMDB response from
      // the requested route. A CUB-labelled object from elsewhere is unverified.
      return nativeFull.call(this,params,function(result,...args){
        const card=result?.movie;
        if(card?.source==='cub' && C.integer(card.id)===id && !C.integer(card.tmdb_id)){
          result={...result,movie:{...card,tmdb_id:id}};
        }
        return done.call(this,result,...args);
      },...rest);
    };
    function mpvContext(card,video,items,limit) {
      const source = inferredPlaybackTypes.has(card) ? {...card,media_type:undefined} : card;
      return C.context(card,video,items,limit,item=>playbackContentType(source,item));
    }
    mpvLaunch.install(L,ROOT,currentCard,()=>true,lampaViewText,mpvContext);
    P.bridge = !!(ROOT.electronAPI && ROOT.electronAPI.lampa_view);
    if (!P.bridge) return;
    L.Player.listener.follow('create', event => {activeVideo = event.data; playlist=[]; sendContext(event.data);});
    const original = L.Player.playlist;
    L.Player.playlist = function(items) {
      playlist = Array.isArray(items) ? items.slice(0,40) : [];
      if (activeVideo) sendContext(activeVideo);
      return original.apply(this,arguments);
    };
  }
  function settings() {
    L.SettingsApi.addComponent({component:'lampa_view',name:'L A M P A',icon:icon('play'),before:'account'});
    P.searchHistory=searchHistory(L);unifiedSettings(L.SettingsApi,L,version);
    const options=[
      ['lampa_view_hero',lampaViewText('Обложка на главной · Аниме'),lampaViewText("Карусель каждые 10 секунд, ручное переключение и жесты."),true]
    ];
    options.forEach(([name,label,description,value]) => L.SettingsApi.addParam({component:'lampa_view',param:{name,type:'trigger',default:value},field:{name:label,description},onChange:setTheme}));
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'lampa_view_theme',type:'select',values:{minimal:lampaViewText('Тёмная'),glass:lampaViewText('Стекло')},default:'minimal'},field:{name:lampaViewText("Тема интерфейса"),description:lampaViewText("Оформление всей Lampa. Переключается сразу, данные просмотра сохраняются.")},onChange:()=>{if(appearanceTheme)appearanceTheme.update();}});
    artworkTintSetting(L);
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'menu_always',type:'trigger',default:false},field:{name:lampaViewText('Закрепить боковое меню'),description:lampaViewText('Иконки слева. Меню раскрывается при наведении или выборе пультом.')},onChange:()=>pinnedMenu && pinnedMenu.update()});
    darkBackgroundSetting(L);darkSurfaceSetting(L);darkAccentSetting(L);glassToneSetting(L);cardMotionSetting(L);
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'lampa_view_layout',type:'select',values:{auto:lampaViewText("Автоматически"),tv:lampaViewText("Телевизор"),mobile:lampaViewText("Телефон"),tablet:lampaViewText("Планшет"),desktop:lampaViewText("Компьютер")},default:'auto'},field:{name:lampaViewText("Тип устройства"),description:lampaViewText("Авто использует режим экрана Lampa. Планшет — сенсорное управление и адаптация к ширине окна.")},onChange:setTheme});
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'lampa_view_detail_art',type:'select',values:{logo:'Логотип названия',poster:'Постер'},default:'logo'},field:{name:'Карточка фильма: изображение',description:'Что показывать над кнопками «Смотреть» и «Торренты».'},onChange:setTheme});
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'card_interfice_cover',type:'trigger',default:true},field:{name:lampaViewText('Баннер в карточке'),description:lampaViewText('Изображение за логотипом названия. Выключите, чтобы оставить только логотип.')},onChange:setTheme});
    personalScale(L);
    L.SettingsApi.addParam({component:'lampa_view',param:{name:ANINET_SETTING,type:'trigger',default:false},field:{name:lampaViewText('AniNet'),description:lampaViewText('Популярность озвучек Kodik, порядок сезонов и чтение комментариев AniNet.')}});
    L.SettingsApi.addParam({component:'lampa_view',param:{name:NATIVE_COMMENTS_SETTING,type:'trigger',default:true},field:{name:lampaViewText('Комментарии Lampa'),description:lampaViewText('Показывает комментарии и кнопку «Написать» в карточке.')}});
    L.SettingsApi.addParam({component:'lampa_view',param:{name:ANINET_HIDE_NATIVE,type:'trigger',default:false},field:{name:lampaViewText('Скрывать блок комментариев Lampa'),description:lampaViewText('Скрывает блок, если доступны комментарии AniNet для выбранного сезона.')}});
    L.SettingsApi.addParam({component:'lampa_view',param:{name:'minimal_banner_quality',type:'select',values:{medium:lampaViewText("Среднее"),high:lampaViewText("Высокое")},default:'high'},field:{name:lampaViewText("Качество баннеров и обложек"),description:lampaViewText("Общее качество баннеров, фонов загрузки и карточек. Высокое подбирает чёткий размер под экран и использует общий кеш обложек.")},onChange:()=>artwork && artwork.choose()});
  }
  function start() {
    if (initialized || !ROOT.Lampa || !ROOT.jQuery) return;
    initialized=true; L=ROOT.Lampa; $=ROOT.jQuery;
    L.Storage.set('lampa_view_enabled',true);loadLogo=logoLoader(L);
    P.bannerCountries=card=>bannerCountries(card,L.Storage.get('language','ru'),L);
    P.fetchBannerCountries=(card,callback,alive)=>cardInfo(L).fetch(card,callback,alive);
    P.bannerRating=bannerRating;P.bannerType=bannerType;P.bannerYear=bannerYear;P.bannerDuration=bannerDuration;P.movieBannerReadout=movieBannerReadout;P.moviePercentBadge=moviePercentBadge;P.paintBannerFields=paintBannerFields;P.paintWatchCorners=paintWatchCorners;P.watchPlayOutline=watchPlayOutline;P.watchKind=watchKind;
    P.officialBanner=card=>officialBanner(card,artworkSize(L,'detail-backdrop')==='original');
    P.officialEpisodePreview=officialEpisodePreview;
    P.openReadableModal=options=>openReadableModal(L,options);
    P.russianShowPresentation=russianShowPresentation;
    installI18n(L,P);
    const notice=L.Noty?.render?.();
    const noticeNode=notice?.nodeType?notice:notice?.[0];
    const noticeText=noticeNode?.querySelector('.noty__text');
    noticeText?.setAttribute('role','status');
    noticeText?.setAttribute('aria-atomic','true');
    const viewport=window.visualViewport;
    function noticeInsets(){
      const inset=viewport?.scale===1?Math.max(0,innerHeight-viewport.offsetTop-viewport.height):0;
      document.body.style.setProperty('--pt-notice-inset',Math.round(inset)+'px');
    }
    viewport?.addEventListener('resize',noticeInsets);
    viewport?.addEventListener('scroll',noticeInsets);
    noticeInsets();
    welcomeTheme(L);
    installCardWatchMenu(L,()=>yes('lampa_view_enabled'));
    L.Select?.listener?.follow('fullshow',event=>{
      const root=event.html?.[0];
      if(root)root.classList.toggle('pt-action-select',event.active?.title===L.Lang.translate('title_action'));
    });
    P.aniNet=aniNet(L);
    favoriteMenu(L,()=>yes('lampa_view_enabled'));cubBackup(L);
    P.online=onlineState(L);P.providerSeasons=providerSeasons(L);P.kinoapi=kinoapi(L);P.animeBase=animeCatalogue(L,P.kinoapi);P.animeContinuations={find:animeContinuations(L,P.animeBase,P.online),route:kodikRoute,files:continuationFiles};P.animeProviderParts=animeProviderParts(L,P.animeBase,P.online);P.onlineSources=onlineSources(L);P.episodeMetadata=episodeMetadata(L,P.kinoapi,P.animeBase);P.onlineNavigation=onlineNavigation;P.onlineSourceCache=onlineSourceCache(L);
    const history=watchHistory(L);
    P.watchHistory=history;
    P.watchMenu={capture:captureProviderMenu,confirm:confirmWatchReset,playerActions,providerActions,show:showWatchMenu};
    P.hasViewingHistory=card=>!!card && (history.contains(card) || P.online.hasExactProgress(card));
    P.loadLocalizedAnimeLogo=(card,done)=>{
      if(!localizedAnimeTitle(card,String(L.Storage.get('language','ru')).slice(0,2)))return false;
      loadLogo(card,done);return true;
    };
    P.pickTitleLogo=images=>pickLogo(images,String(L.Storage.get('language','ru') || 'ru').slice(0,2));
    P.bannerSeriesCompletion=(card,season,seen)=>bannerSeriesCompletion(L,card,P.online,season,seen);
    layout();interfaceLayout=interfaceSize(L);installTmdb(L);installFullGuard(L);installListGuard(L);torrentEpisodes(L,ROOT);inputs(L);
    artwork=installArtwork(L,()=>yes('lampa_view_enabled'));
    P.sync=progressSync(L,()=>yes('lampa_view_enabled'),P.online);
    P.externalProgress=externalProgress(L,()=>yes('lampa_view_enabled'));
    historyCards(L,()=>yes('lampa_view_enabled'));
    torrentBanner(L,loadLogo);
    torrentSearch(L);
    settings(); bridge(); shell();mobileModalLayer(L);back=installBack(L,$,()=>yes('lampa_view_enabled'));holidays=holidayLayout(L,()=>yes('lampa_view_enabled'));artwork.refresh();
    tvPerformance(()=>yes('lampa_view_enabled'),L);
    glassScene(L,()=>yes('lampa_view_enabled'),color=>appearanceTheme?.chromePalette(color));
    installCubImages(()=>yes('lampa_view_enabled'));
    preservePanelPosition(L,()=>yes('lampa_view_enabled'));
    notices(L,()=>yes('lampa_view_enabled'));
    pinnedMenu=menuLayout(L,()=>yes('lampa_view_enabled'),icon);
    pageScrollbar(L,()=>yes('lampa_view_enabled'));
    on('menu',event=>{if(yes('lampa_view_enabled') && event.type==='action' && ['cartoon','tvshow'].includes(event.action)){if(event.abort)event.abort();navigate(event.action);}});
    trimSections();
    if(L.Storage.listener)L.Storage.listener.follow('change',event=>{if(event.name==='source' || event.name==='language')trimSections();if(event.name==='language')updateCatalogueControl();if(event.name==='lampa_view_enabled'){setTheme();trimSections();}});
    const menu=document.querySelector('.menu');
    if(menu && ROOT.MutationObserver)new ROOT.MutationObserver(trimSections).observe(menu,{childList:true,subtree:true});
    detailQuality=quality(L,$,artwork.prepareCataloguePoster);cacheSettings(L);
    if(L.Api && L.Api.sources && L.Utils && L.Utils.createInstance && L.Maker){
      installTrakt(L);
      P.kinoCatalogue=kinoCatalogue(L,P.kinoapi);const anime=shikimori(L);shikimoriPosters(L,anime);collections(L,anime,P.kinoapi,P.kinoCatalogue);catalogueBrowser(L,artwork.warmCataloguePosters);projectBrowser(L);
    }
    installWheel(L,()=>yes('lampa_view_enabled'));
    on('line',event=>{
      const route=event.data && event.data.url;
      if(event.line && event.line.use && typeof route==='string' && /^discover\/(movie|tv)\?/.test(route) && !event.line._minimalMore){
        event.line._minimalMore=true;
        event.line.use({onlyMore:()=>L.Activity.push({component:'category_full',source:'tmdb',url:route.replace(/([?&])lang=/,'$1language='),title:event.data.title || lampaViewText("Подборка"),page:1})});
      }
      if(event.data && /^(shots|спорт|расписание)$/i.test(String(event.data.title || '').trim())){
        const root=event.line && event.line.render && event.line.render(true);
        if(root)$(root).addClass('pt-removed-section');
      }
    });
    if(L.Settings && L.Settings.listener)L.Settings.listener.follow('open',()=>{
      setTimeout(trimSections,0);
    });
    [[L.Settings,['open','close']],[L.Select,['fullshow','close']],[L.Modal,['fullshow','close']],[L.Player,['create','destroy']],[L.Controller,['toggle']]].forEach(([api,events])=>{
      if(api && api.listener)events.forEach(event=>api.listener.follow(event,()=>{if(carousels.size)setTimeout(refreshCarousels,0);}));
    });
    // Let native content restore its own row, card and scroll after leaving
    // the TV menu via Head. Other entries still start at the banner.
    let menuReturn;
    function homeSelection(){
      const current=L.Activity.active(),activity=current?.activity,component=activity?.component;
      if(current?.component!=='main' || !document.body.classList.contains('pt-tv'))return;
      const row=component?.items?.[component.active],root=row?.render?.(true),card=row?.last?.[0] || row?.last;
      if(root?.isConnected && card?.matches?.('.card.selector:not(.hide)') && root.contains(card))return {activity,row,card};
    }
    if(L.Controller && L.Controller.listener)L.Controller.listener.follow('toggle',event=>{
      if(event.name==='menu')menuReturn=homeSelection();
      else if(event.name!=='head')menuReturn=undefined;
      if(event.name!=='head')return;
      const active=L.Controller.enabled(),head=active && active.controller;
      if(!head || head._minimalHeroDown)return;
      const down=head.down;head._minimalHeroDown=true;
      for(const [direction,step] of [['left',-1],['right',1]]){
        const move=head[direction];
        head[direction]=function(){
          if(yes('lampa_view_enabled') && document.body.classList.contains('pt-tv')){
            const root=document.querySelector('.head .head__body');
            const controls=[...root?.querySelectorAll('.head__backward.pt-back-visible,.head__menu-icon,.open--home,.open--search,.pt-head-mic,.pt-head-catalogue,.open--settings,.open--profile') || []]
              .filter(node=>node.offsetWidth>0).sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);
            const index=controls.findIndex(node=>node.classList.contains('focus')),target=controls[index+step];
            if(index>=0 && root && canFocusOrdered(L,target,root))return focusOrdered(L,target);
          }
          return move?.apply(this,arguments);
        };
      }
      head.down=function(){
        const previous=menuReturn;menuReturn=undefined;
        if(previous && down && yes('lampa_view_enabled')){
          const current=homeSelection();
          if(current?.activity===previous.activity && current.row===previous.row && current.card===previous.card)return down.apply(this,arguments);
        }
        const hero=yes('lampa_view_enabled') && yes('lampa_view_hero') && document.querySelector('.activity--active .pt-hero:not(.pt-hidden)');
        if(hero && hero._minimalHeroEnter)return hero._minimalHeroEnter();
        if(down)return down.apply(this,arguments);
      };
    });
    ROOT.addEventListener('keydown',event=>{
      if(/^(?:Arrow(?:Up|Down|Left|Right)|Tab|Enter| )$/.test(event.key || ''))
        document.documentElement.classList.remove('pt-watch-pointer');
      if(!yes('lampa_view_enabled') || !/^Arrow/.test(event.key || '') ||
        event.target.closest?.('input,textarea,[contenteditable=true]'))return;
      if(document.body.matches('.pt-tv.pt-arrow-navigation'))return;
      if(!document.body.classList.contains('pt-arrow-navigation'))document.body.classList.add('pt-arrow-navigation');
      document.querySelectorAll('.head .hover').forEach(node=>node.classList.remove('hover'));
      document.querySelectorAll('.card.pt-card-pointer').forEach(node=>node.classList.remove('pt-card-pointer'));
      if(document.activeElement?.closest('.head'))document.activeElement.blur();
    },true);
    ROOT.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      document.documentElement.classList.add('pt-watch-pointer');
      document.body.classList.remove('pt-arrow-navigation');
    },{passive:true});
    ROOT.addEventListener('pointerdown',()=>document.documentElement.classList.add('pt-watch-pointer'),{capture:true,passive:true});
    $(document).on('hover:focus.lampaViewHeader','.head .selector',function(){
      document.querySelectorAll('.head .focus,.head .hover').forEach(node=>{if(node!==this)node.classList.remove('focus','hover');});
      if(document.activeElement!==this && document.activeElement?.closest('.head'))document.activeElement.blur();
    });
    let resizeTimer;
    ROOT.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(layout,180);});
    const fill=fillRows(L,()=>yes('lampa_view_enabled'));
    catalogueScroll(L,()=>yes('lampa_view_enabled'),artwork.prepareCataloguePoster);
    on('full',event=>{full(event);if(yes('lampa_view_enabled')){detail(L,event,loadLogo,calendarIcon,detailQuality);if(event.type==='build' && ['persons','discuss'].includes(event.name) && event.item)fill.track(event.item,event.data);}}); on('line',event=>{hero(event);fill(event);});
    function visibleDetail(){
      const active=L.Activity.active() || {},activity=active.activity,link=activity && activity.component;
      if(active.component!=='full' || !link || !link.props || typeof link.props.all!=='function')return;
      const data=link.props.all();if(!data || !data.movie)return;
      const body=activity.render(true);full({type:'complite',object:active,data});
      if(!yes('lampa_view_enabled'))return;
      const node=body && (body.nodeType?body:body[0]);if(!node || node.querySelector('.minimal-detail-header'))return;
      // Extensions can arrive after the cached full-page response, including
      // on Safari. Replay decoration from native props without refetching it.
      (link.items || []).forEach((item,index)=>{const row=(link.rows || [])[index],name=Array.isArray(row)?row[0]:row;if(name==='persons' || name==='discuss'){const value=Array.isArray(row)?row[1]:data;detail(L,{type:'build',name,item,data:value,body,link},loadLogo);fill.track(item,value);}});
      detail(L,{type:'complite',object:active,data,body,link},loadLogo,calendarIcon,detailQuality);
    }
    function visibleHero(){
      const active=L.Activity.active() || {},activity=active.activity,link=activity && activity.component;
      if((active.component!=='main' && !isAnimeHome(active)) || !link)return;
      if(activity.render().find('.pt-hero').length){
        document.dispatchEvent(new Event('minimal:hero-layout'));
        return;
      }
      const line=(link.items || []).find(item=>item.data && Array.isArray(item.data.results));
      if(line){(link.items || []).forEach(item=>{if(item.data && Array.isArray(item.data.results))fill.track(item,item.data);});hero({type:'visible',params:{object:active},line,data:line.data});}
    }
    if(L.Listener)L.Listener.follow('resize_end',()=>setTimeout(visibleHero,0));
    on('activity',event => {
      if (event.type === 'start' || event.type === 'archive') updateRoute();
      if (event.type === 'start') {trimSections();visibleDetail();visibleHero();}
      refreshCarousels();
    });
    visibleDetail();visibleHero();studioCatalogue(L);
    P.ready=true;updateRoute();startup(L,ROOT);
  }
  function ready() {
    if (!ROOT.Lampa) return false;
    if (ROOT.appready) start();
    else ROOT.Lampa.Listener.follow('app',event=>{if(event.type==='ready') start();});
    return true;
  }
  if(!ready()) {
    let attempts=0;
    const timer=setInterval(()=>{if(ready() || ++attempts>=150) clearInterval(timer);},200);
  }
}
