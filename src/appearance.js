import {ARROW} from './back.js';
import GLASS from './glass.css';
import MATERIAL from './material.css';
import iosChrome from './ios-chrome.js';
import {themeValue} from './appearance-settings.js';
import {darkHexSetting,installDarkBackground,relativeLuminance} from './dark-background.js';
import {text as t} from './i18n.js';
const accentKey='lampa_view_dark_accent',defaultAccent='#d8c39a';
const cardMotionKey='lampa_view_card_motion';
const glassToneKey='lampa_view_glass_tone';
const glassCustomToneKey='lampa_view_glass_custom_tone';
const glassLevel=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(150,Number(value))):75;
export const cardMotionValue=value=>['on','off','system'].includes(value)?value:'on';
export function cardMotionSetting(L){
 L.SettingsApi.addParam({component:'lampa_view',param:{name:cardMotionKey,type:'select',values:{on:t('Включена'),system:t('По системе'),off:t('Выключена')},default:'on'},field:{name:t('Анимация карточек'),description:t('Плавный подъём и свечение при выборе. «По системе» учитывает уменьшение движения на устройстве.') }});
}

export function glassToneSetting(L){
 function slider(){
  const input=document.createElement('input');input.type='range';input.min='0';input.max='150';input.step='any';
  input.className='pt-glass-tone-slider';input.value=String(glassLevel(L.Storage.get(glassCustomToneKey,75)));
  input.setAttribute('aria-label',t('Яркость оттенка стекла'));
  input.addEventListener('input',()=>L.Storage.set(glassCustomToneKey,Number(input.value)));
  input.addEventListener('click',event=>event.stopPropagation());
  input.addEventListener('keydown',event=>{if(event.key.startsWith('Arrow'))event.stopPropagation();});
  return input;
 }
 function editTone(){
  if(L.Modal.opened())return;
  const box=document.createElement('div'),input=slider();
  box.className='pt-glass-tone-editor';
  const step=amount=>{
   const next=Math.max(0,Math.min(150,Math.round(Number(input.value))+amount));
   if(next!==Number(input.value)){input.value=String(next);input.dispatchEvent(new Event('input',{bubbles:true}));}
  };
  const button=amount=>{
   const node=document.createElement('button');node.type='button';node.className='pt-tone-step selector';
   node.innerHTML=ARROW;node.setAttribute('aria-label',t(amount<0?'Уменьшить яркость':'Увеличить яркость'));
   window.jQuery(node).on('hover:enter',()=>step(amount)).on('click',event=>{event.stopImmediatePropagation();step(amount);});
   return node;
  };
  const left=button(-1),right=button(1);
  box.appendChild(left);box.appendChild(input);box.appendChild(right);
  input.addEventListener('keydown',event=>{
   if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();step(event.key==='ArrowLeft'?-1:1);}
  });
  const close=()=>{L.Modal.close();L.Controller.toggle('settings_component');};
  L.Modal.open({title:t('Свой оттенок'),html:window.jQuery(box),select:left,scroll:{nopadding:true},onBack:close});
  if(!document.body.matches('.pt-tv,.pt-arrow-navigation'))input.focus({preventScroll:true});
 }
 L.SettingsApi.addParam({component:'lampa_view',param:{name:glassToneKey,type:'select',values:{dark:t('Тёмное'),light:t('Светлое'),custom:t('Свой оттенок')},default:'dark'},
  field:{name:t('Цвет стекла'),description:t('Тёмный, светлый или свой оттенок.')},
  onChange(value){if(value==='custom')setTimeout(editTone,0);},
 });
 L.SettingsApi.addParam({component:'lampa_view',param:{name:glassCustomToneKey,type:'button'},field:{name:t('Яркость оттенка стекла'),description:t('Меняйте яркость стрелками влево и вправо.')},
  onChange:editTone,
 });
}

