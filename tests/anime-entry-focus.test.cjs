const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
const until=require('./fixtures/until.cjs');

test('anime source uses a single header button accessible by the native Enter action',async()=>{
 for(const layout of ['desktop','tv']){
  const n=await native({built:true,initialStorage:{lampa_view_layout:layout},prepare(w,L){L.Search.init();}}),{w,L}=n;
  try{
   Object.defineProperty(w.HTMLElement.prototype,'offsetParent',{get(){return this.isConnected?w.document.body:null;},configurable:true});
   const cards=[{id:1,name:'Аниме',first_air_date:'2026-01-01',source:'cub'}];
   L.Api.sources.cub.list=(p,ok)=>w.setTimeout(()=>ok({results:cards}),0);
   L.Activity.push({component:'category',url:'anime',source:'cub',title:'Аниме'});
   await until(()=>w.document.querySelector('.pt-head-catalogue[data-mode=anime]'),'anime header control');
   const target=w.document.querySelector('.pt-head-catalogue[data-mode=anime]');
   assert.ok(target);
   assert.equal(w.document.querySelectorAll('.minimal-anime-tabs').length,0);
   const item=L.Activity.active().activity.component,position=item.scroll.position();
   L.Controller.toggle('head');
   L.Controller.collectionFocus(target,target.closest('.head__body'));
   w.jQuery(target).trigger('hover:enter');
   assert.equal(L.Controller.enabled().name,'select');
   assert.equal(L.Select.render().find('.selectbox-item.selected .selectbox-item__title').text(),'Основной каталог');
   L.Select.close();
   assert.equal(L.Controller.enabled().name,'head');
   assert.equal(item.scroll.position(),position);
   assert.deepEqual(n.errors,[]);
  }finally{n.close();}
 }
});
