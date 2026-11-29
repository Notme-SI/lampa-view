const installed=new WeakSet();
const framesKey='minimal_frame_catalogue_v1';

function withoutFrames(onSelect,context,args){
 const stringify=JSON.stringify;
 // Both native exporters use a replacer. Older Lampa serializes localStorage
 // directly, while current Lampa builds an object with local and reserve data.
 function backupStringify(data,replacer,space){
  if(typeof replacer!=='function' || !data || !Object.prototype.hasOwnProperty.call(data,framesKey))
   return stringify.apply(this,arguments);
  JSON.stringify=stringify;
  return stringify.call(this,data,function(key,value){
   return this===data && key===framesKey?undefined:replacer.call(this,key,value);
  },space);
 }
 JSON.stringify=backupStringify;
 try{return onSelect.apply(context,args);}finally{
  if(JSON.stringify===backupStringify)JSON.stringify=stringify;
 }
}

export default function cubBackup(L){
 const select=L.Select;
 if(typeof select?.show!=='function' || installed.has(select))return;
 installed.add(select);
 const show=select.show;
 let openingExportConfirmation=false;
 select.show=function(options,...args){
  const items=options?.items,onSelect=options?.onSelect;
  if(typeof onSelect!=='function' || !Array.isArray(items))return show.call(this,options,...args);
  if(openingExportConfirmation && items.some(item=>item?.confirm===true)){
   return show.call(this,{...options,onSelect:function(item,...rest){
    if(item?.confirm!==true)return onSelect.call(this,item,...rest);
    return withoutFrames(onSelect,this,[item,...rest]);
   }},...args);
  }
  if(!items.some(item=>item?.export===true) || !items.some(item=>item?.import===true) ||
     options.title!==L.Lang?.translate?.('settings_cub_backup'))return show.call(this,options,...args);
  return show.call(this,{...options,onSelect:function(item,...rest){
   if(item?.export!==true)return onSelect.call(this,item,...rest);
   // The native export opens the confirmation synchronously. Intercept only
   // its confirmation callback, letting Lampa build and send its own file.
   openingExportConfirmation=true;
   try{return onSelect.call(this,item,...rest);}finally{openingExportConfirmation=false;}
  }},...args);
 };
}
