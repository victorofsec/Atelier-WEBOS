import {installBrowserCursor} from './src/cursors.js';
import {createGmailTrace,gmailDebugConfig} from './src/gmail-trace.js';
import {isExistingPageTarget} from './src/frame-targets.js';
import {installYouTubeCompatibility} from './src/compatibility.js';
import {observeTransport} from './src/diagnostics.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {webAddress,popupHandle} from './src/tabs.js';
const require=createRequire(new URL('../package.json',import.meta.url));
const {JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync(new URL('src/index.html',import.meta.url),'utf8'),{url:'http://127.0.0.1:6767/',pretendToBeVisual:true});
let instance;
class ManagedPlugin{install(frame){this.frame=frame}tap(hook,fn){hook.push(fn)}}
class Controller{
 constructor(){instance=this;this.frames=[]}
 async wait(){}
 createFrame(element,options){const frame={element,hooks:{init:{post:[]},error:{request:[]},fetch:{response:[]}},go(url){this.lastURL=url},reload(){}};options.plugins.forEach(plugin=>plugin.install(frame));this.frames.push(frame);return frame}
}
const context=vm.createContext({window:dom.window,location:dom.window.location,parent:{postMessage(){}},document:dom.window.document,navigator:{serviceWorker:{controller:{},register:async()=>{},ready:Promise.resolve()}},$scramjetController:{Controller,ManagedPlugin},Libcurl:class{async request(){}},installYouTubeCompatibility,observeTransport,isExistingPageTarget,createGmailTrace,gmailDebugConfig,installBrowserCursor,saveDownload:async()=>{},savePageResource:async()=>{},attachmentName:()=>null,webAddress,popupHandle,MutationObserver:dom.window.MutationObserver,ReadableStream,URL,URLSearchParams,setTimeout:()=>0,clearTimeout(){}});
const source=fs.readFileSync(new URL('src/app.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
await vm.runInContext('(async()=>{'+source+'})()',context);
const doc=dom.window.document;assert.equal(doc.querySelectorAll('.tab').length,1);
const page=new JSDOM('<title>Example</title><a target="_blank" href="/next">Next</a>',{url:'https://example.com/'});let proxy;
const client={url:new URL('https://example.com/'),hooks:{lifecycle:{navigate:[]}},Proxy(_name,handler){proxy=handler}};
instance.frames[0].hooks.init.post[0]({client,window:page.window,isTopLevel:true});
// A page's own named frames and special targets must keep native semantics.
const hiddenFrame=doc.querySelector('.page iframe').contentDocument.createElement('iframe');
hiddenFrame.name='gmail-internal';doc.querySelector('.page iframe').contentDocument.body.append(hiddenFrame);
for(const target of ['_self','_parent','_top','gmail-internal']){
 let passed=false,result;const original={postMessage(){}};
 proxy.apply({args:['/inside',target],call(){passed=true;return original},return(value){result=value}});
 assert.equal(passed,true);assert.equal(result,original);assert.equal(doc.querySelectorAll('.tab').length,1);
}
const form=page.window.document.createElement('form');form.target='gmail-internal';page.window.document.body.append(form);
form.dispatchEvent(new page.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(form.target,'gmail-internal');
form.target='_blank';form.dispatchEvent(new page.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(form.target,'_self');
const internalLink=page.window.document.createElement('a');internalLink.href='/inside';internalLink.target='gmail-internal';page.window.document.body.append(internalLink);
const internalClick=new page.window.MouseEvent('click',{bubbles:true,cancelable:true});internalLink.dispatchEvent(internalClick);assert.equal(internalClick.defaultPrevented,false);assert.equal(doc.querySelectorAll('.tab').length,1);
console.log('PASS page-owned frames, forms, links and window handles are preserved without external popups');
let handle;proxy.apply({args:[],return(value){handle=value}});assert.equal(doc.querySelectorAll('.tab').length,2);handle.location='/later';assert.equal(instance.frames[1].lastURL,'https://example.com/later');
page.window.document.querySelector('a').dispatchEvent(new page.window.MouseEvent('click',{bubbles:true,cancelable:true}));assert.equal(doc.querySelectorAll('.tab').length,3);assert.equal(instance.frames[2].lastURL,'https://example.com/next');
for(const iframe of doc.querySelectorAll('iframe'))assert.ok(!iframe.getAttribute('sandbox').includes('allow-popups'));
handle.close();assert.equal(doc.querySelectorAll('.tab').length,2);assert.equal(instance.frames.length,2);
console.log('PASS browser UI: initial tab, intercepted popup, delayed redirect, target=_blank, close cleanup, popup sandbox');

const address=doc.querySelector('#address');
const frame=instance.frames.at(-1);
for(const url of ['https://www.youtube.com/watch?v=M7lc1UVf-VE','https://www.youtube.com/shorts/M7lc1UVf-VE','https://www.youtube.com/results?search_query=test','https://mail.google.com/mail/u/0/']){
 address.value=url;doc.querySelector('#navigation').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
 assert.equal(frame.lastURL,url);assert.equal(instance.frames.at(-1),frame);
 assert.equal(doc.querySelectorAll('iframe').length,2);
}
const youtubePage=new JSDOM('<a href="/watch?v=M7lc1UVf-VE">Video</a>',{url:'https://www.youtube.com/'});
frame.hooks.init.post[0]({client:{...client,url:new URL(youtubePage.window.location.href)},window:youtubePage.window,isTopLevel:true});
// A normal SPA click must reach YouTube's own handler, without replacement players.
const click=new youtubePage.window.MouseEvent('click',{bubbles:true,cancelable:true});
youtubePage.window.document.querySelector('a').dispatchEvent(click);
assert.equal(click.defaultPrevented,false);
console.log('PASS original YouTube watch, Shorts and Gmail URLs retain the same proxy frame; SPA clicks are not intercepted');
youtubePage.window.close();page.window.close();dom.window.close();
