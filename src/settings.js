import {text as lampaViewText} from './i18n.js';
import flag from './storage-flag.js';
import {artworkTintKeys} from './appearance-settings.js';
const PAGES=[
 ['look','Оформление',[['colors','Тема и цвета'],['interface','Интерфейс'],['scale','Масштаб']]],
 ['library','Главная, карточки и поиск',[['artwork','Главная и карточки'],['catalogue','Каталог и поиск']]],
 ['watch','Воспроизведение',[['playback','Онлайн-просмотр'],['languages','Языки и субтитры']]],
 ['connections','Источники и торренты',[['connections','Подключение и данные'],['parser','Торренты и поиск релизов']]],
 ['cache','Хранилище',[['cache']]],
];
const COLOR_SETTINGS=['lampa_view_theme','lampa_view_glass_tone','lampa_view_dark_background','lampa_view_dark_surface','lampa_view_dark_accent',...artworkTintKeys];
const ARTWORK_SETTINGS=['lampa_view_card_motion','lampa_view_hero','lampa_view_detail_art','card_interfice_cover','minimal_banner_quality'];
const ORDER={
 appearance:[...COLOR_SETTINGS,'lampa_view_layout','menu_always',...ARTWORK_SETTINGS],
 catalogue:['minimal_rows','minimal_anime_catalogue','kino_suggest_status','kino_suggest_min_chars','minimal_catalogue_filters_reset'],
 playback:['minimal_online_sources','nova_plus_enabled','nova_plus_quality','nova_plus_auto_switch','nova_plus_probe','nova_plus_meta','nova_plus_source_pos','minimal_aninet_experiment','minimal_aninet_hide_native_comments'],
 languages:['alc_auto_langs','alc_auto_visible_languages','alc_auto_fav_btn','alc_auto_studios_btn','alc_auto_autosubs'],
 parser:['mpv_plus_anime_search','minimal_quality_fallback'],
 services:['minimal_kinoapi','minimal_trakt_client_id'],
 server:['alc_auto_server'],cache:['minimal_clear_search_history','minimal_clear_ratings','minimal_clear_quality'],
 scale:['lampa_view_text_scale','lampa_view_cards_scale','lampa_view_controls_scale','lampa_view_scale_reset'],
};
const LABELS={
 minimal_online_sources:['Источники онлайна','Выберите, какие источники показывать в разделе «Онлайн». Они сгруппированы по языкам.'],
 alc_auto_langs:['Озвучка','Укажите коды языков по порядку, например ru,en. Знак «-» отключает приоритет.'],
 alc_auto_autosubs:['Автосубтитры','Автоматически выбирать первый язык из списка «Субтитры», если он доступен.'],
 alc_auto_server:['Сервер онлайн-источников','Укажите адрес сервера или оставьте поле пустым для автоматического выбора.'],
 lampa_view_glass_tone:['Цвет стекла','Выберите тёмное или светлое стекло. В режиме «Свой» можно настроить яркость.'],
 nova_plus_enabled:['Экран онлайн-просмотра','Показывать единый экран выбора источника, сезона и озвучки. При выключении используется экран самого источника.'],
 nova_plus_quality:['Качество видео','Предпочтительное качество во встроенном плеере. Внешний плеер использует свои настройки.'],
 nova_plus_meta:['Сведения о сериях','Названия, кадры, даты выхода и рейтинги серий из TMDB.'],
 alc_auto_fav_btn:['Любимые озвучки','Озвучки, которые будут предлагаться в первую очередь.'],
 alc_auto_studios_btn:['Названия студий озвучки','Объединение разных написаний одной студии у онлайн-источников.'],
 kino_suggest_status:['Подсказки поиска','Предлагать названия фильмов и сериалов при вводе запроса.'],
 kino_suggest_min_chars:['Длина запроса для подсказок','Количество введённых символов, после которого появляются подсказки.'],
 minimal_banner_quality:['Качество изображений','Баннеры, постеры и фоны загрузки. Высокое качество чётче на большом экране и требует больше трафика.']
};
export function cleanText(text){return typeof text==='string'?text.replace(/[\u2013\u2014]/g,'-').replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi,'').replace(/https?:\/\/(?:t\.me|telegram\.(?:me|org))\/[^\s<]*/gi,'').replace(/Lampa Minimal|Закус[ььи](?: TV)?|Alcopa|ALC Auto|Автопилот|Lampa View|mpv.plus/gi,'').replace(/\s{2,}/g,' ').trim():text;}
function groupOf(d){
 const n=d.param && d.param.name || '',g=d.snack_g;
 if(n==='menu_always')return 'appearance';
 if(n==='minimal_clear_quality' || n==='minimal_clear_ratings' || n==='minimal_clear_search_history')return 'cache';
 if(n==='minimal_quality_fallback')return 'parser';
 if(ORDER.services.includes(n))return 'services';
 if(['alc_auto_fav_btn','alc_auto_studios_btn'].includes(n))return 'languages';
 if(n==='lampa_view_mpv_plus')return 'playback';
 if(/^lampa_view_/.test(n) || n==='card_interfice_cover')return 'appearance';
 if(/minimal_(banner)/.test(n))return 'appearance';
 if(/^nova_plus_(mode|hero|art|logo|focus|fade|fullscreen)/.test(n))return 'appearance';
 if(n==='minimal_online_sources' || n==='minimal_aninet_experiment' || n==='minimal_aninet_hide_native_comments')return 'playback';
 if(/^kino_suggest_|minimal_|recent_rows/.test(n) || ['cards','feed','subs'].includes(g))return 'catalogue';
 if(g==='langs' || /langs|autosubs/.test(n))return 'languages';
 if(g==='server' || /server/.test(n))return 'server';
 if(/^mpv_plus_/.test(n))return 'parser';
 return 'playback';
}
function sectionOf(d){
 const name=d.param.name,group=groupOf(d);
 if(group==='appearance'){
  if(COLOR_SETTINGS.includes(name))return 'colors';
  if(ARTWORK_SETTINGS.includes(name))return 'artwork';
  if(ORDER.scale.includes(name))return 'scale';
  return 'interface';
 }
 if(group==='server' || group==='services')return 'connections';
 return group;
}
const prefix='minimal_settings_',scaleId=prefix+'scale';
const pageRoutes=new Map(PAGES.map(page=>[prefix+page[0],page]));
const ids=new Set([...Object.keys(ORDER).map(id=>prefix+id),...pageRoutes.keys()]);
const owner={appearance:'look',scale:'look',catalogue:'library',playback:'watch',languages:'watch',parser:'connections',server:'connections',services:'connections'};

