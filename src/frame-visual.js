import verified from '../data/frame-signatures.json';

const signatureSize=16*9*3;

export function sameFrame(a,b){
 if(!a || !b || a.length!==signatureSize || b.length!==signatureSize)return false;
 let difference=0,large=0;
 const colorShift=[0,0,0],pixels=signatureSize/3;
 for(let i=0;i<signatureSize;i++){
  const signed=a[i]-b[i],delta=Math.abs(signed);
  colorShift[i%3]+=signed;
  difference+=delta;
  if(delta>18)large++;
 }
 if(difference<=signatureSize*7 && large<=signatureSize*.09)return true;
 // A distributor can grade the same still differently. Only subtract a
 // uniform offset per channel, and require the underlying picture to match.
 if(difference>signatureSize*12 || large>signatureSize*.05)return false;
 let residual=0,changed=0;
 for(let i=0;i<signatureSize;i++){
  const delta=Math.abs(a[i]-b[i]-colorShift[i%3]/pixels);
  residual+=delta;
  if(delta>10)changed++;
 }
 return residual<=signatureSize*3.5 && changed<=signatureSize*.08;
}

export function frameSignature(url){
 if(!/^https?:\/\//i.test(url || '') || typeof Image!=='function' || typeof document==='undefined')return Promise.resolve(null);
 return new Promise(resolve=>{
  const image=new Image();
  const timer=setTimeout(()=>complete(null),1800);
  function complete(value){clearTimeout(timer);image.onload=image.onerror=null;image.removeAttribute('src');resolve(value);}
  image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
  image.onerror=()=>complete(null);
  image.onload=()=>{
   try{
    const canvas=document.createElement('canvas');canvas.width=16;canvas.height=9;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.imageSmoothingQuality='high';
    context.drawImage(image,0,0,16,9);
    const pixels=context.getImageData(0,0,16,9).data,signature=new Uint8Array(signatureSize);
    for(let i=0,j=0;i<pixels.length;i+=4){signature[j++]=pixels[i];signature[j++]=pixels[i+1];signature[j++]=pixels[i+2];}
    complete(signature);
   }catch(error){complete(null);}
  };
  image.src=url;
 });
}

export function catalogueFrameSignature(url){
 if(typeof url!=='string' || typeof atob!=='function' || !Object.prototype.hasOwnProperty.call(verified,url))return null;
 const pixels=atob(verified[url]);
 return pixels.length===signatureSize?Uint8Array.from(pixels,char=>char.charCodeAt(0)):null;
}
