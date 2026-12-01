import {text as t} from './i18n.js';
import {appendCommentDate,keepCommentHeaderFocus,openCommentReader,spoilerPreview} from './comments.js';

function aniNetPublicationDate(value){
 const match=/^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)(?:\.(\d{1,7}))?Z$/.exec(value);
 if(!match)return null;
 const [,day,time,fraction='']=match,date=new Date(`${day}T${time}.${(fraction+'000').slice(0,3)}Z`);
 return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===day?date:null;
}

function reaction(L,count,label,down=false){
 const vote=document.createElement('span'),icon=document.createElement('span'),value=document.createElement('span');
 vote.className='full-review__like'+(down?' minimal-comment-vote-down':'');
 vote.setAttribute('role','img');
 vote.setAttribute('aria-label',label);
 icon.className='full-review__like-icon';
 icon.appendChild(L.Template.js('icon_like'));
 value.className='full-review__like-counter';
 value.textContent=count;
 vote.appendChild(icon);
 vote.appendChild(value);
 return vote;
}

function review(L,row,restore,loadMessage){
 const entry=document.createElement('button');
 entry.className='full-review minimal-aninet-comments__entry selector layer--visible';
 entry.type='button';
 const avatar=document.createElement('span');
 avatar.className='full-review__user-icon minimal-comment-avatar';
 const icon=document.createElement('img');
 icon.alt='';
 icon.loading='lazy';
 icon.referrerPolicy='no-referrer';
 if(row.avatar)icon.addEventListener('error',()=>{icon.src='./img/actor.svg';},{once:true});
 icon.src=row.avatar || './img/actor.svg';
 avatar.appendChild(icon);
 const author=document.createElement('span');
 author.className='full-review__user-email';
 author.textContent=row.author || t('Пользователь AniNet');
 const preview=document.createElement('span');
 preview.className='full-review__text';
 if(row.spoiler)preview.appendChild(spoilerPreview(row.text));
 else preview.textContent=row.text;
 const footer=document.createElement('span'),user=document.createElement('span');
 footer.className='full-review__footer';
 user.className='full-review__user';
 user.appendChild(avatar);
 user.appendChild(author);
 footer.appendChild(user);
 if(row.likes!==null || row.dislikes!==null){
  const votes=document.createElement('span');
  votes.className='minimal-aninet-comments__votes';
  if(row.likes!==null)votes.appendChild(reaction(L,row.likes,t('Нравится: {0}',[row.likes])));
  if(row.dislikes!==null)votes.appendChild(reaction(L,row.dislikes,t('Не нравится: {0}',[row.dislikes]),true));
  footer.appendChild(votes);
 }
 appendCommentDate(footer,aniNetPublicationDate(row.published));
 entry.appendChild(preview);
 entry.appendChild(footer);
 const open=()=>openCommentReader(L,entry,{title:author.textContent+' · AniNet',message:row.text,loadMessage,
  sourceClass:'minimal-aninet-comment-text',onClose:()=>restore(entry)});
 window.jQuery(entry).on('hover:enter',open);
 entry.addEventListener('click',open);
 return entry;
}

