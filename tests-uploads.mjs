import assert from 'node:assert/strict';
import {uploadFile,PART_SIZE,MAX_UPLOAD} from './lib/uploads.mjs';
class Bucket{
 objects=new Map();uploads=new Map();
 async get(key){return this.objects.get(key)||null}
 async put(key,value){this.objects.set(key,{json:async()=>JSON.parse(value)});return {}}
 async delete(key){this.objects.delete(key)}
 async createMultipartUpload(key){const uploadId='test-'+this.uploads.size;this.uploads.set(key,{uploadId,parts:new Map()});return {uploadId}}
 resumeMultipartUpload(key,id){const value=this.uploads.get(key);assert.equal(value.uploadId,id);return {
  uploadPart:async(n,bytes)=>{value.parts.set(n,bytes.byteLength);return {partNumber:n,etag:'part-'+n}},
  complete:async(parts)=>{assert.ok(parts.every(p=>value.parts.has(p.partNumber)));return {size:[...value.parts.values()].reduce((a,b)=>a+b,0)}},
  abort:async()=>this.uploads.delete(key)
 }}
}
const bucket=new Bucket(),id='1'.repeat(64),size=PART_SIZE*3+9;
const call=(method,query='',body,user='a',origin='https://atelier.test')=>{
 const raw=body instanceof Uint8Array?body:body===undefined?undefined:JSON.stringify(body);
 return uploadFile(new Request('https://atelier.test/api/uploads/'+id+query,{method,headers:{'x-atelier-user-id':user,Origin:origin,...(raw instanceof Uint8Array?{'Content-Length':String(raw.length)}:{'Content-Type':'application/json'})},body:raw}),bucket,id);
};
assert.equal((await call('POST','?action=start',{size,type:'application/octet-stream'},'')).status,401);
assert.equal((await call('POST','?action=start',{size,type:'application/octet-stream'},'a','https://other.test')).status,403);
assert.equal((await call('POST','?action=start',{size:MAX_UPLOAD+1})).status,413);
assert.equal((await call('POST','?action=start',{size,type:'application/octet-stream'})).status,200);
assert.equal((await call('PUT','?part=1',new Uint8Array(PART_SIZE),'b')).status,404);
assert.equal((await call('PUT','?part=1',new Uint8Array(4))).status,400);
assert.equal((await call('POST','?action=complete',{parts:[]})).status,400);
const parts=[];for(let i=1;i<=4;i++)parts.push(await(await call('PUT','?part='+i,new Uint8Array(i===4?9:PART_SIZE))).json());
// Retrying a part replaces it, rather than duplicating bytes.
assert.equal((await call('PUT','?part=2',new Uint8Array(PART_SIZE))).status,200);
const completed=await(await call('POST','?action=complete',{parts})).json();assert.equal(completed.size,size);assert.equal(completed.url,'/api/blob/'+id);
assert.equal((await call('PUT','?part=1',new Uint8Array(PART_SIZE))).status,404);
console.log('PASS multipart import over 48 MiB, retries, incomplete upload, size validation and account isolation');
