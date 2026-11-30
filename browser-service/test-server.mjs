import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRequire} from 'node:module';
import {createBrowserServer} from './server.mjs';
import {throughWisp} from './network-probe.mjs';
const require=createRequire(import.meta.resolve('@mercuryworkshop/wisp-js/server'));
const WebSocket=require('ws');
test('isolated service serves its engine and rejects unrelated relay clients',async()=>{
 const server=createBrowserServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  for(const path of ['/','/app.js','/sw.js','/scramjet/scramjet.wasm','/controller/controller.api.js']){
   const response=await fetch(origin+path);assert.equal(response.status,200,path);assert.equal(response.headers.get('content-security-policy'),"frame-ancestors 'self' https://atelier.run.place");await response.arrayBuffer();
  }
  assert.equal((await fetch(origin+'/package.json')).status,404);
  await new Promise((resolve,reject)=>http.get(origin+'/healthz',{headers:{host:'attacker.invalid'}},res=>{try{assert.equal(res.statusCode,403);res.resume();resolve()}catch(e){reject(e)}}).on('error',reject));
  await new Promise((resolve,reject)=>{const socket=new WebSocket(origin.replace('http:','ws:')+'/wisp/',{origin:'https://attacker.invalid'});socket.on('unexpected-response',(_req,res)=>{try{assert.equal(res.statusCode,403);res.resume();socket.terminate();resolve()}catch(e){reject(e)}});socket.on('open',()=>{socket.terminate();reject(Error('Untrusted origin accepted'))});socket.on('error',()=>{})});
  await new Promise((resolve,reject)=>{const socket=new WebSocket(origin.replace('http:','ws:')+'/wisp/',{origin});socket.on('message',data=>{try{assert.equal(data[0],3);socket.terminate();resolve()}catch(e){reject(e)}});socket.on('error',reject)});
  const response=await throughWisp('github.com','/',origin);assert.equal(response.status,'HTTP/1.1 200 OK');assert.equal(response.tls,true);
 }finally{server.closeRelay();await new Promise(resolve=>server.close(resolve))}
});
