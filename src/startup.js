import {text as lampaViewText} from './i18n.js';
// Apply the launch route once; normal navigation and the back stack stay native.
export default function startup(L,root=window){
 const current=L.Activity.active();
 const query=new URLSearchParams(root.location?.search || '');
 const native=root.start_deep_link;
 const id=query.get('card') || (native?.component==='full'?native.id:null);
 const method=query.get('media') || (native?.component==='full'?native.method:null) || 'movie';
 const source=query.get('source') || (native?.component==='full'?native.source:null) || 'cub';
 if(/^[1-9]\d*$/.test(String(id)) && ['movie','tv'].includes(method) && ['tmdb','cub'].includes(source)){
  const route={component:'full',url:'',id,method,source,card:{id,media_type:method,source},page:1};
  root.start_deep_link={...native,...route};
  const card=current?.card || current?.movie;
  const matches=current?.component==='full' && String(current.id ?? card?.id)===String(id) &&
   (current.method || card?.media_type || method)===method && (current.source || card?.source || source)===source;
  if(current?.component && !matches)L.Activity.replace(route,true);
  return;
 }
 const home={component:'main',url:'',title:L.Lang && L.Lang.translate?L.Lang.translate('title_main'):lampaViewText("Главная"),source:L.Storage.get('source','cub') || 'cub',page:1};
 L.Storage.set('start_page','main');root.start_deep_link={...home};
 if(current?.component && current.component!=='main')L.Activity.replace(home,true);
}
