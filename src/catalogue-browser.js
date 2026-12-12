import {openedPreview} from './preview-fill.js';
import {locale,text as t} from './i18n.js';
import {cataloguePlan} from './catalogue.js';
import {canonicalCountry,countryTitle,discoveryOptions,discoveryPlan} from './discovery-model.js';
import {DISCOVERY_SOURCE} from './discovery-source.js';
import filterSheet from './catalogue-filter-sheet.js';

export const BROWSE_KINDS=['movie','tv','cartoon','tvshow'];
export function browseOptions(kind,date=new Date()){
 const options=discoveryOptions(kind,date);
 const collections=cataloguePlan(kind,'standard',date).filter(row=>!row.key.startsWith('genre-') && (!row.minimal_default_hidden || ['votes','mixed-votes'].includes(row.key)) && row.key!=='popular' && row.key!=='mixed-popular' && !(kind==='tvshow' && row.key==='watch'));
 // Extend only the existing category filter. Home rows and the sidebar stay independent.
 if(['movie','cartoon'].includes(kind)){
  const revenue=discoveryPlan(kind,{sort:'revenue',format:'movie'},date)[0];
  if(revenue)collections.push({...revenue,key:'revenue',title:t('Кассовые сборы')});
 }
 const seen=new Set();
 return {collections:collections.filter(row=>{const key=JSON.stringify(row.discovery);if(seen.has(key))return false;seen.add(key);return true;}),countries:options.countries,genres:options.genres.filter(g=>kind==='movie'?g.genre!==16:kind==='tv'?![16,99,10762,10763,10764,10767].includes(g.genre):true)};
}
export const browseSorts=(kind,type)=>discoveryOptions(kind).sorts.filter(([key])=>key!=='revenue' || type!=='tv').map(([key,title])=>[key,key==='popular'?'Популярные':key==='new'?'Новые':title]);
export function yearRange(value,date=new Date()){
 const match=String(value || '').trim().match(/^(\d{4})(?:\s*[-–—:]\s*(\d{4}))?$/);
 if(!match)return '';
 const from=Number(match[1]),to=Number(match[2] || match[1]);
 return from>=1870 && to>=from && to<=date.getFullYear()?from+'-'+to:'';
}
function genresForType(options,type){
 return type?options.genres.filter(genre=>genre.formats.includes(type)):options.genres;
}
export function browseState(kind,value={},date=new Date()){
 const options=browseOptions(kind,date);
 const selectedCountry=canonicalCountry(value.country || /^country-([A-Z]{2})$/.exec(value.collection || '')?.[1]);
 const country=options.countries.some(([code])=>code===selectedCountry)?selectedCountry:'';
 const collection=options.collections.find(r=>r.key===value.collection);
 const scopedType=collection?.discovery.type;
 const sort=browseSorts(kind,scopedType).some(([key])=>key===value.sort)?value.sort:'';
 const type=(sort || collection?.discovery.sort)==='revenue'?'movie':scopedType;
 const genre=genresForType(options,type).some(g=>g.id===String(value.genre))?String(value.genre):'';
 return {collection:collection?.key || '',genre,sort,period:yearRange(value.period,date),country};
}
export function browseSpec(kind,value={},date=new Date()){
 const state=browseState(kind,value,date),options=browseOptions(kind,date),row=options.collections.find(r=>r.key===state.collection);
 const spec={ordered:true,kind,type:kind==='cartoon'?'':kind==='movie'?'movie':'tv',country:'',genre:'',network:0,company:0,hero:'',...(row && row.discovery || {})};
 spec.sort=state.sort || row?.discovery.sort || 'popular';
 // Box office is a film statistic, including animated feature films.
 if(spec.sort==='revenue'){spec.type='movie';spec.network=0;}
 if(state.genre)spec.genre=state.genre;
 if(state.country)spec.country=state.country;
 spec.period=state.period;
 // Trending endpoints cannot filter or sort. Use Discover once parameters change.
 if(spec.feed==='trending' && (state.country || state.genre || state.period || state.sort))delete spec.feed;
 return spec;
}

