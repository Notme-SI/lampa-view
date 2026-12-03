import {text as t} from './i18n.js';
import flag from './storage-flag.js';

const tintKey='lampa_view_dark_background',colorKey='lampa_view_dark_background_color';
const defaultColor='#407abb';
const choices={
 black:['Чёрный','#000000'],
 blue:['Тёмно-синий','#142d4b'],
 graphite:['Графитовый','#303342'],
 green:['Тёмно-зелёный','#17362d'],
 purple:['Фиолетовый','#322547'],
 burgundy:['Бордовый','#3e222a'],
 custom:['Свой цвет',''],
};
const remoteColors=['#407abb','#35a6b0','#25986b','#78a530','#d5a348','#d06447','#ab4772','#8c68ca'];
const fields=['canvas','halo','surface','raised'];
const title=()=>t('Оттенок фона');
const color=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toLowerCase():'';

function stored(L){
 const tint=L.Storage.get(tintKey,'black'),custom=color(L.Storage.get(colorKey,''));
 const valid=typeof tint==='string' && Object.prototype.hasOwnProperty.call(choices,tint);
 return {tint:valid && (tint!=='custom' || custom)?tint:'black',custom};
}

export function applyDarkBackground(L,active){
 const body=document.body,{tint,custom}=stored(L);
 if(!active || tint==='black'){
  delete body.dataset.ptDarkTint;
  for(const field of fields)body.style.removeProperty('--pt-dark-'+field);
  return;
 }
 const tone=(tint==='custom'?custom:choices[tint][1]).slice(1).match(/../g).map(channel=>parseInt(channel,16));
 // Clamp intensity before mixing so saturated inputs remain near black.
 const scale=Math.min(1,76/Math.max(1,...tone));
 const mix=(base,weight)=>'rgb('+base.map((value,i)=>Math.round(value*(1-weight)+tone[i]*scale*weight)).join(',')+')';
 const palette=[mix([4,5,8],.18),mix([9,11,15],.38),mix([11,12,15],.38),mix([18,19,22],.45)];
 body.dataset.ptDarkTint=tint;
 fields.forEach((field,index)=>body.style.setProperty('--pt-dark-'+field,palette[index]));
}

export function darkBackgroundSetting(L){
 const rowSelector='[data-name="'+tintKey+'"] .settings-param__value';
 const summary=()=>{const {tint,custom}=stored(L);return t(choices[tint][0])+(tint==='custom'?' · '+custom.toUpperCase():'');};
 const updateLabel=()=>document.querySelectorAll(rowSelector).forEach(node=>{node.textContent=summary();});
 const swatch=hex=>'<span class="pt-dark-color-swatch" aria-hidden="true" style="--pt-swatch:'+hex+'"></span>';
 function save(tint,custom){
  if(custom)L.Storage.set(colorKey,custom);
  L.Storage.set(tintKey,tint);
  updateLabel();
 }
 function openColor(back){
  const {custom}=stored(L);
  const value=custom || defaultColor;
  if(document.body.classList.contains('pt-tv')){
   L.Select.show({title:t('Свой цвет'),onBack:back,items:remoteColors.map(hex=>({
    title:hex.toUpperCase(),template:'selectbox_icon',icon:swatch(hex),selected:hex===value,
    onSelect:()=>{save('custom',hex);back();},
   }))});
   return;
  }
  const label=document.createElement('label'),name=document.createElement('span'),input=document.createElement('input');
  label.className='pt-dark-color-picker';name.textContent=t('Выбрать цвет');
  input.type='color';input.value=value;input.setAttribute('aria-label',name.textContent);
  label.appendChild(name);label.appendChild(input);
  const close=()=>{L.Modal.close();back();};
  L.Modal.open({title:t('Свой цвет'),size:'medium',html:window.jQuery(label),onBack:close,
   buttons:[{name:t('Сохранить'),onSelect:()=>{const hex=color(input.value);if(hex)save('custom',hex);close();}}]});
 }
 L.SettingsApi.addParam({
  component:'lampa_view',param:{name:tintKey,type:'button',default:'black'},
  field:{name:title(),description:t('Цвет фона и панелей в тёмной теме.')},
  onRender:item=>{
   const value=document.createElement('div');value.className='settings-param__value';value.textContent=summary();
   item.find('.settings-param__name').after(value);
  },
  onChange:()=>{
   if(document.body.dataset.lampaTheme!=='minimal')return;
   const {tint,custom}=stored(L);
   const previous=L.Controller.enabled()?.name || 'settings_component';
   const back=()=>L.Controller.toggle(previous);
   L.Select.show({title:title(),onBack:back,items:Object.entries(choices).map(([key,[label,hex]])=>({
    title:t(label),template:'selectbox_icon',icon:swatch(hex || custom || defaultColor),selected:key===tint,
    onSelect:()=>{if(key==='custom')openColor(back);else{save(key);back();}},
   }))});
  },
 });
 L.Storage.listener?.follow('change',event=>{if([tintKey,colorKey].includes(event.name))updateLabel();});
}

export function installDarkBackground(L){
 const apply=()=>applyDarkBackground(L,flag(L,'lampa_view_enabled',true) && document.body.dataset.lampaTheme==='minimal');
 L.Storage.listener?.follow('change',event=>{if([tintKey,colorKey].includes(event.name))apply();});
 return apply;
}
