import tmdbGet from './tmdb.js';

// Only studio/channel marks: preserve coloured parts and skip opaque artwork.
const cache=new Map();
const adjustedImages=new WeakMap();
const alternatives=new WeakMap();
const validPath=path=>/^\/[A-Za-z0-9._-]+\.(?:png|webp|svg|jpe?g)$/i.test(path || '');
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
function darkInk(pixels){
 let weight=0,neutralDark=0,coloured=0;
 for(let i=0;i<pixels.length;i+=4){
  const a=pixels[i+3]/255;if(a<.2)continue;
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  weight+=a;
  if(hi-lo>30)coloured+=a;
  else if(luma(r,g,b)<110)neutralDark+=a;
 }
 return {dark:weight?neutralDark/weight:0,colour:weight?coloured/weight:0};
}
export function darkMonochrome(pixels){
 const {dark,colour}=darkInk(pixels);
 return dark>.85 && colour<.04;
}
function readableInk(image){
 const canvas=document.createElement('canvas'),scale=Math.min(1,640/Math.max(image.naturalWidth,image.naturalHeight));
 canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 for(let i=0;i<pixels.data.length;i+=4){
  if(!pixels.data[i+3])continue;
  const r=pixels.data[i],g=pixels.data[i+1],b=pixels.data[i+2];
  const chroma=Math.max(r,g,b)-Math.min(r,g,b),light=luma(r,g,b);
  if(chroma>30 || light>=150)continue;
  const lift=(220-light)*Math.min(1,(150-light)/45);
  pixels.data[i]+=lift;pixels.data[i+1]+=lift;pixels.data[i+2]+=lift;
 }
 ctx.putImageData(pixels,0,0);return canvas.toDataURL('image/png');
}
function sample(image,adjust=false){
 const canvas=document.createElement('canvas');canvas.width=96;canvas.height=48;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,96,48);
 const pixels=ctx.getImageData(0,0,96,48).data;
 // A wordmark can touch every corner and still have transparent lettering.
 let clear=0;
 for(let i=3;i<pixels.length;i+=4)if(pixels[i]<40)clear++;
 const plate=opaque(pixels) && clear<.08*96*48,ink=plate?null:darkInk(pixels);
 const white=ink && ink.dark>.85 && ink.colour<.04;
 const adjusted=adjust && ink && ink.dark>=.30 && ink.colour>=.04 && ink.colour<=.70?readableInk(image):'';
 return {pixels,ratio:image.naturalWidth/image.naturalHeight,plate,white,adjusted};
}

function probe(url,adjust=false){
 return new Promise(resolve=>{
  const image=new Image(),timer=setTimeout(()=>done(null),1800);
  function done(value){clearTimeout(timer);image.onload=image.onerror=null;resolve(value);}
  image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
  image.onload=()=>{try{done(sample(image,adjust));}catch(error){done(null);}};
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
 if(adjustedImages.get(image)===url)return;
 image.classList.remove('pt-studio-white','pt-studio-unreadable');
 const current=()=>image.isConnected && (image.currentSrc || image.src)===url;
 function apply(asset){
  if(!current())return;
  image.classList.toggle('pt-studio-white',!!asset?.white);
  image.classList.toggle('pt-studio-unreadable',!asset);
  if(asset?.adjusted){
   const next=asset.adjusted;
   const cleanup=()=>{image.removeEventListener('load',cleanup,true);image.removeEventListener('error',restore,true);};
   const restore=event=>{
    cleanup();
    if(image.src!==next)return;
    event.stopImmediatePropagation();
    adjustedImages.set(image,url);image.src=url;
   };
   image.addEventListener('load',cleanup,true);image.addEventListener('error',restore,true);
   adjustedImages.set(image,next);image.src=next;
  }
  if(asset?.plate && !image.dataset.ptStudioVariant)chooseAlternative(L,studio,asset).then(path=>{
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
 function use(value){if(value instanceof Promise)value.then(apply);else apply(value);}
 if(cache.has(url)){use(cache.get(url));return;}
 let value;
 try{value=sample(image,true);}catch(error){
  // The host can serve the mark through a non-CORS proxy. Read only the same TMDB asset.
  const file=url.match(/\/t\/p\/(w\d+|original)\/[\w-]{25,30}\.(?:png|webp|svg)(?=[?#]|$)/i)?.[0];
  const direct=file?'https://image.tmdb.org'+file:'';
  value=probe(url,true).then(asset=>asset || (direct && !url.startsWith('https://image.tmdb.org/')?probe(direct,true):null));
 }
 cache.set(url,value);if(cache.size>128)cache.delete(cache.keys().next().value);
 use(value);
}
