// Proxied sites stay on a separate origin from the desktop and cloud account.
const TABBED_BROWSER_ORIGIN=['localhost','127.0.0.1'].includes(location.hostname)?'http://127.0.0.1:6769':'https://atelier-browser.onrender.com';
const legacyBrowserRenderer=renderers.browser,legacyBrowserNavigate=navigate;
function renderTabbedBrowser(w){
 const s=w.state,address=s.history?.[s.index??0]||'';
 if(address.startsWith('atelier://file/')){w.cleanup?.();s.tabbedBrowser=false;return legacyBrowserRenderer(w)}
 const hash=/^https?:\/\//i.test(address)?'#'+new URLSearchParams({url:address,...(s.standaloneApp?{mode:'app'}:{})}):'';
 if(s.tabbedBrowser&&s.tabbedFrame?.isConnected){if(address!==s.tabbedAddress){s.tabbedAddress=address;s.tabbedFrame.src=TABBED_BROWSER_ORIGIN+'/'+hash}return}
 w.cleanup?.();s.tabbedBrowser=true;s.tabbedAddress=address;
 w.body.innerHTML='<div class="tabbed-browser" style="position:relative;width:100%;height:100%;overflow:hidden"><div class="browser-startup" role="status" style="position:absolute;inset:0;z-index:2;display:grid;align-content:center;justify-items:center;gap:16px;background:var(--bg,#25262b);padding:24px;text-align:center"><h3>Starting browser…</h3><p>Connecting to the browser service. Its first start can take about a minute.</p><button class="button" data-browser-retry>Retry</button></div></div>';
 const slot=q(w,'.tabbed-browser'),overlay=q(w,'.browser-startup'),frame=document.createElement('iframe');s.tabbedFrame=frame;
 frame.title='Atelier Browser';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-downloads');frame.style.cssText='display:block;width:100%;height:100%;border:0';
 let timer;
 let incoming=0;
 const ready=async e=>{
  if(e.origin!==TABBED_BROWSER_ORIGIN||e.source!==frame.contentWindow||e.data?.atelierBrowserService!==1)return;
  if(e.data.type==='ready'){clearTimeout(timer);overlay.hidden=true;overlay.style.display='none';frame.contentWindow.postMessage({atelierDesktop:1,type:'connect'},TABBED_BROWSER_ORIGIN);return}
  if(e.data.type!=='download'||!e.ports?.[0])return;
  const port=e.ports[0];
  if(!(e.data.blob instanceof Blob)||typeof e.data.name!=='string'||e.data.blob.size>64*1024*1024*1024||incoming>=3){port.postMessage({saved:false,error:'Download is invalid or too many imports are in progress.'});port.close();return}
  incoming++;
  try{const file=new File([e.data.blob],e.data.name.slice(0,200),{type:e.data.blob.type});const result=await readImports([file],'downloads');port.postMessage({saved:result.imported===1,error:result.failures[0]});if(result.imported)toast('Saved '+file.name+' to Downloads')}
  catch{port.postMessage({saved:false,error:'Could not import the downloaded file.'})}
  finally{incoming--;port.close()}
 };

 window.addEventListener('message',ready);
 const start=()=>{clearTimeout(timer);overlay.hidden=false;overlay.style.display='grid';overlay.querySelector('h3').textContent='Starting browser…';frame.src=TABBED_BROWSER_ORIGIN+'/'+hash;timer=setTimeout(()=>{overlay.querySelector('h3').textContent='Browser is taking longer to start';overlay.querySelector('p').textContent='The browser service may be waking up. Retry in a moment.'},90000)};
 q(w,'[data-browser-retry]').onclick=start;slot.append(frame);start();
 w.cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',ready);frame.remove();s.tabbedFrame=null;s.tabbedBrowser=false};
}
renderers.browser=renderTabbedBrowser;
navigate=function(w,value){if(!w.state.tabbedBrowser)return legacyBrowserNavigate(w,value);if(String(value).startsWith('atelier://file/')){w.state.history=[value];w.state.index=0;return renderTabbedBrowser(w)}let url;try{url=new URL(value);if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw Error()}catch{return toast('Enter a valid HTTP or HTTPS address.')}
 w.state.history=[url.href];w.state.index=0;renderTabbedBrowser(w);
};
