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
  function media(item) {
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
     if(!this.items.length)return this.exhausted();
     this.video.muted=true;
     this.video.playsInline=true;
     this.video.setAttribute('playsinline','');
     ready();
    };
    this.deadline=setTimeout(()=>finish(null),10000);
    const saved=L.Storage.get('screensaver_aerial_items',[]);
    if(Array.isArray(saved) && saved.some(media))return finish(saved);
    this.net.silent('https://raw.githubusercontent.com/OrangeJedi/Aerial/master/videos.json',rows=>{
     if(this.closed || !pending)return;
     if(Array.isArray(rows) && rows.some(media))L.Storage.set('screensaver_aerial_items',rows.filter(media));
     finish(rows);
    },()=>finish(null));
   }
   select() {
    if(this.closed)return;
    const current=media(this.object);
    const options=this.items.filter(row=>!this.tried.has(media(row)) && (this.items.length===1 || media(row)!==current));
    this.object=options[Math.floor(Math.random()*options.length)];
    if(!this.object)return;
    this.title.text(this.object.name.replace(/\s\d$/,''));
    this.tagline.text_ready='';
    this.tagline.text(this.object.type);
   }
   play() {
    if(this.closed)return;
    const video=this.video,url=media(this.object);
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
    let last=0;
    const fail=()=>{
     if(this.closed || id!==this.generation)return;
     ++this.generation;
     clearTimeout(this.deadline);
     video.onerror=video.ontimeupdate=null;
     if(this.attempt>=maxAttempts)return this.exhausted();
     this.select();
     this.play();
    };
    const arm=()=>{clearTimeout(this.deadline);this.deadline=setTimeout(fail,timeout);};
    video.onerror=fail;
    video.ontimeupdate=()=>{
     if(this.closed || id!==this.generation || video.currentTime<=last || video.readyState<2)return;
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
  LampacAerial.lampacAerial='1.0.0';
  LampacAerial.restore=()=>{if(types.aerial===LampacAerial)types.aerial=Native;};
  types.aerial=LampacAerial;
 }
 load();
})(window);
