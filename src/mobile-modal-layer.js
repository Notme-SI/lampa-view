export default function mobileModalLayer(L){
 const frames=new Map();
 function update(){
  const top=Array.from(frames.values()).reverse().find(node=>node.isConnected && !node.classList.contains('hide'));
  document.body.classList.toggle('pt-modal-covers-dock',!!top?.classList.contains('pt-mobile-dock-layer'));
 }
 L.Modal?.listener?.follow('fullshow',({active,html})=>{
  const node=html?.[0] || html;
  if(!node?.querySelector)return;
  frames.set(active,node);
  if(active.lampaViewCommentTitle){
   node.classList.add('minimal-comment-reader','pt-mobile-dock-layer');
   L.Modal.title(active.lampaViewCommentTitle);
  }else if(document.body.classList.contains('pt-mobile')){
   const title=node.querySelector('.account-modal-split--mobile .account-modal-split__title')?.textContent.trim();
   if(title && title===L.Lang.translate('account_none_title')){
    node.classList.add('pt-mobile-dock-layer');
    L.Modal.title(title);
   }
  }
  update();
 });
 L.Modal?.listener?.follow('close',({active})=>{frames.delete(active);Promise.resolve().then(update);});
}
