let desktopOrigin=null;
window.addEventListener('message',event=>{
 if(event.source===parent&&['https://atelier.run.place','http://127.0.0.1:5173','http://localhost:5173'].includes(event.origin)&&event.data?.atelierDesktop===1&&event.data.type==='connect')desktopOrigin=event.origin;
});
export function downloadName(value,fallback='Download'){
 let name=String(value||fallback).split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g,'').trim();return name.slice(0,200)||fallback;
}
export function attachmentName(header){
 if(!/^attachment(?:;|$)/i.test(header||''))return null;
 const encoded=/filename\*=UTF-8''([^;]+)/i.exec(header);if(encoded)try{return downloadName(decodeURIComponent(encoded[1]))}catch{}
 return downloadName(/filename="([^"]*)"/i.exec(header)?.[1]||/filename=([^;]+)/i.exec(header)?.[1]);
}
export async function saveDownload(blob,name){
 name=downloadName(name);
 if(desktopOrigin&&parent!==window){
  const channel=new MessageChannel();
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{channel.port1.close();reject(Error('Import did not finish. Check Atelier Downloads.'))},30*60*1000);
   channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();event.data?.saved?resolve():reject(Error(event.data?.error||'Import failed'))};
   parent.postMessage({atelierBrowserService:1,type:'download',name,blob},desktopOrigin,[channel.port2]);
  });
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export async function savePageResource(win,client,value,name){
 let url=value;try{url=client.unrewriteUrl(value)}catch{}
 const response=await win.fetch(url);if(!response.ok)throw Error('Download failed (HTTP '+response.status+')');
 const fallback=(()=>{try{return decodeURIComponent(new URL(url,client.url.href).pathname.split('/').pop())}catch{return 'Download'}})();
 await saveDownload(await response.blob(),name||fallback);
}
