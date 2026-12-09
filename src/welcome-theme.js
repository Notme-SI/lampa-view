import STYLE from './welcome-theme.css';

export default function welcomeTheme(L){
 const root=document.documentElement;
 const read=(key,fallback)=>{
  try{return L?.Storage.get(key,fallback) || window.localStorage.getItem(key) || fallback;}
  catch(error){return fallback;}
 };
 function update(){
  const theme=read('lampa_view_theme','minimal');
  const glass=theme==='glass' || theme==='apple';
  root.dataset.ptWelcomeTheme=glass?(read('lampa_view_glass_tone','dark')==='light'?'glass-light':'glass'):'minimal';
  for(const [property,key] of [['--pt-welcome-saved-bg','lampa_view_dark_background_color'],['--pt-welcome-saved-accent','lampa_view_dark_accent']]){
   const value=read(key,'');
   if(/^#[a-f\d]{3}(?:[a-f\d]{3})?$/i.test(value))root.style.setProperty(property,value);
   else root.style.removeProperty(property);
  }
 }
 if(!document.getElementById('lampa-view-welcome-style')){
  const style=document.createElement('style');style.id='lampa-view-welcome-style';style.textContent=STYLE;
  (document.head || root).append(style);
 }
 update();
 L?.Storage.listener?.follow('change',event=>{
  if(['lampa_view_theme','lampa_view_glass_tone','lampa_view_dark_background_color','lampa_view_dark_accent'].includes(event.name))update();
 });
}
