import {cloudAccess} from './cloud-state.mjs';
import {guardWorkspace} from './workspace-lock.mjs';
export const PART_SIZE=16*1024*1024,MAX_UPLOAD=64*1024*1024*1024;
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function uploadFile(request,bucket,id,allowed){
 const denied=cloudAccess(request,allowed);if(denied)return denied;
 const user=request.headers.get('x-atelier-user-id');if(!user)return json({error:'Sign in required'},401);
 if(!bucket)return json({error:'Storage unavailable'},503);
 if(!/^[a-f0-9]{64}$/.test(id))return json({error:'Invalid upload ID'},400);
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
 const locked=await guardWorkspace(request,bucket,user);if(locked)return locked;
 const prefix='accounts/'+encodeURIComponent(user),key=prefix+'/files/'+id,sessionKey=prefix+'/uploads/'+id;
 try{
  const url=new URL(request.url),action=url.searchParams.get('action');
  if(request.method==='POST'&&action==='start'){
   const {size,type}=await request.json();if(!Number.isSafeInteger(size)||size<0||size>MAX_UPLOAD)return json({error:'Files must be 64 GiB or smaller'},413);
   if(await bucket.get(sessionKey))return json({error:'Upload already exists'},409);
   if(size===0){await bucket.put(key,new Uint8Array(0));return json({url:'/api/blob/'+id})}
   const upload=await bucket.createMultipartUpload(key,{httpMetadata:{contentType:typeof type==='string'&&type.length<200?type:'application/octet-stream'}});
   await bucket.put(sessionKey,JSON.stringify({uploadId:upload.uploadId,size,expires:Date.now()+86400000}),{httpMetadata:{contentType:'application/json'}});
   return json({partSize:PART_SIZE});
  }
  const stored=await bucket.get(sessionKey);if(!stored)return json({error:'Upload not found'},404);
  const session=await stored.json(),upload=bucket.resumeMultipartUpload(key,session.uploadId);
  if(request.method==='DELETE'){await upload.abort();await bucket.delete(sessionKey);return json({aborted:true})}
  if(session.expires<Date.now())return json({error:'Upload expired. Import the file again.'},410);
  const total=Math.max(1,Math.ceil(session.size/PART_SIZE));
  if(request.method==='PUT'){
   const part=Number(url.searchParams.get('part'));if(!Number.isInteger(part)||part<1||part>total)return json({error:'Invalid part'},400);
   const expected=part===total?session.size-(part-1)*PART_SIZE:PART_SIZE;
   if(Number(request.headers.get('Content-Length'))!==expected)return json({error:'Invalid part length'},400);
   const bytes=await request.arrayBuffer();if(bytes.byteLength!==expected)return json({error:'Incomplete part'},400);
   return json(await upload.uploadPart(part,bytes));
  }
  if(request.method==='POST'&&action==='complete'){
   const {parts}=await request.json();if(!Array.isArray(parts)||parts.length!==total||parts.some((part,i)=>part.partNumber!==i+1||typeof part.etag!=='string'||part.etag.length>200))return json({error:'Incomplete upload'},400);
   const object=await upload.complete(parts);await bucket.delete(sessionKey);
   if(object.size!==session.size)return json({error:'Stored file size mismatch'},500);
   return json({url:'/api/blob/'+id,size:object.size});
  }
  return json({error:'Method not allowed'},405);
 }catch{return json({error:'Upload failed. Please retry.'},500)}
}
