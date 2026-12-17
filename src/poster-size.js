// Match the existing large-viewport poster size without tying it to viewport width.
// TV retains whole-slot fitting; touch layouts retain their native responsive size.
export function desktopPosterWidth(style=getComputedStyle(document.body)){
 if(!document.body.classList.contains('pt-desktop'))return 0;
 const scale=parseFloat(style.getPropertyValue('--pt-interface-scale'))||1;
 const cards=Math.max(.8,Math.min(2,parseFloat(style.getPropertyValue('--pt-card-scale'))||1));
 return 199.8*scale*cards;
}

// Preserve distinct native size steps while fitting the entire available row.
export function desktopPosterColumns(available,gap,style=getComputedStyle(document.body)){
 const scale=parseFloat(style.getPropertyValue('--pt-interface-scale'))||1;
 return posterColumns(available,gap,desktopPosterWidth(style),scale);
}

export function posterColumns(available,gap,target,scale){
 const fit=size=>{const count=Math.max(1,Math.round((available+gap)/(size+gap)));return (available-gap*(count-1))/count>size*1.1?count+1:count;};
 const normal=fit(target/scale*1.12),count=fit(target);
 return scale>1.12 && normal>=6?Math.min(count,normal-1):count;
}

// Touch rails and complete poster grids use the same slots at every scale.
export function mobilePosterFit(width,font,scale,cards,columns){
 const inset=Math.ceil(font*.55),gap=font,available=width-inset*2;
 const slots=size=>Math.max(1,Math.min(24,Math.round((width-2*Math.ceil(size*.55)+size)/(10.1*size))));
 let count=slots(font);
 if(scale>1){
  const normal=slots(font/scale/(document.body.classList.contains('size--bigger') && innerWidth>=767?1.14:1));
  if(normal>2)count=Math.min(count,normal-1);
 }
 count=columns || Math.max(1,Math.round(count/cards));
 const poster=Math.floor((available-(count-1)*gap)/count*64)/64;
 return {count,width:poster,gap,inset};
}

export function mobileGridFit(grid,card,profile=getComputedStyle(document.body),columns){
 const width=grid.getBoundingClientRect().width;
 if(!width)return;
 const font=parseFloat(getComputedStyle(card).fontSize)||16;
 const scale=parseFloat(profile.getPropertyValue('--pt-interface-scale'))||1;
 const cards=Math.max(.8,Math.min(2,parseFloat(profile.getPropertyValue('--pt-card-scale'))||1));
 const fit=mobilePosterFit(width,font,scale,cards,columns);
 if(fit.width<=0)return;
 grid.style.setProperty('--pt-mobile-grid-cols',fit.count);
 grid.style.setProperty('--pt-mobile-grid-width',fit.width+'px');
 grid.style.setProperty('--pt-mobile-grid-gap',fit.gap+'px');
 grid.style.setProperty('--pt-mobile-grid-inset',fit.inset+'px');
 return fit;
}
