import {text as t} from './i18n.js';

const settings = {
 minimal: {key:'lampa_view_artwork_tint_dark', initial:'0'},
 glass: {key:'lampa_view_artwork_tint_glass', initial:'50'},
};
const labels = {
 0:'Выключен', 25:'Слабый', 50:'Умеренный', 75:'Выраженный', 100:'Насыщенный',
};
const legacyKey = 'lampa_view_artwork_tint';
const migratedKey = 'lampa_view_artwork_tint_migrated';
const saved = (storage,key) => storage.value?.(key) || storage.get(key,'');
const valid = value => Object.prototype.hasOwnProperty.call(labels,value);
export const themeValue = value => value==='glass' || value==='apple'?'glass':'minimal';
const active = storage => settings[themeValue(storage.get('lampa_view_theme','minimal'))];

export const artworkTintKeys = Object.values(settings).map(({key})=>key);
export const artworkTintKey = storage => active(storage).key;

export function artworkTintStrength(storage){
 const {key,initial} = active(storage);
 const value = saved(storage,key);
 return Number(valid(value)?value:initial)/100;
}

export function artworkTintSetting(L){
 const storage = L.Storage;
 const legacy = saved(storage,legacyKey);
 if(valid(legacy) && !saved(storage,migratedKey)){
  const {key} = active(storage);
  if(saved(storage,key)==='')storage.set(key,String(legacy));
  storage.set(migratedKey,'1');
 }
 for(const {key,initial} of Object.values(settings)){
  const values = Object.fromEntries(Object.entries(labels).map(([value,label])=>[value,t(label)]));
  L.SettingsApi.addParam({
   component:'lampa_view',
   param:{name:key,type:'select',values,default:initial},
   field:{name:t('Оттенок от баннера'),description:t('Задаёт силу оттенка фона и панелей. В разделах библиотеки используется баннер главной. Для каждой темы значение сохраняется отдельно.')},
  });
 }
}
