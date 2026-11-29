// Distance-based magnification inspired by puruvj/macos-web's Dock.
// Measurements are batched before writes; only transforms change during motion.
let dockMotionController;
function installDockMotion(){
 if(dockMotionController){dockMotionController.refresh();return}
 const dock=$('#dock');let items=[],pointer=null,frame=0,last=0,dirty=true,width=1,height=1;
 const measure=()=>{const prior=new Map(items.map(i=>[i.el,i]));width=dock.offsetWidth||1;height=dock.offsetHeight||1;items=[...dock.querySelectorAll('[data-dock]')].map(el=>({el,art:el.querySelector('.dock-art'),center:el.offsetLeft+el.offsetWidth/2,size:el.offsetWidth,artHeight:el.querySelector('.dock-art')?.offsetHeight||0,scale:prior.get(el)?.scale||1})).filter(i=>i.art);dirty=false};
 const wake=()=>{if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}};
 const tick=now=>{frame=0;if(document.hidden)return;if(dirty)measure();const dt=Math.min(Math.max((now-last)/1000,.001),.034);last=now;
  const base=dock.getBoundingClientRect().left,reduced=!motionDuration(100),enabled=!reduced&&prefs.dockMagnification!==false&&!dockDrag;let moving=false,expansion=0,rise=0;
  for(const item of items){const distance=pointer===null?1:Math.min(1,Math.abs(pointer-base-item.center)/Math.max(1,item.size*2.6));const target=enabled?1+.52*(1+Math.cos(Math.PI*distance))/2:1;item.scale=reduced?1:item.scale+(target-item.scale)*(1-Math.exp(-32*dt));if(Math.abs(target-item.scale)<.002)item.scale=target;else moving=true;item.extra=(item.scale-1)*item.size;expansion+=item.extra;rise=Math.max(rise,item.extra*.3)}
  dock.style.setProperty('--dock-surface-x',(1+expansion/width).toFixed(4));dock.style.setProperty('--dock-surface-y',(1+rise/height).toFixed(4));let shift=-expansion/2;
  for(const item of items){item.el.style.transform='translate3d('+(shift+item.extra/2).toFixed(2)+'px,0,0)';item.art.style.transform='translate3d(0,'+(-(item.scale-1)*16).toFixed(2)+'px,0) scale('+item.scale.toFixed(4)+')';item.el.style.setProperty('--label-bottom',(item.artHeight*item.scale+(item.scale-1)*16+24).toFixed(2)+'px');shift+=item.extra}
  dock.classList.toggle('dock-animating',moving);if(moving)frame=requestAnimationFrame(tick);
 };
 const reset=()=>{pointer=null;wake()};
 dock.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'){pointer=e.clientX;wake()}},{passive:true});dock.addEventListener('pointerleave',reset);
 dock.addEventListener('focusin',e=>{const item=e.target.closest('[data-dock]');if(item){pointer=dock.getBoundingClientRect().left+item.offsetLeft+item.offsetWidth/2;wake()}});dock.addEventListener('focusout',reset);
 dock.addEventListener('click',e=>{const button=e.target.closest('[data-dock]');if(!button||!motionDuration(100)||button.classList.contains('dock-launching'))return;button.classList.add('dock-launching');setTimeout(()=>button.classList.remove('dock-launching'),520)});
 window.addEventListener('blur',reset);window.addEventListener('resize',()=>{dirty=true;wake()});dock.addEventListener('dragstart',reset);dock.addEventListener('dragend',reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;pointer=null}else{dirty=true;wake()}});
 const refresh=()=>{dirty=true;wake()};const prior=renderDock;renderDock=function(){prior();refresh()};dockMotionController={refresh};refresh();
}
function bootStage(label,value){const overlay=$('#boot-screen');if(!overlay)return;overlay.querySelector('[data-boot-label]').textContent=label;overlay.querySelector('progress').value=value}
const bootDesktop=boot;
boot=async function(){
 const overlay=$('#boot-screen');document.body.classList.add('booting');bootStage('Preparing your desktop…',0);
 try{await bootDesktop();installDockMotion();bootStage('Ready',4);document.body.classList.remove('booting');if(overlay){await overlay.animate([{opacity:1},{opacity:0}],{duration:motionDuration(220),easing:'ease-out'}).finished;overlay.remove()}showWelcome()}
 catch(error){bootStage('Unable to finish starting. Reload to try again.',0);const retry=overlay?.querySelector('[data-boot-retry]');if(retry){retry.hidden=false;retry.onclick=()=>location.reload()}console.error('Desktop startup failed',error)}
};
