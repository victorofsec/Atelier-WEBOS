import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installYouTubeCompatibility} from './src/compatibility.js';
import {observeTransport} from './src/diagnostics.js';
test('YouTube skips only transition animation and returns the original transition',()=>{
 let handler,called=0,skipped=0,returned;
 installYouTubeCompatibility({url:new URL('https://www.youtube.com/watch?v=test'),Proxy(name,h){assert.equal(name,'Document.prototype.startViewTransition');handler=h}},{Document:{prototype:{startViewTransition(){}}}});
 const transition={ready:Promise.resolve(),finished:Promise.resolve(),skipTransition(){skipped++}};
 handler.apply({call(){called++;return transition},return(value){returned=value}});
 assert.equal(called,1);assert.equal(skipped,1);assert.equal(returned,transition);
});
test('unrelated sites and browsers without View Transitions are unchanged',()=>{
 const Proxy=()=>assert.fail('must not install a proxy');
 installYouTubeCompatibility({url:new URL('https://youtube.com.example.org/'),Proxy},{Document:{prototype:{startViewTransition(){}}}});
 installYouTubeCompatibility({url:new URL('https://www.youtube.com/'),Proxy},{Document:{prototype:{}}});
});
test('diagnostics keep request semantics without retaining secrets or response bodies',async()=>{
 let resolveRequest,clock=0;
 const response={status:200,body:'private mail'};
 const transport={request(remote,method,body,headers){assert.equal(this,transport);assert.equal(body,'private mail');return new Promise(resolve=>{resolveRequest=resolve})}};
 const report=observeTransport(transport,()=>clock);
 const request=transport.request(new URL('https://mail.google.com/private?token=secret'),'POST','private mail',[['Cookie','secret']]);
 clock=12000;assert.match(report(),/pending=1, oldest=12s/);assert.doesNotMatch(report(),/private|token|secret/);
 resolveRequest(response);assert.equal(await request,response);assert.match(report(),/pending=0/);assert.match(report(),/200:1/);
});
test('network errors are counted without logging their potentially sensitive message',async()=>{
 const error=new Error('secret URL and auth token');const transport={async request(){throw error}};const report=observeTransport(transport);
 await assert.rejects(transport.request(new URL('https://private-account.example/')),value=>value===error);
 assert.match(report(),/Other hosts/);assert.match(report(),/network failures=1/);assert.doesNotMatch(report(),/secret|private-account/);
});
