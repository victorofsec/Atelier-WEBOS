import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('src/public/sw.js',import.meta.url),'utf8');
function worker(){
 const listeners={},controllers=new Set(),routes=[],timers=new Set();
 const self={location:new URL('https://browser.example/'),clients:{claim:async()=>{}},skipWaiting(){},addEventListener(type,fn){(listeners[type]??=[]).push(fn)}};
 const dispatch=(type,event)=>{for(const listener of listeners[type]||[])listener(event)};
 vm.runInNewContext(source,{self,URL,Response,Set,Promise,
  importScripts(){self.addEventListener('message',event=>{if(event.data?.$controller$init)controllers.add(event.data.$controller$init.prefix)})},
  setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)},
  $scramjetController:{shouldRoute:event=>[...controllers].some(prefix=>new URL(event.request.url).pathname.startsWith(prefix)),route:async event=>{routes.push(event);return new Response('proxied')}}
 });
 const fetch=(path,method='GET')=>{let response;const event={request:new Request('https://browser.example'+path,{method,...(method==='POST'?{body:'keep-original-body'}:{})}),respondWith(value){response=value}};dispatch('fetch',event);return {event,get response(){return response}}};
 return {dispatch,fetch,routes,timers};
}
test('cold worker holds concurrent requests until their own controller reconnects',async()=>{
 const w=worker();const a=w.fetch('/~/sj/one/frame/resource','POST'),b=w.fetch('/~/sj/two/frame/resource');
 assert.ok(a.response);assert.ok(b.response);assert.equal(w.routes.length,0);
 w.dispatch('message',{data:{$controller$init:{prefix:'/~/sj/one/'}}});
 assert.equal(await (await a.response).text(),'proxied');assert.equal(await w.routes[0].request.text(),'keep-original-body');
 assert.equal(w.routes[0],a.event);assert.equal(w.routes.length,1);
 w.dispatch('message',{data:{$controller$init:{prefix:'/~/sj/two/'}}});
 assert.equal((await b.response).status,200);assert.equal(w.routes.length,2);assert.equal(w.timers.size,0);
});
test('orphaned proxy request fails explicitly without static-server fallback',async()=>{
 const w=worker();const request=w.fetch('/~/sj/missing/frame/resource');for(const timer of [...w.timers])timer();
 const response=await request.response;assert.equal(response.status,503);assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(w.routes.length,0);assert.equal(w.timers.size,0);
});
test('static assets remain outside proxy routing',()=>{const w=worker();assert.equal(w.fetch('/app.js').response,undefined)});