function fitTvSettings(L){
 let frame=0,watched;
 const property='--pt-tv-settings-height';
 const observer=window.ResizeObserver?new ResizeObserver(schedule):null;
 function schedule(){if(!frame)frame=requestAnimationFrame(fit);}
 function fit(){
  frame=0;
  const panel=document.querySelector('body.lampa_view.pt-tv:not(.pt-mobile).settings--open .settings__content');
  const scroll=panel?.querySelector('.settings__body>.scroll'),list=scroll?.querySelector('.scroll__body');
  if(list!==watched){observer?.disconnect();watched=list;if(list)observer?.observe(list);}
  if(!list)return;
  panel.style.removeProperty(property);
  const viewport=scroll.querySelector('.scroll__content') || scroll,visible=viewport.getBoundingClientRect(),content=list.getBoundingClientRect();
  // The host can offset scroll__body inside scroll__content. Its transform
  // changes with focus, but the unscrolled inset still takes up visible room.
  const inset=Math.max(0,content.top-visible.top-(scroll.Scroll?.position?.() || 0));
  const space=visible.height-inset;
  if(content.height<=space+1)return;
  let end=0;
  for(const row of list.querySelectorAll('.settings-folder,.settings-param')){
   const box=row.getBoundingClientRect(),bottom=box.bottom-content.top;
   if(box.height && bottom<=space+.5)end=Math.max(end,bottom);
  }
  if(!end || space-end<1)return;
  const height=Math.ceil(panel.getBoundingClientRect().height-space+end);
  panel.style.setProperty(property,height+'px');
  const selected=list.querySelector('.selector.focus');
  if(selected && selected.getBoundingClientRect().bottom>viewport.getBoundingClientRect().bottom+1)scroll.Scroll?.update(window.jQuery(selected));
 }
 L.Settings.listener.follow('open',schedule);
 L.Settings.listener.follow('close',schedule);
 window.addEventListener('resize',schedule,{passive:true});
}

