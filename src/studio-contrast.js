import tmdbGet from './tmdb.js';

// Only studio/channel marks: never recolour title artwork or multicolour logos.
const cache=new Map();
const alternatives=new WeakMap();
const validPath=path=>/^\/[A-Za-z0-9._-]+\.(?:png|webp|svg|jpe?g)$/i.test(path || '');
export function darkMonochrome(pixels){
 let weight=0,dark=0,coloured=0;
 for(let i=0;i<pixels.length;i+=4){
  const a=pixels[i+3]/255;if(a<.2)continue;
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  weight+=a;if(hi-lo>30)coloured+=a;
  if(.2126*r+.7152*g+.0722*b<110)dark+=a;
 }
 return weight>0 && dark/weight>.85 && coloured/weight<.04;
}
function sample(image){
 const canvas=document.createElement('canvas');canvas.width=96;canvas.height=48;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,96,48);
 return ctx.getImageData(0,0,96,48).data;
}

function probe(url){
 return new Promise(resolve=>{
  const image=new Image(),timer=setTimeout(()=>done(null),1800);
  function done(value){clearTimeout(timer);image.onload=image.onerror=null;resolve(value);}
  image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
  image.onload=()=>{try{done({pixels:sample(image),ratio:image.naturalWidth/image.naturalHeight});}catch(error){done(null);}};
  image.onerror=()=>done(null);image.src=url;
 });
}

const edge=[0,95*4,47*96*4,(48*96-1)*4];
const opaque=pixels=>edge.every(i=>pixels[i+3]>=240);
export function transparentVersion(original,candidate){
 if(!opaque(original) || edge.some(i=>candidate[i+3]>32))return false;
 let mark=0,background=0,wrongMark=0,wrongBackground=0;
 const distance=(a,i,b,j)=>Math.max(...[0,1,2].map(n=>Math.abs(a[i+n]-b[j+n])));
 for(let i=0;i<original.length;i+=4){
  if(candidate[i+3]>=200){mark++;if(distance(original,i,candidate,i)>36)wrongMark++;}
  else if(candidate[i+3]<25){background++;if(distance(original,i,original,0)>26)wrongBackground++;}
 }
 return mark>80 && background>original.length/16 && wrongMark/mark<.12 && wrongBackground/background<.05;
}

function chooseAlternative(L,{id,kind,path},current){
 if(!L || !['network','company'].includes(kind) || !/^[1-9]\d*$/.test(String(id)) || !validPath(path))return Promise.resolve('');
 let pool=alternatives.get(L);if(!pool){pool=new Map();alternatives.set(L,pool);}
 const key=kind+':'+id+':'+path;
 if(pool.has(key))return pool.get(key);
 const lookup=new Promise(resolve=>{
  const timeout=setTimeout(()=>done(null),1900);
  const done=value=>{clearTimeout(timeout);resolve(value);};
  tmdbGet(L,kind+'/'+id+'/images',{},done,()=>done(null),{life:86400000});
 }).then(async data=>{
  if(data?.id!=null && String(data.id)!==String(id))return '';
  const rows=(Array.isArray(data?.logos)?data.logos:[]).filter(row=>validPath(row?.file_path) && row.file_path!==path);
  const tested=await Promise.all(rows.slice(0,5).map(async row=>{
   const url=L.TMDB.image('/t/p/w300'+row.file_path,{preserveSize:true});
   const asset=await probe(url);
   return asset && Math.abs(asset.ratio/current.ratio-1)<.18 && transparentVersion(current.pixels,asset.pixels)?row.file_path:'';
  }));
  return tested.find(Boolean) || '';
 },()=> '');
 pool.set(key,lookup);if(pool.size>64)pool.delete(pool.keys().next().value);
 return lookup;
}

export default function studioContrast(image,L,studio={}){
 const url=image.currentSrc || image.src;if(!url)return;
 image.classList.remove('pt-studio-white','pt-studio-unreadable');
 const current=()=>image.isConnected && (image.currentSrc || image.src)===url;
 function apply(asset){
  if(!current())return;
  const solid=asset && opaque(asset.pixels);
  image.classList.toggle('pt-studio-white',!!asset && !solid && darkMonochrome(asset.pixels));
  image.classList.toggle('pt-studio-unreadable',!asset);
  if(solid && !image.dataset.ptStudioVariant)chooseAlternative(L,studio,asset).then(path=>{
   if(!path || !current())return;
   const next=L.TMDB.image('/t/p/'+(studio.size || 'w300')+path,{preserveSize:true});
   const cleanup=()=>{image.removeEventListener('load',cleanup,true);image.removeEventListener('error',restore,true);};
   const restore=event=>{
    cleanup();
    if(image.src!==next)return;
    event.stopImmediatePropagation();
    image.src=url;
   };
   image.addEventListener('load',cleanup,true);image.addEventListener('error',restore,true);
   image.dataset.ptStudioVariant=path;
   image.src=next;
  });
 }
 if(cache.has(url)){apply(cache.get(url));return;}
 function finish(value){cache.set(url,value);if(cache.size>128)cache.delete(cache.keys().next().value);apply(value);}
 try{finish({pixels:sample(image),ratio:image.naturalWidth/image.naturalHeight});}catch(error){probe(url).then(finish);}
}
