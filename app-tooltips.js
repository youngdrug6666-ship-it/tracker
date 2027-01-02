(function(root){
'use strict';
function place(rect,width,height,viewport){
 const margin=8,gap=6;
 const left=Math.max(margin,Math.min(rect.left+(rect.width-width)/2,viewport.width-width-margin));
 let top=rect.bottom+gap;
 if(top+height>viewport.height-margin)top=rect.top-height-gap;
 return{left,top:Math.max(margin,Math.min(top,viewport.height-height-margin))};
}
function init(){
 const tip=document.createElement('div'),text=document.createElement('span'),lock=document.createElement('button');
 tip.id='appTooltip';text.id='tipBody';text.role='tooltip';tip.hidden=true;
 lock.textContent='Закрепить';lock.type='button';tip.append(text,lock);document.body.appendChild(tip);
 let anchor=null,pinned=false,timer,frame;
 function hide(){
  clearTimeout(timer);
  if(anchor){
   const ids=(anchor.getAttribute('aria-describedby')||'').split(/\s+/).filter(x=>x&&x!==text.id);
   if(ids.length)anchor.setAttribute('aria-describedby',ids.join(' '));else anchor.removeAttribute('aria-describedby');
  }
  pinned=false;tip.hidden=true;anchor=null;
 }
 function position(){
  frame=0;if(!anchor)return;
  if(!anchor.isConnected||!anchor.getClientRects().length)return hide();
  const r=anchor.getBoundingClientRect();
  if(!pinned&&(r.bottom<=0||r.top>=innerHeight))return hide();
  const pos=place(r,tip.offsetWidth,tip.offsetHeight,{width:innerWidth,height:innerHeight});
  tip.style.left=pos.left+'px';tip.style.top=pos.top+'px';
 }
 function schedule(){if(anchor&&!frame)frame=requestAnimationFrame(position);}
 function show(target){
  if(pinned||!target?.dataset.tooltip)return;
  clearTimeout(timer);
  if(target===anchor&&target.dataset.tooltip===text.textContent)return;
  hide();anchor=target;
  const host=target.closest('dialog[open]')||document.body;
  if(tip.parentElement!==host)host.appendChild(tip);
  text.textContent=target.dataset.tooltip;
  lock.textContent='Закрепить';tip.hidden=false;tip.scrollTop=0;
  const ids=(target.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
  target.setAttribute('aria-describedby',[...new Set([...ids,text.id])].join(' '));
  position();
 }
 const delayed=()=>{clearTimeout(timer);if(!pinned)timer=setTimeout(hide,210)};
 tip.onpointerenter=()=>clearTimeout(timer);tip.onpointerleave=delayed;
 lock.onclick=e=>{e.preventDefault();e.stopPropagation();if(pinned)return hide();pinned=true;clearTimeout(timer);lock.textContent='Закрыть ×';position()};
 tip.addEventListener('click',e=>e.stopPropagation());
 document.addEventListener('mouseover',e=>{if(!tip.contains(e.target))show(e.target.closest('[data-tooltip]'))});
 document.addEventListener('mouseout',e=>{if(anchor&&!anchor.contains(e.relatedTarget)&&!tip.contains(e.relatedTarget))delayed()});
 document.addEventListener('focusin',e=>{if(tip.contains(e.target))clearTimeout(timer);else show(e.target.closest('[data-tooltip]'))});
 document.addEventListener('focusout',delayed);
 document.addEventListener('pointerdown',e=>{
   if(tip.contains(e.target))return;
   if(pinned||anchor&&!anchor.contains(e.target))hide();
   if(e.pointerType==='touch')show(e.target.closest('[data-tooltip]'));
 },true);
 document.addEventListener('scroll',e=>{if(e.target!==tip)schedule()},true);
 window.addEventListener('resize',schedule);
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&anchor){
     const closeOnly=pinned||tip.contains(document.activeElement);
     hide();if(closeOnly){e.preventDefault();e.stopImmediatePropagation()}
   }
 },true);
 new MutationObserver(()=>{if(anchor&&!anchor.isConnected)hide()}).observe(document.body,{subtree:true,childList:true});
}
root.AppTooltips={place,init};if(typeof module!=='undefined')module.exports=root.AppTooltips;else init();
})(typeof window==='undefined'?globalThis:window);
