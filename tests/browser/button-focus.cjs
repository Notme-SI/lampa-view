const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup}=require('../fixtures/native-browser.cjs'),{stage}=require('../fixtures/online-browser.cjs');
const output=process.env.LAMPA_QA_OUTPUT || (process.env.CI?'ci-logs/focus':null);
if(output)fs.mkdirSync(output,{recursive:true});
(async()=>{
 for(const [name,engine]of [['chromium',chromium],['webkit',webkit]]){
  const browser=await engine.launch({headless:true});
  try{const r=await setup(browser,{viewport:{width:1440,height:1000},mode:'desktop'}),{page}=r;
   page.on('console',message=>{if(message.text().startsWith('Residual focus pixels'))console.log(name+': '+message.text());});
   await stage(page,true);await page.waitForTimeout(1400);
   await page.evaluate(()=>{
    const host=document.createElement('div');host.id='qa-controls';host.style.cssText='position:fixed;bottom:8px;left:20px;right:20px;display:flex;flex-wrap:wrap;gap:12px;z-index:100;background:#000;padding:8px';
    for(const cls of ['full-start__button','simple-button','tc-info','alc-chip','alc-ap-voice','alc-ep','minimal-detail-studio','pt-hero__dot','pt-hero__action','minimal-overview-action']){
     const button=document.createElement('button');button.className=cls+' selector';button.textContent=cls==='pt-hero__dot'?'':'Кнопка';
     if(cls==='minimal-overview-action')button.innerHTML='<p class="full-start-new__description">Описание фильма</p>';
     if(cls==='minimal-detail-studio'){const header=document.createElement('div');header.className='minimal-detail-header';header.appendChild(button);host.appendChild(header);}
     else host.appendChild(button);
    }
    document.body.appendChild(host);window.qaButtons=[...document.querySelectorAll('.nova-plus-root .nova-chip.selector,.nova-plus-root .nova-btn,.nova-plus-root .nova-group,#qa-controls button')].filter(n=>n.offsetParent!==null);
    window.qaSetFocus=index=>{document.querySelectorAll('.focus,.hover').forEach(n=>n.classList.remove('focus','hover'));document.documentElement.classList.remove('pt-watch-pointer');document.body.classList.add('pt-arrow-navigation');qaButtons[index].classList.add('focus');};qaSetFocus(0);
   });
   await page.mouse.move(0,0);
   // WebKit may leave FontFaceSet.ready pending after the offline fixture aborts
   // a font request. Inspect the individual faces, including failed requests.
   await page.waitForFunction(()=>!Array.from(document.fonts).some(face=>face.status==='loading'));
   await page.evaluate(async()=>{
    await Promise.allSettled(Array.from(document.images).filter(n=>n.currentSrc && n.offsetWidth).map(n=>n.decode()));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   });await page.waitForTimeout(280);
   const before=await page.screenshot({animations:'disabled',caret:'hide'});
   const buttons=await page.evaluate(()=>qaButtons.length);assert.ok(buttons>8,'test includes compact voice, source, season and watch controls');
   for(let repeat=0;repeat<3;repeat++)for(let i=0;i<buttons;i++){
    const style=await page.evaluate(i=>{qaSetFocus(i);const n=qaButtons[i],s=getComputedStyle(n);return {class:n.className,shadow:s.boxShadow,outline:s.outlineWidth,outlineStyle:s.outlineStyle,outlineOffset:s.outlineOffset,outlineColor:s.outlineColor,background:s.backgroundImage,season:n.matches('[data-nova-group="season"] .nova-chip'),radius:parseFloat(s.borderTopLeftRadius),height:n.offsetHeight,transition:s.transitionProperty};},i);
    if(style.class.includes('minimal-detail-studio')){
     assert.equal(style.outlineStyle,'solid');assert.equal(style.outline,'2px');assert.equal(style.outlineOffset,'4px');
     assert.equal(style.outlineColor,'rgb(216, 195, 154)');assert.equal(style.shadow,'none');
    }else if(style.class.includes('pt-film-play')){
     assert.equal(style.outlineStyle,'solid');assert.equal(style.outline,'2px');assert.equal(style.outlineOffset,'1px');
    }else if(style.season){
     assert.ok(style.radius>0 && style.radius<style.height/2,'Dark season chips keep their original rounded rectangular shape');
     assert.equal(style.outlineStyle,'solid');assert.equal(style.outline,'2px');assert.equal(style.outlineOffset,'2px');
     assert.equal(style.outlineColor,'rgb(216, 195, 154)');assert.equal(style.shadow,'none');
     if(style.class.includes('nova-chip--active'))assert.match(style.background,/216, 195, 154/);
    }else if(!/pt-hero__dot|pt-hero__action|minimal-overview-action/.test(style.class)){
     assert.equal(style.outlineStyle,'solid',JSON.stringify(style));
     assert.equal(style.outline,'2px');assert.equal(style.outlineOffset,'-2px');
     assert.equal(style.outlineColor,'rgb(216, 195, 154)');assert.equal(style.shadow,'none');
    }else{
     assert.equal(style.outlineStyle,'none',JSON.stringify(style));assert.ok(style.shadow==='none' || style.shadow.includes('inset'),'focus shadow stays inside button');
    }
    assert.ok(!/box-shadow|border|outline|all/.test(style.transition),'focus ring is not animated');
    await page.waitForTimeout(16);
   }
   await page.evaluate(()=>qaSetFocus(0));await page.waitForTimeout(280);const after=await page.screenshot({animations:'disabled',caret:'hide'});
   const activeRect=await page.evaluate(()=>{const r=qaButtons[0].getBoundingClientRect();return {left:r.left-1,right:r.right+1,top:r.top-1,bottom:r.bottom+1};});
   const difference=await page.evaluate(async ({before,after,activeRect})=>{
    const pixels=async value=>{const image=new Image();image.src='data:image/png;base64,'+value;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,canvas.width,canvas.height).data;};
    // The currently focused rounded border may rasterize a corner differently
    // after compositor promotion. Residual rings are on OTHER controls: every
    // pixel outside the current control must return to its original state.
    const a=await pixels(before),b=await pixels(after);let changed=0;const bounds={left:innerWidth,top:innerHeight,right:0,bottom:0},samples=[];for(let i=0;i<a.length;i+=4){const x=(i/4)%innerWidth,y=Math.floor(i/4/innerWidth);if(x>=activeRect.left && x<=activeRect.right && y>=activeRect.top && y<=activeRect.bottom)continue;if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>2){changed++;bounds.left=Math.min(bounds.left,x);bounds.right=Math.max(bounds.right,x);bounds.top=Math.min(bounds.top,y);bounds.bottom=Math.max(bounds.bottom,y);if(samples.length<5)samples.push({x,y,node:document.elementFromPoint(x,y)?.className});}}if(changed)console.log('Residual focus pixels',JSON.stringify({changed,bounds,samples}));return changed;
   },{before:before.toString('base64'),after:after.toString('base64'),activeRect});
   if(output && difference){fs.writeFileSync(path.join(output,name+'-before.png'),before);fs.writeFileSync(path.join(output,name+'-after.png'),after);}
   assert.equal(await page.locator('#qa-controls .minimal-overview-focus').count(),0,'Description does not retain a separate ring layer');
   assert.equal(difference,0,'moving focus leaves no residual pixels (two-level font antialiasing tolerance)');
   if(output)await page.screenshot({path:path.join(output,name+'-button-focus.png')});
   await page.evaluate(()=>{Lampa.Storage.set('lampa_view_theme','glass');qaSetFocus(0);});
   const glassRing=await page.evaluate(()=>{const s=getComputedStyle(qaButtons[0]);return [s.outlineStyle,s.outlineColor,s.boxShadow];});
   assert.deepEqual(glassRing,['solid','rgb(244, 244, 246)','none'],'Glass online actions have a single visible outline');
   await page.evaluate(()=>{
    document.body.classList.add('pt-arrow-navigation');
    const header=document.createElement('div');header.className='minimal-detail-header';
    const summary=document.createElement('div');summary.className='minimal-detail-episode-summary';
    const button=document.createElement('button');button.className='full-start__rate minimal-detail-watch-chip';
    button.textContent='Последний просмотр';summary.append(button);header.append(summary);document.querySelector('#qa-controls').append(header);
   });
   await page.keyboard.press('Tab');
   const summaryRing=await page.locator('#qa-controls .minimal-detail-watch-chip').evaluate(node=>{
    node.focus();const s=getComputedStyle(node);return [node.matches(':focus-visible'),s.outlineStyle,s.outlineWidth,s.boxShadow];
   });
   assert.deepEqual(summaryRing,[true,'solid','1px','none'],'The episode summary keeps its thin outline with native keyboard focus in arrow mode');
   assert.deepEqual(r.errors,[]);await r.context.close();console.log(name+': '+buttons+' button styles, rapid focus changes and pixel equality passed');
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
