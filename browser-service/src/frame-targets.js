// Existing browsing contexts belong to the page, not to Atelier's tab bar.
// Search only inside this tab; never walk into the desktop or browser shell.
export function isExistingPageTarget(target, root){
 if(!target)return false;
 const name=String(target);
 if(['_self','_parent','_top','_unfencedTop'].includes(name.toLowerCase()))return true;
 if(name.toLowerCase()==='_blank')return false;
 const queue=[root],seen=new Set();
 while(queue.length&&seen.size<256){
  const win=queue.shift();if(!win||seen.has(win))continue;seen.add(win);
  try{if(win.name===name)return true}catch{}
  try{
   for(const frame of win.document.querySelectorAll('iframe,frame')){
    if(frame.getAttribute('name')===name)return true;
    if(frame.contentWindow)queue.push(frame.contentWindow);
   }
  }catch{/* Cross-origin children remain owned by the page. */}
 }
 return false;
}
