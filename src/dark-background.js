import {text as t} from './i18n.js';
import flag from './storage-flag.js';

const tintKey='lampa_view_dark_background',colorKey='lampa_view_dark_background_color';
const surfaceKey='lampa_view_dark_surface',defaultSurface='#1e1e1e';
const choices={
 black:['Чёрный','#000000'],
 blue:['Тёмно-синий','#142d4b'],
 graphite:['Графитовый','#303342'],
 green:['Тёмно-зелёный','#17362d'],
 purple:['Фиолетовый','#322547'],
 burgundy:['Бордовый','#3e222a'],
 custom:['Свой цвет',''],
};
const fields=['canvas','halo','surface','raised'];
const title=()=>t('Оттенок фона');
const color=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toLowerCase():'';
const darkSurface=L=>color(L.Storage.get(surfaceKey,defaultSurface)) || defaultSurface;

export function relativeLuminance(rgb){
 const linear=rgb.map(value=>{const channel=value/255;return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;});
 return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
}

function colorEditor(L,name,label,value,onSave,back){
 const tv=document.body.classList.contains('pt-tv');
 const layout=tv?{default:['# 0 1 2 3 4 5 6 7 8 9','A B C D E F {BKSP} {ENTER}']}:undefined;
 L.Input.edit({name,title:label+' · #RRGGBB',value:value.toUpperCase(),
  keyboard:tv?'lampa':'simple',layout,free:true,nosave:true,nomic:true,onCancel:back},value=>{
  const hex=color(value);
  if(hex)onSave(hex);
  else L.Noty?.show?.(t('Введите цвет в формате #RRGGBB.'));
  back?.();
 });
}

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
 const renderValue=colorSettingValue(L,tintKey,()=>{
  const {tint,custom}=stored(L),[label,hex]=choices[tint];
  return tint==='custom'?[t(label)+' · '+custom.toUpperCase(),custom]:[t(label),hex];
 },[tintKey,colorKey]);
 const swatch=hex=>hex?'<span class="pt-dark-color-swatch" aria-hidden="true" style="--pt-swatch:'+hex+'"></span>':
  '<span class="pt-dark-color-swatch pt-dark-color-swatch--custom" aria-hidden="true"></span>';
 function save(tint,custom){
  if(custom)L.Storage.set(colorKey,custom);
  L.Storage.set(tintKey,tint);
 }
 L.SettingsApi.addParam({
  component:'lampa_view',param:{name:tintKey,type:'button',default:'black'},
  field:{name:title(),description:t('Оттенок основного фона в тёмной теме.')},
  onRender:renderValue,
  onChange:()=>{
   if(document.body.dataset.lampaTheme!=='minimal')return;
   const {tint,custom}=stored(L);
   const previous=L.Controller.enabled()?.name || 'settings_component';
   const back=()=>L.Controller.toggle(previous);
   L.Select.show({title:title(),onBack:back,items:Object.entries(choices).map(([key,[label,hex]])=>({
    title:t(label),subtitle:key==='custom'?custom.toUpperCase():'',template:'selectbox_icon',icon:swatch(key==='custom'?custom:hex),selected:key===tint,
    onSelect:()=>{if(key==='custom')colorEditor(L,colorKey,t(label),custom,value=>save('custom',value),back);else{save(key);back();}},
   }))});
  },
 });
}

export function darkSurfaceSetting(L){
 const label='Цвет подложек';
 L.SettingsApi.addParam({
  component:'lampa_view',param:{name:surfaceKey,type:'button',default:defaultSurface},
  field:{name:t(label),description:t('Цвет кнопок и панелей в тёмной теме. Введите HEX.')},
  onRender:colorSettingValue(L,surfaceKey,()=>{const hex=darkSurface(L);return [hex.toUpperCase(),hex];}),
  onChange:()=>{
   if(document.body.dataset.lampaTheme==='minimal')colorEditor(L,surfaceKey,t(label),darkSurface(L),hex=>L.Storage.set(surfaceKey,hex));
  },
 });
}

export function colorSettingValue(L,key,read,keys=[key]){
 const selector='[data-name="'+key+'"] .pt-color-value';
 function update(node){
  const [label,hex]=read();
  node.textContent=label;
  node.style.setProperty('--pt-swatch',hex);
 }
 L.Storage.listener?.follow('change',event=>{
  if(keys.includes(event.name))document.querySelectorAll(selector).forEach(update);
 });
 return item=>{
  const value=document.createElement('div');
  value.className='settings-param__value pt-color-value';
  update(value);
  item.find('.settings-param__name').after(value);
 };
}

export function installDarkBackground(L){
 const apply=()=>{
  const body=document.body,active=flag(L,'lampa_view_enabled',true) && body.dataset.lampaTheme==='minimal';
  applyDarkBackground(L,active);
  if(!active){
   body.style.removeProperty('--pt-opaque-surface');
   body.style.removeProperty('--pt-opaque-ink');
   return;
  }
  const hex=darkSurface(L),rgb=hex.slice(1).match(/../g).map(channel=>parseInt(channel,16));
  body.style.setProperty('--pt-opaque-surface',hex);
  body.style.setProperty('--pt-opaque-ink',relativeLuminance(rgb)>.179?'#000':'#fff');
 };
 L.Storage.listener?.follow('change',event=>{if([tintKey,colorKey,surfaceKey].includes(event.name))apply();});
 return apply;
}