export default function aniNetComments(L,link,card){
 const api=window.LampaView?.aniNet,index=link?.rows?.findIndex(row=>Array.isArray(row) && row[0]==='discuss');
 const host=link?.items?.[index];
 const anchor=host?.render(true);
 if(!api || !anchor || !L.Maker?.make || host.minimalAniNetComments || !api.commentReleases(card).length)return;
 host.minimalAniNetComments=true;
 const toggleHost=host.toggle;
 host.toggle=function(){
  if(!anchor.classList.contains('minimal-comments-hide-native'))return toggleHost.apply(this,arguments);
  const previous=link.items.indexOf(L.Controller.enabled()?.controller?.link);
  const current=link.items.indexOf(host);
  link.active=current;
  link.emit(previous>current?'up':'down');
 };
 let state=null;
 const active=()=>L.Activity.active()?.activity?.component===link;
 const kind='minimal_aninet_comments';
 function detach(restoreFocus=true){
  anchor.classList.remove('minimal-comments-hide-native');
  if(!state)return;
  const current=state;
  state=null;
  current.stop();
  const line=current.line,rowIndex=link.items.indexOf(line),selected=link.items[link.active];
  if(rowIndex!==-1){link.items.splice(rowIndex,1);link.rows.splice(rowIndex,1);}
  line.destroy();
  link.active=Math.max(0,link.items.indexOf(selected===line?host:selected));
  if(restoreFocus && active()){
   if(L.Modal.opened() && L.Modal.render().find('.minimal-aninet-comment-text').length)L.Modal.close();
   if(selected===line)host.toggle();
  }
 }
 function attach(){
  if(state || !anchor.isConnected)return;
  const data={title:t('Комментарии AniNet'),results:[]},line=L.Maker.make('Line',data,modules=>modules.only('Items'));
  line.create();
  const node=line.render(true),rail=line.scroll.render(true),body=line.scroll.body(true),heading=node.querySelector('.items-line__head');
  node.classList.add('minimal-aninet-comments','minimal-comments-native');
  let releases=api.commentReleases(card),selected=releases.find(release=>release.id===Number(card.shikimori_id || card.mal_id)) || releases[0];
  let page=0,job=null,more=true,metadata=false,selectorOpen=false;
  const seen=new Set(),status=document.createElement('span'),seasonButton=document.createElement('button');
  status.setAttribute('role','status');
  status.className='minimal-aninet-comments__status';
  seasonButton.type='button';
  seasonButton.className='minimal-comment-header-action minimal-aninet-comments__season selector';
  seasonButton.setAttribute('aria-haspopup','dialog');
  const labelSeason=()=>{seasonButton.textContent=t('Сезон {0}',[selected.number]);};
  labelSeason();
  heading?.appendChild(status);
  heading?.appendChild(seasonButton);
  keepCommentHeaderFocus(L,node,line,seasonButton);
  const alive=()=>state?.line===line && api.enabled() && node.isConnected;
  function applyNative(){
   const hide=alive() && api.hideNative() && seen.size>0;
   const changed=anchor.classList.contains('minimal-comments-hide-native')!==hide;
   anchor.classList.toggle('minimal-comments-hide-native',hide);
   if(changed && hide && L.Controller.own(host))line.toggle();
  }
  function restore(entry){
   if(!alive() || !active())return;
   line.last=entry;
   line.toggle();
   entry.focus?.({preventScroll:true});
  }
  function cancel(){if(job)job.abort();job=null;}
  function insert(element){
   const item={render:js=>js?element:window.jQuery(element),destroy:()=>element.remove(),visible(){}};
   line.emit('append',item,{params:{}});
  }
  function reset(){
   cancel();
   for(const item of line.items.splice(0))item.destroy();
   line.active=0;
   line.last=seasonButton;
   page=0;
   more=true;
   seen.clear();
   status.textContent='';
   applyNative();
   line.scroll.reset();
  }
  function selectSeason(){
   if(!alive() || selectorOpen)return;
   selectorOpen=true;
   L.Select.show({title:t('Сезон'),items:releases.map(release=>({title:t('Сезон {0}',[release.number]),selected:release.id===selected.id,release})),onDraw(node){node.addClass('minimal-aninet-comment-season-menu');},
    onSelect(item){L.Select.hide();selectorOpen=false;if(!alive())return;
     if(item.release.id!==selected.id){selected=item.release;labelSeason();reset();load();}
     restore(seasonButton);
    },onBack(){L.Select.hide();selectorOpen=false;restore(seasonButton);}});
  }
  window.jQuery(seasonButton).on('hover:enter',selectSeason);
  seasonButton.addEventListener('click',selectSeason);
  async function load(){
   if(!alive() || !active() || job || !more || !window.AbortController)return;
   const request=new window.AbortController(),id=selected.id;
   job=request;
   status.textContent=t('Загрузка…');
   const response=await api.comments(card,id,page,request);
   if(job!==request || !alive())return;
   job=null;
   if(!active() || selected.id!==id){status.textContent='';return;}
   if(!response){status.textContent=t('Комментарии AniNet недоступны');more=false;return;}
   for(const row of response.rows){
    if(seen.has(row.key))continue;
    seen.add(row.key);
   const loadMessage=row.spoiler && !row.text?controller=>api.commentText(card,id,row.key,controller):null;
   insert(review(L,row,restore,loadMessage));
   }
   page++;
   more=response.more;
   status.textContent=seen.size?'':t('Нет комментариев AniNet');
   applyNative();
   L.Layer?.visible(rail);
   if(L.Controller.own(line)){
    const focused=line.last;
    L.Controller.collectionSet(node,false,true);
    if(focused && node.contains(focused))L.Controller.collectionFocus(focused,node,true);
   }
  }
  function start(){
   if(!alive() || !active())return;
   if(!metadata){
    metadata=true;
    releases=api.commentReleases(card,()=>{if(alive() && active())releases=api.commentReleases(card);});
   }
   if(!page)load();
  }
  function edge(){
   if(!page || job || !more || !line.scroll.position())return;
   const last=body.lastElementChild,viewport=rail.querySelector('.scroll__content') || rail;
   if(last && last.getBoundingClientRect().right<=viewport.getBoundingClientRect().right+last.offsetWidth/2)load();
  }
  line.use({onVisible:start,onScroll:edge,onActive(){if(page && line.active>=line.items.length-1)load();},onToggle(){link.active=link.items.indexOf(line);link.scroll.update(node);start();},
   onDown:()=>link.emit('down'),onUp:()=>link.emit('up'),onLeft:()=>link.emit('left'),onBack:()=>link.emit('back'),
   onController(controller){const right=controller.right;controller.right=function(){if(page && rail.contains(line.last) && line.active>=line.items.length-1)load();return right.apply(this,arguments);};}
  });
  const rowIndex=link.items.indexOf(host)+1,row=[kind,data];
  link.rows.splice(rowIndex,0,row);
  link.items.splice(rowIndex,0,line);
  if(link.active>=rowIndex)link.active++;
  state={line,applyNative,stop(){cancel();if(selectorOpen && L.Select.opened() && L.Select.render().find('.minimal-aninet-comment-season-menu').length)L.Select.hide();}};
  anchor.after(node);
  L.Layer?.visible(rail);
  if(node.getBoundingClientRect().top<window.innerHeight)start();
 }
 function update(event){
  if(event?.name===api.hideNativeKey){state?.applyNative();return;}
  if(event && event.name!==api.key && event.name!=='lampa_view_enabled')return;
  if(api.enabled())attach();else detach();
 }
 L.Storage.listener?.follow('change',update);
 host.use({onVisible:update,onDestroy(){L.Storage.listener?.remove('change',update);state?.stop();state=null;}});
 update();
}