// Shared native-grid controls. Their controller also handles the first row on TV.
export function gridControls(L,item,object,buttons,{className='minimal-catalogue-controls',focusStart=true}={}){
 const bar=document.createElement('nav'),$=window.jQuery;bar.className=className;bar.setAttribute('aria-label',t('Параметры каталога'));
 let index=Math.max(0,Math.min(buttons.length-1,Number(object.minimal_filter_focus)||0)),disposed=false;
 const nodes=buttons.map((choice,i)=>{const button=document.createElement('button');button.type='button';button.className='minimal-catalogue-control selector';button.textContent=choice.title;button.setAttribute('aria-label',choice.label || choice.title);if(choice.selected!=null)button.setAttribute('aria-pressed',String(choice.selected));
  if(choice.dialog){
   button.classList.add('minimal-catalogue-filter-trigger');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
   if(choice.count){const count=document.createElement('span');count.className='minimal-catalogue-filter-count';count.textContent=choice.count;count.setAttribute('aria-hidden','true');button.appendChild(count);}
  }
  const choose=()=>{index=i;choice.choose(i,button);};$(button).on('keydown',event=>{if(event.key==='Enter' || event.key===' ')event.preventDefault();}).on('hover:focus',()=>{index=i;}).on('hover:enter',choose).on('click',event=>{event.preventDefault();event.stopImmediatePropagation();choose();});bar.appendChild(button);return button;});
 function focus(){if(disposed)return;if(item.scroll.minimalBrowserScroll)item.scroll.minimalBrowserScroll.revealStart();else item.scroll.update(bar,false);L.Controller.collectionSet(bar);L.Controller.collectionFocus(nodes[index],bar);}
 let filtering=focusStart;
 function toggle(){filtering=true;L.Controller.toggle('content');}
 item.use({onEmpty(){filtering=true;},onCreate(){item.scroll.prepend(bar);item.render(true).classList.add('minimal-catalogue-grid');},onController(controller){const original=controller.toggle,up=controller.up,down=controller.down,left=controller.left,right=controller.right;
  controller.toggle=function(){if(filtering)focus();else{original.apply(this,arguments);if(item.last)L.Controller.collectionFocus(item.last,item.scroll.render(true));}};
  controller.down=function(){if(!filtering)return down.apply(this,arguments);if(item.items.length){filtering=false;item.last=item.items[0].render(true);controller.toggle();}};
  controller.up=function(){if(filtering)return L.Controller.toggle('head');const first=item.items[0] && item.items[0].render(true),last=item.last;if(!last || !first || last.offsetTop===first.offsetTop){filtering=true;focus();}else up.apply(this,arguments);};
  controller.left=function(){if(!filtering)return left.apply(this,arguments);index=Math.max(0,index-1);focus();};controller.right=function(){if(!filtering)return right.apply(this,arguments);index=Math.min(nodes.length-1,index+1);focus();};
 },onDestroy(){disposed=true;nodes.forEach(node=>$(node).off());bar.remove();}});
 return {bar,toggle};
}

