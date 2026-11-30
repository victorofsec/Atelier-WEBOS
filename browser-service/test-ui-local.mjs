import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {youtubeEmbed} from './src/media.js';
import {webAddress,popupHandle} from './src/tabs.js';
const require=createRequire(new URL('../package.json',import.meta.url));
const {JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync(new URL('src/index.html',import.meta.url),'utf8'),{url:'http://127.0.0.1:6767/',pretendToBeVisual:true});
let instance;
class ManagedPlugin{tap(hook,fn){hook.push(fn)}}
class Controller{
 constructor(){instance=this;this.frames=[]}
 async wait(){}
 createFrame(element,options){const frame={element,hooks:{init:{post:[]}},go(url){this.lastURL=url},reload(){}};options.plugins.forEach(plugin=>plugin.install(frame));this.frames.push(frame);return frame}
}
const context=vm.createContext({window:dom.window,location:dom.window.location,parent:{postMessage(){}},youtubeEmbed,document:dom.window.document,navigator:{serviceWorker:{controller:{},register:async()=>{},ready:Promise.resolve()}},$scramjetController:{Controller,ManagedPlugin},Libcurl:class{},webAddress,popupHandle,MutationObserver:dom.window.MutationObserver,URL,URLSearchParams,setTimeout:()=>0,clearTimeout(){}});
const source=fs.readFileSync(new URL('src/app.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
await vm.runInContext('(async()=>{'+source+'})()',context);
const doc=dom.window.document;assert.equal(doc.querySelectorAll('.tab').length,1);
const page=new JSDOM('<title>Example</title><a target="_blank" href="/next">Next</a>',{url:'https://example.com/'});let proxy;
const client={url:new URL('https://example.com/'),hooks:{lifecycle:{navigate:[]}},Proxy(_name,handler){proxy=handler}};
instance.frames[0].hooks.init.post[0]({client,window:page.window,isTopLevel:true});
let handle;proxy.apply({args:[],return(value){handle=value}});assert.equal(doc.querySelectorAll('.tab').length,2);handle.location='/later';assert.equal(instance.frames[1].lastURL,'https://example.com/later');
page.window.document.querySelector('a').dispatchEvent(new page.window.MouseEvent('click',{bubbles:true,cancelable:true}));assert.equal(doc.querySelectorAll('.tab').length,3);assert.equal(instance.frames[2].lastURL,'https://example.com/next');
for(const iframe of doc.querySelectorAll('iframe'))assert.ok(!iframe.getAttribute('sandbox').includes('allow-popups'));
handle.close();assert.equal(doc.querySelectorAll('.tab').length,2);assert.equal(instance.frames.length,2);
console.log('PASS browser UI: initial tab, intercepted popup, delayed redirect, target=_blank, close cleanup, popup sandbox');

const address=doc.querySelector('#address');address.value='https://www.youtube.com/watch?v=M7lc1UVf-VE';doc.querySelector('#navigation').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
const native=doc.querySelector('.page:not([hidden]) iframe');assert.equal(new URL(native.src).hostname,'www.youtube-nocookie.com');assert.ok(!instance.frames.some(frame=>frame.element===native));assert.equal(native.referrerPolicy,'strict-origin-when-cross-origin');
address.value='https://www.youtube.com/results?search_query=test';doc.querySelector('#navigation').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));assert.equal(native.isConnected,false);assert.equal(instance.frames.at(-1).lastURL,address.value);
const youtubePage=new JSDOM('<a href="/watch?v=M7lc1UVf-VE">Video</a>',{url:'https://www.youtube.com/results?search_query=test'});
instance.frames.at(-1).hooks.init.post[0]({client:{...client,url:new URL(youtubePage.window.location.href)},window:youtubePage.window,isTopLevel:true});
const click=new youtubePage.window.MouseEvent('click',{bubbles:true,cancelable:true});youtubePage.window.document.querySelector('a').dispatchEvent(click);assert.ok(click.defaultPrevented);assert.equal(new URL(doc.querySelector('.page:not([hidden]) iframe').src).hostname,'www.youtube-nocookie.com');
address.value='https://www.youtube.com/shorts/M7lc1UVf-VE';doc.querySelector('#navigation').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));assert.equal(instance.frames.at(-1).lastURL,address.value);assert.ok(!doc.querySelector('.page:not([hidden]) iframe').src.includes('youtube-nocookie'));
console.log('PASS Shorts retain the original page instead of becoming a standalone embed');
console.log('PASS YouTube: direct URL and captured links avoid proxy player; back to browsing removes native player');
youtubePage.window.close();page.window.close();dom.window.close();