function normalizeAccent(value){
 const hex=String(value ?? '').trim().toLowerCase().replace(/^#/,'');
 if(/^[0-9a-f]{6}$/.test(hex))return '#'+hex;
 if(/^[0-9a-f]{3}$/.test(hex))return '#'+hex.replace(/./g,letter=>letter+letter);
 return '';
}
const darkAccent=L=>normalizeAccent(L.Storage.get(accentKey,defaultAccent)) || defaultAccent;
const hexRgb=hex=>hex.slice(1).match(/../g).map(channel=>parseInt(channel,16));

function updateDarkFocus(L){
 const style=document.body.style;
 const background=hexRgb(style.getPropertyValue('--pt-opaque-surface') || '#000000');
 const accent=hexRgb(darkAccent(L));
 function contrast(channels){
  const ring=relativeLuminance(channels);
  const selected=relativeLuminance(background.map((value,index)=>value*.84+channels[index]*.16));
  return (Math.max(ring,selected)+.05)/(Math.min(ring,selected)+.05);
 }
 let ring=accent;
 for(let step=1;contrast(ring)<3.1&&step<=10;step++){
  const darker=accent.map(value=>Math.round(value*(1-step/10)));
  const brighter=accent.map(value=>Math.round(value+(255-value)*step/10));
  ring=contrast(darker)>=3.1?darker:brighter;
 }
 const value='rgb('+ring.join(',')+')';
 if(style.getPropertyValue('--pt-dark-focus-surface')!==value)style.setProperty('--pt-dark-focus-surface',value);
 const tint=ring.join(',');
 if(style.getPropertyValue('--pt-dark-focus-rgb')!==tint)style.setProperty('--pt-dark-focus-rgb',tint);
}

function applyDarkAccent(L){
 const style=document.body.style,accent=darkAccent(L),custom=accent!==defaultAccent;
 document.body.classList.toggle('pt-custom-accent',custom);
 const rgb=hexRgb(accent);
 const luminance=relativeLuminance(rgb);
 const selection=rgb.map(channel=>Math.round(20+.13*channel)).join(',');
 const focus=rgb.map(channel=>Math.round(channel+.12*(255-channel))).join(',');
 const overrides={
  '--pt-custom-accent':accent,'--pt-custom-accent-rgb':rgb.join(','),
  '--pt-custom-accent-ink':luminance>.179?'#000':'#fff',
  '--pt-custom-accent-focus':'rgb('+focus+')','--pt-custom-selection-rgb':selection,
 };
 for(const [property,value] of Object.entries(overrides)){
  if(custom)style.setProperty(property,value);
  else style.removeProperty(property);
 }
}

export function darkAccentSetting(L){
 darkHexSetting(L,{key:accentKey,label:'Цвет выделения',description:'Цвет кнопок и выделения в тёмной теме. Введите HEX.',
  initial:defaultAccent,parse:normalizeAccent,showPreset:true,choices:[
   ['Бежевый',defaultAccent],['Голубой','#6dcfff'],['Мятный','#77e4b5'],['Лавандовый','#bbabf5'],
   ['Розовый','#f299ba'],['Янтарный','#ffb764'],['Белый','#ffffff'],
  ],
 });
}

const yes=value=>![false,'false',0,'0','no'].includes(value);
export default function appearance(L){
 if(!document.getElementById('lampa-view-glass-style')){const style=document.createElement('style');style.id='lampa-view-glass-style';style.textContent=GLASS+'\n'+MATERIAL;(document.head || document.documentElement).appendChild(style);}
 const chrome=iosChrome(L);
 const updateBackground=installDarkBackground(L);
 let artworkColor='';
 function updateChrome(){
  const active=yes(L.Storage.get('lampa_view_enabled',true)) && !document.body.classList.contains('pt-tv');
  chrome.palette(artworkColor);
  chrome.update(active && (themeValue(L.Storage.get('lampa_view_theme','minimal'))==='glass' ||
   !!artworkColor && document.body.classList.contains('pt-mobile')));
 }
 function nativeValue(name,fallback){try{return L.Storage.field?L.Storage.field(name):L.Storage.get(name,fallback);}catch(error){return fallback;}}
 function update(){
  const enabled=yes(L.Storage.get('lampa_view_enabled',true));
  if(enabled)document.body.dataset.ptCardMotion=cardMotionValue(L.Storage.get(cardMotionKey,'on'));
  else delete document.body.dataset.ptCardMotion;
  const stored=L.Storage.get('lampa_view_theme','minimal'),value=themeValue(stored),active=value==='glass' && enabled;
  if(stored==='apple')L.Storage.set('lampa_view_theme','glass');
  document.body.classList.remove('pt-theme-apple','pt-native-glass');document.body.classList.toggle('pt-theme-glass',active);document.body.dataset.lampaTheme=value;
  const tone=active?L.Storage.get(glassToneKey,'dark'):'dark';
  if(tone==='light' || tone==='custom')document.body.dataset.ptGlassTint=tone;
  else delete document.body.dataset.ptGlassTint;
  if(tone==='custom'){
   const level=glassLevel(L.Storage.get(glassCustomToneKey,75))*.73+12;
   document.body.style.setProperty('--pt-custom-glass-rgb',[level,level,level].join(','));
  }else document.body.style.removeProperty('--pt-custom-glass-rgb');
  updateBackground();
  updateDarkFocus(L);
  // The selected plugin theme owns the material. Restore the host preference
  // when disabled, without ever overwriting its saved settings.
  const glass=yes(L.Storage.get('lampa_view_enabled',true))?active:yes(nativeValue('glass_style',false)),opacity=nativeValue('glass_opacity','medium') || 'medium';
  delete document.body.dataset.ptNativeOpacity;
  document.body.classList.toggle('glass--style',glass);
  ['easy','medium','blacked'].forEach(mode=>document.body.classList.toggle('glass--style-opacity--'+mode,glass && opacity===mode));
  document.body.style.setProperty('--pt-glass-alpha',String(({easy:.16,medium:.30,blacked:.58})[opacity] || .32));
  // Older Android WebViews cannot reliably evaluate typed calc arithmetic
  // in an rgba alpha channel. Supply the final number instead.
  const opacityAlpha=({easy:.36,medium:.52,blacked:.72})[opacity] || .52;
  document.body.style.setProperty('--pt-matte-alpha',String(opacityAlpha));
  for(const name of ['--pt-glass-scene','--pt-glass-tone-a','--pt-glass-tone-b'])document.body.style.removeProperty(name);
  updateChrome();
  document.dispatchEvent(new Event('minimal:interface-size'));document.dispatchEvent(new Event('minimal:hero-layout'));
 }
 applyDarkAccent(L);update();if(L.Storage.listener)L.Storage.listener.follow('change',event=>{if(event.name===accentKey)applyDarkAccent(L);if([accentKey,'lampa_view_dark_surface'].includes(event.name))updateDarkFocus(L);if(['lampa_view_theme','lampa_view_enabled','glass_style','glass_opacity',cardMotionKey,glassToneKey,glassCustomToneKey].includes(event.name))update();});
 return {update,chromePalette(color){if(color!==artworkColor){artworkColor=color;updateChrome();}}};
}
