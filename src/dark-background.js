import {text as t} from './i18n.js';
import flag from './storage-flag.js';

const tintKey='lampa_view_dark_background',colorKey='lampa_view_dark_background_color';
const surfaceKey='lampa_view_dark_surface',defaultSurface='#000000';
const choices={
 black:['Чёрный','#000000'],
 blue:['Тёмно-синий','#142d4b'],
 graphite:['Графитовый','#303342'],
 green:['Тёмно-зелёный','#17362d'],
 purple:['Фиолетовый','#322547'],
 burgundy:['Бордовый','#3e222a'],
 midnight:['Полуночный','#181c30'],
 brown:['Тёмно-коричневый','#352820'],
};
const surfaceChoices=[
 ['Чёрный',defaultSurface],['Антрацит','#151515'],['Тёмно-серый','#1e1e1e'],
 ['Серо-синий','#293445'],['Хвойный','#243a34'],['Тёмная слива','#3f3040'],
];
const fields=['canvas','halo','surface','raised'];
const color=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toLowerCase():'';
const darkSurface=L=>color(L.Storage.get(surfaceKey,defaultSurface)) || defaultSurface;

export function relativeLuminance(rgb){
 const linear=rgb.map(value=>{const channel=value/255;return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;});
 return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
}

function colorEditor(L,name,label,value,parse,onSave,back){
 const tv=document.body.classList.contains('pt-tv');
 const layout=tv?{default:['# 0 1 2 3 4 5 6 7 8 9','A B C D E F {BKSP} {ENTER}']}:undefined;
 L.Input.edit({name,title:label+' · #RRGGBB',value:value.toUpperCase(),
  keyboard:tv?'lampa':'simple',layout,free:true,nosave:true,nomic:true,onCancel:back},value=>{
  const hex=parse(value);
  if(hex)onSave(hex);
  else L.Noty?.show?.(t('Введите цвет в формате #RRGGBB.'));
  back?.();
 });
}

function stored(L){
 const tint=L.Storage.get(tintKey,'black'),custom=color(L.Storage.get(colorKey,''));
 const valid=typeof tint==='string' && Object.prototype.hasOwnProperty.call(choices,tint);
 return {tint:valid || tint==='custom' && custom?tint:'black',custom};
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

const own='Свой цвет';
const swatch=hex=>hex?'<span class="pt-dark-color-swatch" aria-hidden="true" style="--pt-swatch:'+hex+'"></span>':
 '<span class="pt-dark-color-swatch pt-dark-color-swatch--custom" aria-hidden="true"></span>';

function registerColorSetting(L,{key,customKey,label,description,initial,options,parse=color,read,save,showName,showPreset}){
 const readSummary=()=>{
  const {selected,hex}=read(),choice=options.find(item=>item.key===selected);
  const hexLabel=hex.toUpperCase();
  const caption=showName?(choice?t(choice.label):t(own)+' · '+hexLabel):showPreset&&choice?t(choice.label)+' · '+hexLabel:hexLabel;
  return [caption,hex];
 };
 L.SettingsApi.addParam({
  component:'lampa_view',param:{name:key,type:'button',default:initial},
  field:{name:t(label),description:t(description)},
  onRender:colorSettingValue(L,key,readSummary,[key,customKey]),
  onChange:()=>{
   if(document.body.dataset.lampaTheme!=='minimal')return;
   const {selected,custom,hex}=read();
   const previous=L.Controller.enabled()?.name || 'settings_component';
   const back=()=>L.Controller.toggle(previous);
   const items=options.map(({key:id,label,hex})=>({
    title:t(label),subtitle:showName?'':hex.toUpperCase(),template:'selectbox_icon',icon:swatch(hex),selected:id===selected,
    onSelect:()=>{save(id,hex);back();},
   }));
   items.push({title:t(own),subtitle:custom.toUpperCase(),template:'selectbox_icon',icon:swatch(custom),selected:selected==='custom',
    onSelect:()=>colorEditor(L,customKey,t(own),custom || (showName?'':hex),parse,value=>save('custom',value),back),
   });
   L.Select.show({title:t(label),onBack:back,items});
  },
 });
}

export function darkBackgroundSetting(L){
 registerColorSetting(L,{
  key:tintKey,customKey:colorKey,label:'Оттенок фона',description:'Оттенок основного фона в тёмной теме.',initial:'black',showName:true,
  options:Object.entries(choices).map(([key,[label,hex]])=>({key,label,hex})),
  read(){const {tint,custom}=stored(L);return {selected:tint,hex:tint==='custom'?custom:choices[tint][1],custom};},
  save(selected,hex){if(selected==='custom')L.Storage.set(colorKey,hex);L.Storage.set(tintKey,selected);},
 });
}

export function darkHexSetting(L,{key,label,description,initial,choices,parse=color,showPreset}){
 const customKey=key+'_custom',options=choices.map(([label,hex])=>({key:hex,label,hex}));
 registerColorSetting(L,{
  key,customKey,label,description,initial,options,parse,showPreset,
  read(){
   const hex=parse(L.Storage.get(key,initial)) || initial;
   const saved=parse(L.Storage.get(customKey,'')),preset=options.some(item=>item.hex===hex);
   return {hex,selected:preset?hex:'custom',custom:preset?saved:hex};
  },
  save(selected,hex){
   const current=parse(L.Storage.get(key,initial)) || initial;
   if(selected==='custom')L.Storage.set(customKey,hex);
   else if(!options.some(item=>item.hex===current))L.Storage.set(customKey,current);
   L.Storage.set(key,hex);
  },
 });
}

export function darkSurfaceSetting(L){
 darkHexSetting(L,{key:surfaceKey,label:'Цвет подложек',description:'Цвет кнопок и панелей в тёмной теме. Введите HEX.',initial:defaultSurface,choices:surfaceChoices});
}

function colorSettingValue(L,key,read,keys){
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
