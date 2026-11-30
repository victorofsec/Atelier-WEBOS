export function webAddress(value,base){
 const text=String(value??'').trim();if(!text||text==='about:blank')return '';
 let url;
 if(base)url=new URL(text,base);
 else if(/^https?:\/\//i.test(text))url=new URL(text);
 else if(/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(text))url=new URL('https://'+text);
 else if(/^[a-z][\w+.-]*:/i.test(text))throw Error('Only HTTP and HTTPS addresses are supported.');
 else url=new URL('https://www.google.com/search?q='+encodeURIComponent(text));
 if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw Error('Only HTTP and HTTPS addresses are supported.');
 return url.href;
}
export function popupHandle(tab,{navigate,activate,close,base}){
 const location={assign:value=>navigate(tab,webAddress(value,base)),replace:value=>navigate(tab,webAddress(value,base)),reload:()=>navigate(tab,tab.url),toString:()=>tab.url||'about:blank'};
 Object.defineProperty(location,'href',{get:()=>tab.url||'about:blank',set:value=>location.assign(value)});
 const handle={focus:()=>activate(tab),close:()=>close(tab),get closed(){return tab.closed},get document(){return tab.element.contentDocument},postMessage:(...args)=>tab.element.contentWindow?.postMessage(...args)};
 Object.defineProperty(handle,'location',{get:()=>location,set:value=>location.assign(value)});return handle;
}
