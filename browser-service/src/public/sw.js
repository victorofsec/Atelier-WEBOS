// Engine compatibility release: Scramjet 2.1.0 / controller 0.1.0
importScripts('/controller/controller.sw.js');
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{if($scramjetController.shouldRoute(event))event.respondWith($scramjetController.route(event))});
