import {text as t} from './i18n.js';

export default function headerVoice(L,icon,enabled){
 let button,region,hideTimer;
 const status=(message,temporary=false)=>{
  if(!region){
   region=document.createElement('div');region.className='pt-voice-status';
   region.setAttribute('role','status');region.setAttribute('aria-atomic','true');
   document.body.appendChild(region);
  }
  clearTimeout(hideTimer);
  if(region.textContent!==message)region.textContent=message;
  if(temporary)hideTimer=setTimeout(()=>status(''),4500);
 };

 function capability(){
  if(L.Platform.is('electron') || L.Platform.is('orsay') || L.Platform.is('apple_tv'))return;
  if(L.Platform.is('android') && typeof window.AndroidJS?.voiceStart==='function' && typeof L.Android?.voiceStart==='function')return {android:true};
  const policy=document.permissionsPolicy || document.featurePolicy;
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition;
  if(window.isSecureContext && typeof Recognition==='function' && (!policy?.allowsFeature || policy.allowsFeature('microphone')))return {Recognition};
 }

 function open(){
  if(!enabled() || document.body.classList.contains('search--open'))return;
  const route=capability(),root=L.Search.render(true);
  if(!root.isConnected)document.body.appendChild(root);
  let live=true,reopening=false,stop;
  const backKey=event=>{
   if(event.key!=='Escape' || event.isComposing)return;
   event.preventDefault();
   event.stopPropagation();
   L.Search.close();
  };
  const onBack=()=>{
   if(reopening)return;
   live=false;
   root.removeEventListener('keydown',backKey,true);
   stop?.();status('');
   L.Controller.toggle('head');
  };
  L.Search.open({onBack});
  root.addEventListener('keydown',backKey,true);
  const tell=(key,fallback,temporary=true)=>status(L.Lang.translate(key) || t(fallback),temporary);
  if(!route){tell('keyboard_nomic','Нет доступа к микрофону');return;}

  function submit(value){
   const query=typeof value==='string'?value.trim():'';
   if(!live || !query)return;
   const field=root.querySelector('input.simple-keyboard-input,textarea.simple-keyboard-input');
   if(field){field.value=query;field.dispatchEvent(new Event('input',{bubbles:true}));return;}
   // The on-screen keyboard owns its preview. Use Search's documented initial
   // value rather than writing to the visual preview or starting a second search API.
   reopening=true;
   L.Search.close();
   reopening=false;
   L.Search.open({onBack,input:query});
  }

  if(route.android){
   const previous=window.voiceResult;
   const receive=value=>{stop();status('');submit(value);};
   stop=()=>{if(window.voiceResult===receive)window.voiceResult=previous;};
   window.voiceResult=receive;
   try{tell('keyboard_listen','Говорите',false);L.Android.voiceStart();}catch(error){stop();tell('keyboard_nomic','Нет доступа к микрофону');}
   return;
  }
  // Vendor on-screen keys ignore presses immediately after mounting. Start the
  // same browser API synchronously so the original click/OK remains the gesture.
  try{
   const recognition=new route.Recognition();
   recognition.lang=document.documentElement.lang || navigator.language;
   recognition.interimResults=false;
   recognition.continuous=false;
   let listening=false;
   const finish=()=>{if(listening){listening=false;status('');}};
   recognition.addEventListener('start',()=>{if(live){listening=true;tell('keyboard_listen','Говорите',false);}});
   recognition.addEventListener('result',event=>{finish();submit(event.results[event.resultIndex]?.[0]?.transcript);});
   recognition.addEventListener('end',finish);
   recognition.addEventListener('error',event=>{
    finish();
    if(!live || event.error==='aborted')return;
    if(['not-allowed','service-not-allowed','audio-capture'].includes(event.error))tell('keyboard_nomic','Нет доступа к микрофону');
    else status(t('Голосовой поиск недоступен. Введите запрос вручную.'),true);
   });
   stop=()=>{try{recognition.abort();}catch{}};
   recognition.start();
  }catch(error){tell('keyboard_nomic','Нет доступа к микрофону');}
 }

 return search=>{
  if(!search || !enabled() || !capability()){button?.remove();return;}
  if(!button){
   button=document.createElement('button');
   button.type='button';
   button.className='pt-head-mic selector';
   button.innerHTML=icon;
   window.jQuery(button).on('hover:enter',open);
   button.addEventListener('click',event=>{event.stopImmediatePropagation();open();});
   button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')event.preventDefault();});
   button.addEventListener('keyup',event=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    event.preventDefault();event.stopImmediatePropagation();open();
   });
  }
  button.setAttribute('aria-label',t('Голосовой поиск'));
  button.title=t('Голосовой поиск');
  if(search.nextElementSibling!==button)search.after(button);
 };
}
