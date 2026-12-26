import {readCache,writeCache} from './transient-cache.js';
import {text as lampaViewText} from './i18n.js';
import {isAnime} from './metadata.js';
import cardInfo,{releaseYear} from './card-info.js';
import {seriesName} from './shikimori-match.js';
import {animeReleaseMatches,qualityCacheKey} from './anime-release.js';
import onlineQuality,{cardReleaseQuality,qualityLabel,releaseTypeLabel} from './online-quality.js';
import cacheControl from './cache-control.js';
import badgeLayout from './badge-layout.js';
import flag from './storage-flag.js';
import seriesStatus from './series-status.js';
import posterSelection from './poster-selection.js';
import {activeCard,scrollingCard,preparingCard,observeCard,forgetCard} from './card-activity.js';
import {CONTINUE,ANIME_HISTORY} from './continue-watching.js';
import historyQuality,{historyQualityKey} from './history-quality.js';
import {mobileGridFit} from './poster-size.js';
export function parserBase(configured,protocol){
 const value=String(configured || '').trim();
 if(!value || /^[a-z]+:\/\//i.test(value) && !/^https?:\/\//i.test(value))return '';
 return (/^https?:\/\//i.test(value)?value:(protocol==='https:'?'https://':'http://')+value.replace(/^\/\//,'')).replace(/\/$/,'');
}
export function matchesSeason(card,title){
  const season=Number(card.last_episode_to_air?.season_number || card.season_number);
  if(!(season>0) || card.source==='minimal_shiki' || card.minimal_anime_release)return true;
  const match=String(title).match(/(?:\bs|сезон(?:ы)?[ :№.]*|season[ :.]*)0*(\d{1,2})(?:\s*[-–—]\s*s?0*(\d{1,2}))?(?!\d)|(?:^|\s)(\d{1,2})\s*сезон/i);
  if(match){
   const start=Number(match[1] || match[3]),end=Number(match[2]) || start;
   if(start<=season && season<=end)return true;
   return false;
  }
  return season===1;
}
// Visible cards only, two requests at a time, bounded cache; use the user's parser.
export default function quality(L,$,preparePoster){
  const info=cardInfo(L),hydrating=new WeakSet(),status=seriesStatus(L,node=>badges.schedule(node),historyPoster,info.shareRelease),badges=badgeLayout(status);
  const cache=new Map(),pending=new Map(),queue=[],tracked=new Map(),nodes=new WeakMap(),visible=new Set(),deferred=new Set(),releases=new Map(),overflow=new Set(),retries=new Set(),remembered=new WeakSet();let running=0,timer,saveTimer,generation=0,painted=new WeakMap();
  const cardIdentities=new WeakMap(),historyNodes=new WeakSet(),historyCards=new Map(),grades=historyQuality(L,key=>{
    for(const [node,item] of tracked){
      if(cardIdentities.get(node)===key && activeCard(node))schedule(item);
    }
  });
  function historyPoster(node){
    if(historyNodes.has(node))return true;
    const active=L.Activity?.active?.();
    return active?.component==='watch_history' || active?.component==='category_full' &&
      active.source==='minimal_continue' && [CONTINUE,ANIME_HISTORY].includes(active.url);
  }
  function savedCard(node){
    if(historyNodes.has(node))return true;
    if(!node.closest('.activity--active'))return false;
    const active=L.Activity?.active?.();
    return active && (['watch_history','favorite','bookmarks'].includes(active.component) ||
      active.component==='category_full' && active.source==='minimal_continue' && [CONTINUE,ANIME_HISTORY].includes(active.url));
  }
  const storage='minimal_quality_v2',valid=entry=>entry && Date.now()-entry.time<(entry.q?21600000:120000);
  const saved=L.Storage && readCache(L,storage,[]);if(Array.isArray(saved))saved.slice(-400).forEach(pair=>{if(Array.isArray(pair) && typeof pair[0]==='string' && valid(pair[1]))cache.set(pair[0],pair[1]);});
  const save=()=>{clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(L.Storage && L.Storage.set)writeCache(L,storage,Array.from(cache.entries()));},250);};
  const observer=typeof window.IntersectionObserver==='function'?new window.IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const item=tracked.get(target);if(!item)continue;
      if(isIntersecting && activeCard(target)){
        visible.add(target);badges.track(target);schedule(item);
      }else{
        visible.delete(target);badges.forget(target);
      }
    }
  },{rootMargin:Math.min(1200,Math.max(600,window.innerHeight || 540))+'px'}):null;
  function track(item,node){
    if(tracked.has(node))return;
    preparePoster?.(node,item.data);
    tracked.set(node,item);nodes.set(item,node);observeCard(node);
    if(typeof $==='function')$(node).on('hover:focus.lampaViewQuality hover:hover.lampaViewQuality hover:touch.lampaViewQuality',()=>schedule(item));
    if(observer)observer.observe(node);else badges.track(node);
  }
  function forget(item){
    deferred.delete(item);releases.delete(item);overflow.delete(item);
    const node=nodes.get(item);if(!node)return;
    if(observer)observer.unobserve(node);visible.delete(node);forgetRating(node);historyNodes.delete(node);historyCards.delete(node);badges.forget(node);forgetCard(node);
    if(typeof $==='function')$(node).off('.lampaViewQuality');tracked.delete(node);nodes.delete(item);
  }
  function revisit(){
    if(observer){for(const node of visible){const item=tracked.get(node);if(item && node.isConnected)deferred.add(item);}}
    else for(const [node,item] of tracked)if(node.isConnected)deferred.add(item);
    if(!timer && deferred.size && !document.body.classList.contains('pt-tv-busy'))timer=setTimeout(flush,100);
  }
  const norm=s=>String(s || '').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9\u3040-\u30ff\u3400-\u9fff]/g,'');
  const label=qualityLabel;
  const metadataQuality=cardReleaseQuality;
  function paintCaption(node,data){
    const title=node.querySelector('.card__title'),text=data.title || data.name || '';
    if(title && text && title.textContent!==text)title.textContent=text;
    const year=releaseYear(data);if(!year || !title)return title;
    let age=node.querySelector('.card__age');
    if(!age){age=document.createElement('div');age.className='card__age';}
    // Late metadata belongs before the reserved watch footer, not after it.
    if(age.parentNode!==title.parentNode || age.previousElementSibling!==title)title.parentNode.insertBefore(age,title.nextSibling);
    if(age.textContent!==year)age.textContent=year;
    return title;
  }
  function measureCaption(title,clamp){
    return title && clamp?Math.ceil(parseFloat(window.getComputedStyle(title).fontSize)*1.4):0;
  }
  function sizeCaption(title,line){
    if(!title)return;
    const value=line>0?line+'px':'';
    if(title.style.getPropertyValue('--pt-caption-line')!==value){
      if(value)title.style.setProperty('--pt-caption-line',value);
      else title.style.removeProperty('--pt-caption-line');
    }
  }
  function paint(node,q,identity){
    if(!q || !activeCard(node))return;
    if(scrollingCard(node) && !preparingCard(node)){const item=tracked.get(node);if(item)schedule(item);return;}
    const view=node.querySelector('.card__view');if(!view)return;
    // Native quality may be rendered before or after our asynchronous result.
    // Claim the slot so CSS also suppresses native badges inserted later.
    node.classList.toggle('pt-has-quality',true);
    let badge=view.querySelector('.pt-quality');
    if(!badge){badge=document.createElement('span');badge.className='pt-quality';view.appendChild(badge);}
    badge.dataset.identity=historyCards.get(node)?.savedKey || identity || cardIdentities.get(node) || '';
    if(badge.textContent!==q)badge.textContent=q;
    const data=tracked.get(node)?.data;
    if(data){if(identity)painted.set(data,{identity,q});else painted.delete(data);}
    const title=lampaViewText("Качество доступного релиза");if(badge.title!==title)badge.title=title;
    badges.schedule(node);
  }
  const readyCard=node=>activeCard(node) && (!document.body.matches('.pt-wheel-active,.pt-tv-busy') && !scrollingCard(node) || preparingCard(node));
  function drain(){
    while(running<(document.body.classList.contains('pt-tv')?1:2) && queue.length){
      const index=queue.findIndex(job=>job.nodes.some(readyCard) || !job.nodes.some(activeCard));
      if(index<0)return;
      const job=queue.splice(index,1)[0];if(!job.nodes.some(activeCard)){pending.delete(job.key);continue;}
      running++;let attempts=0,expanded=false;const tried=new Set();
      let finished=false,fallbackStarted=false;
      const finish=(q,verifiedRelease=true)=>{
        if(finished || job.generation!==generation)return;
        finished=true;pending.delete(job.key);running--;
        if(q!==undefined){
          if(!job.history){
            cache.set(job.key,{q,time:Date.now()});save();
            if(cache.size>400)cache.delete(cache.keys().next().value);
          }
          // The result belongs to the identity that issued this request. The older
          // catalogue cache can also group display aliases, so do not promote them.
          const target=job.history?job.savedKey:job.identity;
          if(target && verifiedRelease && (q || job.history))grades.set(target,q);
          const quality=job.history?grades.getExact(job.identity)?.q || grades.get(target)?.q:q;
          job.nodes.forEach(node=>{if(!job.history || historyCards.get(node)?.savedKey===target)paint(node,quality,grades.getExact(job.identity)?.q===quality?job.identity:'');});
        }
        drain();
        const next=overflow.values().next().value;if(next){overflow.delete(next);schedule(next);}
      };
      const fallback=()=>{
        if(finished || fallbackStarted || job.generation!==generation)return;
        if(!job.nodes.some(activeCard))return finish();
        fallbackStarted=true;
        // Alloha's title-level metadata does not verify a particular MAL release.
        const release=job.data.source==='minimal_shiki' || !!job.data.minimal_anime_release;
        const online=()=>{
          if(finished || job.generation!==generation)return;
          if(!flag(L,'minimal_quality_fallback') || job.history && release)return finish('');
          job.cancel=onlineQuality(job.data,q=>finish(q,!release));
        };
        if(!release)grades.resolve(job.data,job.tv,q=>q?finish(q):online());
        else online();
      };
      function next(){
       if(finished || job.generation!==generation)return;
       if(!job.nodes.some(activeCard))return finish();
       if(!job.base || attempts>=3)return fallback();
       if(!job.nodes.some(readyCard)){retries.add(next);return;}
       const names=info.names(job.data),variants=names.concat(job.tv && job.data.source==='minimal_shiki'?names.map(seriesName):[]);
       const query=variants.find(name=>norm(name).length>=3 && !tried.has(norm(name)));
       if(!query){if(expanded)return fallback();expanded=true;return info.fetch(job.data,()=>next());}
       tried.add(norm(query));attempts++;
       const request=new L.Reguest();job.request=request;request.timeout(4500);
       const url=job.base+'/api/v2.0/indexers/all/results?apikey='+job.apiKey+'&title='+encodeURIComponent(query)+(!job.tv && job.year?'&year='+job.year:'');
       request.silent(url,json=>{
        const list=json && (json.Results || json.results) || [],names=variants.map(norm).filter(v=>v.length>=3);
        if(job.generation!==generation)return;const rank={'CAM':1,'TS':2,'SD':3,'WEBRip':4,'BDRip':5,'WEB-DL':6,'720p':7,'1080p':8,'4K':9};let best='',verified='';
        list.forEach(release=>{
          const title=release.Title || release.title || '',compact=norm(title);
          if((job.history || isAnime(job.data)) && !animeReleaseMatches(job.data,title,variants,job.tv,job.history))return;
          if(!names.some(name=>compact.indexOf(name)>=0))return;
          if(job.tv && !matchesSeason(job.data,title))return;
          const years=title.match(/\b(?:19|20)\d{2}\b/g) || [];
          if(job.year && !job.tv && years.indexOf(job.year)<0)return;
          if(job.tv && years.length && !years.some(y=>Number(y)>=Number(job.year || 1870) && Number(y)<=new Date().getFullYear()))return;
          const details=release.info || release.Info || {};
          // Bare 360/480 can be episode numbers or file sizes, not a resolution.
          const q=label(title.replace(/\b(?:360|480)\b(?!\s*[pi]\b)/gi,'')+' '+(details.quality || details.resolution || ''));
          if((rank[q] || 0)>(rank[best] || 0))best=q;
          if((rank[q] || 0)>(rank[verified] || 0) && (job.history || job.identity && animeReleaseMatches(job.data,title,variants,job.tv,true)))verified=q;
        });if(best)return finish(best,best===verified);
        // Enrich aliases only after the first name fails, and keep at most
        // three parser queries. Never infer a release quality from its poster.
        if(!expanded){expanded=true;return info.fetch(job.data,()=>next());}
        next();
       },fallback);
      }
      next();
    }
  }
  // A watch-history card is a snapshot. Prefer the current catalogue value
  // for the same provider, media type and ID, regardless of render order.
  const ratingRows=new Map(),ratingKeys=new WeakMap();
  function forgetRating(node){
    const key=ratingKeys.get(node),group=ratingRows.get(key);
    if(!group)return;
    group.nodes.delete(node);ratingKeys.delete(node);
    if(!group.nodes.size)ratingRows.delete(key);
  }
  function paintRating(node,data,tv){
    const view=node.querySelector('.card__view');
    if(!view || data.cub_hundred_fire)return;
    const source=data.cub_hundred_rating?'CUB':data.minimal_rating_source || (data.source==='minimal_shiki'?'Shikimori':data.minimal_trakt?'Trakt':'TMDB');
    const vote=Number(data.cub_hundred_rating || data.vote_average);
    const valid=Number.isFinite(vote) && vote>0 && vote<=10;
    const id=historyQualityKey(data,tv);
    const key=id && source+':'+id;
    const draw=(target,value)=>{
      const box=target.querySelector('.card__view');if(!box || !value)return;
      let rating=box.querySelector('.card__vote');
      if(!rating){rating=document.createElement('div');rating.className='card__vote';box.appendChild(rating);}
      if(rating.textContent!==value)rating.textContent=value;
      if(rating.dataset.ratingSource!==source)rating.dataset.ratingSource=source;
    };
    const label=valid?(vote===10?'10':vote.toFixed(1)):'';
    if(key!==ratingKeys.get(node))forgetRating(node);
    if(!key){draw(node,label);return;}
    let group=ratingRows.get(key);
    if(!group){group={nodes:new Set(),current:'',rank:0};ratingRows.set(key,group);}
    group.nodes.add(node);ratingKeys.set(node,key);
    const rank=data.watch_history || savedCard(node)?1:2;
    if(label && rank>group.rank){
      group.rank=rank;group.current=label;
      for(const other of group.nodes)if(other!==node)draw(other,label);
    }
    draw(node,group.current);
  }
  function inspect(item){
    const raw=item.data || {};
    const data=info.read(raw),render=item.render && item.render(true),node=render && (render.nodeType?render:render[0]);
    if(!activeCard(node) || !node.classList.contains('card') || (!data.title && !data.original_title && !data.name && !data.original_name))return;
    info.remember(raw);
    node._minimalCardData=data;track(item,node);status.track(node,data);
    const title=paintCaption(node,data);
    posterSelection(node);
    const tv=data.media_type==='movie'?false:data.media_type==='tv' || !!data.original_name || !!data.first_air_date || node.classList.contains('card--tv');
    const anime=isAnime(data);
    paintRating(node,data,tv);
    {
      const view=node.querySelector('.card__view');
      const animation=[...(data.genre_ids || []),...(data.genres || [])].some(g=>Number(g.id || g)===16);
      if(view){
       let badge=view.querySelector('.pt-kind');if(!badge){badge=document.createElement('span');badge.className='pt-kind';view.appendChild(badge);}const text=lampaViewText(anime?'Аниме':animation?(tv?'Мультсериал':'Мультфильм'):tv?'Сериал':'Фильм');if(badge.textContent!==text)badge.textContent=text;
      }
    }
    if(!observer || visible.has(node))badges.schedule(node);
    releases.set(item,{item,data,node,tv,title});
  }
  function inView(node){
    if(!activeCard(node))return false;
    // TV already observes this band. A fresh rect after badge writes can
    // force WebView to lay out the entire scrolling catalogue synchronously.
    if(observer && document.body.classList.contains('pt-tv'))return visible.has(node);
    const rect=node.getBoundingClientRect();
    return !(rect.width===0 || rect.bottom< -1200 || rect.top>ROOTHEIGHT()+1200 || rect.right< -200 || rect.left>window.innerWidth+200);
  }
  function inspectRelease(item,data,node,tv){
    if(!hydrating.has(node) && (info.incomplete(data) || node.matches('.focus,.hover,.pt-card-pointer'))){hydrating.add(node);info.fetch(data,result=>{if(result && node.isConnected)schedule(item);},()=>node.isConnected);}
    const history=Boolean(savedCard(node)),identity=historyQualityKey(data,tv);
    node.classList.toggle('pt-saved-quality',history);
    cardIdentities.set(node,identity);
    if(history)historyCards.set(node,{key:identity,item});
    const native=metadataQuality(data);
    const confirmed=native || label(node.querySelector('.card__quality')?.textContent);
    if(confirmed && !history)grades.set(identity,confirmed,true);
    const last=tv && (data.watch_history?.last || data.last_episode_to_air);
    const season=Number(last?.season ?? last?.season_number),episode=Number(last?.episode ?? last?.episode_number);
    const savedKey=history && identity && season>0 && episode>0?identity+':s'+season+'e'+episode:identity;
    if(history)historyCards.get(node).savedKey=savedKey;
    const current=grades.get(identity);
    if(history && native && !grades.get(savedKey))grades.set(savedKey,native);
    const canonical=current?.exact?current:grades.get(savedKey)?.q?grades.get(savedKey):current;
    if(confirmed && !canonical?.q){paint(node,confirmed,identity);return;}
    if(canonical?.q){paint(node,canonical.q,canonical.exact?identity:'');return;}
    const year=String(data.first_air_date || data.release_date || '').slice(0,4),key=history?'history:'+savedKey:identity?'release:'+identity:qualityCacheKey(data,tv);
    if(history){
      if(node.classList.contains('pt-has-quality') && (!identity || canonical?.conflict || node.querySelector('.pt-quality')?.dataset.identity!==savedKey)){
        node.querySelector('.pt-quality')?.remove();node.classList.remove('pt-has-quality');badges.schedule(node);
      }
      if(canonical || !identity)return;
    }else{
      const saved=cache.get(key);if(valid(saved)){paint(node,saved.q);return;}
    }
    if(pending.has(key)){const job=pending.get(key);if(job.nodes.indexOf(node)<0)job.nodes.push(node);return;}
    if(queue.length>=40){overflow.add(item);return;}
    const configured=String(L.Storage.get('jackett_url','') || '').trim();
    const canReadCub=/^tmdb:(tv|movie):[1-9]\d*$/.test(identity) && L.Api?.sources?.cub?.list;
    if(!configured && !(window.alc_auto_api && window.alc_auto_api.metadataQuality) && !canReadCub)return;
    const base=L.Reguest?parserBase(configured,window.location?.protocol):'';
    const job={key,data,year,base,apiKey:encodeURIComponent(L.Storage.get('jackett_key','') || ''),tv,nodes:[node],generation,history,identity,savedKey};pending.set(key,job);queue.push(job);drain();
  }
  function ROOTHEIGHT(){return window.innerHeight || 1080;}
  // Postpone layout reads and new parser requests until pointer scrolling settles.
  function schedule(item){
    deferred.add(item);
    if(!timer && !document.body.classList.contains('pt-tv-busy'))timer=setTimeout(flush,0);
  }
  // Grids do not emit line events. Use the native card lifecycle so pagination,
  // remote navigation and touch all receive the same badges as home rows.
  if(L.Utils && L.Utils.createInstance && L.Maker && L.Maker.get){
    const create=L.Utils.createInstance,Card=L.Maker.get('Card',{});
    L.Utils.createInstance=function(Base,data){
      const item=create.apply(this,arguments);
      if(Base===Card && item && item.use){
        item.use({onCreate(){schedule(item);},onVisible(){schedule(item);},onFocus(){schedule(item);},onHover(){schedule(item);},onDestroy(){forget(item);}});
        schedule(item);
      }
      return item;
    };
  }
  // Native category_full/history still use the deprecated Card constructor
  // internally. Its public DOM card_data is also used by third-party sources.
  // Observe added cards only; avoid scanning the document on every scroll.
  const gridSelector='.mapping--grid,.category-full';
  const posterSelector='.card:not(.card--wide):not(.card--collection)';
  let gridFrame;
  function sizeMobileGrids(){
    if(gridFrame || !document.body.matches('.lampa_view.pt-mobile'))return;
    gridFrame=requestAnimationFrame(()=>{
      gridFrame=0;
      if(!document.body.matches('.lampa_view.pt-mobile.pt-mobile-poster-pages'))return;
      const profile=getComputedStyle(document.body);
      document.querySelectorAll('.activity--active .pt-poster-grid:not(.pt-windowed-grid)').forEach(grid=>{
        const card=Array.prototype.find.call(grid.children,child=>child.matches(posterSelector));
        if(card)mobileGridFit(grid,card,profile);
      });
    });
  }
  function markGrid(grid){
    const posters=Array.prototype.some.call(grid.children,child=>child.matches(posterSelector));
    grid.classList.toggle('pt-poster-grid',posters);
  }
  function legacy(root){
    if(root.nodeType!==1)return;
    const nodes=root.matches('.card')?[root]:Array.from(root.querySelectorAll('.card'));
    nodes.forEach(node=>{if(node.card_data && !tracked.has(node)){const item={data:node.card_data,render:()=>node};track(item,node);schedule(item);}});
  }
  if(window.MutationObserver){
    new window.MutationObserver(records=>{
      const changedGrids=new Set();
      for(const record of records){
        if(record.target.nodeType!==1 || record.target.closest('.nova-plus-root'))continue;
        if(record.target.matches(gridSelector))changedGrids.add(record.target);
        const card=record.target.closest('.card');
        if(card){
          const tags='.card__view,.card__vote,.card__quality,.card__marker,.card__new-episode,.card__icons,.card__icons-inner,.card__icon';
          const item=tracked.get(card);
          if(item && (!observer || visible.has(card))){
            if(record.target.matches(tags) || [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1 && node.matches(tags)))badges.schedule(card);
            if(record.target.closest('.card__quality') || [...record.addedNodes].some(node=>node.nodeType===1 && node.matches('.card__quality')))schedule(item);
          }
          continue;
        }
        record.addedNodes.forEach(node=>{
          legacy(node);
          if(node.nodeType!==1)return;
          if(node.matches(gridSelector))changedGrids.add(node);
          node.querySelectorAll(gridSelector).forEach(grid=>changedGrids.add(grid));
        });
        for(const root of record.removedNodes)if(root.nodeType===1){
          const removed=root.matches('.card')?[root]:root.querySelectorAll('.card');
          for(const node of removed)if(!node.isConnected && tracked.has(node))forget(tracked.get(node));
        }
      }
      changedGrids.forEach(markGrid);
      if(changedGrids.size)sizeMobileGrids();
    }).observe(document.body,{childList:true,subtree:true});
    legacy(document.body);
    document.querySelectorAll(gridSelector).forEach(markGrid);
  }
  L.Listener.follow('activity',event=>{if(event?.type==='start')sizeMobileGrids();});
  window.addEventListener('resize',sizeMobileGrids);
  document.addEventListener('minimal:interface-size',sizeMobileGrids);
  function flush(){
    clearTimeout(timer);timer=null;
    if(document.body.classList.contains('pt-tv-busy') || document.hidden)return;
    const moving=document.body.classList.contains('pt-wheel-active');
    if(moving && !document.body.classList.contains('pt-desktop'))return;
    // Make basic captions available ahead of the viewport in small groups.
    // Geometry reads and parser work resume after the desktop gesture ends.
    let count=0;
    for(const item of deferred){deferred.delete(item);inspect(item);if(++count>=(moving?4:6))break;}
    {
      const waiting=Array.from(retries);retries.clear();waiting.forEach(next=>next());
      const clamp=document.body.matches('.pt-tv.pt-tv-caption-flow'),checks=[];
      for(const [item,check] of releases){
        if(!activeCard(check.node)){releases.delete(item);continue;}
        if((moving || scrollingCard(check.node)) && !preparingCard(check.node))continue;
        releases.delete(item);
        const line=measureCaption(check.title,clamp && !check.node.closest('.pt-browser-catalogue')),near=inView(check.node);
        checks.push({...check,line,near});
        if(checks.length>=6)break;
      }
      for(const {item,data,node,tv,title,line,near} of checks){
        if(!node.closest('.pt-browser-catalogue'))sizeCaption(title,line);
        if(near)inspectRelease(item,data,node,tv);
      }
      drain();
    }
    if(deferred.size || !moving && [...releases.values()].some(check=>!scrollingCard(check.node)))timer=setTimeout(flush,moving?32:16);
  }
  L.Listener.follow('line',event=>{
    if(!event || !['append','visible','toggle'].includes(event.type))return;
    const history=event.data?.source==='minimal_continue' && [CONTINUE,ANIME_HISTORY].includes(event.data.url);
    for(const card of (event.data || {}).results || []){
      if(card && typeof card==='object' && !remembered.has(card)){remembered.add(card);info.remember(card);}
    }
    let historyLine;
    for(const item of event.items || []){
      if(history){
        const render=item.render?.(true),node=render && (render.nodeType?render:render[0]);
        if(node){
          historyNodes.add(node);
          if(!historyLine){
            historyLine=node.closest?.('.items-line');
            historyLine?.classList.add('pt-release-row');
          }
        }
      }
      schedule(item);
    }
  });
  document.addEventListener('minimal:wheel-idle',()=>{if(!observer)revisit();flush();});
  function refreshHistory(){
    if(document.hidden || document.body.matches('.pt-wheel-active,.pt-tv-busy'))return;
    for(const node of observer?visible:tracked.keys()){
      if(activeCard(node) && historyPoster(node) && !scrollingCard(node))badges.schedule(node);
    }
  }
  window.setInterval(refreshHistory,60000);
  window.addEventListener('online',refreshHistory);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){flush();refreshHistory();}});
  // Focus/visibility events already queued the cards that actually changed.
  // A remote pause is not a reason to re-annotate every visible poster.
  document.addEventListener('minimal:tv-idle',flush);
  document.addEventListener('minimal:catalogue-idle',flush);
  // Native visibility fires once, sometimes before a grid is attached. Keep
  // observing cards as pointer scrolling and pagination bring them into view.
  // IntersectionObserver already follows viewport changes, including transforms.
  // Button transitions and remote focus must not rescan every cached row.
  if(!observer){document.addEventListener('scroll',revisit,true);document.addEventListener('transitionend',event=>{if(event.target.matches && event.target.matches('.scroll__body'))revisit();},true);}
  // Mouse entry is independent of Lampa's focus controller and non-bubbling custom events.
  document.addEventListener('mouseover',event=>{const node=event.target.closest && event.target.closest('.card');if(!node || scrollingCard(node) || event.relatedTarget && node.contains(event.relatedTarget))return;node.classList.add('pt-card-pointer');legacy(node);const item=tracked.get(node);if(item)schedule(item);},true);
  document.addEventListener('mouseout',event=>{const node=event.target.closest && event.target.closest('.card');if(node && !(event.relatedTarget && node.contains(event.relatedTarget)))node.classList.remove('pt-card-pointer');},true);
  // Lampa sends these custom events through jQuery.trigger, not dispatchEvent.
  // Delegation also covers legacy/history cards without a Maker onFocus hook.
  if(typeof $==='function')$(document).on('hover:focus.lampaViewQuality hover:hover.lampaViewQuality hover:touch.lampaViewQuality','.card',function(){const item=tracked.get(this);if(item)schedule(item);});
  const captionCard=target=>document.body.matches('.lampa_view.pt-touch-captions') &&
    target.closest?.('.card__title,.card__age')?.closest('.card');
  let captionTouch,captionClick;
  function revealCaption(card){
    const open=card && !card.classList.contains('pt-card-touch');
    for(const previous of document.querySelectorAll('.card.pt-card-touch'))previous.classList.remove('pt-card-touch');
    if(open){card.classList.add('pt-card-touch');legacy(card);const item=tracked.get(card);if(item)schedule(item);}
  }
  // A new physical input ends the guard. The compatibility click can arrive
  // after an arbitrarily slow layout pass and has no new pointerdown.
  document.addEventListener('pointerdown',()=>{captionClick=null;},true);
  document.addEventListener('keydown',()=>{captionClick=null;},true);
  document.addEventListener('touchstart',event=>{
    captionClick=null;
    const card=captionCard(event.target),touch=event.changedTouches[0];
    captionTouch=card && event.touches.length===1 && touch ?
      {card,id:touch.identifier,x:touch.clientX,y:touch.clientY,start:Date.now(),moved:false}:null;
  },{capture:true,passive:true});
  document.addEventListener('touchmove',event=>{
    const touch=captionTouch && Array.from(event.touches).find(t=>t.identifier===captionTouch.id);
    if(touch && Math.hypot(touch.clientX-captionTouch.x,touch.clientY-captionTouch.y)>10)captionTouch.moved=true;
  },{capture:true,passive:true});
  document.addEventListener('touchcancel',()=>{captionTouch=null;captionClick=null;},true);
  document.addEventListener('touchend',event=>{
    const gesture=captionTouch,touch=gesture && Array.from(event.changedTouches).find(t=>t.identifier===gesture.id);
    if(!touch)return;
    captionTouch=null;
    if(!gesture.card.isConnected)return;
    // The compatibility click can be retargeted to the poster after a scroll
    // or layout change. The next physical touch starts an independent action.
    captionClick={card:gesture.card,x:touch.clientX,y:touch.clientY,until:Date.now()+650};
    if(event.cancelable)event.preventDefault();
    const hit=document.elementFromPoint(touch.clientX,touch.clientY);
    if(!gesture.moved && Math.hypot(touch.clientX-gesture.x,touch.clientY-gesture.y)<=10 &&
       Date.now()-gesture.start<700 && hit && captionCard(hit)===gesture.card)revealCaption(gesture.card);
  },{capture:true,passive:false});
  window.addEventListener('click',event=>{
    const touch=event.pointerType==='touch' || event.sourceCapabilities?.firesTouchEvents;
    const card=touch && captionCard(event.target);
    if(captionClick && event.detail && (event.target.closest?.('.card')===captionClick.card ||
      Date.now()<captionClick.until && Math.hypot(event.clientX-captionClick.x,event.clientY-captionClick.y)<18)){
      event.preventDefault();event.stopImmediatePropagation();return;
    }
    revealCaption(card);
    if(card){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  window.addEventListener('resize',revisit);
  document.addEventListener('minimal:interface-size',revisit);
  cacheControl(L).register('quality',()=>{generation++;clearTimeout(saveTimer);pending.forEach(job=>{if(job.cancel)job.cancel();if(job.request && job.request.clear)job.request.clear();});cache.clear();grades.clear();painted=new WeakMap();pending.clear();queue.length=0;overflow.clear();retries.clear();running=0;if(L.Storage && L.Storage.set)writeCache(L,storage,[]);for(const [node] of tracked){node.querySelectorAll('.pt-quality').forEach(b=>b.remove());node.classList.remove('pt-has-quality');}revisit();});
  // Detail shares the ID-checked CUB request and cache with posters.
  function detailQuality(card,entry,source,tv,update,active){
    const title={...card,source:card.source || source};
    const identity=historyQualityKey(title,tv);
    if(!identity)return '';
    const key=entry && historyQualityKey({...entry,source:entry.source || source},tv);
    const poster=entry && painted.get(entry);
    const exact=grades.getExact(identity);
    const qualities=[metadataQuality(card),key===identity?metadataQuality(entry):'',exact?.q,poster?.identity===identity?poster.q:''].filter(Boolean);
    const known=qualities.find(q=>!releaseTypeLabel(q)) || qualities[0] || '';
    const stronger=value=>value && !releaseTypeLabel(value);
    if(update && (!known || ['WEB-DL','WEBRip','BDRip'].includes(known))){
      const receive=result=>{
        if(active && !active())return;
        if(result && (!known || stronger(result)))update(result);
        if(!stronger(result) && /^tmdb:(tv|movie):/.test(identity) && flag(L,'minimal_quality_fallback')){
          onlineQuality(title,value=>{if((!active || active()) && value && (!result && !known || stronger(value)))update(value);});
        }
      };
      if(exact)receive(exact.q);
      else grades.resolve(title,tv,receive,active);
    }
    return known;
  }
  return detailQuality;
}
