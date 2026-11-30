// Atelier routing recovery v1; Scramjet 2.1.0 / controller 0.1.0.
importScripts('/controller/controller.sw.js');
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// The upstream worker rebuilds its in-memory controller table asynchronously
// after suspension. Claim proxy fetches synchronously, then await registration.
// Never forward encoded proxy paths (including POST bodies) to our static host.
const pendingRoutes=new Set();
self.addEventListener('message',event=>{
 if(!event.data?.$controller$init)return;
 for(const check of [...pendingRoutes])check();
});
function waitForController(event){
 if($scramjetController.shouldRoute(event))return Promise.resolve(true);
 return new Promise(resolve=>{
  const finish=value=>{clearTimeout(timer);pendingRoutes.delete(check);resolve(value)};
  const check=()=>{if($scramjetController.shouldRoute(event))finish(true)};
  const timer=setTimeout(()=>finish(false),8000);
  pendingRoutes.add(check);check();
 });
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 const proxyPath=url.origin===self.location.origin&&url.pathname.startsWith('/~/sj/');
 if(!proxyPath&&!$scramjetController.shouldRoute(event))return;
 event.respondWith((async()=>{
  if(await waitForController(event))return $scramjetController.route(event);
  return new Response('Browser connection was interrupted. Reload this tab to retry.',{
   status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Retry-After':'1'}
  });
 })());
});
