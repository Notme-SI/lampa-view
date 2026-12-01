import {locale,text as lampaViewText} from './i18n.js';
const installed=new WeakSet();
const localDay=date=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());

export function appendCommentDate(footer,date){
 if(!footer || !date || !Number.isFinite(date.getTime()))return;
 const node=document.createElement('time');
 const iso=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(number=>String(number).padStart(2,'0')).join('-');
 node.className='minimal-comment-date';
 node.dateTime=iso;
 const age=(localDay(new Date())-localDay(date))/86400000;
 const relative=['Сегодня','Вчера','Позавчера'][age];
 node.textContent=relative?lampaViewText(relative):new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',year:'numeric'}).format(date);
 footer.appendChild(node);
}

export function commentSpoiler(text,marked=false){
 const raw=typeof text==='string'?text.trim():'';
 const explicit=marked || /\[spoiler(?:=[^\]\r\n]*)?\]/i.test(raw);
 const message=explicit?raw.replace(/\[\/?spoiler(?:=[^\]\r\n]*)?\]/gi,'').trim():raw;
 return {spoiler:explicit,message:explicit && /^(?:комментарий содержит спойлер|спойлер|spoiler)[.!…]*$/i.test(message)?'':message};
}

export function spoilerBadge(){
 const badge=document.createElement('span');
 badge.className='minimal-comment-spoiler';
 badge.textContent=lampaViewText('Спойлер');
 return badge;
}

export function openCommentReader(L,card,{title,message,spoiler,sourceClass='',buttons,onClose}){
 if(!card.isConnected || L.Modal.opened())return;
 const $=window.jQuery,activity=L.Activity.active(),component=activity?.activity?.component;
 const row=card.closest('.items-line'),line=row && component?.items?.find(item=>item.render?.(true)===row);
 const scrolls=[component?.scroll,line?.scroll].filter(scroll=>scroll?.position && scroll?.shift).map(scroll=>[scroll,scroll.position()]);
 const text=document.createElement('div');
 text.className=['minimal-comment-text',sourceClass].filter(Boolean).join(' ');
 let reveal;
 if(spoiler){
  text.appendChild(spoilerBadge());
  if(message){
   reveal=document.createElement('button');reveal.type='button';reveal.className='minimal-comment-reveal selector';
   reveal.textContent=lampaViewText('Показать спойлер');
   const show=()=>{
    if(!reveal.isConnected)return;
    text.textContent=message;
    L.Modal.toggle?.();
    text.tabIndex=-1;text.focus({preventScroll:true});
   };
   reveal.addEventListener('click',show);
   reveal.addEventListener('hover:enter',show);
   text.appendChild(reveal);
  }else{
   const empty=document.createElement('p');empty.textContent=lampaViewText('Текст спойлера недоступен.');text.appendChild(empty);
  }
 }else text.textContent=message;
 function close(action){
  if(!text.isConnected)return;
  L.Modal.close();
  onClose?.(action);
  if(L.Activity.active()!==activity || !card.isConnected)return;
  L.Controller.collectionFocus(card,row || card.closest('.mapping--list') || card.parentElement);
  card.focus?.({preventScroll:true});
  for(const [scroll,position] of scrolls){
   const delta=scroll.position()-position;
   if(!Number.isFinite(delta))continue;
   if(delta)scroll.shift(delta);
   if(scroll.minimalBrowserScroll){
    const node=scroll.render(true);node.scrollTop=Math.max(0,-position);scroll.minimalBrowserScroll.savePosition?.(node.scrollTop);
   }
  }
 }
 const options={title:'',lampaViewCommentTitle:title,size:'large',html:$(text),onBack:()=>close(),...(reveal?{select:reveal}:{}),
  ...(buttons?.length?{buttons:buttons.map(({name,action})=>({name,onSelect:()=>close(action)})),buttons_position:'outside'}:{})};
 L.Modal.open(options);
}

