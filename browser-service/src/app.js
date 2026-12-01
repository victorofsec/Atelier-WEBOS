import {createGmailTrace,gmailDebugConfig} from './gmail-trace.js';
import {isExistingPageTarget} from './frame-targets.js';
import {installYouTubeCompatibility} from './compatibility.js';
import {observeTransport} from './diagnostics.js';
import Libcurl from '@mercuryworkshop/libcurl-transport';
import {webAddress,popupHandle} from './tabs.js';
const {Controller,ManagedPlugin}=$scramjetController;
const $=selector=>document.querySelector(selector),tabs=[];
let controller,active,epoxyReady,transportName='libcurl',transports=new Map(),readDiagnostics=()=>'Browser is starting.';
const status=text=>$('#status').textContent=text;
function sync(){for(const tab of tabs){tab.panel.hidden=tab!==active;tab.button.setAttribute('aria-selected',String(tab===active));tab.button.tabIndex=tab===active?0:-1}$('#address').value=active?.url||'';$('#back').disabled=!active||active.index<1;$('#forward').disabled=!active||active.index>=active.history.length-1}
function activate(tab){active=tab;sync()}
function remember(tab,url){if(!url)return;tab.url=url;if(tab.history[tab.index]!==url){tab.history=tab.history.slice(0,tab.index+1);tab.history.push(url);tab.index=tab.history.length-1}if(tab===active&&document.activeElement!==$('#address'))sync()}
function navigate(tab,value){try{
 const url=webAddress(value);if(!url){tab.home.hidden=false;return}remember(tab,url);tab.home.hidden=true;
 tab.button.dataset.loading='true';tab.frame.go(url);status('Loading...');
}catch(error){status(error.message)}}
function closeTab(tab){if(tab.closed)return;tab.closed=true;tab.observer?.disconnect();clearTimeout(tab.timer);tab.panel.remove();tab.button.remove();controller.frames=controller.frames.filter(frame=>frame!==tab.frame);const index=tabs.indexOf(tab);tabs.splice(index,1);if(active===tab){if(tabs.length)activate(tabs[Math.min(index,tabs.length-1)]);else newTab()}}
function shortcuts(event){if(!(event.ctrlKey||event.metaKey)||event.altKey)return;const key=event.key.toLowerCase();if(!['t','w','l','tab'].includes(key))return;event.preventDefault();event.stopPropagation();if(key==='t')newTab();if(key==='w'&&active)closeTab(active);if(key==='l'){$('#address').focus();$('#address').select()}if(key==='tab'&&tabs.length)activate(tabs[(tabs.indexOf(active)+(event.shiftKey?-1:1)+tabs.length)%tabs.length])}
class InternalTabs extends ManagedPlugin{
 constructor(tab){super('atelier-internal-tabs',[]);this.tab=tab}
 install(frame){super.install(frame);const tab=this.tab;
  this.tap(frame.hooks.error.request,context=>{if(tab.url.startsWith('https://mail.google.com/'))tab.gmailTrace.engineError(context.error)});
  this.tap(frame.hooks.init.post,context=>{
   const {client,window:win}=context;
   installYouTubeCompatibility(client,win);
   tab.gmailTrace.install(client,win);
   win.addEventListener('error',event=>readDiagnostics.runtime?.(client.url,event.error?.name));
   win.addEventListener('unhandledrejection',event=>readDiagnostics.runtime?.(client.url,event.reason?.name));
   const open=(value,target='_blank')=>{
    let url;try{url=webAddress(value,client.url.href)}catch(error){status(error.message);return null}
    if(['_self','_parent','_top'].includes(target)){navigate(tab,url);return popupHandle(tab,{navigate,activate,close:closeTab,base:client.url.href})}
    let next=target&&target!=='_blank'?tabs.find(t=>t.name===target):null;
    if(!next)next=newTab('',target==='_blank'?'':target);if(!next)return null;if(url)navigate(next,url);activate(next);
    return popupHandle(next,{navigate,activate,close:closeTab,base:client.url.href});
   };
   client.Proxy('window.open',{apply:ctx=>{
    if(isExistingPageTarget(ctx.args[1],tab.element.contentWindow))return ctx.return(ctx.call());
    return ctx.return(open(ctx.args[0],ctx.args[1]));
   }});
   const link=event=>{const a=event.target.closest?.('a[href]');if(!a||event.defaultPrevented)return;const target=a.getAttribute('target');if(event.type==='auxclick'&&event.button!==1)return;if(event.type==='click'&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&(!target||isExistingPageTarget(target,tab.element.contentWindow)))return;event.preventDefault();open(a.getAttribute('href'),target&&target!=='_self'?target:'_blank')};
   win.document.addEventListener('click',link);win.document.addEventListener('auxclick',link);win.document.addEventListener('submit',event=>{const submitter=event.submitter;const target=submitter?.getAttribute('formtarget')??event.target.target;if(target&&!isExistingPageTarget(target,tab.element.contentWindow)){if(submitter?.hasAttribute('formtarget'))submitter.setAttribute('formtarget','_self');else event.target.target='_self'}},true);win.addEventListener('keydown',shortcuts,true);
   win.document.addEventListener('contextmenu',event=>{
    const anchor=event.target.closest?.('a[href]');if(!anchor)return;event.preventDefault();
    win.document.querySelector('[data-atelier-link-menu]')?.remove();
    const menu=win.document.createElement('button');menu.dataset.atelierLinkMenu='';menu.textContent='Open link in new tab';
    menu.style.cssText='position:fixed;z-index:2147483647;padding:12px 16px;border:1px solid #8885;border-radius:10px;background:#292b30;color:white;box-shadow:0 8px 24px #0005;font:13px system-ui;cursor:pointer';
    menu.style.left=Math.max(0,Math.min(event.clientX,win.innerWidth-190))+'px';menu.style.top=Math.max(0,Math.min(event.clientY,win.innerHeight-48))+'px';
    menu.onclick=()=>{open(anchor.getAttribute('href'));menu.remove()};win.document.documentElement.append(menu);
    const dismiss=event=>{if(event.target!==menu){menu.remove();win.document.removeEventListener('pointerdown',dismiss,true)}};
    win.document.addEventListener('pointerdown',dismiss,true);menu.addEventListener('click',()=>win.document.removeEventListener('pointerdown',dismiss,true),{once:true});
   });
   if(!context.isTopLevel)return;
   remember(tab,client.url.href);this.tap(client.hooks.lifecycle.navigate,(_ctx,props)=>{try{const url=webAddress(props.url,client.url.href);remember(tab,url)}catch{}});
   const title=()=>{if(tab.closed)return;tab.label.textContent=win.document.title||new URL(tab.url).hostname;tab.button.title=tab.label.textContent};
   tab.observer?.disconnect();tab.observer=new MutationObserver(title);tab.observer.observe(win.document.head||win.document.documentElement,{childList:true,subtree:true,characterData:true});title();
  });
 }
}
function newTab(url='',name=''){
 if(!controller){status('Browser is still starting.');return null}if(tabs.length>=24){status('Close a tab before opening another (24 maximum).');return null}
 const tab={name,url:'',history:[],index:-1,closed:false,gmailTrace:createGmailTrace()};tab.panel=document.createElement('section');tab.panel.className='page';tab.panel.setAttribute('role','tabpanel');tab.element=document.createElement('iframe');tab.element.title='Website';tab.element.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-downloads');tab.home=document.createElement('div');tab.home.className='welcome';tab.home.innerHTML='<h1>Atelier Browser</h1><p>Search or enter an address above.</p><div><button data-url="https://github.com/">GitHub</button><button data-url="https://www.ecoledirecte.com/">ÉcoleDirecte</button></div>';tab.home.querySelectorAll('[data-url]').forEach(button=>button.onclick=()=>navigate(tab,button.dataset.url));tab.panel.append(tab.element,tab.home);$('#pages').append(tab.panel);
 tab.button=document.createElement('div');tab.button.className='tab';tab.button.setAttribute('role','tab');tab.label=document.createElement('span');tab.label.className='tab-label';tab.label.textContent='New tab';const close=document.createElement('button');close.className='close-tab';close.textContent='×';close.setAttribute('aria-label','Close tab');close.onclick=event=>{event.stopPropagation();closeTab(tab)};tab.button.append(tab.label,close);tab.button.onclick=()=>activate(tab);tab.button.onkeydown=event=>{if(event.key==='Enter'||event.key===' ')activate(tab)};$('#tabs').append(tab.button);
 tab.frame=controller.createFrame(tab.element,{plugins:[new InternalTabs(tab)]});tab.element.onload=()=>{tab.button.dataset.loading='false';if(tab===active)status(/accounts\.google\.com\/.*signin\/rejected/i.test(tab.url)?'Google has rejected sign-in in this embedded browser. Retrying here may not help.':'Ready')};tabs.push(tab);activate(tab);if(url)navigate(tab,url);else $('#address').focus();return tab;
}
$('#new-tab').onclick=()=>newTab();$('#navigation').onsubmit=event=>{event.preventDefault();if(active)navigate(active,$('#address').value)};$('#reload').onclick=()=>{active?.frame?.reload()};for(const [id,delta]of [['back',-1],['forward',1]])$('#'+id).onclick=()=>{if(!active)return;const i=active.index+delta;if(i<0||i>=active.history.length)return;active.index=i;navigate(active,active.history[i])};document.addEventListener('keydown',shortcuts,true);
try{
 await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;
 if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Browser startup timed out. Reload to retry.')),12000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve()},{once:true})});
 const transport=new Libcurl({wisp:location.origin.replace(/^http/,'ws')+'/wisp/'});
 readDiagnostics=observeTransport(transport);
 transports.set('libcurl',{transport,report:readDiagnostics});
 controller=new Controller({serviceworker:navigator.serviceWorker.controller,transport,scramjetConfig:gmailDebugConfig});
 await Promise.race([controller.wait(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Browser startup timed out. Reload to retry.')),15000))]);status('Ready');newTab(new URLSearchParams(location.hash.slice(1)).get('url')||'');parent.postMessage({atelierBrowserService:1,type:'ready'},'*');
}catch(error){status(error.message)}

window.addEventListener('hashchange',()=>{const address=new URLSearchParams(location.hash.slice(1)).get('url');if(address&&controller)newTab(address)});

$('#diagnostics').onclick=()=>{$('#diagnostic-text').textContent='Connection: '+transportName+'\n'+readDiagnostics()+'\n\n'+(active?.gmailTrace.report()||'');$('#diagnostic-panel').showModal()};
$('#diagnostic-close').onclick=()=>$('#diagnostic-panel').close();
$('#diagnostic-refresh').onclick=()=>$('#diagnostic-text').textContent='Connection: '+transportName+'\n'+readDiagnostics()+'\n\n'+(active?.gmailTrace.report()||'');

$('#alternate-connection').onclick=async()=>{
 const button=$('#alternate-connection');if(!controller||button.disabled)return;
 button.disabled=true;const name=transportName==='libcurl'?'epoxy':'libcurl';button.textContent='Connecting...';
 try{
  let entry=transports.get(name);
  if(!entry){
   epoxyReady??=(async()=>{
    const {default:Epoxy}=await import('@mercuryworkshop/epoxy-transport');
    const transport=new Epoxy({wisp:location.origin.replace(/^http/,'ws')+'/wisp/',wisp_v2:false,udp_extension_required:false});
    await transport.init();const value={transport,report:observeTransport(transport)};transports.set('epoxy',value);return value;
   })();
   let timer;
   try{entry=await Promise.race([epoxyReady,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Connection startup timed out')),20000)})])}
   finally{clearTimeout(timer)}
  }
  controller.setTransport(entry.transport);transportName=name;readDiagnostics=entry.report;
  $('#diagnostic-panel').close();active?.frame?.reload();status('Connection switched to '+name+'. Reloading current tab...');
 }catch{status('Alternate connection failed to start. Your current connection is unchanged.')}
 finally{button.disabled=false;button.textContent=transportName==='libcurl'?'Try alternate connection (reload tab)':'Restore standard connection (reload tab)'}
};
