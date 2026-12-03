const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');

test('desktop Chrome and Safari use a compact inner header and reserve the cover on the full desktop card',async()=>{
 for(const [agent,safari]of [['Mozilla/5.0 AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',false],['Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15',true]]){
  const n=await native({built:true,initialStorage:{lampa_view_layout:'desktop'},prepare(w){Object.defineProperty(w.navigator,'userAgent',{value:agent,configurable:true});}}),{w}=n;
  try{
   // JSDOM cannot resolve the viewport/custom-property root calc. Real sizes are checked in browser/interface-size.cjs.
   w.document.body.style.setProperty('font-size','16px','important');
   assert.equal(w.document.body.classList.contains('pt-safari'),safari);
   w.document.body.classList.add('pt-full');
   const root=w.document.createElement('div');root.className='minimal-detail-header minimal-detail-backdrop';root.innerHTML='<div class="full-start-new__body"></div>';w.document.body.appendChild(root);
   const body=root.firstElementChild;
   assert.equal(parseFloat(w.getComputedStyle(body).minHeight),0);
   assert.match(w.getComputedStyle(root).getPropertyValue('--pt-detail-art-floor'),/100vh\s*-\s*\.75em/);
   w.document.body.classList.replace('pt-desktop','pt-tv');
   assert.equal(parseFloat(w.getComputedStyle(body).minHeight),0);
   assert.equal(w.getComputedStyle(root).getPropertyValue('--pt-detail-art-floor'),'');
   assert.deepEqual(n.errors,[]);
  }finally{n.close();}
 }
});

test('native desktop TV screen mode and actual TVs share readable badges and preserve poster geometry',async()=>{
 const r=await native({built:true}),{w,L}=r;
 w.document.body.style.setProperty('font-size','16px','important');
 const refresh=async()=>{w.dispatchEvent(new w.Event('resize'));await new Promise(resolve=>setTimeout(resolve,210));};
 try{
  assert.equal(L.Platform.screen('tv'),true,'Reproduce the broad native TV screen classification');
  assert.equal(L.Platform.tv(),false);assert.equal(w.LampaView.layout,'desktop');
  const card=w.document.createElement('div');card.className='card';card.innerHTML='<span class="pt-quality">4K</span><span class="pt-kind">Сериал</span><span class="card__vote">8.5</span><div class="pt-card-watch"><div class="card-watched"></div></div><div class="card__icons"><div class="card__icons-inner"><div class="card__icon icon--wath"></div></div></div><div class="card__marker card__marker--viewed"><span>Просмотрено</span></div><div class="card__title">Название</div><div class="card__age">2026</div>';w.document.body.appendChild(card);
  // Resolve the viewport/custom-property font in JSDOM; browser coverage checks the actual calc.
  card.style.setProperty('font-size','16px','important');
  const sizes=()=>['.pt-quality','.pt-kind','.card__vote'].map(selector=>Number((parseFloat(w.getComputedStyle(card.querySelector(selector)).fontSize)/parseFloat(w.getComputedStyle(card).fontSize)).toFixed(3)));
  assert.deepEqual(sizes(),[.62,.62,.72]);
  const caption=()=>['.card__title','.card__age','.card__icons','.card__marker','.card-watched'].map(selector=>w.getComputedStyle(card.querySelector(selector)).fontSize);
  const desktop=caption(),cardWidth=w.getComputedStyle(card).width;
  L.Platform.tv=()=>true;await refresh();assert.equal(w.LampaView.layout,'tv');assert.equal(w.document.body.style.getPropertyValue('--pt-poster-columns'),'7','Auto-detected TV applies the TV profile immediately');assert.deepEqual(['.pt-quality','.pt-kind','.card__vote'].map(s=>parseFloat(w.getComputedStyle(card.querySelector(s)).fontSize)),[25,25,29],'TV paints glyphs above the WebView minimum before scaling the whole badge');assert.ok(Number(w.document.body.style.getPropertyValue('--pt-tv-badge-paint'))>0);
  assert.equal(w.getComputedStyle(card).width,cardWidth,'Badge sizing must not resize the poster');
  assert.equal(w.getComputedStyle(card.querySelector('.card-watched')).transform,'none','TV keeps the native watch panel readable');
  card.classList.add('card--wide');assert.equal(w.getComputedStyle(card.querySelector('.card__title')).fontSize,.9*parseFloat(w.getComputedStyle(card).fontSize)+'px');card.classList.remove('card--wide');
  L.Platform.tv=()=>false;await refresh();assert.equal(w.LampaView.layout,'desktop');assert.deepEqual(sizes(),[.62,.62,.72]);
  assert.deepEqual(caption(),desktop,'Desktop captions and native watch indicators must retain their sizes');
  L.Storage.set('lampa_view_layout','tv');await refresh();assert.equal(w.LampaView.layout,'tv');
  assert.equal(w.getComputedStyle(card.querySelector('.card-watched')).transform,'none');assert.deepEqual(r.errors,[]);
 }finally{r.close();}
});
