const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild'),{JSDOM}=require('jsdom');
const messages=require('../src/i18n-messages.json'),codes=['en','uk','be','zh','pt','bg','he','cs','ro','fr','pl'];
const code=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/i18n.js')],bundle:true,write:false,format:'iife',globalName:'I18n'}).outputFiles[0].text;
const placeholders=s=>[...s.matchAll(/\{[^{}]+\}|%s/g)].map(m=>m[0]).sort();
test('poster types and recent navigation labels are translated in every advertised locale',()=>{
 assert.equal(messages['Сериал'].en,'TV');assert.equal(messages['Мультфильм'].en,'Cartoon');assert.equal(messages['Мультфильмы'].en,'Cartoons');assert.equal(messages['Мультсериал'].en,'Animated series');
 for(const source of ['Сериал','Мультфильм','Мультфильмы','Коллекция','Закрыть','Уведомления','Редактор меню','Прокрутка страницы','Сброс масштаба','Закрепить боковое меню','Планшет','Ещё','Масштаб'])for(const code of [...codes,'es'])assert.ok(messages[source]?.[code],source+': '+code);
});
test('fixed UI messages resolve in every advertised locale and preserve interpolation slots',()=>{
 const d=new JSDOM('<body>',{runScripts:'outside-only'});
 try{
  d.window.eval(code);
  assert.ok(Object.keys(messages).length>580);
  for(const [source,row] of Object.entries(messages)){
   assert.equal(typeof row.en,'string',source);
   for(const language of [...codes,'es','ru']){
    const value=d.window.I18n.text(source,undefined,language);
    assert.equal(value,language==='ru'?source:row[language] || row.en,language+': '+source);
    assert.ok(value.trim(),language+': '+source);
    assert.deepEqual(placeholders(value),placeholders(source),language+': '+source);
   }
  }
 }finally{d.window.close();}
});
test('locale aliases, unknown titles, numeric messages and plural rules preserve meaning',()=>{const d=new JSDOM('<body>',{runScripts:'outside-only'}),w=d.window;try{let language='en';w.Lampa={Storage:{get:()=>language}};w.eval(code);const api=w.I18n;assert.equal(api.locale('uk-UA'),'uk');assert.equal(api.locale('iw'),'he');assert.equal(api.locale('fr-CA'),'fr');assert.equal(api.locale('xx'),'en');assert.equal(api.text('A title: Гангстерленд'),'A title: Гангстерленд');assert.equal(api.text('Сезон {0} просмотрен',[1]),'Season 1 watched');language='fr';assert.equal(api.text('Тема интерфейса'),'Thème de l’interface');language='pl';assert.equal(api.pluralSource(['%s серия','%s серии','%s серий'],2),'2 odcinki');language='ru';assert.equal(api.pluralSource(['%s серия','%s серии','%s серий'],21),'21 серия');w.Intl.PluralRules=undefined;assert.equal(api.pluralSource(['%s серия','%s серии','%s серий'],21),'21 серия');}finally{w.close();}});
test('installed adapter language dictionaries gain the selected language without changing existing translations',()=>{const d=new JSDOM('<body>',{runScripts:'outside-only'}),w=d.window;try{let received;const L={Storage:{get:()=> 'he'},Lang:{add:value=>received=value}},P={};w.eval(code);w.I18n.default(L,P);L.Lang.add({theme:{ru:'Тема интерфейса',en:'Existing English'}});assert.equal(received.theme.en,'Existing English');assert.equal(received.theme.he,'ערכת עיצוב');assert.ok(w.document.body.classList.contains('pt-rtl'));assert.equal(P.sourceText(P.text('Тема интерфейса')),'Тема интерфейса');}finally{w.close();}});
