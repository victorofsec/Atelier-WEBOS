import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {server as wisp,logging} from '@mercuryworkshop/wisp-js/server';

const root=path.dirname(fileURLToPath(import.meta.url));
const versions=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')).dependencies;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.wasm':'application/wasm','.json':'application/json','.gz':'application/gzip'};
logging.set_level(logging.WARN);
Object.assign(wisp.options,{allow_private_ips:false,allow_loopback_ips:false,allow_direct_ip:false,allow_udp_streams:false,parse_real_ip:false,port_whitelist:[80,443],stream_limit_total:128,stream_limit_per_host:-1});

export function createBrowserServer({publicOrigin,atelierOrigin='https://atelier.run.place'}={}){
 const origin=publicOrigin?new URL(publicOrigin).origin:null;
 const parent=new URL(atelierOrigin).origin;
 if(origin&&new URL(origin).protocol!=='https:'&&!['localhost','127.0.0.1'].includes(new URL(origin).hostname))throw Error('PUBLIC_ORIGIN must use HTTPS.');
 let connections=0;const sockets=new Set();
 const expectedOrigin=()=>origin||'http://127.0.0.1:'+server.address().port;
 const server=http.createServer(async(req,res)=>{
  try{
   const expected=expectedOrigin();
   if(req.headers.host!==new URL(expected).host){res.writeHead(403).end('Invalid host');return}
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
   const url=new URL(req.url,expected);
   const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':`frame-ancestors 'self' ${parent}`,'Cache-Control':'no-cache'};
   if(url.pathname==='/healthz'){res.writeHead(200,{...headers,'Content-Type':'application/json'}).end(JSON.stringify({status:'ok',engine:'scramjet',version:1,engineVersion:versions['@mercuryworkshop/scramjet'],controllerVersion:versions['@mercuryworkshop/scramjet-controller']}));return}
   let name;try{name=decodeURIComponent(url.pathname)}catch{res.writeHead(400).end();return}
   if(name==='/')name='/index.html';
   const directory=path.join(root,'dist'),filename=path.resolve(directory,'.'+name);
   if(!filename.startsWith(directory+path.sep)){res.writeHead(403).end();return}
   const data=await fs.readFile(filename);
   res.writeHead(200,{...headers,'Content-Type':mime[path.extname(filename)]||'application/octet-stream'});res.end(req.method==='HEAD'?undefined:data);
  }catch(error){if(!res.headersSent)res.writeHead(error.code==='ENOENT'?404:500);res.end('Resource unavailable')}
 });
 server.on('upgrade',(req,socket,head)=>{
  const expected=expectedOrigin();
  // Origin checks restrict browser clients; they are not account authentication.
  if(req.url!=='/wisp/'||req.headers.origin!==expected||req.headers.host!==new URL(expected).host){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return}
  if(connections>=32){socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');return}
  connections++;sockets.add(socket);socket.once('close',()=>{connections--;sockets.delete(socket)});
  try{wisp.routeRequest(req,socket,head)}catch{socket.destroy()}
 });
 server.closeRelay=()=>{for(const socket of sockets)socket.destroy()};
 return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||6769),publicOrigin=process.env.PUBLIC_ORIGIN||(process.env.RENDER_EXTERNAL_URL);
 if(process.env.NODE_ENV==='production'&&!publicOrigin)throw Error('Set PUBLIC_ORIGIN to the HTTPS service URL.');
 const server=createBrowserServer({publicOrigin,atelierOrigin:process.env.ATELIER_ORIGIN||(process.env.NODE_ENV==='production'?'https://atelier.run.place':'http://127.0.0.1:5173')});
 server.listen(port,process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1',()=>console.log('Atelier Browser ready on port '+port));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeRelay();server.close(()=>process.exit(0))});
}
