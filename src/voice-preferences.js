const clean=name=>String(name || '').trim().replace(/\s+/g,' ').slice(0,160);
export const studioKey=name=>clean(name).toLowerCase().replace(/[^a-zа-яё0-9\u3040-\u30ff\u3400-\u9fff]+/gi,'');
const key=card=>{
 const shiki=card?.source==='minimal_shiki',id=shiki?card.shikimori_id || card.id:card?.tmdb_id || card?.id;
 if(!/^[1-9]\d*$/.test(String(id)))return '';
 const series=card.media_type==='tv' || card.media_type!=='movie' && (card.name || card.number_of_seasons || card.first_air_date);
 return (shiki?'shiki':series?'tv':'movie')+':'+id;
};
const valid=rows=>new Map((Array.isArray(rows)?rows:[]).filter(pair=>Array.isArray(pair) &&
 /^(tv|movie|shiki):[1-9]\d*$/.test(pair[0]) && Number.isSafeInteger(pair[1]?.time) &&
 pair[1].time>0 && pair[1].time<=Date.now()+86400000 && typeof pair[1].name==='string' &&
 clean(pair[1].name)===pair[1].name && studioKey(pair[1].name)).map(([id,{name,time}])=>[id,{name,time}]));
export default function voicePreferences(L,profile){
 let scope,records;
 function load(){
  const user=profile() || 'local',storage='lampa_view_voices_v1_'+(L.Utils?.hash?L.Utils.hash(user):user);
  if(scope!==storage){scope=storage;records=valid(L.Storage?.get?.(storage,[]));}
 }
 function save(){
  records=new Map([...records].sort((a,b)=>b[1].time-a[1].time || a[0].localeCompare(b[0])).slice(0,500));
  L.Storage?.set?.(scope,[...records]);
 }
 const api={
  get(card){load();return records.get(key(card))?.name || '';},
  matches(name,target){return !!studioKey(name) && studioKey(name)===studioKey(target);},
  choose(card,name){
   load();name=clean(name);
   const id=key(card);
   if(!id || !studioKey(name))return;
   records.set(id,{name,time:Math.max(Date.now(),(records.get(id)?.time || 0)+1)});
   save();api.sync?.();
  },
  merge(rows){
   load();
   const other=valid(rows);let changed=false;
   for(const [id,value] of other){
    const current=records.get(id);
    if(!current || value.time>current.time || value.time===current.time && value.name>current.name){
     records.set(id,value);changed=true;
    }
   }
   if(changed){
    save();
    if(typeof document!=='undefined')document.dispatchEvent(new CustomEvent('minimal:voices'));
   }
   for(const [id,value] of records){
    const remote=other.get(id);
    if(remote?.time!==value.time || remote?.name!==value.name)return [...records];
   }
   return null;
  }
 };
 return api;
}
