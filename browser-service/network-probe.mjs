import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {Duplex} from 'node:stream';
import tls from 'node:tls';
const require=createRequire(import.meta.resolve('@mercuryworkshop/wisp-js/server'));
const WebSocket=require('ws');
function packet(type,id,body=Buffer.alloc(0)){const data=Buffer.alloc(5+body.length);data[0]=type;data.writeUInt32LE(id,1);body.copy(data,5);return data}
export async function throughWisp(hostname,pathname='/',origin='http://127.0.0.1:6769'){
 return new Promise((resolve,reject)=>{
  const ws=new WebSocket(origin.replace(/^http/,'ws')+'/wisp/',{origin});let socket,stream,started=false,done=false,data=Buffer.alloc(0);
  const timer=setTimeout(()=>finish(Error('Network test timed out')),25000);
  function finish(error,result){if(done)return;done=true;clearTimeout(timer);socket?.destroy();ws.close();error?reject(error):resolve(result)}
  ws.on('error',finish);
  ws.on('message',raw=>{
   const message=Buffer.from(raw),type=message[0],id=message.readUInt32LE(1);
   if(type===3&&id===0&&!started){
    started=true;const connect=Buffer.alloc(3+Buffer.byteLength(hostname));connect[0]=1;connect.writeUInt16LE(443,1);connect.write(hostname,3);ws.send(packet(1,1,connect));
    stream=new Duplex({read(){},write(chunk,_encoding,callback){ws.send(packet(2,1,chunk),callback)}});
    socket=tls.connect({socket:stream,servername:hostname,rejectUnauthorized:true,ALPNProtocols:['http/1.1']},()=>socket.write(`GET ${pathname} HTTP/1.1\r\nHost: ${hostname}\r\nAccept: text/html\r\nConnection: close\r\n\r\n`));
    socket.on('error',finish);socket.on('data',chunk=>{data=Buffer.concat([data,chunk]);if(data.includes('\r\n\r\n'))finish(null,{host:hostname,status:data.toString('latin1').split('\r\n')[0],tls:socket.authorized})});
   }else if(type===2&&id===1)stream?.push(message.subarray(5));
   else if(type===4&&id===1&&!done)finish(Error('Wisp closed stream: '+message[5]));
  });
 });
}