export function keepCommentHeaderFocus(L,node,line,control){
 control.addEventListener('hover:focus',()=>{line.last=control;});
 line.use({onController(controller){
  controller.toggle=()=>{
   L.Controller.collectionSet(node,false,true);
   L.Controller.collectionFocus(line.last?.offsetParent?line.last:control,node,true);
   line.emit('toggle');
  };
  const up=controller.up,down=controller.down;
  controller.up=()=>{
   if(line.last===control)return up();
   L.Controller.collectionFocus(control,node);
  };
  controller.down=()=>{
   const first=line.last===control && Array.from(node.querySelectorAll('.mapping--line>.selector')).find(item=>item.offsetParent);
   if(first)L.Controller.collectionFocus(first,node);
   else down();
  };
 }});
}

function prepareReview(item){
 const card=item?.render?.(true),preview=card?.querySelector('.full-review__text');
 if(!preview)return;
 if(!card.hasAttribute('tabindex'))card.tabIndex=-1;
 const data=item.data || {},secret=commentSpoiler(data.comment,data.containsSpoilers===true || data.spoiler===true);
 if(secret.spoiler){
  card.dataset.minimalCommentSpoiler='1';
  card.removeAttribute('aria-label');card.removeAttribute('title');
  preview.replaceChildren(spoilerBadge());
 }
 const value=item?.data?.published;
 if(!Number.isSafeInteger(value) || value<1e12)return;
 const footer=card.querySelector('.full-review__footer');
 appendCommentDate(footer,new Date(value));
}

function installReader(L){
 if(installed.has(L) || !L.Select?.show || !L.Modal?.open)return;
 installed.add(L);
 let opener;
 document.addEventListener('hover:enter',event=>{
  const card=event.target.closest?.('.full-review');
  if(!card || !document.body.classList.contains('lampa_view'))return;
  const activity=L.Activity.active();
  if(!card.closest('.minimal-comments-native') && activity?.component!=='discuss')return;
  opener=card;
  Promise.resolve().then(()=>{if(opener===card)opener=null;});
 },true);
 const show=L.Select.show;
 L.Select.show=function(options){
  const card=opener;
  if(!card || !options?.onFullDraw || L.Modal.opened())return show.apply(this,arguments);
  opener=null;
  const buffer=document.createElement('div');
  options.onFullDraw({body:()=>buffer});
  const text=buffer.textContent || (card.classList.contains('full-review--full-text') && !card.dataset.minimalCommentSpoiler && card.querySelector('.full-review__text')?.textContent);
  const {message,spoiler}=commentSpoiler(text,!!card.dataset.minimalCommentSpoiler);
  if(!message && !spoiler)return show.apply(this,arguments);
  const buttons=(options.items || []).filter(item=>item.like===1 || item.like===-1).map(item=>({
   name:L.Lang.translate(item.like===1?'title_like':'reactions_shit'),
   action:item
  }));
  openCommentReader(L,card,{title:options.title,message,spoiler,buttons,onClose:action=>action?options.onSelect(action):options.onBack?.()});
 };
}

export default function comments(L,node,line){
 if(!node || node.dataset.minimalComments)return;
 installReader(L);
 node.dataset.minimalComments='1';node.classList.add('minimal-comments-native');
 line.items?.forEach(prepareReview);
 line.use({onPush:prepareReview});
 const add=node.querySelector('.full-review-add'),heading=node.querySelector('.items-line__head');
 if(!add || !heading)return;
 add.classList.add('minimal-comment-write','minimal-comment-header-action');
 add.setAttribute('role','button');
 add.tabIndex=0;
 add.textContent=lampaViewText('Написать');
 add.setAttribute('aria-label',lampaViewText('Написать комментарий'));
 add.addEventListener('keydown',event=>{
  if(event.key!=='Enter' && event.key!==' ')return;
  event.preventDefault();
  event.stopPropagation();
  if(!event.repeat)L.Utils.trigger(add,'hover:enter');
 });
 heading.appendChild(add);
 keepCommentHeaderFocus(L,node,line,add);
}
