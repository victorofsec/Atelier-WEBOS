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

test('stream diagnostics preserve bytes and track completion without buffering ahead',async()=>{
 let pulls=0;
 const source=new ReadableStream({pull(controller){pulls++;controller.enqueue(new Uint8Array([10,20]));controller.close()}},{highWaterMark:0});
 const transport={async request(){return {status:200,body:source}}};const report=observeTransport(transport);
 const response=await transport.request(new URL('https://mail.google.com/'));
 assert.equal(pulls,0);assert.match(report(),/bodies active=1/);
 assert.deepEqual([...new Uint8Array(await new Response(response.body).arrayBuffer())],[10,20]);
 assert.match(report(),/bodies active=0/);assert.match(report(),/complete=1/);
});
test('stream failure after HTTP 200 remains visible',async()=>{
 const source=new ReadableStream({pull(){throw new Error('private data')}},{highWaterMark:0});
 const transport={async request(){return {status:200,body:source}}};const report=observeTransport(transport);
 const response=await transport.request(new URL('https://mail.google.com/'));
 await assert.rejects(new Response(response.body).arrayBuffer());assert.match(report(),/failed=1/);assert.doesNotMatch(report(),/private data/);
});
test('cancellation is forwarded and is not reported as network failure',async()=>{
 let reason;
 const source=new ReadableStream({cancel(value){reason=value}},{highWaterMark:0});
 const transport={async request(){return {status:200,body:source}}};const report=observeTransport(transport);
 const response=await transport.request(new URL('https://mail.google.com/'));await response.body.cancel('stop');
 assert.equal(reason,'stop');assert.match(report(),/cancelled=1/);assert.match(report(),/network failures=0/);
});
test('runtime diagnostics exclude error messages and custom names',()=>{
 const report=observeTransport({request(){}});report.runtime(new URL('https://mail.google.com/'),'TypeError');report.runtime(new URL('https://mail.google.com/'),'secret error content');
 assert.match(report(),/TypeError:1/);assert.match(report(),/Other:1/);assert.doesNotMatch(report(),/secret/);
});
