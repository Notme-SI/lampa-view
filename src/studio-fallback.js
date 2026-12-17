// Only TMDB production companies have P11806. Never infer a distributor,
// channel or franchise owner from the title, country or fuzzy name matches.
const requests=new Map();
export function studioName(studio){
 const name=String(studio.name || '').trim().slice(0,80);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx || !name)return '';
 const font='600 40px sans-serif';
 ctx.font=font;canvas.width=Math.min(520,Math.ceil(ctx.measureText(name).width)+6);canvas.height=52;
 ctx.font=font;ctx.fillStyle='white';ctx.fillText(name,3,40,canvas.width-6);
 return canvas.toDataURL('image/png');
}
export function commonsLogo(id,json){
 if(!/^[1-9]\d*$/.test(id))return '';
 const rows=json?.results?.bindings;
 if(!Array.isArray(rows) || rows.length!==1 || rows[0].id?.value!==String(id))return '';
 const match=/^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^/?#]+\.(?:png|svg|webp))$/i.exec(rows[0].logo?.value || '');
 if(!match || /%(?:2f|5c)|\\/i.test(match[1]))return '';
 return 'https://commons.wikimedia.org/wiki/Special:FilePath/'+match[1]+'?width=320';
}
export function lookupStudio(studio){
 const id=String(studio.id);
 if(studio.kind!=='company' || !/^[1-9]\d*$/.test(id) || typeof fetch!=='function')return Promise.resolve('');
 if(requests.has(id))return requests.get(id);
 const query='SELECT DISTINCT ?company ?id ?logo WHERE { VALUES ?id { "'+id+'" } ?company wdt:P11806 ?id ; wdt:P154 ?logo . } LIMIT 2';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3000);
 const value=fetch('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(query),
  {credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal})
  .then(response=>response.ok?response.json():null).then(json=>commonsLogo(id,json)).catch(()=>'').finally(()=>clearTimeout(timer));
 requests.set(id,value);if(requests.size>64)requests.delete(requests.keys().next().value);
 return value;
}
