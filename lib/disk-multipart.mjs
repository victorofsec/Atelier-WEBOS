import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
const hash=value=>createHash('sha256').update(value).digest('hex');
export function withMultipart(bucket,directory){
 const originalGet=bucket.get.bind(bucket),objectPath=key=>path.join(directory,hash(key)+'.blob');
 const multipart=(key,id)=>{
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid upload');
  const prefix=path.join(directory,hash(key)+'.'+id);
  const cleanup=async()=>{const info=JSON.parse(await fs.readFile(prefix+'.meta','utf8'));for(const n of info.parts)await fs.unlink(prefix+'.'+n).catch(()=>{});await fs.unlink(prefix+'.meta').catch(()=>{})};
  return {uploadId:id,
   async uploadPart(partNumber,bytes){const filename=prefix+'.'+partNumber;await fs.writeFile(filename,Buffer.from(bytes));const info=JSON.parse(await fs.readFile(prefix+'.meta','utf8'));if(!info.parts.includes(partNumber))info.parts.push(partNumber);await fs.writeFile(prefix+'.meta',JSON.stringify(info));return {partNumber,etag:hash(Buffer.from(bytes))}},
   async complete(parts){const info=JSON.parse(await fs.readFile(prefix+'.meta','utf8')),temporary=prefix+'.assembled';let size=0;const out=await fs.open(temporary,'w');try{for(const part of parts){const bytes=await fs.readFile(prefix+'.'+part.partNumber);if(hash(bytes)!==part.etag)throw Error('Invalid part');let offset=0;while(offset<bytes.length){const result=await out.write(bytes,offset,bytes.length-offset);offset+=result.bytesWritten}size+=bytes.length}}catch(error){await fs.unlink(temporary).catch(()=>{});throw error}finally{await out.close()}await fs.rename(temporary,objectPath(key));await fs.writeFile(objectPath(key)+'.meta',JSON.stringify(info.metadata));await cleanup();return {size}},
   abort:cleanup
  };
 };
 bucket.createMultipartUpload=async(key,options={})=>{const id=randomUUID();await fs.writeFile(path.join(directory,hash(key)+'.'+id+'.meta'),JSON.stringify({parts:[],metadata:options.httpMetadata||{}}));return multipart(key,id)};
 bucket.resumeMultipartUpload=multipart;
 bucket.delete=async key=>{await Promise.all([fs.unlink(path.join(directory,hash(key)+'.json')).catch(()=>{}),fs.unlink(objectPath(key)).catch(()=>{}),fs.unlink(objectPath(key)+'.meta').catch(()=>{})])};
 bucket.get=async(key,options={})=>{let stat;try{stat=await fs.stat(objectPath(key))}catch(error){if(error.code==='ENOENT')return originalGet(key);throw error}const metadata=JSON.parse(await fs.readFile(objectPath(key)+'.meta','utf8'));const match=/^bytes=(\d+)-(\d*)$/.exec(options.range?.get?.('Range')||'');let range;if(match){const offset=Number(match[1]),end=Math.min(match[2]?Number(match[2]):stat.size-1,stat.size-1);if(offset<=end)range={offset,length:end-offset+1}}const stream=createReadStream(objectPath(key),range?{start:range.offset,end:range.offset+range.length-1}:{});return {size:stat.size,range,httpMetadata:metadata,body:Readable.toWeb(stream)}};
 return bucket;
}
