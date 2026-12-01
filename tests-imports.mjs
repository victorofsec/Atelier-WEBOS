import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const messages=[],slices=[],files=[];let fail=false;
const context=vm.createContext({files,security:{locked:false,busy:false},cloud:{user:{id:'a'},guest:false,ready:true},extensions:{txt:'text'},URL,Blob,crypto,uid:()=>crypto.randomUUID(),toast:msg=>messages.push(msg),refreshFiles(){},save:async()=>{},openFile(){},exportFile(){},fileKind:f=>f.type,document:{},cloudRequest:async(url,options)=>{
 if(fail)return Response.json({error:'Disk unavailable'},{status:503});
 if(url.includes('action=complete'))return Response.json({url:'/api/blob/'+'a'.repeat(64)});
 if(url.includes('?part='))return Response.json({partNumber:Number(url.split('=').pop()),etag:'ok'});
 return Response.json({partSize:16*1024*1024});
}});
vm.runInContext(fs.readFileSync('desktop/imports.js','utf8'),context);
const file={name:'large.bin',size:1024*1024*1024,type:'application/octet-stream',slice(start,end){slices.push([start,end]);return new Blob(['fixture'])}};
context.input=[file];const result=await vm.runInContext("readImports(input,'downloads')",context);
assert.equal(result.imported,1);assert.equal(slices.length,64);assert.ok(slices.every(([a,b])=>b-a<=16*1024*1024));assert.equal(files[0].size,file.size);assert.match(messages.at(-1),/1 file imported/);
fail=true;const bad=await vm.runInContext("readImports(input,'downloads')",context);assert.equal(bad.imported,0);assert.equal(bad.failed,1);assert.equal(files.length,1);assert.match(messages.at(-1),/0 files imported; 1 failed/);
console.log('PASS 1 GiB import uses bounded slices; rejected upload never reports success or creates a phantom file');
