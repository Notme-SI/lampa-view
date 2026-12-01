import {text as lampaViewText} from './i18n.js';

export default function aniNetComments(L,node,card,owner){
 const api=window.LampaView?.aniNet;
 if(!node || !api || node.querySelector('.minimal-aninet-comments'))return;
 const releases=api.commentReleases(card);
 if(!releases.length)return;
 const panel=document.createElement('section');
 panel.className='minimal-aninet-comments';
 const heading=document.createElement('h3');
 heading.textContent=lampaViewText('Из AniNet');
 const toolbar=document.createElement('div');
 toolbar.className='minimal-aninet-comments__toolbar';
 const entries=document.createElement('div');
 entries.className='minimal-aninet-comments__entries';
 const status=document.createElement('div');
 status.setAttribute('role','status');
 for(const child of [heading,toolbar,entries,status])panel.appendChild(child);

 let selected=releases.find(release=>release.id===Number(card.shikimori_id || card.mal_id)) || releases[0];
 let page=0,job=null;
 const seen=new Set();
 function button(label,action){
  const control=document.createElement('button');
  control.type='button';
  control.className='selector';
  control.textContent=lampaViewText(label);
  window.jQuery(control).on('hover:enter',action);
  control.addEventListener('click',action);
  toolbar.append(control);
  return control;
 }
 const seasons=releases.map(release=>({release,button:button(lampaViewText('Сезон {0}',[release.number]),()=>{
  if(selected===release || !api.enabled())return;
  selected=release;
  reset();
  load();
 })}));
 if(seasons.length===1)seasons[0].button.hidden=true;
 const loadButton=button('Показать комментарии AniNet',()=>load());
 loadButton.classList.add('minimal-aninet-comments__load');

 function reset(){
  if(job)job.abort();
  job=null;
  page=0;
  seen.clear();
  entries.textContent='';
  status.textContent='';
  loadButton.disabled=false;
  loadButton.hidden=false;
  loadButton.textContent=lampaViewText('Показать комментарии AniNet');
  seasons.forEach(option=>option.button.setAttribute('aria-pressed',String(option.release===selected)));
 }
 function comment(row){
  const article=document.createElement('article');
  article.className='minimal-aninet-comments__entry';
  const author=document.createElement('strong');
  author.textContent=row.author || lampaViewText('Пользователь AniNet');
  const text=document.createElement('p');
  text.textContent=row.spoiler?lampaViewText('Комментарий содержит спойлер') : row.text;
  article.appendChild(author);
  article.appendChild(text);
  return article;
 }
 async function load(){
  if(job || loadButton.hidden || !panel.isConnected || !api.enabled() || !window.AbortController)return;
  const activity=L.Activity.active(),id=selected.id,request=new window.AbortController();
  job=request;
  loadButton.disabled=true;
  status.textContent=lampaViewText('Загрузка…');
  const result=await api.comments(card,id,page,request);
  if(job!==request || !panel.isConnected || !api.enabled())return;
  job=null;
  loadButton.disabled=false;
  if(L.Activity.active()?.activity!==activity?.activity){status.textContent='';return;}
  if(!result){status.textContent=lampaViewText('Комментарии AniNet недоступны');return;}
  for(const row of result.rows){
   if(seen.has(row.key))continue;
   seen.add(row.key);
   entries.append(comment(row));
  }
  status.textContent=seen.size?'':lampaViewText('Нет комментариев AniNet');
  page++;
  loadButton.hidden=!result.more;
  loadButton.textContent=lampaViewText('Ещё комментарии AniNet');
 }
 function visibility(event){
  if(event && event.name!==api.key && event.name!=='lampa_view_enabled')return;
  panel.hidden=!api.enabled();
  if(panel.hidden)reset();
 }
 reset();
 visibility();
 node.append(panel);
 L.Storage.listener?.follow('change',visibility);
 owner?.use?.({onDestroy:()=>{
  if(job)job.abort();
  job=null;
  L.Storage.listener?.remove('change',visibility);
 }});
}
