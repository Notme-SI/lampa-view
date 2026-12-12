// lampac.rest · Aerial only. No global video or request interception.
(function install(window) {
 'use strict';
 if (window.location.hostname !== 'lampac.rest') return;
 let checks=0;
 function load() {
  const L=window.Lampa, types=L?.Screensaver?.class_list, Native=types?.aerial;
  if (!Native) {
   if (++checks<120) setTimeout(load,250);
   return;
  }
  if (Native.lampacAerial || !['create','cache','play','select','destroy'].every(name=>typeof Native.prototype[name]==='function')) return;
  const maxAttempts=3, timeout=16000;
  let lastCatalogue;
  const allowed=path=>typeof path==='string' && /^\/aerial\/(?:Videos|itunes-assets)\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:mov|mp4)$/.test(path);
  const failed=new Set();
  function media(item) {
   if(allowed(item?.hd))return item.hd;
   const raw=item?.src?.H2641080p;
   if(typeof raw!=='string')return '';
   const match=/^https?:\/\/sylvan\.apple\.com(\/Videos\/[A-Za-z0-9._-]+\.mov)$/.exec(raw);
   return match?'/aerial'+match[1]:'';
  }
  class LampacAerial extends Native {
   create() {
    this.attempt=0;
    this.generation=0;
    this.tried=new Set();
    this.closed=false;
    this.onStop=()=>this.release();
    L.Screensaver.listener.follow('stop',this.onStop);
    super.create();
   }
   cache(ready) {
    let pending=true;
    const finish=rows=>{
     if(this.closed || !pending)return;
     pending=false;
     clearTimeout(this.deadline);
     const items=new Map();
     for(const row of Array.isArray(rows)?rows:[]) {
      const url=media(row);
      if(url && typeof row.name==='string' && typeof row.type==='string')items.set(url,row);
     }
     this.items=[...items.values()];
     this.uhd=!!this.video.canPlayType?.('video/mp4; codecs="hvc1.1.6.L153.B0"');
     if(!this.items.length)return this.exhausted();
     this.video.muted=true;
     this.video.playsInline=true;
     this.video.setAttribute('playsinline','');
     ready();
    };
    const legacy=()=>{
     if(!pending || this.closed)return;
     clearTimeout(this.deadline);
     this.deadline=setTimeout(()=>finish(null),10000);
     const saved=L.Storage.get('screensaver_aerial_items',[]);
     if(Array.isArray(saved) && saved.some(media))return finish(saved);
     this.net.silent('https://raw.githubusercontent.com/OrangeJedi/Aerial/master/videos.json',rows=>{
      if(this.closed || !pending)return;
      if(Array.isArray(rows) && rows.some(media))L.Storage.set('screensaver_aerial_items',rows.filter(media));
      finish(rows);
     },()=>finish(null));
    };
    if(lastCatalogue && Date.now()-lastCatalogue.at<3600000)return finish(lastCatalogue.rows);
    if(!window.fetch || !window.AbortController)return legacy();
    const controller=new AbortController();
    this.catalogue=controller;
    this.deadline=setTimeout(()=>controller.abort(),3500);
    window.fetch('/aerial/catalogue.json',{signal:controller.signal,redirect:'error'}).then(response=>{
     if(!response.ok)throw Error('catalogue');
     return response.json();
    }).then(list=>{
     if(!pending || this.closed)return;
     const seen=new Set(),rows=[];
     for(const row of Array.isArray(list)?list:[]){
      if(!row?.id || !allowed(row.hd) || seen.has(row.id) || seen.has(row.hd) || typeof row.name!=='string' || typeof row.type!=='string')continue;
      seen.add(row.id);seen.add(row.hd);
      rows.push({id:row.id,name:row.name,type:row.type,hd:row.hd,uhd:allowed(row.uhd)?row.uhd:''});
     }
     if(!rows.length)return legacy();
     lastCatalogue={rows,at:Date.now()};finish(rows);
    }).catch(legacy);
   }
   select() {
    if(this.closed)return;
    const current=media(this.object);
    const options=this.items.filter(row=>!failed.has(media(row)) && !this.tried.has(media(row)) && (this.items.length===1 || media(row)!==current));
    this.object=options[Math.floor(Math.random()*options.length)];
    if(!this.object)return;
    this.title.text(this.object.name.replace(/\s\d$/,''));
    this.tagline.text_ready='';
    this.tagline.text(this.object.type);
   }
   play() {
    if(this.closed)return;
    const video=this.video,hd=media(this.object),high=this.uhd && this.object?.uhd && !failed.has(this.object.uhd);
    const url=high?this.object.uhd:hd;
    if(!url || this.attempt>=maxAttempts)return this.exhausted();
    ++this.attempt;
    this.tried.add(url);
    const id=++this.generation;
    this.wait_load=true;
    clearTimeout(this.transition_timeout);
    this.visible=false;
    this.overlay[0].style.opacity='1';
    this.info.removeClass('visible');
    if(!this.preload[0].isConnected)this.html.prepend(this.preload);
    let last=0,checked=false;
    const fail=()=>{
     if(this.closed || id!==this.generation)return;
     ++this.generation;
     clearTimeout(this.deadline);
     video.onerror=video.ontimeupdate=null;
     failed.add(url);
     if(high){this.uhd=false;this.attempt--;return this.play();}
     if(this.attempt>=maxAttempts)return this.exhausted();
     this.select();
     this.play();
    };
    const arm=()=>{clearTimeout(this.deadline);this.deadline=setTimeout(fail,timeout);};
    video.onerror=fail;
    video.ontimeupdate=()=>{
     if(this.closed || id!==this.generation || video.currentTime<=last || video.readyState<2)return;
     if(video.videoWidth && (video.videoWidth<(high?3840:1920) || video.videoHeight<(high?2160:1080)))return fail();
     if(high && !checked && video.currentTime>=5){
      const quality=video.getVideoPlaybackQuality?.();
      checked=true;
      if(quality?.totalVideoFrames>60 && quality.droppedVideoFrames/quality.totalVideoFrames>.15)return fail();
     }
     last=video.currentTime;
     if(this.wait_load){this.preload.remove();this.wait_load=false;}
     if(last>=5){this.attempt=0;this.tried.clear();}
     arm();
    };
    arm();
    try {
     video.src=url;
     video.load();
     const request=video.play();
     if(request && request.catch)request.catch(fail);
    } catch(error) {fail();}
   }
   release() {
    if(this.closed)return;
    this.closed=true;
    this.catalogue?.abort();
    L.Screensaver.listener.remove('stop',this.onStop);
    ++this.generation;
    clearTimeout(this.deadline);
    clearTimeout(this.transition_timeout);
    this.video.onerror=this.video.ontimeupdate=null;
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
   }
   exhausted() {
    this.release();
    this.preload.remove();
    this.info.removeClass('visible');
    const message=document.createElement('div');
    message.className='screensaver__aerial-error';
    message.style.cssText='position:absolute;z-index:10;left:8%;right:8%;top:48%;color:white;text-align:center;line-height:1.5;text-shadow:0 1px 5px #000';
    message.textContent='Не удалось загрузить видео Aerial. Для выхода нажмите любую клавишу или коснитесь экрана.';
    this.html.append(message);
   }
   destroy() {
    this.release();
    super.destroy();
   }
  }
  LampacAerial.lampacAerial='1.1.0';
  LampacAerial.restore=()=>{if(types.aerial===LampacAerial)types.aerial=Native;};
  types.aerial=LampacAerial;
 }
 load();
})(window);