export default function unifiedSettings(api,L,version=''){
 if(!api || !api.getParam || !api.allComponents)return;
 const get=api.getParam,all=api.allComponents;
 const isScale=d=>ORDER.scale.includes(d.param.name);
 if(api.addComponent)for(const id of ids){
  const key=id.slice(prefix.length),page=pageRoutes.get(id) || pageRoutes.get(prefix+owner[key]);
  api.addComponent({component:id,name:lampaViewText(key==='scale'?'Масштаб':page[1]),icon:''});
 }
 function params(){
  const source=(get.call(api,'lampa_view') || []).concat(get.call(api,'mpv_plus') || [],get.call(api,'snack') || [],get.call(api,'nova_plus') || []);
  const online=flag(L,'nova_plus_enabled'),seen=new Set();
  return source.filter(d=>{
   const n=d.param && d.param.name || '',text=String(d.field && d.field.name || '');
   if(n==='lampa_view_detail_art' && typeof document!=='undefined' && document.body?.classList.contains('pt-mobile'))return false;
   if(seen.has(n))return false;seen.add(n);
   if(['lampa_view_mpv_plus','lampa_view_enabled','lampa_view_metadata','nova_plus_view','nova_plus_layout','nova_plus_order','minimal_search_filters','mpv_plus_recent_rows'].includes(n))return false;
   if(d.param && d.param.type==='button' && typeof d.onChange!=='function')return false;
   if(['alc_auto_quick_movie','alc_auto_quick_series'].includes(n))return false;
   if(n==='alc_auto_src_btn' && typeof window!=='undefined' && window.LampaView && window.LampaView.onlineSources)return false;
   if(/^alc_auto_(fav_btn|src_btn|studios_btn|langs|visible_languages|autosubs)$/.test(n) && typeof window!=='undefined' && window.lampac_plugin)return false;
   if(n.startsWith('nova_plus_') && n!=='nova_plus_enabled' && !online)return false;
   if(n==='nova_plus_probe' && typeof window!=='undefined' && typeof window.nova_skin_probe_mode==='function'){
    try{if(['external','disabled'].includes(window.nova_skin_probe_mode()))return false;}catch(error){}
   }
   if(['nova_plus_mode','nova_plus_hero','nova_plus_hero_art','nova_plus_fullscreen','nova_plus_art_size','nova_plus_movie_view'].includes(n))return false;
   return d.param && !['title','static'].includes(d.param.type) && !/^snack_open_/.test(n) && !/community|versions|snack_reset|telegram|donat|support|_bot/i.test(n) && !/telegram|тг.бот|телеграм|поддержать|сообщество/i.test(text);
  });
 }
 function present(d,component){
  const label=LABELS[d.param.name],values=d.param.values;
  const name=label?label[0]:cleanText(d.field?.name)?.replace(/\s*[›»]\s*$/,'');
  const description=label?label[1]:cleanText(d.field?.description);
  const param={...d.param};
  if(values){
   param.values={};
   for(const key of Object.keys(values))param.values[key]=lampaViewText(values[key]);
  }
  return {...d,component,param,field:{...d.field,name:lampaViewText(name),description:lampaViewText(description)}};
 }
 function ordered(rows,order){
  const rank=d=>{const i=order.indexOf(d.param.name);return i<0?order.length:i;};
  return rows.sort((a,b)=>rank(a)-rank(b) || String(a.param.name).localeCompare(String(b.param.name)));
 }
 const open=id=>L?.Settings?.create(id);
 api.getParam=function(name){
  if(name==='lampa_view'){
   const available=new Set(params().map(sectionOf));
   const info={component:name,param:{name:'lampa_view_version',type:'static'},field:{name:lampaViewText('Версия {0}',[version])},onRender:item=>item.removeClass('selector').attr('data-name','lampa_view_version')};
   return PAGES.filter(([, ,sections])=>sections.some(([key])=>available.has(key))).map(([id,title])=>({component:name,param:{name:prefix+'open_'+id,type:'button'},field:{name:lampaViewText(title)},onChange:()=>open(prefix+id)})).concat(info);
  }
  if(pageRoutes.has(name)){
   const available=new Map();
   for(const row of params()){
    const section=sectionOf(row);
    if(!available.has(section))available.set(section,[]);
    available.get(section).push(row);
   }
   const page=pageRoutes.get(name);
   return page[2].flatMap(([section,label])=>{
    const order=section==='connections'?[...ORDER.server,...ORDER.services]:ORDER[section] || ORDER.appearance;
    const rows=ordered(available.get(section) || [],order).map(d=>present(d,name));
    return label && rows.length?[{component:name,param:{name:prefix+'section_'+section,type:'title'},field:{name:lampaViewText(label)}},...rows]:rows;
   });
  }
  if(name===scaleId)return params().filter(isScale).map(d=>present(d,name));
  if(ids.has(name)){
   const available=params();
   const rows=ordered(available.filter(d=>prefix+groupOf(d)===name && !isScale(d)),ORDER[name.slice(prefix.length)]).map(d=>present(d,name));
   if(name===prefix+'appearance' && available.some(isScale)){
    const at=rows.findIndex(d=>d.param.name==='lampa_view_layout');
    rows.splice(at<0?0:at+1,0,{component:name,param:{name:prefix+'open_scale',type:'button'},field:{name:lampaViewText('Масштаб'),description:lampaViewText('Текст, кнопки и карточки · 80–200%')},onChange:()=>open(scaleId)});
   }
   return rows;
  }
  return get.apply(this,arguments);
 };
 api.allComponents=function(){
  const entries=all.apply(this,arguments),out={};
  Object.keys(entries).forEach(key=>{if(key!=='mpv_plus' && key!=='nova_plus' && !/^snack(?:_|$)/.test(key) && !ids.has(key))out[key]=key==='lampa_view'?{...entries[key],name:'L A M P A'}:entries[key];});
  return out;
 };
 if(L && L.Settings && L.Settings.create){
  if(L.Settings.listener)fitTvSettings(L);
  if(L.Settings.listener)L.Settings.listener.follow('open',event=>{
   const node=event?.body?.nodeType?event.body:event?.body?.[0];
   if(node && (event.name==='lampa_view' || ids.has(event.name)))node.classList.add('minimal-settings');
   if(node && event.name==='lampa_view')node.classList.add('pt-plugin-settings-home');
  });
  const create=L.Settings.create;
  L.Settings.create=function(name,options){
   const aliases={snack:'lampa_view',mpv_plus:prefix+'parser',snack_watch:prefix+'playback',snack_langs:prefix+'languages',snack_server:prefix+'server',snack_cards:prefix+'catalogue',snack_feed:prefix+'catalogue',snack_subs:prefix+'catalogue'};
   aliases.nova_plus=prefix+'playback';const target=aliases[name] || name;
   if(ids.has(target) && !options?.onBack){
    const key=target.slice(prefix.length),page=owner[key] || key;
    options={...options,onBack:()=>{
     if(target===scaleId){L.Settings.create(prefix+'appearance');return;}
     const last_index=api.getParam('lampa_view').findIndex(row=>row.param.name===prefix+'open_'+page);
     L.Settings.create('lampa_view',{last_index});
    }};
   }
   return create.call(this,target,options);
  };
 }
}
