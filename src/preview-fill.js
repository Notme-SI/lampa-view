import cataloguePages from './catalogue-pages.js';
import {presentableCards,catalogueResults} from './tmdb.js';
import {locale} from './i18n.js';

// Append only later display pages. Do not advance the grid's own cursor.
export function fillPreview(L,row,active,append){
 const source=L.Api?.sources?.[row.source];
 if(!source?.list || !row.url || !row.results?.length || row.results.length>=20 ||
    !['minimal_discovery','minimal_shiki','tmdb','cub','trakt'].includes(row.source))return;
 let page=Number(row.minimal_preview_page || row.page || 1),last=Number(row.minimal_preview_last || row.total_pages || 1);
 const id=card=>(card.media_type || (card.name || card.first_air_date?'tv':'movie'))+':'+card.id;
 const seen=new Set(row.results.map(id));
 function next(){
  if(!active() || page>=last || row.results.length>=20 || page>=500)return;
  const number=page+1;
  source.list({source:row.source,url:row.url,page:number,minimal_cancelled:()=>!active()},json=>{
   if(!active() || !Array.isArray(json?.results) || json.page && Number(json.page)!==number)return;
   page=number;last=Number(json.total_pages || page);
   row.minimal_preview_page=page;row.minimal_preview_last=last;
   const cards=row.minimal_home_preview?presentableCards(json.results,locale()==='ru'):catalogueResults(row.url,json).results;
   const additions=[];
   for(const card of cards){
    if(!card?.id || seen.has(id(card)))continue;
    seen.add(id(card));
    additions.push(row.results[0].minimal_anime?{...card,minimal_anime:true}:card);
    if(row.results.length+additions.length===20)break;
   }
   if(additions.length)append(additions);
   if(page<last && row.results.length<20)setTimeout(next,30);
  },()=>{});
 }
 next();
}

// The home feed and category_full can be served by different cache snapshots.
// Pin only the row that opened this exact grid, then deduplicate later pages.
const opened=new WeakMap(),grids=new WeakMap();
export function rememberPreview(L,row){
 if(!row?.minimal_home_preview || !row.results?.length || !row.url)return;
 opened.set(L,{source:row.source,url:row.url,at:Date.now(),cards:row.results.map(card=>({...card}))});
}
export function openedPreview(L,params,load){
 if(params.component!=='category_full')return;
 const saved=grids.get(params);
 if(saved && saved.source===params.source && saved.url===params.url)return saved.page;
 const row=opened.get(L);
 if(!row || row.source!==params.source || row.url!==params.url || Number(params.page || 1)!==1 || Date.now()-row.at>10000)return;
 opened.delete(L);
 const page=cataloguePages((request,done,fail)=>{
  load(request,json=>{
   if(!Array.isArray(json?.results))return fail();
   done({...json,results:request.page===1?row.cards.concat(json.results):json.results});
  },fail);
 },cards=>presentableCards(cards,locale()==='ru'),locale);
 grids.set(params,{url:row.url,source:row.source,page});
 return page;
}