export default function catalogueBrowser(L,warmPosters){
 if(!L.Component || !L.Component.get)return;
 const Category=L.Component.get('category'),Full=L.Component.get('category_full'),list=L.Api.list;
 const warmed=new WeakMap();
 function warmNext(params,json,load){
  const active=L.Activity.active(),page=Number(json?.page || params.page)||1;
  if(!active || active!==params && active.activity?.component?.object!==params ||
     !document.body.matches('.lampa_view.pt-desktop') || document.hidden ||
     !(Number(json?.total_pages)>page) || !json?.results?.length || warmed.get(active)===page)return;
  warmed.set(active,page);
  setTimeout(()=>{
   if(L.Activity.active()!==active || document.hidden || Number(params.page || 1)!==page || params.minimal_browse_cancelled)return;
   load(page+1,next=>{
    if(L.Activity.active()===active && Array.isArray(next?.results))warmPosters?.(next.results,active.activity?.component?.body,()=>L.Activity.active()===active);
   },()=>{if(warmed.get(active)===page)warmed.delete(active);});
  },80);
 }
 L.Api.list=function(params,ok,fail){
  const home=openedPreview(L,params,(request,done,error)=>list.call(this,request,done,error));
  if(home)return home(params,ok,fail);
  if(!params.minimal_browse_kind && params.source!==DISCOVERY_SOURCE){
   const source=L.Api.sources[params.source],[path,search]=String(params.url || '').split('?'),query=new URLSearchParams(search || '');
   const anime=params.source==='tmdb' && ['discover/tv','discover/movie'].includes(path) &&
    query.get('with_original_language')==='ja' && (query.get('with_genres') || '').split(',').includes('16');
   if(params.component!=='category_full' || !source?.list || !(anime || params.source==='minimal_shiki'))return list.apply(this,arguments);
   return list.call(this,params,json=>{
    ok(json);
    warmNext(params,json,(page,done,error)=>source.list({...params,page},done,error));
   },fail);
  }
  const url=params.minimal_browse_kind?JSON.stringify(browseSpec(params.minimal_browse_kind,params.minimal_browse)):params.url;
  const load=(page,done,error)=>L.Api.sources[DISCOVERY_SOURCE].list({url,page,minimal_cancelled:()=>!!params.minimal_browse_cancelled},done,error);
  return load(params.page,json=>{
   if(params.minimal_browse_cancelled)return;
   const active=L.Activity.active(),grid=active?.activity?.component;
   if(grid?.object===params)grid.total_pages=json.total_pages;
   ok(json);
   warmNext(params,json,load);
  },fail);
 };
 function alphabetical(values){
  const collator=new Intl.Collator(locale(),{sensitivity:'base'});
  return values.sort((a,b)=>collator.compare(a.title,b.title));
 }
 const sortTitles=(kind,type)=>Object.fromEntries(browseSorts(kind,type).map(([key,title])=>[key,t(title)]));
 L.Component.add('category_full',function(object){
  const item=new Full(object);
  if(object.source!==DISCOVERY_SOURCE)return item;
  let spec;try{spec=JSON.parse(object.url);}catch(error){return item;}
  if(spec.kind!=='dorama')return item;
  const sort=sortTitles('dorama');
  const controls=gridControls(L,item,object,[{title:sort[spec.sort] || sort.popular,choose(){
   L.Select.show({title:t('Сортировка'),items:alphabetical(Object.keys(sort).map(value=>({value,title:sort[value],selected:value===spec.sort}))),
    onSelect({value}){L.Activity.replace({url:JSON.stringify({...spec,sort:value}),page:1,minimal_browse_cancelled:false});},
    onBack:()=>controls.toggle()});
  }}],{focusStart:false});
  item.use({onDestroy(){object.minimal_browse_cancelled=true;}});
  return item;
 });
 L.Component.add('category',function(object){
  const kind=object.url || object.cat;if(!BROWSE_KINDS.includes(kind))return new Category(object);
  object.minimal_browse_kind=kind;object.minimal_browse_cancelled=false;object.minimal_browse=browseState(kind,object.minimal_browse || L.Storage.get('minimal_catalogue_filters_'+kind,{}));
  const item=new Full(object),state=object.minimal_browse,options=browseOptions(kind),spec=browseSpec(kind,state);
  const fields=['genre','sort','period','country'];
  const defaults=value=>browseSpec(kind,{collection:value.collection});
  const reset=label=>({title:t(label),value:''});
  const countries=options.countries.map(([code])=>({title:countryTitle(code),value:code}));
  function choices(draft){
   const active=browseSpec(kind,draft),base=defaults(draft);
   const collection=options.collections.find(row=>row.key===draft.collection);
   const sorts=sortTitles(kind,collection?.discovery.type);
   const genres=genresForType(options,active.type).map(g=>({title:t(g.name),value:g.id}));
   return [
    {key:'collection',title:t('Подборки'),values:[reset('Все подборки'),...alphabetical(options.collections.map(row=>({title:row.title,value:row.key})))]},
    {key:'sort',title:t('Сортировка'),values:[{value:'',title:sorts[base.sort] || sorts.popular},...alphabetical(Object.keys(sorts).filter(value=>value!==base.sort).map(value=>({value,title:sorts[value]})))]},
    {key:'genre',title:t('Жанр'),values:[reset('Все жанры'),...alphabetical(genres)]},
    {key:'period',title:t('Год'),year:true,values:[]},
    {key:'country',title:t('Страна'),values:[{value:'',title:base.country?countryTitle(base.country):t('Все страны')},...alphabetical(countries.filter(row=>row.value!==base.country))]},
   ].map(field=>({...field,value:fields.includes(field.key) && active[field.key]===base[field.key]?'':draft[field.key]}));
  }
  const normalize=change=>browseState(kind,change);
  const sheet=filterSheet(L,state,choices,normalize);
  const count=Number(Boolean(state.collection))+fields.filter(field=>spec[field]!==defaults(state)[field]).length;
  item.minimalCatalogueFilter={count,open(trigger,restore){
   sheet.open(trigger,change=>{
    const next=normalize(change),baseline=defaults(next);
    for(const field of fields)if(next[field]===baseline[field])next[field]='';
    if(next.collection!==state.collection || JSON.stringify(browseSpec(kind,next))!==JSON.stringify(spec)){
     L.Storage.set('minimal_catalogue_filters_'+kind,next);
     L.Activity.replace({minimal_browse:next,page:1});
    }
    restore();
   },restore);
  }};
  item.use({
   onCreate(){
    item.render(true).classList.add('minimal-catalogue-grid');
    if(document.body.matches('.pt-mobile:not(.pt-tablet)'))item.body.classList.add('minimal-browse-phone-grid','pt-more-poster-grid','pt-poster-grid');
   },
   onController(controller){
    const up=controller.up;
    controller.up=function(){
     const first=item.items[0]?.render(true),last=item.last;
     const trigger=document.querySelector('.head .pt-head-catalogue[data-mode="filters"]');
     if(!trigger || first && last && first.offsetTop!==last.offsetTop)return up?.apply(this,arguments);
     item.scroll.minimalBrowserScroll?.revealStart();
     L.Controller.toggle('head');
     L.Controller.collectionFocus(trigger,trigger.closest('.head__body'));
    };
   },
   onPause:sheet.dismiss,
   onDestroy(){sheet.dismiss();object.minimal_browse_cancelled=true;}
  });
  return item;
 });
}
